import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const base = new URL(process.env.GATEWAY_URL || 'http://127.0.0.1:8888/api/v1');
if (!['127.0.0.1', 'localhost'].includes(base.hostname)) {
  throw new Error('This script creates local test data and only runs against a local Gateway');
}
const root = base.href.replace(/\/$/, '');

function hiddenPassword() {
  assert.ok(process.stdin.isTTY && process.stdin.setRawMode, 'Run in a terminal to enter the admin password');
  process.stdout.write('Local SUPER_ADMIN password (hidden): ');
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const onData = (chunk) => {
      const input = chunk.toString();
      const end = input.search(/[\r\n]/);
      if (input.includes('\u0003')) {
        finish();
        reject(new Error('Cancelled'));
      } else if (end !== -1) {
        value += input.slice(0, end);
        finish();
        resolve(value);
      } else {
        value += input;
      }
    };
    const finish = () => {
      process.stdin.off('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
    };
    process.stdin.on('data', onData);
  });
}

async function request(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(root + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
}

async function login(userName, password) {
  const response = await request('/identity/auth/token', { method: 'POST', body: { userName, password } });
  assert.equal(response.status, 200, `login ${userName}`);
  assert.ok(response.data?.result?.token, 'login returns token');
  return response.data.result.token;
}

const suffix = randomBytes(6).toString('hex');
const userName = `android_provider_qa_${suffix}`;
const password = `${randomBytes(18).toString('base64url')}Aa1!`;
const adminPassword = process.env.WORKGO_QA_ADMIN_PASSWORD || await hiddenPassword();
const admin = await login('superadmin', adminPassword);

const registered = await request('/identity/users/registration', {
  method: 'POST', body: {
    firstName: 'Android', lastName: 'Provider QA', userName, password,
    email: `${userName}@example.invalid`, phone: null,
  },
});
assert.equal(registered.status, 200, 'register test Provider account');
const client = await login(userName, password);
const profile = await request('/identity/providers', {
  method: 'POST', token: client,
  body: { providerType: 'INDIVIDUAL', businessName: 'Android QA Provider', bio: 'Local integration test.' },
});
assert.equal(profile.status, 200, 'create Provider profile');
const providerId = profile.data?.result?.providerProfileId;
assert.ok(providerId);
assert.equal((await request('/catalog/services/my-services', { token: client })).status, 403,
  'CLIENT token cannot manage services');

const approved = await request(`/identity/providers/${providerId}/verification?status=VERIFIED`, {
  method: 'PUT', token: admin,
});
assert.equal(approved.status, 200, 'admin approves Provider via Gateway');
assert.equal(approved.data?.result?.verificationStatus, 'VERIFIED');
const provider = await login(userName, password);
assert.equal((await request('/catalog/services/my-services', { token: provider })).status, 200,
  'new Provider token has catalog permission');
const accepting = await request('/identity/providers/myProfile', {
  method: 'PUT', token: provider,
  body: { businessName: 'Android QA Provider', bio: 'Local integration test.', isAcceptingOrders: true },
});
assert.equal(accepting.status, 200, 'Provider enables accepting new orders');
assert.equal(accepting.data?.result?.acceptingOrders ?? accepting.data?.result?.isAcceptingOrders, true);

const category = await request('/catalog/categories', {
  method: 'POST', token: admin,
  body: { name: `Android QA ${suffix}`, slug: `android-qa-${suffix}`, description: 'Local integration category.', parent: null },
});
assert.equal(category.status, 200, 'admin creates a local QA category');
const categoryId = category.data?.result?.categoryId;
assert.ok(categoryId);
const service = await request('/catalog/services', {
  method: 'POST', token: provider,
  body: { categoryId, executionType: 'DIGITAL', title: `Android QA ${suffix}`, slug: `android-service-qa-${suffix}`,
    description: 'Local integration service.', basePrice: 100000, currency: 'VND' },
});
assert.equal(service.status, 200, 'Provider creates a service');
const serviceId = service.data?.result?.serviceId;
assert.ok(serviceId);
const myServices = await request('/catalog/services/my-services', { token: provider });
assert.equal(myServices.status, 200);
assert.ok(myServices.data?.result?.data?.some(row => row.serviceId === serviceId), 'service survives reload');
assert.equal((await request(`/catalog/services/${serviceId}`, { token: client })).status, 401,
  'old token is revoked after Provider role change');
assert.equal((await request(`/catalog/services/${serviceId}`, { token: provider })).status, 200,
  'Provider can reload own service detail');

const packageResult = await request(`/catalog/packages/services/${serviceId}`, {
  method: 'POST', token: provider,
  body: { name: 'Base', description: 'QA package', price: 100000, currency: 'VND', deliveryDay: 2, revisionLimit: 1 },
});
assert.equal(packageResult.status, 200, 'Provider creates package');
const packageId = packageResult.data?.result?.packageId;
assert.ok(packageId);
const addon = await request(`/catalog/addons/service/${serviceId}`, {
  method: 'POST', token: provider,
  body: { name: 'Extra', description: 'QA add-on', price: 20000, currency: 'VND' },
});
assert.equal(addon.status, 200, 'Provider creates add-on');
const addonId = addon.data?.result?.addOnId;
assert.ok(addonId);
assert.ok((await request(`/catalog/packages/services/${serviceId}`, { token: provider })).data?.result?.data
  ?.some(row => row.packageId === packageId), 'package survives reload');
assert.ok((await request(`/catalog/addons/service/${serviceId}`, { token: provider })).data?.result?.data
  ?.some(row => row.addOnId === addonId), 'add-on survives reload');
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+5l9sAAAAASUVORK5CYII=', 'base64');
const form = new FormData();
form.append('file', new Blob([image], { type: 'image/png' }), 'qa.png');
const media = await request(`/catalog/medias/services/${serviceId}/upload?cover=true`, {
  method: 'POST', token: provider, body: form,
});
assert.equal(media.status, 200, 'Provider uploads cover with cover query parameter');
const mediaId = media.data?.result?.serviceMediaId;
assert.ok(mediaId);
assert.ok((await request(`/catalog/medias/services/${serviceId}`, { token: provider })).data?.result?.data
  ?.some(row => row.serviceMediaId === mediaId && row.cover === true), 'cover survives reload');
let published;
for (let attempt = 0; attempt < 12; attempt++) {
  published = await request(`/catalog/services/${serviceId}/status`, {
    method: 'PATCH', token: provider, body: { status: 'PUBLISHED' },
  });
  if (published.status === 200 || published.status !== 409 || published.data?.code !== 2902) break;
  // Identity approval seeds reputation through Trust and projects eligibility asynchronously.
  await new Promise(resolve => setTimeout(resolve, 5000));
}
assert.equal(published.status, 200, `Provider publishes service (${published.data?.code}: ${published.data?.message})`);
const publicServices = await request(`/catalog/services?keyword=${suffix}`, {});
assert.ok(publicServices.data?.result?.data?.some(row => row.serviceId === serviceId),
  'published service appears in public catalog');
const otherName = `android_client_qa_${suffix}`;
const otherPassword = `${randomBytes(18).toString('base64url')}Aa1!`;
assert.equal((await request('/identity/users/registration', {
  method: 'POST', body: {
    firstName: 'Android', lastName: 'Client QA', userName: otherName, password: otherPassword,
    email: `${otherName}@example.invalid`, phone: null,
  },
})).status, 200, 'register unrelated CLIENT');
const otherClient = await login(otherName, otherPassword);
assert.equal((await request(`/catalog/addons/${addonId}`, {
  method: 'PUT', token: otherClient,
  body: { name: 'No access', description: 'No access', price: 1, currency: 'VND' },
})).status, 403, 'CLIENT cannot edit Provider add-on');

console.log('Provider approval, token refresh, service/package/add-on/cover persistence, publication and 403: PASS');
