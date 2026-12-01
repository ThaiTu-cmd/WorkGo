import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';

const base = new URL(process.env.GATEWAY_URL || 'http://127.0.0.1:8888/api/v1');
if (!['127.0.0.1', 'localhost'].includes(base.hostname)) {
  throw new Error('This smoke test creates local test accounts and only runs against a local Gateway');
}
const root = base.href.replace(/\/$/, '');

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch(root + path, {
    method, headers,
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

async function createClient() {
  const suffix = randomBytes(6).toString('hex');
  const userName = `android_qa_${suffix}`;
  const password = `${randomBytes(18).toString('base64url')}Aa1!`;
  const body = {
    firstName: 'Android', lastName: 'QA', userName, password,
    email: `${userName}@example.invalid`, phone: null,
  };
  const registration = await request('/identity/users/registration', { method: 'POST', body });
  assert.equal(registration.status, 200, 'registration through Gateway');
  const login = await request('/identity/auth/token', {
    method: 'POST', body: { userName, password },
  });
  assert.equal(login.status, 200, 'login through Gateway');
  const token = login.data?.result?.token;
  assert.ok(token, 'login returns a token');
  const me = await request('/identity/users/myInfo', { token });
  assert.equal(me.status, 200, 'read own account');
  assert.ok(me.data?.result?.userId, 'own account has a user ID');
  return { token, userId: me.data.result.userId };
}

test('Android CLIENT/PROVIDER API flows through the local Gateway', async () => {
  assert.equal((await request('/identity/providers/myProfile')).status, 401);
  assert.equal((await request('/catalog/services?page=0&size=1')).status, 200);

  const owner = await createClient();
  const peer = await createClient();
  const outsider = await createClient();

  const profile = await request('/identity/providers', {
    method: 'POST', token: owner.token,
    body: { providerType: 'INDIVIDUAL', businessName: 'Android QA Provider', bio: 'Local integration test provider profile.' },
  });
  assert.equal(profile.status, 200, 'create Provider profile');
  const profileId = profile.data?.result?.providerProfileId;
  assert.ok(profileId);
  const myProfile = await request('/identity/providers/myProfile', { token: owner.token });
  assert.equal(myProfile.data?.result?.providerProfileId, profileId, 'profile survives reload');
  assert.equal((await request(`/identity/providers/${profileId}`)).status, 200, 'public Provider profile');

  const verification = await request('/identity/provider-verifications', {
    method: 'POST', token: owner.token,
    body: { verificationType: 'IDENTITY_CARD', documentType: 'CCCD: 000000000' },
  });
  assert.equal(verification.status, 200, 'submit verification');
  const verificationId = verification.data?.result?.providerVerificationId;
  assert.ok(verificationId);
  const verificationList = await request('/identity/provider-verifications/my?page=0&size=20', { token: owner.token });
  assert.equal(verificationList.status, 200);
  assert.ok(verificationList.data?.result?.data?.some(row => row.providerVerificationId === verificationId),
    'verification survives reload');
  assert.equal((await request('/catalog/services/my-services', { token: owner.token })).status, 403,
    'unapproved Provider cannot manage catalog');
  assert.equal((await request('/payment/wallet', { token: owner.token })).status, 200,
    'CLIENT wallet is accessible');

  const conversation = await request('/communication/conversations', {
    method: 'POST', token: owner.token,
    body: { participantId: peer.userId, contextType: 'GENERAL', contextId: null },
  });
  assert.equal(conversation.status, 200, 'create conversation');
  const conversationId = conversation.data?.result?.id;
  assert.ok(conversationId);
  const clientMessageId = randomUUID();
  const message = { content: 'Android QA message', clientMessageId };
  const first = await request(`/communication/conversations/${conversationId}/messages`, {
    method: 'POST', token: owner.token, body: message,
  });
  assert.equal(first.status, 200, 'send message');
  const retry = await request(`/communication/conversations/${conversationId}/messages`, {
    method: 'POST', token: owner.token, body: message,
  });
  assert.equal(retry.status, 200, 'retry message after lost ACK');
  assert.ok(first.data?.result?.id, 'send returns a message receipt');
  assert.equal(retry.data?.result?.id, first.data?.result?.id, 'retry keeps one receipt');
  const messages = await request(`/communication/conversations/${conversationId}/messages`, { token: peer.token });
  assert.equal(messages.status, 200, 'peer reloads messages');
  assert.equal(messages.data?.result?.data?.filter(row => row.id === first.data.result.id).length, 1);
  assert.equal((await request(`/communication/conversations/${conversationId}/messages`, { token: outsider.token })).status,
    403, 'unrelated account cannot read conversation');

  const form = new FormData();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+5l9sAAAAASUVORK5CYII=', 'base64');
  form.append('file', new Blob([png], { type: 'image/png' }), 'qa.png');
  const upload = await request(`/communication/conversations/${conversationId}/attachments`, {
    method: 'POST', token: owner.token, body: form,
  });
  assert.equal(upload.status, 200, `upload chat attachment (${upload.data?.code}: ${upload.data?.message})`);
  const attachmentId = upload.data?.result?.id;
  assert.ok(attachmentId);
  const fileMessage = await request(`/communication/conversations/${conversationId}/messages`, {
    method: 'POST', token: owner.token,
    body: {
      content: '', messageType: 'FILE', clientMessageId: randomUUID(),
      attachments: [{
        fileUrl: upload.data.result.fileUrl, fileName: upload.data.result.fileName,
        mimeType: upload.data.result.mime, sizeBytes: upload.data.result.size,
      }],
    },
  });
  assert.equal(fileMessage.status, 200, 'send uploaded attachment');
  const peerMessages = await request(`/communication/conversations/${conversationId}/messages`, { token: peer.token });
  assert.ok(peerMessages.data?.result?.data?.some(row => row.id === fileMessage.data?.result?.id && row.attachments?.length === 1),
    'attachment survives message reload');
  const download = await request(
    `/communication/conversations/${conversationId}/attachments/${attachmentId}/download-url`, { token: peer.token });
  assert.equal(download.status, 200, 'participant gets signed download URL');
  assert.ok(download.data?.result?.url);
  assert.equal((await request(
    `/communication/conversations/${conversationId}/attachments/${attachmentId}/download-url`, { token: outsider.token })).status,
    403, 'unrelated account cannot obtain signed URL');
  const signedUrl = root + download.data.result.url;
  const content = await fetch(signedUrl, { headers: { Authorization: `Bearer ${peer.token}` } });
  assert.equal(content.status, 200, 'participant downloads signed attachment');
  assert.deepEqual(Buffer.from(await content.arrayBuffer()), png);
  const deniedContent = await fetch(signedUrl, { headers: { Authorization: `Bearer ${outsider.token}` } });
  assert.equal(deniedContent.status, 403, 'signed URL does not bypass ownership');
});
