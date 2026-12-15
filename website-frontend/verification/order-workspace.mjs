import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => 'order-test-token' };
const { orderApi } = await import('../src/marketplace/api/orderApi.js');
const { paymentApi } = await import('../src/marketplace/api/paymentApi.js');

test('workspace accepts only the requested order, even after a successful HTTP response', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ result: { order: { orderId: 'another-order' } } }), { status: 200 });
  try {
    await assert.rejects(orderApi.getWorkspaceOrder('my-order'), /Không tìm thấy đơn hàng/);
  } finally { globalThis.fetch = original; }
});

test('cash return uses the raw receipt contract and sends the exact due amount', async () => {
  const original = globalThis.fetch;
  const calls = [];
  const receipt = { decisionId: 'decision-1', orderId: 'order-1', cashReturnDue: 45000, feeAmount: 5000, status: 'AWAITING_CASH_RETURN' };
  globalThis.fetch = async (url, options) => {
    calls.push([url, options.method, options.body ? JSON.parse(options.body) : null]);
    return new Response(JSON.stringify(options.method === 'POST' ? { ...receipt, status: 'COMPLETED' } : receipt), { status: 200 });
  };
  try {
    const loaded = await paymentApi.getCashReturn('order-1');
    assert.equal(loaded.cashReturnDue, 45000);
    const confirmed = await paymentApi.confirmCashReturn(loaded.decisionId, loaded.cashReturnDue);
    assert.equal(confirmed.status, 'COMPLETED');
    assert.deepEqual(calls, [
      ['/api/v1/payment/wallet/cash-returns/order-1', 'GET', null],
      ['/api/v1/payment/wallet/cash-returns/decision-1/confirm', 'POST', { amount: 45000 }],
    ]);
  } finally { globalThis.fetch = original; }
});
