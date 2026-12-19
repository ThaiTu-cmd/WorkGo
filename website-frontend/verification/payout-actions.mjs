import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => 'payout-test-token' };
const { paymentApi } = await import('../src/marketplace/api/paymentApi.js');
const { adminApi } = await import('../src/marketplace/api/adminApi.js');

test('cancellation addresses the payout receipt through the gateway', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push([url, options.method]);
    return new Response(JSON.stringify({ result: { payoutId: 'payout-id', status: 'CANCELLED' } }), { status: 200 });
  };
  try {
    const result = await paymentApi.cancelPayout('payout-id');
    assert.equal(result.result.status, 'CANCELLED');
    assert.deepEqual(calls, [['/api/v1/payment/wallet/payouts/payout-id/cancel', 'POST']]);
  } finally { globalThis.fetch = originalFetch; }
});

test('wallet opens a payout receipt by payout ID through the gateway', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push([url, options.method]);
    return new Response(JSON.stringify({ result: { payoutId: 'payout-id', status: 'PAID' } }), { status: 200 });
  };
  try {
    const result = await paymentApi.getPayout('payout-id');
    assert.equal(result.result.status, 'PAID');
    assert.deepEqual(calls, [['/api/v1/payment/wallet/payouts/payout-id', 'GET']]);
  } finally { globalThis.fetch = originalFetch; }
});

test('manual payout approval sends the bank reference, reason, and proposal ID', async () => {
  const originalFetch = globalThis.fetch;
  const receipt = { externalReference: 'BANK-001', reason: 'Matched the bank receipt', manualConfirmationId: 'proposal-id' };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/v1/payment/admin/payouts/payout-id/paid-manually');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), receipt);
    return new Response(JSON.stringify({ result: { status: 'PAID' } }), { status: 200 });
  };
  try {
    const response = await adminApi.markPayout('payout-id', 'paid-manually', receipt);
    assert.equal(response.result.status, 'PAID');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
