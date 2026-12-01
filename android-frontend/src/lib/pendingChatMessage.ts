import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { MessageSendReq } from '@/api/types';

const KEY = 'workgo.pendingChatMessages';
type Body = Omit<MessageSendReq, 'clientMessageId'>;
type Pending = { userId: string; conversationId: string; body: Body; clientMessageId: string };

let storageWork: Promise<unknown> = Promise.resolve();

function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = storageWork.then(work, work);
  storageWork = next.catch(() => undefined);
  return next;
}

async function read(): Promise<Pending[]> {
  try {
    const raw = Platform.OS === 'web'
      ? globalThis.sessionStorage?.getItem(KEY)
      : await SecureStore.getItemAsync(KEY);
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

async function write(rows: Pending[]): Promise<void> {
  const value = JSON.stringify(rows);
  if (Platform.OS === 'web') {
    if (!globalThis.sessionStorage) throw new Error('Session storage unavailable');
    globalThis.sessionStorage.setItem(KEY, value);
  } else await SecureStore.setItemAsync(KEY, value);
}

export function reservePendingChatMessage(
  userId: string, conversationId: string, body: Body, createId: () => string, replaceExisting = false,
): Promise<{ request: MessageSendReq; reused: boolean }> {
  return serial(async () => {
    const rows = await read();
    const match = rows.find(row => row.userId === userId && row.conversationId === conversationId
      && JSON.stringify(row.body) === JSON.stringify(body));
    if (match && !replaceExisting) return { request: { ...body, clientMessageId: match.clientMessageId }, reused: true };
    const clientMessageId = createId();
    await write([...rows.filter(row => row !== match), { userId, conversationId, body, clientMessageId }]);
    return { request: { ...body, clientMessageId }, reused: false };
  });
}

export function forgetPendingChatMessage(userId: string, conversationId: string, clientMessageId: string): Promise<void> {
  return serial(async () => {
    const rows = await read();
    await write(rows.filter(row => !(row.userId === userId && row.conversationId === conversationId
      && row.clientMessageId === clientMessageId)));
  });
}

export function clearPendingChatMessages(): Promise<void> {
  return serial(async () => {
    if (Platform.OS === 'web') globalThis.sessionStorage?.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY);
  });
}
