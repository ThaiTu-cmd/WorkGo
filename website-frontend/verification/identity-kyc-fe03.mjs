import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: (key) => key === 'accessToken' ? 'test-token' : null };
const { verificationApi } = await import('../src/marketplace/api/verificationApi.js');

test('KYC document download uses the signed service path and returns the file bytes', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const documentId = '00000000-0000-4000-8000-000000000002';
  const signedPath = `/provider-verifications/documents/${documentId}/content?expires=9999999999&signature=${'a'.repeat(64)}`;
  const seen = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    seen.push([url, options.headers.Authorization]);
    if (seen.length === 1) return new Response(JSON.stringify({ code: 1000, result: { url: signedPath } }),
      { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  };
  try {
    const blob = await verificationApi.downloadDocument(id, documentId);
    assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [1, 2, 3]);
    assert.deepEqual(seen, [
      [`/api/v1/identity/provider-verifications/${id}/documents/${documentId}/download-url`, 'Bearer test-token'],
      [`/api/v1/identity${signedPath}`, 'Bearer test-token'],
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
