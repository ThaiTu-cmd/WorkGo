import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => 'media-test-token' };
const { jobApi } = await import('../src/marketplace/api/jobApi.js');
const { toMediaList } = await import('../src/marketplace/api/adapters.js');

test('job attachment download uses the signed URL through the gateway', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const jobId = '22222222-2222-4222-8222-222222222222';
  const signed = `/api/v1/job/jobs/attachments/${id}/content?expires=9999999999&signature=${'a'.repeat(64)}`;
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(url);
    return calls.length === 1
      ? new Response(JSON.stringify({ result: { url: signed } }), { status: 200 })
      : new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  };
  try {
    const blob = await jobApi.downloadAttachment(jobId, id);
    assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [1, 2, 3]);
    assert.deepEqual(calls, [
      `/api/v1/job/jobs/${jobId}/attachments/${id}/download-url`,
      signed,
    ]);
  } finally { globalThis.fetch = originalFetch; }
});

test('service media keeps video while its cover stays an image', () => {
  const media = toMediaList([
    { serviceMediaId: 'video', url: '/medias/video/content', mediaType: 'VIDEO', cover: false },
    { serviceMediaId: 'image', url: '/medias/image/content', mediaType: 'IMAGE', cover: true },
  ]);
  assert.deepEqual(media.map(({ id, mediaType }) => [id, mediaType]), [['image', 'IMAGE'], ['video', 'VIDEO']]);
});
