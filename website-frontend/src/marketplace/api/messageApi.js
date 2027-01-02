import { clientMessage } from '../i18n/clientMessages.js';
import { Client } from '@stomp/stompjs';
import axiosClient, { getAccessToken, refreshSession } from './axiosClient.js';
import { decodeToken } from '../utils/jwt.js';

// Client ↔ provider messaging over communication-service
// (/api/v1/communication). REST does every write; a STOMP WebSocket pushes new
// messages, and polling covers what the socket does not carry (new threads
// started by the other side, read receipts) or a dropped connection.
//
// Store shape (what useMessages() returns):
//   { userId, status: 'idle'|'loading'|'ready'|'error', error,
//     conversations: Conversation[], messages: ChatMessage[], hasOlder: { [conversationId]: boolean },
//     hasMoreConversations: boolean }
//   Conversation { id, participantId (user id), participantName|null, participantRole|null,
//                  context?, lastMessageAt, unreadCount }
//   ChatMessage  { id, conversationId, senderId: 'me'|userId, text, createdAt,
//                  read (I have read it), seen? (the counterpart has read my message),
//                  pending?, failed?, clientMessageId? }
//
// The backend keeps context type/id. Public identity profiles supply peer names;
// titles supplied while opening a thread are temporary display hints only.

export const ME = 'me';
const BASE = '/communication';
const LIST_SIZE = 50;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ALLOWED_FILE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'application/zip', 'video/mp4']);
const ATTACHMENT_PATH = /\/attachments\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/content$/i;
const PAGE_SIZE = 30;
const PREVIEW_LIMIT = 20;
const LIST_POLL_MS = 30_000;
const THREAD_POLL_MS = 10_000;
const RECONNECT_MS = 5_000;
const HEARTBEAT_MS = 10_000;

const EMPTY = Object.freeze({
  userId: null,
  status: 'idle',
  error: null,
  conversations: [],
  messages: [],
  hasOlder: {},
  hasMoreConversations: false,
});

// ---------------------------------------------------------------- errors

// communication-service error codes → messages the user can act on.
const ERROR_MESSAGES = {
  get 1008(){ return clientMessage('c148efdd254'); },
  get 4001(){ return clientMessage('c5905193bca'); },
  get 4002(){ return clientMessage('c754c3dbdd0'); },
  get 4003(){ return clientMessage('c8f7c08dc12'); },
  get 4004(){ return clientMessage('cbefabab87f'); },
  get 4005(){ return clientMessage('ccfa1a1aa54'); },
  get 4006(){ return clientMessage('cfa1ef99f82'); },
  get 4007(){ return clientMessage('c94fc97d821'); },
  get 4008(){ return clientMessage('cf98431172f'); },
  get 4011(){ return clientMessage('c2238d49cfc'); },
  get 4012(){ return clientMessage('c1f7ccdd2d5'); },
};
const NO_PARTICIPANT = () => clientMessage('c78de33de3f');
const SERVICE_UNAVAILABLE = () => clientMessage('c965eb5f7d7');

export const messageErrorMessage = (err) =>
  ERROR_MESSAGES[err?.code] ||
  (err?.status === 503 ? SERVICE_UNAVAILABLE() : '') ||
  err?.message ||
  clientMessage('c1adf154292');

// ---------------------------------------------------------------- store

let state = EMPTY;
const listeners = new Set();
let loadedPages = {}; // conversationId → pages of history loaded
let nextConversationPage = 1;
const markingRead = new Set(); // message ids with a read request in flight
const localError = (code) => Object.assign(new Error(code), { code });

const emit = (next) => {
  state = next;
  listeners.forEach((l) => l());
};
const patch = (fields) => emit({ ...state, ...fields });

const currentUserId = () => {
  const claims = decodeToken(getAccessToken());
  return claims?.userId ? String(claims.userId) : null;
};

export const getSnapshot = () => state;
export const getServerSnapshot = () => EMPTY;

// ------------------------------------------------- display data per active session

const peerHints = new Map();
const contextHints = new Map();

function rememberPeer(me, userId, name, role) {
  if (!name && !role) return;
  const old = peerHints.get(userId);
  peerHints.set(userId, { name: name || old?.name || null, role: role || old?.role || null });
}

function rememberContext(me, conversationId, context) {
  if (!context) return;
  contextHints.set(conversationId, context);
}

export async function resolvePeers(dtos, me, known = peerHints) {
  const ids = [...new Set(dtos.flatMap((dto) => (dto.participants || [])
    .map((participant) => String(participant.userId)).filter((id) => id !== me)))];
  const fetched = await Promise.all(ids.filter((id) => !known.has(id)).map(async (id) => {
    try {
      const response = await axiosClient.get(`/identity/users/${encodeURIComponent(id)}/public-profile`);
      const profile = response?.result;
      if (profile?.userId && String(profile.userId) === id) {
        return [id, {
          name: [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || profile.userName || null,
          role: null,
        }];
      }
    } catch { /* The conversation remains usable when a public profile is unavailable. */ }
    return null;
  }));
  return fetched.filter(Boolean);
}

// ---------------------------------------------------------------- mapping

function toConversation(dto, me, peers, contexts) {
  const peer = (dto.participants || []).find((p) => String(p.userId) !== me);
  const participantId = peer ? String(peer.userId) : '';
  const info = peers[participantId] || {};
  const remembered = contexts[dto.id];
  const kind = ['ORDER', 'SERVICE', 'JOB'].includes(dto.contextType) ? dto.contextType.toLowerCase() : null;
  const contextId = dto.contextId ? String(dto.contextId) : null;
  const context = kind && contextId ? {
    type: kind,
    id: contextId,
    title: remembered?.id === contextId ? remembered.title : `${dto.contextType} #${contextId.slice(0, 8)}`,
    label: remembered?.id === contextId ? remembered.label : undefined,
  } : remembered;
  return {
    id: String(dto.id),
    participantId,
    participantName: info.name || null,
    participantRole: info.role || null,
    context,
    status: dto.status || 'ACTIVE',
    lastMessageAt: dto.lastMessageAt || dto.createdAt,
    hasMessages: Boolean(dto.lastMessageAt),
    unreadCount: Number(dto.unreadCount) || 0,
  };
}

export function toMessage(dto, me) {
  const mine = String(dto.senderId) === me;
  return {
    id: String(dto.id),
    conversationId: String(dto.conversationId),
    senderId: mine ? ME : String(dto.senderId),
    text: dto.content || '',
    attachments: (dto.attachments || []).map((file) => ({
      id: String(file.id), fileUrl: file.fileUrl, fileName: file.fileName,
      mimeType: file.mimeType, sizeBytes: Number(file.sizeBytes),
    })),
    createdAt: dto.sentAt,
    read: mine || Boolean(dto.readAt),
    seen: mine ? Boolean(dto.readAt) : undefined,
    editedAt: dto.editedAt || null,
    recalledAt: dto.recalledAt || null,
  };
}

// Server copies replace local ones with the same id. Read state only moves
// forward, so a poll that started before a read request landed cannot undo it.
function mergeMessages(list, incoming) {
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const m of incoming) {
    const old = byId.get(m.id);
    byId.set(m.id, old ? { ...m, read: old.read || m.read, seen: m.seen === undefined ? undefined : old.seen || m.seen } : m);
  }
  return [...byId.values()];
}

const sameConversation = (a, b) =>
  a.lastMessageAt === b.lastMessageAt &&
  a.hasMessages === b.hasMessages &&
  a.unreadCount === b.unreadCount &&
  a.status === b.status &&
  a.participantName === b.participantName &&
  a.participantRole === b.participantRole &&
  a.context === b.context;

// ---------------------------------------------------------------- REST

async function fetchConversations() {
  const me = state.userId;
  const res = await axiosClient.get(`${BASE}/conversations`, { params: { page: 0, size: LIST_SIZE } });
  if (me !== state.userId) return; // signed out / switched user meanwhile
  const dtos = res?.result?.data || [];
  const resolved = await resolvePeers(dtos, me);
  if (me !== state.userId) return;
  resolved.forEach(([id, profile]) => peerHints.set(id, profile));
  const peers = Object.fromEntries(peerHints);
  const contexts = Object.fromEntries(contextHints);
  const fresh = dtos.map((dto) => toConversation(dto, me, peers, contexts));
  const before = new Map(state.conversations.map((c) => [c.id, c]));
  const firstPage = fresh.map((c) => {
    const old = before.get(c.id);
    return old && sameConversation(old, c) ? old : c;
  });
  const firstIds = new Set(firstPage.map((c) => c.id));
  const conversations = [...firstPage, ...state.conversations.filter((c) => !firstIds.has(c.id))];
  patch({ conversations, hasMoreConversations: nextConversationPage < (res?.result?.totalPages || 1), status: 'ready', error: null });
  conversations.forEach((c) => subscribeTopic(c.id));
  prefetchPreviews(conversations);
}

// The list API has no last-message text, so fetch the newest message of the
// top threads whose latest activity is not loaded yet.
function prefetchPreviews(conversations) {
  const newestLoaded = new Map();
  for (const m of state.messages) {
    if (m.pending) continue;
    const prev = newestLoaded.get(m.conversationId);
    if (!prev || prev < m.createdAt) newestLoaded.set(m.conversationId, m.createdAt);
  }
  conversations
    .slice(0, PREVIEW_LIMIT)
    .filter((c) => c.lastMessageAt && (newestLoaded.get(c.id) || '') < c.lastMessageAt)
    .forEach((c) => fetchPage(c.id, 0, 1).catch(() => {}));
}

async function fetchPage(conversationId, page, size = PAGE_SIZE) {
  const me = state.userId;
  const res = await axiosClient.get(`${BASE}/conversations/${conversationId}/messages`, {
    params: { page, size },
  });
  if (me !== state.userId) return null;
  const result = res?.result;
  const incoming = (result?.data || []).map((dto) => toMessage(dto, me));
  patch({ messages: mergeMessages(state.messages, incoming) });
  return result;
}

async function refreshThread(conversationId) {
  const result = await fetchPage(conversationId, 0);
  if (!result) return;
  if (!loadedPages[conversationId]) loadedPages[conversationId] = 1;
  const hasOlder = loadedPages[conversationId] < (result.totalPages || 0);
  if (state.hasOlder[conversationId] !== hasOlder) {
    patch({ hasOlder: { ...state.hasOlder, [conversationId]: hasOlder } });
  }
  if (activeId === conversationId && state.messages.some((m) => m.conversationId === conversationId && m.senderId !== ME && !m.read)) {
    void messageApi.markRead(conversationId);
  }
}

function upsertConversation(conversation) {
  const exists = state.conversations.some((c) => c.id === conversation.id);
  patch({
    conversations: exists
      ? state.conversations.map((c) => (c.id === conversation.id ? { ...c, ...conversation } : c))
      : [conversation, ...state.conversations],
  });
}

// ---------------------------------------------------------------- realtime

let client = null;
let connectedToken = null;
let lastFocusSync = 0;
const topics = new Map(); // conversationId → STOMP subscription

function tokenExpiringSoon(token) {
  const claims = decodeToken(token);
  const exp = Number(claims?.exp);
  return Number.isFinite(exp) && exp > 0 && exp * 1000 <= Date.now() + 30_000;
}

function wsUrl() {
  const override = process.env.NEXT_PUBLIC_COMMUNICATION_WS_URL;
  if (override) return override;
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    return `${apiBase.replace(/^http/i, 'ws').replace(/\/+$/, '')}/api/v1/communication/ws`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}/api/v1/communication/ws`;
}

// Per-user /user/queue/messages carries every message and read update for the
// signed-in account without fanning out per-room topic subscriptions.
function subscribeTopic(_conversationId) {
  void _conversationId;
}

function receive(dto) {
  const me = state.userId;
  if (!me || !dto?.id) return;
  const message = toMessage(dto, me);
  // My own send echoed back while its POST is still pending: the POST
  // response swaps the bubble, so skip the echo instead of showing it twice.
  const echo = !dto.readAt && state.messages.some(
    (m) => m.pending && m.conversationId === message.conversationId && message.senderId === ME && m.text === message.text,
  );
  if (echo) return;
  const existing = state.messages.find((m) => m.id === message.id);
  const known = Boolean(existing);
  const conversation = state.conversations.find((c) => c.id === message.conversationId);
  if (!conversation) {
    // Merge message immediately so previews & active views have it as soon as
    // fetchConversations() adds the new thread row.
    patch({ messages: mergeMessages(state.messages, [message]) });
    fetchConversations().catch(() => {});
    return;
  }
  const lastMessageAt =
    conversation.lastMessageAt && conversation.lastMessageAt > message.createdAt
      ? conversation.lastMessageAt
      : message.createdAt;
  const unreadDelta = !known && !message.read ? 1 : (known && !existing.read && message.read ? -1 : 0);
  const unreadCount = Math.max(0, conversation.unreadCount + unreadDelta);
  emit({
    ...state,
    messages: mergeMessages(state.messages, [message]),
    conversations: state.conversations.map((c) =>
      c.id === conversation.id ? { ...c, lastMessageAt, unreadCount, hasMessages: true } : c,
    ),
  });
  if (activeId === conversation.id && message.senderId !== ME && !message.read) {
    void messageApi.markRead(conversation.id);
  }
}

function connect() {
  if (client || typeof window === 'undefined') return;
  const stomp = new Client({
    brokerURL: wsUrl(),
    reconnectDelay: RECONNECT_MS,
    heartbeatIncoming: HEARTBEAT_MS,
    heartbeatOutgoing: HEARTBEAT_MS,
    // Runs before every (re)connect, refreshing an expired/expiring token first.
    beforeConnect: async () => {
      let token = getAccessToken();
      if (token && tokenExpiringSoon(token)) {
        try { await refreshSession(); } catch { /* fall through to current token */ }
        token = getAccessToken();
      }
      connectedToken = token;
      stomp.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    },
    onConnect: () => {
      if (client !== stomp) return; // replaced after a sign-out/switch
      topics.clear();
      client.subscribe('/user/queue/notifications', (frame) => {
        if (client !== stomp) return;
        let notification = null;
        try { notification = JSON.parse(frame.body); } catch { /* Keep the badge in sync even if payload is malformed. */ }
        window.dispatchEvent(new CustomEvent('workgo-notification', { detail: notification }));
      });
      client.subscribe('/user/queue/messages', (frame) => {
        if (client !== stomp) return;
        try {
          receive(JSON.parse(frame.body));
        } catch {
          /* malformed frame: the next poll catches up */
        }
      });
      // Catch up on what arrived while the socket was down.
      window.dispatchEvent(new Event('workgo-notification'));
      fetchConversations().catch(() => {});
      if (activeId) refreshThread(activeId).catch(() => {});
    },
    onWebSocketClose: () => {
      if (client === stomp) topics.clear();
    },
  });
  client = stomp;
  stomp.activate();
}

function disconnect() {
  const c = client;
  client = null;
  connectedToken = null;
  topics.clear();
  if (c) c.deactivate().catch(() => {});
}

// ---------------------------------------------------------------- lifecycle

let listTimer = null;
let threadTimer = null;
let activeId = null;

function start() {
  const me = currentUserId();
  if (!me) {
    if (state !== EMPTY) emit(EMPTY);
    return;
  }
  if (state.userId !== me) {
    peerHints.clear();
    contextHints.clear();
    loadedPages = {};
    nextConversationPage = 1;
    markingRead.clear();
    emit({ ...EMPTY, userId: me, status: 'loading' });
  }
  loadConversations();
  if (!listTimer) listTimer = setInterval(() => fetchConversations().catch(() => {}), LIST_POLL_MS);
  connect();
}

function stop() {
  clearInterval(listTimer);
  listTimer = null;
  clearInterval(threadTimer);
  threadTimer = null;
  disconnect();
}

function onAuthChanged() {
  const nextUserId = currentUserId();
  if (nextUserId !== state.userId) {
    stop();
    if (listeners.size > 0) start();
    return;
  }
  const token = getAccessToken();
  if (nextUserId && token && token !== connectedToken && client) {
    disconnect();
    connect();
  }
}

function onWindowActive() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  if (!state.userId) return;
  const now = Date.now();
  if (now - lastFocusSync < 1500) return;
  lastFocusSync = now;
  if (!client) connect();
  fetchConversations().catch(() => {});
  if (activeId) refreshThread(activeId).catch(() => {});
  window.dispatchEvent(new Event('workgo-notification'));
}

export const subscribe = (onChange) => {
  listeners.add(onChange);
  if (listeners.size === 1) {
    window.addEventListener('workgo-auth-changed', onAuthChanged);
    window.addEventListener('storage', onAuthChanged);
    window.addEventListener('focus', onWindowActive);
    window.addEventListener('online', onWindowActive);
    document.addEventListener('visibilitychange', onWindowActive);
    queueMicrotask(() => {
      if (listeners.size > 0 && !listTimer) start();
    });
  }
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) {
      window.removeEventListener('workgo-auth-changed', onAuthChanged);
      window.removeEventListener('storage', onAuthChanged);
      window.removeEventListener('focus', onWindowActive);
      window.removeEventListener('online', onWindowActive);
      document.removeEventListener('visibilitychange', onWindowActive);
      stop();
    }
  };
};

function loadConversations() {
  return fetchConversations().catch((err) => {
    // Keep showing what is already loaded; only an empty store shows the error.
    if (state.conversations.length === 0) patch({ status: 'error', error: messageErrorMessage(err) });
  });
}

// ---------------------------------------------------------------- selectors

export const unreadOf = (s, conversationId) =>
  s.conversations.find((c) => c.id === conversationId)?.unreadCount || 0;

export const totalUnread = (s) => s.conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

const newId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
        const r = (Math.random() * 16) | 0;
        return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

// ---------------------------------------------------------------- actions

export const messageApi = {
  reload: loadConversations,

  // target: { participantId? (user id), providerId? (provider profile id),
  //           participantName, participantRole, context? }
  // Resolves to the conversation id (an existing thread is reused).
  async openConversation(target) {
    const me = state.userId || currentUserId();
    let userId = target?.participantId ? String(target.participantId) : null;
    if (!userId && target?.providerId) {
      const res = await axiosClient.get(`/identity/providers/${target.providerId}`);
      userId = res?.result?.userId ? String(res.result.userId) : null;
    }
    if (!me || !userId) throw new Error(NO_PARTICIPANT());
    const kind = target.context?.id && ['service', 'order', 'job'].includes(target.context.type)
      ? target.context.type.toUpperCase() : 'GENERAL';
    const body = kind === 'GENERAL' ? { participantId: userId, contextType: kind }
      : { participantId: userId, contextType: kind, contextId: target.context.id };
    const res = await axiosClient.post(`${BASE}/conversations`, body);
    const dto = res?.result;
    if (!dto?.id) throw new Error(NO_PARTICIPANT());
    rememberPeer(me, userId, target.participantName, target.participantRole);
    rememberContext(me, String(dto.id), target.context);
    if (me === state.userId) {
      upsertConversation(toConversation(dto, me, Object.fromEntries(peerHints), Object.fromEntries(contextHints)));
      subscribeTopic(String(dto.id));
    }
    return String(dto.id);
  },

  // Keeps one thread fresh while it is on screen. Returns the cleanup.
  watchConversation(conversationId) {
    activeId = conversationId;
    subscribeTopic(conversationId);
    refreshThread(conversationId).catch(() => {});
    clearInterval(threadTimer);
    threadTimer = setInterval(() => refreshThread(conversationId).catch(() => {}), THREAD_POLL_MS);
    return () => {
      if (activeId !== conversationId) return;
      activeId = null;
      clearInterval(threadTimer);
      threadTimer = null;
    };
  },

  async loadOlder(conversationId) {
    const page = loadedPages[conversationId] || 1;
    const result = await fetchPage(conversationId, page);
    if (!result) return;
    loadedPages[conversationId] = page + 1;
    patch({ hasOlder: { ...state.hasOlder, [conversationId]: page + 1 < (result.totalPages || 0) } });
  },

  async loadMoreConversations() {
    if (!state.hasMoreConversations) return;
    const me = state.userId;
    const page = nextConversationPage;
    const res = await axiosClient.get(`${BASE}/conversations`, { params: { page, size: LIST_SIZE } });
    if (me !== state.userId || page !== nextConversationPage) return;
    const dtos = res?.result?.data || [];
    const resolved = await resolvePeers(dtos, me);
    if (me !== state.userId || page !== nextConversationPage) return;
    resolved.forEach(([id, profile]) => peerHints.set(id, profile));
    const peers = Object.fromEntries(peerHints);
    const contexts = Object.fromEntries(contextHints);
    const known = new Set(state.conversations.map((c) => c.id));
    const older = dtos.map((dto) => toConversation(dto, me, peers, contexts)).filter((c) => !known.has(c.id));
    nextConversationPage++;
    patch({ conversations: [...state.conversations, ...older], hasMoreConversations: nextConversationPage < (res?.result?.totalPages || 1) });
    older.forEach((c) => subscribeTopic(c.id));
  },

  async uploadAttachment(conversationId, file) {
    if (!file || file.size <= 0 || file.size > MAX_FILE_BYTES || !ALLOWED_FILE_TYPES.has(file.type.toLowerCase())) {
      throw localError('CHAT_FILE_INVALID');
    }
    const body = new FormData();
    body.append('file', file);
    const res = await axiosClient.post(`${BASE}/conversations/${encodeURIComponent(conversationId)}/attachments`, body);
    const saved = res?.result;
    if (!saved?.id || !saved?.fileUrl || saved.status !== 'READY' || saved.size !== file.size) {
      throw localError('CHAT_UPLOAD_INCOMPLETE');
    }
    return { id: String(saved.id), fileUrl: saved.fileUrl, fileName: saved.fileName, mimeType: saved.mime, sizeBytes: saved.size };
  },

  async downloadAttachment(conversationId, attachment) {
    let path;
    try {
      const url = new URL(attachment.fileUrl, 'https://workgo.invalid');
      if (url.search || url.hash) throw localError('CHAT_DOWNLOAD_INVALID');
      path = url.pathname;
    } catch { throw localError('CHAT_DOWNLOAD_INVALID'); }
    const match = ATTACHMENT_PATH.exec(path);
    if (!match || match[1] !== attachment.id) throw localError('CHAT_DOWNLOAD_INVALID');
    const res = await axiosClient.get(`${BASE}/conversations/${encodeURIComponent(conversationId)}/attachments/${match[1]}/download-url`);
    const signed = res?.result?.url;
    if (typeof signed !== 'string' || !signed.startsWith('/') || signed.startsWith('//')) throw localError('CHAT_DOWNLOAD_INVALID');
    const url = new URL(signed, 'https://workgo.invalid');
    if (url.pathname !== `/communication/attachments/${match[1]}/content` || !url.searchParams.get('expires') || !url.searchParams.get('signature')) {
      throw localError('CHAT_DOWNLOAD_INVALID');
    }
    return axiosClient.get(signed, { responseType: 'blob' });
  },

  // Optimistic: the bubble shows at once and turns into the server copy (or a
  // failed bubble that can be resent with the same clientMessageId).
  /** @param {string} conversationId @param {string} text
   *  @param {{attachments?: Array<{id: string, fileUrl: string, fileName: string, mimeType: string, sizeBytes: number}>, clientMessageId?: string}} options */
  async sendMessage(conversationId, text, { attachments = [], clientMessageId = newId() } = {}) {
    const me = state.userId;
    const token = getAccessToken();
    const localId = `local-${clientMessageId}`;
    const draft = {
      id: localId,
      conversationId,
      senderId: ME,
      text,
      attachments,
      createdAt: new Date().toISOString(),
      read: true,
      seen: false,
      pending: true,
      clientMessageId,
    };
    patch({ messages: [...state.messages.filter((m) => m.id !== localId), draft] });
    try {
      const res = await axiosClient.post(`${BASE}/conversations/${conversationId}/messages`, {
        content: text,
        ...(attachments.length ? { attachments: attachments.map(({ fileUrl, fileName, mimeType, sizeBytes }) => ({ fileUrl, fileName, mimeType, sizeBytes })), messageType: 'FILE' } : {}),
        clientMessageId,
      });
      if (me !== state.userId || token !== getAccessToken()) return { ok: false, error: 'SESSION_CHANGED' };
      const saved = toMessage(res.result, me);
      emit({
        ...state,
        messages: mergeMessages(
          state.messages.filter((m) => m.id !== localId),
          [saved],
        ),
        conversations: state.conversations.map((c) =>
          c.id === conversationId && (!c.hasMessages || c.lastMessageAt < saved.createdAt)
            ? { ...c, lastMessageAt: saved.createdAt, hasMessages: true }
            : c,
        ),
      });
      return { ok: true };
    } catch (err) {
      if (me !== state.userId || token !== getAccessToken()) return { ok: false, error: messageErrorMessage(err) };
      const failed = { ...draft, pending: false, failed: true };
      patch({
        messages: state.messages.map((m) => (m.id === localId ? failed : m)),
      });
      return { ok: false, error: messageErrorMessage(err), message: failed };
    }
  },

  resendMessage(message) {
    return messageApi.sendMessage(message.conversationId, message.text, {
      attachments: message.attachments || [], clientMessageId: message.clientMessageId,
    });
  },

  // Sua noi dung tin nhan cua minh; server copy (kem editedAt) thay the ban hien tai.
  async editMessage(messageId, text) {
    const me = state.userId;
    const res = await axiosClient.put(`${BASE}/messages/${encodeURIComponent(messageId)}`, { content: text });
    if (me === state.userId && res?.result) {
      patch({ messages: mergeMessages(state.messages, [toMessage(res.result, me)]) });
    }
    return res?.result;
  },

  // Thu hoi tin nhan cua minh cho moi nguoi; bong bong tro thanh "da thu hoi" o ca hai phia.
  async recallMessage(messageId) {
    const me = state.userId;
    const res = await axiosClient.post(`${BASE}/messages/${encodeURIComponent(messageId)}/recall`, {});
    if (me === state.userId && res?.result) {
      patch({ messages: mergeMessages(state.messages, [toMessage(res.result, me)]) });
    }
    return res?.result;
  },

  // Xoa tin nhan phia minh; ben kia van thay binh thuong.
  async deleteMessageForMe(messageId) {
    const me = state.userId;
    const res = await axiosClient.delete(`${BASE}/messages/${encodeURIComponent(messageId)}`);
    if (me === state.userId) {
      patch({ messages: state.messages.filter((m) => m.id !== messageId) });
    }
    return res?.result;
  },

  // The backend marks one message at a time; mark every loaded unread one.
  async markRead(conversationId) {
    const unread = state.messages.filter(
      (m) => m.conversationId === conversationId && m.senderId !== ME && !m.read && !markingRead.has(m.id),
    );
    if (unread.length === 0) return;
    const ids = new Set(unread.map((m) => m.id));
    ids.forEach((id) => markingRead.add(id));
    const me = state.userId;
    const results = await Promise.allSettled([...ids].map((id) => axiosClient.post(`${BASE}/messages/${id}/read`)));
    if (me === state.userId) {
      const succeeded = new Set([...ids].filter((_, index) => results[index].status === 'fulfilled'));
      if (succeeded.size) patch({
        messages: state.messages.map((m) => (succeeded.has(m.id) ? { ...m, read: true } : m)),
        conversations: state.conversations.map((c) => c.id === conversationId
          ? { ...c, unreadCount: Math.max(0, c.unreadCount - succeeded.size) } : c),
      });
    }
    ids.forEach((id) => markingRead.delete(id));
  },
};
