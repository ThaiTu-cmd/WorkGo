// Kieu du lieu cua kho tin nhan (src/marketplace/api/messageApi.js), chi phan Tin nhan dung.

export type ParticipantRole = "CLIENT" | "PROVIDER";

export type ConversationContext = { type: "service" | "order" | "job"; id: string | null; title: string };

export type Attachment = { id: string; fileUrl: string; fileName: string; mimeType: string; sizeBytes: number };

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  attachments?: Attachment[];
  createdAt: string;
  read: boolean;
  seen?: boolean;
  editedAt?: string | null;
  recalledAt?: string | null;
  pending?: boolean;
  failed?: boolean;
  clientMessageId?: string;
};

export type Conversation = {
  id: string;
  participantId: string;
  participantName: string | null;
  participantRole: ParticipantRole | null;
  context?: ConversationContext;
  lastMessageAt: string;
  hasMessages: boolean;
  unreadCount: number;
  status: "ACTIVE" | "READ_ONLY" | "ARCHIVED" | "CLOSED" | string;
};

export type MessageStore = {
  userId: string | null;
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  conversations: Conversation[];
  messages: ChatMessage[];
  hasOlder: Record<string, boolean>;
  hasMoreConversations: boolean;
};

/** Nguoi can mo cuoc tro chuyen khi bam "Lien he" o trang dich vu / ho so (gui qua sessionStorage). */
export type ChatTarget = {
  participantId?: string;
  providerId?: string;
  participantName: string;
  participantRole: ParticipantRole;
  context?: ConversationContext;
};

export type ConversationRow = Conversation & { name: string; last: ChatMessage | null };

const AVATAR_COLORS = ["#136b42", "#0f766e", "#15803d", "#b45309", "#4b525a", "#be123c"];
export const avatarColor = (seed: string) => {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};
// Ten Viet: ten goi o cuoi ("Nguyen Minh Anh" -> "A").
export const initialOf = (name: string) => (name.trim().split(/\s+/).at(-1)?.[0] ?? "?").toUpperCase();

// Store dat tieu de du phong dang "SERVICE #2f4df8cf" khi khong biet ten: doi thanh chu de doc.
export const contextTitle = (ctx: ConversationContext | undefined, fallback: (type: ConversationContext["type"]) => string) =>
  !ctx ? "" : /^(SERVICE|ORDER|JOB) #/i.test(ctx.title) ? fallback(ctx.type) : ctx.title;
