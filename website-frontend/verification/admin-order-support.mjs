import test from 'node:test';
import assert from 'node:assert/strict';
import { previewSupportPage, previewSupportReceipt } from '../src/components/admin/orderSupportContract.js';
import { adminApi } from '../src/marketplace/api/adminApi.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';
import { canAccessAdminPath, canMutateAdminSection, isReadOnlyOversight } from '../src/components/admin/adminPolicy.js';

const token = roles => `x.${Buffer.from(JSON.stringify({ scope: roles.map(role => `ROLE_${role}`).join(' ') })).toString('base64url')}.x`;

test('admin paths and data sources honor 2-tier view vs mutate rules', () => {
  assert.equal(canAccessAdminPath(token(['ADMIN']), 'order-support'), true);
  assert.equal(canMutateAdminSection(token(['ADMIN']), 'order-support'), true);
  assert.equal(canAccessAdminPath(token(['ADMIN']), 'users'), false);
  assert.equal(canAccessAdminPath(token(['SUPER_ADMIN']), 'order-support'), true);
  assert.equal(canMutateAdminSection(token(['SUPER_ADMIN']), 'order-support'), false);
  assert.equal(isReadOnlyOversight(token(['SUPER_ADMIN']), 'order-support'), true);
  assert.equal(canAccessAdminPath(token(['SUPER_ADMIN']), 'users'), true);
  assert.equal(canMutateAdminSection(token(['SUPER_ADMIN']), 'users'), true);
});

test('support and identity search requests use owned endpoints', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => {
    calls.push([path, options?.params]);
    if (path.endsWith('preview-support')) return { result: [] };
    return { result: { content: [], number: 0, totalElements: 0, totalPages: 0 } };
  });
  await adminApi.listInputSupport(2);
  await adminApi.listRevisionSupport(1);
  await adminApi.listPreviewSupport(0);
  await adminApi.listUsers({ query: 'alice' });
  await adminApi.listProviders({ status: 'PENDING', query: 'studio' });
  assert.deepEqual(calls.map(call => call[0]), [
    '/order/admin/input-support', '/order/admin/revision-support', '/order/admin/preview-support',
    '/identity/users', '/identity/providers',
  ]);
  assert.equal(calls[3][1].query, 'alice');
  assert.equal(calls[4][1].query, 'studio');
});

test('preview support accepts only matching closed receipt', () => {
  const response = { result: { session: { orderId: 'order', id: 'preview', status: 'SUPPORT_CLOSED' } } };
  assert.equal(previewSupportReceipt(response, 'order', 'preview').status, 'SUPPORT_CLOSED');
  assert.throws(() => previewSupportReceipt(response, 'other', 'preview'));
  assert.throws(() => previewSupportReceipt({ result: { session: { ...response.result.session, status: 'READY' } } }, 'order', 'preview'));
});

test('preview support queue rejects unrelated records and supports final page', () => {
  assert.deepEqual(previewSupportPage({ result: [] }, 1).result, { data: [], currentPage: 1, totalElements: 50, totalPages: 2 });
  assert.throws(() => previewSupportPage({ result: [{ id: 'a', orderId: 'b', status: 'READY' }] }, 0));
});
