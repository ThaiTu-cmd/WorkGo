import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationApi, notificationTarget } from '../src/marketplace/api/notificationApi.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';

test('notification destinations use valid shell pages and preserve reference ids', () => {
  assert.deepEqual(notificationTarget({ referenceType: 'ORDER', referenceId: 'o1' }), { page: 'orders', params: { orderId: 'o1' } });
  assert.deepEqual(notificationTarget({ referenceType: 'JOB', referenceId: 'j1' }), { page: 'job-detail', params: { jobId: 'j1' } });
  assert.deepEqual(notificationTarget({ referenceType: 'PROVIDER', referenceId: 'p1' }), { page: 'provider-onboarding', params: {} });
  for(const type of ['PROPOSAL','REPORT','PAYOUT','SANCTION']) {
    assert.deepEqual(notificationTarget({ referenceType: type, referenceId: 'record-1' }), { page: 'notification-detail', params: { referenceType: type, referenceId: 'record-1' } });
  }
  assert.equal(notificationTarget({ referenceType: 'UNKNOWN', referenceId: 'x' }), null);
});

test('notification center requests server pagination and read receipts', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => { calls.push(['GET', path, options]); return { result: { data: [], totalPages: 0 } }; });
  t.mock.method(axiosClient, 'post', async path => { calls.push(['POST', path]); return { result: true }; });
  await notificationApi.listNotifications({ page: 2, size: 20, unreadOnly: true });
  await notificationApi.markRead('n1');
  await notificationApi.readAll();
  assert.deepEqual(calls[0][2].params, { unreadOnly: true, page: 2, size: 20, sort: 'createdAt,desc' });
  assert.deepEqual(calls.slice(1).map(([method, path]) => `${method} ${path}`), ['POST /communication/notifications/n1/read', 'POST /communication/notifications/read-all']);
});

test('the bell uses the total unread count from the server', async t => {
  const items = [{id: 'n1', readAt: null}, {id: 'n2', readAt: '2026-12-18T10:00:00Z'}];
  t.mock.method(axiosClient, 'get', async (_path, { params }) => ({
    result: params.unreadOnly ? {data: [items[0]], totalElements: 17} : {data: items},
  }));
  assert.deepEqual(await notificationApi.getInbox(), {items, unreadCount: 17});
});

test('an invalid inbox response does not look like an empty inbox', async t => {
  t.mock.method(axiosClient, 'get', async () => ({}));
  await assert.rejects(notificationApi.getInbox(), /Invalid notification inbox response/);
});
