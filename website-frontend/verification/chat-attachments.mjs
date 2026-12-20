import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: (key) => key === 'accessToken' ? 'chat-test-token' : null };
const { messageApi, toMessage, resolvePeers } = await import('../src/marketplace/api/messageApi.js');

test('conversation peer names come from public identity profiles after reload', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    return new Response(JSON.stringify({ result: { userId: 'peer-1', firstName: 'Lan', lastName: 'Nguyễn', userName: 'lan' } }), { status: 200 });
  };
  try {
    const rows = await resolvePeers([
      { participants: [{ userId: 'me' }, { userId: 'peer-1' }] },
      { participants: [{ userId: 'peer-1' }, { userId: 'me' }] },
    ], 'me', new Map());
    assert.deepEqual(rows, [['peer-1', { name: 'Lan Nguyễn', role: null }]]);
    assert.deepEqual(calls, ['/api/v1/identity/users/peer-1/public-profile']);
  } finally { globalThis.fetch = originalFetch; }
});

test('REST and STOMP message mapping keeps attachment metadata', () => {
  const row = toMessage({ id: 'm1', conversationId: 'c1', senderId: 'u2', content: '', sentAt: '2026-12-13T00:00:00Z',
    attachments: [{ id: 'a1', fileUrl: '/api/v1/communication/attachments/a1/content', fileName: 'proof.pdf',
      mimeType: 'application/pdf', sizeBytes: 123 }] }, 'u1');
  assert.deepEqual(row.attachments, [{ id: 'a1', fileUrl: '/api/v1/communication/attachments/a1/content',
    fileName: 'proof.pdf', mimeType: 'application/pdf', sizeBytes: 123 }]);
});

test('upload accepts only ready receipts for the selected file', async () => {
  const file = new File(['proof'], 'proof.pdf', { type: 'application/pdf' });
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts });
    return new Response(JSON.stringify({ code: 1000, result: { id: 'a1', fileUrl: '/api/v1/communication/attachments/a1/content',
      fileName: file.name, mime: file.type, size: file.size, status: 'READY' } }), { status: 200 });
  };
  try {
    const receipt = await messageApi.uploadAttachment('c1', file);
    assert.equal(receipt.sizeBytes, file.size);
    assert.equal(receipt.mimeType, file.type);
    assert.equal(calls[0].url, '/api/v1/communication/conversations/c1/attachments');
    assert.ok(calls[0].opts.body instanceof FormData);
    await assert.rejects(messageApi.uploadAttachment('c1', new File(['x'], 'bad.txt', { type: 'text/plain' })),
      { code: 'CHAT_FILE_INVALID' });
    assert.equal(calls.length, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test('download resolves gateway-relative and absolute attachment references through the gateway', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const conversationId = '22222222-2222-4222-8222-222222222222';
  const signed = `/communication/attachments/${id}/content?expires=9999999999&signature=${'a'.repeat(64)}`;
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(url);
    return calls.length === 1
      ? new Response(JSON.stringify({ code: 1000, result: { url: signed } }), { status: 200 })
      : new Response(new Uint8Array([9, 8, 7]), { status: 200 });
  };
  try {
    for (const base of ['/api/v1/communication', 'https://files.example.com/chat']) {
      calls.length = 0;
      const blob = await messageApi.downloadAttachment(conversationId, {
        id, fileUrl: `${base}/attachments/${id}/content`, fileName: 'proof.png', mimeType: 'image/png', sizeBytes: 3,
      });
      assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [9, 8, 7]);
      assert.deepEqual(calls, [
        `/api/v1/communication/conversations/${conversationId}/attachments/${id}/download-url`,
        `/api/v1${signed}`,
      ]);
    }
  } finally { globalThis.fetch = originalFetch; }
});
