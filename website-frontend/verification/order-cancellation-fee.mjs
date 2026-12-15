import test from 'node:test';
import assert from 'node:assert/strict';

const { getCancelPolicy } = await import('../src/marketplace/pages/OrderCancel/cancelPolicy.js');

test('in-progress cancellation estimates the server half-up fee and cap', () => {
  const order = { orderStatus: 'IN_PROGRESS', totalAmount: 101, subtotal: 80, platformFee: 21 };
  const feePolicy = { cancellationFeeRate: 0.5, cancellationFeeCap: 40 };
  assert.deepEqual(getCancelPolicy(order, 'CLIENT', feePolicy), {
    mode: 'request', paid: 101, deducted: 40, refund: 61,
  });
});

test('a missing fee policy does not show a fabricated refund estimate', () => {
  const order = { orderStatus: 'IN_PROGRESS', totalAmount: 100000, platformFee: 10000 };
  assert.equal(getCancelPolicy(order, 'CLIENT', null).refund, null);
});
