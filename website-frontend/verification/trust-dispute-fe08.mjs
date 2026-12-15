import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => 'trust-test-token' };
const { trustApi } = await import('../src/marketplace/api/trustApi.js');

test('supplementary evidence requires a READY server receipt before reload', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push([url, options.method]);
    return new Response(JSON.stringify({ code: 1000, result: { id: 'e1', status: 'READY' } }), { status: 200 });
  };
  try {
    const response = await trustApi.supplementEvidence('d1', new File(['proof'], 'proof.pdf', { type: 'application/pdf' }));
    assert.equal(response.result.id, 'e1');
    assert.deepEqual(calls, [['/api/v1/trust/disputes/d1/evidence', 'POST']]);
  } finally { globalThis.fetch = originalFetch; }
});

test('evidence download rejects a signed link for another file', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ code: 1000, result: {
      url: '/trust/evidence/another/content?expires=9999999999&signature=abc',
    } }), { status: 200 });
  };
  try {
    await assert.rejects(trustApi.downloadEvidence('e1'), /Invalid evidence link/);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = originalFetch; }
});
