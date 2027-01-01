// Persists in-flight / uncertain cancellation Idempotency-Keys outside modal state
// so closing/reopening the dialog (or reloading the tab) after a lost ACK replays the
// exact same key instead of silently minting a new key that could confirm a newer request.

const STORAGE_PREFIX = 'workgo.pendingCancel.';
const memoryStore = new Map();

const storageKey = (orderId, role) => `${STORAGE_PREFIX}${orderId}:${role}`;

export const cancelAttemptSignature = (orderId, reasonCode, note) =>
  JSON.stringify({ orderId, reasonCode, note: (note ?? '').trim() });

export const isUncertainCancelError = (error) => {
  const status = error?.status;
  if (typeof status !== 'number') return true;
  return status === 0 || status === 408 || status >= 500;
};

function readFromStorage(key) {
  if (memoryStore.has(key)) return memoryStore.get(key);
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.key !== 'string' || typeof parsed.sig !== 'string') return null;
    memoryStore.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeToStorage(key, value) {
  if (value) {
    memoryStore.set(key, value);
  } else {
    memoryStore.delete(key);
  }
  try {
    if (value) globalThis.localStorage?.setItem(key, JSON.stringify(value));
    else globalThis.localStorage?.removeItem(key);
  } catch {
    // storage blocked — memoryStore still survives modal close/reopen
  }
}

export function getPendingCancelAttempt(orderId, role) {
  if (!orderId || !role) return null;
  return readFromStorage(storageKey(orderId, role));
}

export function prepareCancelAttempt(orderId, role, reasonCode, note, createKey) {
  const trimmedNote = (note ?? '').trim();
  const sig = cancelAttemptSignature(orderId, reasonCode, trimmedNote);
  const storeKey = storageKey(orderId, role);
  const existing = readFromStorage(storeKey);
  if (existing && existing.sig === sig) {
    return existing;
  }
  const next = {
    orderId,
    role,
    reasonCode,
    note: trimmedNote,
    sig,
    key: createKey(),
    uncertain: false,
  };
  writeToStorage(storeKey, next);
  return next;
}

export function markCancelAttemptUncertain(orderId, role, attemptKey) {
  const storeKey = storageKey(orderId, role);
  const existing = readFromStorage(storeKey);
  if (!existing || existing.key !== attemptKey) return;
  writeToStorage(storeKey, { ...existing, uncertain: true });
}

export function clearCancelAttempt(orderId, role, attemptKey) {
  const storeKey = storageKey(orderId, role);
  if (attemptKey) {
    const existing = readFromStorage(storeKey);
    if (!existing || existing.key !== attemptKey) return;
  }
  writeToStorage(storeKey, null);
}

/**
 * Reconciles an unresolved attempt with the server before allowing a different payload
 * to mint a new Idempotency-Key.
 * Returns:
 *   - 'none': no unresolved attempt, safe to proceed
 *   - 'retry-same': caller payload matches the stored attempt; reuse its key
 *   - 'reconciled-empty': server confirmed no cancellation exists; old key cleared
 *   - 'reconciled-exists': server returned an existing cancellation; caller must refresh and stop
 */
export async function reconcileCancelAttempt(orderId, role, sig, fetchCurrentCancellation) {
  const existing = getPendingCancelAttempt(orderId, role);
  if (!existing) return { status: 'none' };
  if (existing.sig === sig) return { status: 'retry-same', attempt: existing };
  if (!existing.uncertain) return { status: 'none' };

  try {
    const current = await fetchCurrentCancellation();
    clearCancelAttempt(orderId, role, existing.key);
    return current ? { status: 'reconciled-exists', cancellation: current } : { status: 'reconciled-empty' };
  } catch (error) {
    if (error?.status === 404 || Number(error?.code) === 3016) {
      clearCancelAttempt(orderId, role, existing.key);
      return { status: 'reconciled-empty' };
    }
    throw error;
  }
}

export function resetCancelAttemptMemoryForTests() {
  memoryStore.clear();
}
