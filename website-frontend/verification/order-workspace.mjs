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

test('file uploads and binary downloads use a 300s transfer timeout while JSON calls keep 15s', async () => {
  const originalFetch = globalThis.fetch;
  const originalTimeout = AbortSignal.timeout;
  const timeouts = [];
  AbortSignal.timeout = (ms) => {
    timeouts.push(ms);
    return originalTimeout.call(AbortSignal, ms);
  };
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/files')) {
      return new Response(JSON.stringify({ code: 1000, result: { storedFileId: '11111111-1111-4111-8111-111111111111' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (String(url).endsWith('/download-url')) {
      return new Response(JSON.stringify({
        code: 1000,
        result: { url: `/orders/files/11111111-1111-4111-8111-111111111111/content?expires=9999999999&signature=${'a'.repeat(64)}` },
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200, headers: { 'content-type': 'application/pdf' } });
  };
  try {
    const file = new File([new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52])], '22_BC_HTTM.pdf', { type: 'application/pdf' });
    await orderApi.uploadFile('order-1', 'DELIVERY', file);
    await orderApi.downloadFile('order-1', '11111111-1111-4111-8111-111111111111');
    assert.deepEqual(timeouts, [300000, 15000, 300000]);
  } finally {
    globalThis.fetch = originalFetch;
    AbortSignal.timeout = originalTimeout;
  }
});

test('request timeouts report a timeout error instead of backend unreachable', async () => {
  const { default: axiosClient } = await import('../src/marketplace/api/axiosClient.js');
  const originalFetch = globalThis.fetch;
  let keepAlive;
  globalThis.fetch = async (_url, options = {}) =>
    new Promise((_resolve, reject) => {
      if (options.signal?.aborted) {
        reject(options.signal.reason);
        return;
      }
      // Keep Node 22's event loop alive until the unref'd AbortSignal.timeout timer fires.
      keepAlive = setTimeout(() => reject(new Error('timeout did not fire')), 2000);
      options.signal?.addEventListener('abort', () => {
        clearTimeout(keepAlive);
        reject(options.signal.reason);
      }, { once: true });
    });
  try {
    await assert.rejects(
      axiosClient.post('/order/orders/order-1/files', new FormData(), { timeoutMs: 20 }),
      (err) => {
        assert.equal(err.status, 408);
        assert.doesNotMatch(err.message, /Không kết nối được máy chủ/);
        assert.match(err.message, /quá thời gian|timed out/i);
        return true;
      },
    );
  } finally {
    clearTimeout(keepAlive);
    globalThis.fetch = originalFetch;
  }
});

test('timeout while reading a JSON response body throws 408 instead of returning null', async () => {
  const { default: axiosClient } = await import('../src/marketplace/api/axiosClient.js');
  const originalFetch = globalThis.fetch;
  let keepAlive;
  globalThis.fetch = async (_url, options = {}) => {
    const stream = new ReadableStream({
      start(controller) {
        if (options.signal?.aborted) {
          controller.error(options.signal.reason);
          return;
        }
        keepAlive = setTimeout(() => controller.error(new Error('timeout did not fire')), 2000);
        options.signal?.addEventListener('abort', () => {
          clearTimeout(keepAlive);
          controller.error(options.signal.reason);
        }, { once: true });
      },
    });
    return new Response(stream, { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    await assert.rejects(
      axiosClient.get('/order/orders/order-1', { timeoutMs: 20 }),
      (err) => {
        assert.equal(err.status, 408);
        assert.doesNotMatch(err.message, /Không kết nối được máy chủ/);
        assert.match(err.message, /quá thời gian|timed out/i);
        return true;
      },
    );
  } finally {
    clearTimeout(keepAlive);
    globalThis.fetch = originalFetch;
  }
});

test('cancelOrder forwards Idempotency-Key header when provided', async () => {
  const originalFetch = globalThis.fetch;
  let seenHeader;
  let seenBody;
  globalThis.fetch = async (_url, options = {}) => {
    seenHeader = options.headers?.['Idempotency-Key'];
    seenBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ code: 1000, result: { status: 'PENDING' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    await orderApi.cancelOrder('order-1', { reasonCode: 'LATE', note: 'Still waiting on provider' }, 'cancel-key-123');
    assert.equal(seenHeader, 'cancel-key-123');
    assert.deepEqual(seenBody, { reasonCode: 'LATE', note: 'Still waiting on provider' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
