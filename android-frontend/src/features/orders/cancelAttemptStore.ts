import AsyncStorage from '@react-native-async-storage/async-storage';

import type { OrderRole } from '@/api/types';

export type PendingCancelAttempt = {
  orderId: string;
  role: OrderRole;
  reasonCode: string;
  note: string;
  sig: string;
  key: string;
  uncertain: boolean;
};

const STORAGE_PREFIX = 'workgo.pendingCancel.';
const memoryStore = new Map<string, PendingCancelAttempt>();

const storageKey = (orderId: string, role: OrderRole) => `${STORAGE_PREFIX}${orderId}:${role}`;

export function cancelAttemptSignature(orderId: string, reasonCode: string, note?: string): string {
  return JSON.stringify({ orderId, reasonCode, note: (note ?? '').trim() });
}

export function isUncertainCancelError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status !== 'number') return true;
  return status === 0 || status === 408 || status >= 500;
}

export function getPendingCancelAttempt(orderId: string, role: OrderRole): PendingCancelAttempt | null {
  return memoryStore.get(storageKey(orderId, role)) ?? null;
}

export async function loadPendingCancelAttempt(orderId: string, role: OrderRole): Promise<PendingCancelAttempt | null> {
  const storeKey = storageKey(orderId, role);
  const cached = memoryStore.get(storeKey);
  if (cached) return cached;
  try {
    const raw = await AsyncStorage.getItem(storeKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCancelAttempt;
    if (!parsed || typeof parsed.key !== 'string' || typeof parsed.sig !== 'string') return null;
    memoryStore.set(storeKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

async function persist(storeKey: string, value: PendingCancelAttempt | null): Promise<void> {
  if (value) memoryStore.set(storeKey, value);
  else memoryStore.delete(storeKey);
  try {
    if (value) await AsyncStorage.setItem(storeKey, JSON.stringify(value));
    else await AsyncStorage.removeItem(storeKey);
  } catch {
    // Keep memoryStore entry if device storage is temporarily unavailable.
  }
}

export async function prepareCancelAttempt(
  orderId: string,
  role: OrderRole,
  reasonCode: string,
  note: string | undefined,
  createKey: () => string,
): Promise<PendingCancelAttempt> {
  const trimmedNote = (note ?? '').trim();
  const sig = cancelAttemptSignature(orderId, reasonCode, trimmedNote);
  const storeKey = storageKey(orderId, role);
  const existing = await loadPendingCancelAttempt(orderId, role);
  if (existing && existing.sig === sig) {
    return existing;
  }
  const next: PendingCancelAttempt = {
    orderId,
    role,
    reasonCode,
    note: trimmedNote,
    sig,
    key: createKey(),
    uncertain: false,
  };
  await persist(storeKey, next);
  return next;
}

export async function markCancelAttemptUncertain(orderId: string, role: OrderRole, attemptKey: string): Promise<void> {
  const storeKey = storageKey(orderId, role);
  const existing = await loadPendingCancelAttempt(orderId, role);
  if (!existing || existing.key !== attemptKey) return;
  await persist(storeKey, { ...existing, uncertain: true });
}

export async function clearCancelAttempt(orderId: string, role: OrderRole, attemptKey?: string): Promise<void> {
  const storeKey = storageKey(orderId, role);
  if (attemptKey) {
    const existing = await loadPendingCancelAttempt(orderId, role);
    if (!existing || existing.key !== attemptKey) return;
  }
  await persist(storeKey, null);
}

export async function reconcileCancelAttempt<T>(
  orderId: string,
  role: OrderRole,
  sig: string,
  fetchCurrentCancellation: () => Promise<T | null>,
): Promise<
  | { status: 'none' }
  | { status: 'retry-same'; attempt: PendingCancelAttempt }
  | { status: 'reconciled-empty' }
  | { status: 'reconciled-exists'; cancellation: T }
> {
  const existing = await loadPendingCancelAttempt(orderId, role);
  if (!existing) return { status: 'none' };
  if (existing.sig === sig) return { status: 'retry-same', attempt: existing };
  if (!existing.uncertain) return { status: 'none' };

  try {
    const current = await fetchCurrentCancellation();
    await clearCancelAttempt(orderId, role, existing.key);
    return current ? { status: 'reconciled-exists', cancellation: current } : { status: 'reconciled-empty' };
  } catch (error) {
    const apiErr = error as { status?: unknown; code?: unknown } | null;
    if (apiErr?.status === 404 || Number(apiErr?.code) === 3016) {
      await clearCancelAttempt(orderId, role, existing.key);
      return { status: 'reconciled-empty' };
    }
    throw error;
  }
}
