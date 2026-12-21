import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewActions } from '../src/features/orders/livePreviewPolicy.js';
import { orderApi } from '../src/marketplace/api/orderApi.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';

test('preview policy enforces counterpart, host and fifteen-minute contact', () => {
  const now = Date.now();
  const session = { activeSlot: 1, status: 'CONFIRMED', hostUserId: 'host', scheduleProposerId: 'host',
    roomStatus: 'NOT_CREATED', scheduledAt: new Date(now - 16 * 60_000).toISOString() };
  assert.equal(previewActions(session, 'host', now, []).room, true);
  assert.equal(previewActions(session, 'guest', now, []).room, false);
  assert.equal(previewActions(session, 'guest', now, []).noShow, false);
  assert.equal(previewActions(session, 'guest', now, [{ type: 'CONTACT' }]).noShow, true);
  assert.equal(previewActions({ ...session, scheduledAt: new Date(now - 14 * 60_000).toISOString() }, 'guest', now, [{ type: 'CONTACT' }]).noShow, false);
  assert.equal(previewActions({ ...session, status: 'REQUESTED' }, 'guest', now).confirm, true);
});

test('preview API uses versioned commands and Meet authorization routes', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async path => { calls.push(['GET', path]); return { result: [] }; });
  t.mock.method(axiosClient, 'post', async (path, body) => { calls.push(['POST', path, body]); return { result: { orderId: 'o' } }; });
  t.mock.method(axiosClient, 'delete', async path => { calls.push(['DELETE', path]); return { result: true }; });
  await orderApi.listPreviews('o');
  await orderApi.requestPreview('o', { requestKey: 'k', expectedOrderVersion: 2, scheduledAt: 'when' });
  await orderApi.commandPreview('o', 'p', { expectedVersion: 3, action: 'CONFIRM' });
  await orderApi.createPreviewRoom('o', 'p', 4);
  await orderApi.reconcilePreviewRoom('o', 'p', 5, 'spaces/x');
  await orderApi.startMeetAuthorization();
  await orderApi.completeMeetAuthorization('state', 'code');
  await orderApi.disconnectMeetAuthorization();
  assert.deepEqual(calls.map(call => `${call[0]} ${call[1]}`), [
    'GET /order/orders/o/previews', 'POST /order/orders/o/previews',
    'POST /order/orders/o/previews/p/commands', 'POST /order/orders/o/previews/p/room',
    'POST /order/orders/o/previews/p/room/reconcile', 'POST /order/meet/authorization',
    'POST /order/meet/authorization/complete', 'DELETE /order/meet/authorization',
  ]);
  assert.equal(calls[2][2].expectedVersion, 3);
  assert.deepEqual(calls[4][2], { expectedVersion: 5, spaceName: 'spaces/x' });
});

test('Meet callback keeps OAuth code/state mounted by opening SiteChrome login modal', () => {
  const source = readFileSync(new URL('../src/app/[locale]/(shop)/meet/callback/page.tsx', import.meta.url), 'utf8');
  assert.match(source, /openAuth\("login"\)/);
  assert.doesNotMatch(source, /href=\{`\/\$\{locale\}\/login`\}/);
});
