import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const { notificationText } = await import('../src/marketplace/api/notificationApi.js');
const {
  cancelAttemptSignature,
  clearCancelAttempt,
  getPendingCancelAttempt,
  isUncertainCancelError,
  markCancelAttemptUncertain,
  prepareCancelAttempt,
  reconcileCancelAttempt,
  resetCancelAttemptMemoryForTests,
} = await import('../src/features/orders/cancelAttemptStore.js');
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// Compile the pure cancelMode helper directly from api.ts so tests verify behavior, not formatting.
async function loadCancelHelpers() {
  const source = read('features/orders/api.ts');
  const start = source.indexOf('export const LATE_CANCEL_HOURS =');
  const end = source.indexOf('// ---------- Danh gia');
  assert.ok(start >= 0 && end > start, 'Expected cancellation helpers block in api.ts');
  const snippet = source.slice(start, end)
    .replace(/type\s+\w+\s*=\s*[^;]+;/g, '');
  const { outputText } = ts.transpileModule(snippet, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}

test('every outcome of a cancellation request has copy in both languages', () => {
  for (const locale of ['vi', 'en']) {
    const { cancel } = JSON.parse(read(`dictionaries/${locale}.json`)).orders;
    for (const key of ['PENDING', 'ACCEPTED', 'REJECTED', 'AWAITING_ADMIN_DECISION', 'DECISION_LINKED', 'TIMEOUT', 'LATE', 'DELIVERED']) {
      assert.ok(cancel.explain[key], `${locale}.${key}`);
    }
    for (const key of ['requestNote', 'helpLate', 'helpRequestCash', 'answerBy', 'confirmCancel', 'openDispute']) assert.ok(cancel[key], `${locale}.${key}`);
  }
});

test('cancellation notifications are localized', () => {
  const t = (key) => `t:${key}`;
  assert.deepEqual(notificationText({ type: 'ORDER_CANCEL_REMINDER', title: 'x', content: 'y' }, t),
    { title: 't:orderCancelReminderTitle', content: 't:orderCancelReminderContent' });
  assert.deepEqual(notificationText({ type: 'OTHER', title: 'x', content: 'y' }, t), { title: 'x', content: 'y' });
});

test('a declined request offers a dispute and delivered or revised orders cannot be cancelled', async () => {
  const { cancelMode, canRequestAgain } = await loadCancelHelpers();
  assert.equal(cancelMode({ orderStatus: 'PENDING_PROVIDER' }, 'CLIENT'), 'immediate');
  assert.equal(cancelMode({ orderStatus: 'PENDING_PAYMENT' }, 'CLIENT'), 'immediate');
  assert.equal(cancelMode({ orderStatus: 'PENDING_PAYMENT' }, 'PROVIDER'), null);
  assert.equal(cancelMode({ orderStatus: 'CONFIRMED' }, 'CLIENT'), 'request');
  assert.equal(cancelMode({ orderStatus: 'IN_PROGRESS' }, 'CLIENT', 23), 'request');
  assert.equal(cancelMode({ orderStatus: 'IN_PROGRESS' }, 'CLIENT', 24), 'late');
  assert.equal(cancelMode({ orderStatus: 'IN_PROGRESS' }, 'PROVIDER', 48), 'request');
  assert.equal(cancelMode({ orderStatus: 'DELIVERED' }, 'CLIENT'), null);
  assert.equal(cancelMode({ orderStatus: 'DELIVERED' }, 'PROVIDER'), null);
  assert.equal(cancelMode({ orderStatus: 'IN_PROGRESS', deliveredAt: '2027-01-01T00:00:00Z' }, 'CLIENT', 48), null);
  assert.equal(cancelMode({ orderStatus: 'IN_PROGRESS', deliveredAt: '2027-01-01T00:00:00Z' }, 'PROVIDER', 0), null);
  assert.equal(canRequestAgain({ status: 'REJECTED', respondedBy: null, requestedByRole: 'CLIENT' }, 'CLIENT'), true);
  assert.equal(canRequestAgain({ status: 'REJECTED', respondedBy: 'p1', requestedByRole: 'CLIENT' }, 'CLIENT'), false);
  assert.equal(canRequestAgain({ status: 'REJECTED', respondedBy: 'p1', requestedByRole: 'CLIENT' }, 'PROVIDER'), true);

  const cancellationSource = read('features/orders/Cancellation.tsx');
  assert.match(cancellationSource, /canDispute && \([\s\S]*openDispute/);
  assert.match(cancellationSource, /res\?\.status === "AUTO_APPROVED" \|\| res\?\.status === "ACCEPTED"/);
  assert.match(cancellationSource, /expectedAttemptId/);
  assert.match(cancellationSource, /prepareCancelAttempt/);
  assert.match(cancellationSource, /reconcileCancelAttempt/);
  assert.match(cancellationSource, /markCancelAttemptUncertain/);
  assert.match(cancellationSource, /clearCancelAttempt/);
});

test('pending cancellation Idempotency-Key survives modal close/reopen and page reload after lost ACK', async () => {
  const storageMap = new Map();
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => storageMap.has(k) ? storageMap.get(k) : null,
    setItem: (k, v) => { storageMap.set(k, String(v)); },
    removeItem: (k) => { storageMap.delete(k); },
  };
  let seq = 0;
  const nextKey = () => `cancel-key-${++seq}`;
  try {
    resetCancelAttemptMemoryForTests();
    const orderId = 'order-lost-ack';

    // 1. Submit attempt A -> uncertain network/timeout/5xx error.
    const a1 = prepareCancelAttempt(orderId, 'CLIENT', 'LATE', 'Waiting for provider reply', nextKey);
    assert.equal(a1.key, 'cancel-key-1');
    assert.equal(isUncertainCancelError({ status: 0 }), true);
    assert.equal(isUncertainCancelError({ status: 408 }), true);
    assert.equal(isUncertainCancelError({ status: 503 }), true);
    assert.equal(isUncertainCancelError({ status: 400 }), false);
    assert.equal(isUncertainCancelError({ status: 409 }), false);
    markCancelAttemptUncertain(orderId, 'CLIENT', a1.key);

    // 2. Simulate closing & reopening modal, then full tab reload (wipe in-memory map).
    resetCancelAttemptMemoryForTests();
    const restored = getPendingCancelAttempt(orderId, 'CLIENT');
    assert.equal(restored?.key, 'cancel-key-1');
    assert.equal(restored?.uncertain, true);
    assert.equal(restored?.reasonCode, 'LATE');

    // Retrying the same payload after reopen reuses the exact same key.
    const sameSig = cancelAttemptSignature(orderId, 'LATE', 'Waiting for provider reply');
    const retryPlan = await reconcileCancelAttempt(orderId, 'CLIENT', sameSig, async () => {
      throw new Error('must not call getCancellation when retrying identical payload');
    });
    assert.equal(retryPlan.status, 'retry-same');
    assert.equal(retryPlan.attempt.key, 'cancel-key-1');

    // 3. Changing payload while uncertain reconciles first and blocks minting a new key while offline.
    const changedSig = cancelAttemptSignature(orderId, 'CHANGED_MIND', 'Different note after reopen');
    await assert.rejects(
      reconcileCancelAttempt(orderId, 'CLIENT', changedSig, async () => {
        throw Object.assign(new Error('offline'), { status: 0 });
      }),
    );
    assert.equal(getPendingCancelAttempt(orderId, 'CLIENT')?.key, 'cancel-key-1');

    // 4. When backend returns Provider's new request B on reconciliation, clear old key and stop.
    const foundB = await reconcileCancelAttempt(orderId, 'CLIENT', changedSig, async () => ({
      status: 'PENDING',
      requestedByRole: 'PROVIDER',
      attemptId: 'attempt-b',
    }));
    assert.equal(foundB.status, 'reconciled-exists');
    assert.equal(foundB.cancellation.attemptId, 'attempt-b');
    assert.equal(getPendingCancelAttempt(orderId, 'CLIENT'), null);

    // 5. When reconciliation gets 3016/404, old key clears so a fresh attempt can proceed.
    const a2 = prepareCancelAttempt(orderId, 'CLIENT', 'LATE', 'Retry after empty check', nextKey);
    markCancelAttemptUncertain(orderId, 'CLIENT', a2.key);
    const emptyCheck = await reconcileCancelAttempt(orderId, 'CLIENT', changedSig, async () => {
      throw Object.assign(new Error('not found'), { status: 404, code: 3016 });
    });
    assert.equal(emptyCheck.status, 'reconciled-empty');
    assert.equal(getPendingCancelAttempt(orderId, 'CLIENT'), null);

    // 6. Definitive completion clears only the matching attempt key.
    const a3 = prepareCancelAttempt(orderId, 'CLIENT', 'OTHER', 'Definitive outcome test', nextKey);
    clearCancelAttempt(orderId, 'CLIENT', 'wrong-key');
    assert.equal(getPendingCancelAttempt(orderId, 'CLIENT')?.key, a3.key);
    clearCancelAttempt(orderId, 'CLIENT', a3.key);
    assert.equal(getPendingCancelAttempt(orderId, 'CLIENT'), null);
  } finally {
    resetCancelAttemptMemoryForTests();
    globalThis.localStorage = prevStorage;
  }
});

test('delayed cancellation notifications do not hardcode misleading remaining hours on Web or Android', () => {
  for (const locale of ['vi', 'en']) {
    const notifications = JSON.parse(read(`dictionaries/${locale}.json`)).notifications;
    assert.doesNotMatch(notifications.orderCancelReminderContent, /24\s*(hours|giờ)/i);
    assert.doesNotMatch(notifications.orderCancelRequestedContent, /48\s*(hours|giờ)/i);
  }
  for (const file of ['../../android-frontend/src/i18n/en.ts', '../../android-frontend/src/i18n/vi.ts']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const requested = src.match(/'notifications\.orderCancelRequestedContent': '((?:\\'|[^'])+)'/);
    const reminder = src.match(/'notifications\.orderCancelReminderContent': '((?:\\'|[^'])+)'/);
    assert.ok(requested && reminder, file);
    assert.doesNotMatch(requested[1], /48\s*(hours|giờ)/i);
    assert.doesNotMatch(reminder[1], /24\s*(hours|giờ)/i);
  }
});
