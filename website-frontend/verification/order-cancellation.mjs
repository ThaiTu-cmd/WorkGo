import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { notificationText } = await import('../src/marketplace/api/notificationApi.js');
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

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

test('a declined request offers a dispute and delivered orders cannot be cancelled', () => {
  assert.match(read('features/orders/Cancellation.tsx'), /canDispute && \([\s\S]*openDispute/);
  assert.match(read('features/orders/api.ts'), /if \(s === "CONFIRMED" \|\| s === "IN_PROGRESS"\) return "request";\n  return null;/);
});
