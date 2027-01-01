import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const { notificationText } = await import('../src/marketplace/api/notificationApi.js');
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
});
