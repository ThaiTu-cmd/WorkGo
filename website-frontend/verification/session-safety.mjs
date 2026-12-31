import test from 'node:test';
import assert from 'node:assert/strict';
import { readCheckoutDraft } from '../src/features/checkout/checkoutDraft.js';

test('checkout draft belongs to the current account key', () => {
  const first = { service: { serviceId: 's1' }, pkg: { id: 'p1' } };
  const data = new Map([['workgo.checkout:user-a', JSON.stringify(first)]]);
  const storage = { getItem: (key) => data.get(key) ?? null };
  assert.deepEqual(readCheckoutDraft(storage, 'workgo.checkout:user-a'), first);
  assert.equal(readCheckoutDraft(storage, 'workgo.checkout:user-b'), null);
});

test('corrupt or incomplete drafts are ignored', () => {
  const storage = { getItem: () => '{invalid' };
  assert.equal(readCheckoutDraft(storage, 'workgo.checkout:user-a'), null);
  assert.equal(readCheckoutDraft({ getItem: () => JSON.stringify({ service: { serviceId: 's1' } }) }, 'key'), null);
});

test('stale pendingRotation marker never permanently bricks refresh and public catalog GETs fall back anonymously on 401', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const { default: axiosClient, setAccessToken, getSessionGeneration, isPublicGetPath } =
    await import('../src/marketplace/api/axiosClient.js');

  assert.equal(isPublicGetPath('/catalog/categories/roots'), true);
  assert.equal(isPublicGetPath('/catalog/services'), true);
  assert.equal(isPublicGetPath('/catalog/services/my-services'), false);
  assert.equal(isPublicGetPath('/catalog/services/saved'), false);
  assert.equal(isPublicGetPath('/catalog/services/123/saved'), false);

  setAccessToken('expired-jwt');
  const gen = getSessionGeneration();
  // Simulate leftover pendingRotation marker from an interrupted deploy/reload.
  store.set('workgo.pendingRotation', gen);

  const seen = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    seen.push([url, options.headers?.Authorization ?? null]);
    if (url === '/api/auth/refresh') {
      return new Response(JSON.stringify({ message: 'Sign in required' }), {
        status: 401, headers: { 'content-type': 'application/json' },
      });
    }
    if (options.headers?.Authorization) {
      return new Response(JSON.stringify({ code: 1005, message: 'Unauthenticated' }), {
        status: 401, headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ code: 1000, result: { data: [{ id: 's1' }] } }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const res = await axiosClient.get('/catalog/services');
    assert.deepEqual(res, { code: 1000, result: { data: [{ id: 's1' }] } });
    assert.equal(store.has('workgo.pendingRotation'), false);
    assert.equal(store.has('accessToken'), false);
    assert.deepEqual(seen, [
      ['/api/v1/catalog/services', 'Bearer expired-jwt'],
      ['/api/auth/refresh', null],
      ['/api/v1/catalog/services', null],
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
