import test from 'node:test';
import assert from 'node:assert/strict';
import { remainingTimerSeconds, canExtendTimer, canSubmitProgress, canSubmitExplanation } from '../src/marketplace/pages/OrderDashboard/components/orderTimerState.js';

test('countdown pauses at the server snapshot and extension is client only before expiry', () => {
  const now = Date.parse('2026-12-13T00:00:00Z');
  const order = { orderStatus: 'DELIVERED', executionType: 'DIGITAL' };
  const timer = { paused: false, resumeAt: '2026-12-13T01:00:00Z', remainingSeconds: 3600, extensionUsed: false };
  assert.equal(remainingTimerSeconds(timer, now), 3600);
  assert.equal(canExtendTimer(order, 'CLIENT', timer, now), true);
  assert.equal(canExtendTimer(order, 'PROVIDER', timer, now), false);
  assert.equal(canExtendTimer(order, 'CLIENT', { ...timer, extensionUsed: true }, now), false);
  assert.equal(canExtendTimer(order, 'CLIENT', timer, now + 3600_000), false);
  assert.equal(remainingTimerSeconds({ ...timer, paused: true, resumeAt: null, remainingSeconds: 900 }, now + 3600_000), 900);
});

test('late responses follow server windows and role', () => {
  const now = Date.parse('2026-12-13T00:00:00Z');
  const order = { orderStatus: 'IN_PROGRESS', executionType: 'DIGITAL' };
  const late = { late: true, progressResponseDueAt: '2026-12-13T01:00:00Z', officialProgressResponded: false,
    verificationOpened: true, explanationSubmitted: false, explanationDueAt: '2026-12-14T00:00:00Z' };
  assert.equal(canSubmitProgress(order, 'PROVIDER', late, now), true);
  assert.equal(canSubmitProgress(order, 'PROVIDER', late, now + 7200_000), false);
  assert.equal(canSubmitProgress(order, 'CLIENT', late, now), false);
  assert.equal(canSubmitExplanation(order, 'PROVIDER', late, now), true);
  assert.equal(canSubmitExplanation(order, 'PROVIDER', { ...late, explanationSubmitted: true }, now), false);
});

globalThis.localStorage = { getItem: () => 'test-token' };
const { orderApi } = await import('../src/marketplace/api/orderApi.js');
test('timer extension sends reason and expected version through Gateway', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push([url, options.method, options.body ? JSON.parse(options.body) : null]);
    return new Response(JSON.stringify({ code: 1000, result: { orderId: 'order-1', timerVersion: 4, extensionUsed: true,
      extensionReason: 'Cần kiểm tra thêm', remainingSeconds: 345600 } }), { status: 200 });
  };
  try {
    const result = await orderApi.extendTimer('order-1', 3, 'Cần kiểm tra thêm');
    assert.equal(result.result.extensionUsed, true);
    assert.deepEqual(calls, [['/api/v1/order/orders/order-1/timer/extension', 'POST',
      { expectedVersion: 3, reason: 'Cần kiểm tra thêm' }]]);
  } finally { globalThis.fetch = originalFetch; }
});
