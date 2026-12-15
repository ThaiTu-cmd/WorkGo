import test from 'node:test';
import assert from 'node:assert/strict';
import { canRecordContact, canReportNoShow, canConfirmReschedule } from '../src/marketplace/pages/OrderDashboard/components/onsiteIncidentPolicy.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';
import { trustApi } from '../src/marketplace/api/trustApi.js';

const start = Date.parse('2026-12-13T10:00:00Z');
const order = { executionType: 'ONSITE', orderStatus: 'CONFIRMED', startedAt: null };
const incident = { effectiveScheduledStart: new Date(start).toISOString(), rescheduleStatus: null, notices: [] };

test('contact opens after 15 minutes and no-show needs two actor contacts plus 30 minutes', () => {
  assert.equal(canRecordContact(order, incident, start + 14 * 60_000), false);
  assert.equal(canRecordContact(order, incident, start + 15 * 60_000), true);
  assert.equal(canReportNoShow(order, incident, 'CLIENT', start + 31 * 60_000), false);
  const contacted = { ...incident, notices: [
    { actorRole: 'CLIENT', noticeType: 'CONTACT_ATTEMPT' },
    { actorRole: 'PROVIDER', noticeType: 'CONTACT_ATTEMPT' },
    { actorRole: 'CLIENT', noticeType: 'CONTACT_ATTEMPT' },
  ] };
  assert.equal(canReportNoShow(order, contacted, 'CLIENT', start + 29 * 60_000), false);
  assert.equal(canReportNoShow(order, contacted, 'CLIENT', start + 30 * 60_000), true);
  assert.equal(canReportNoShow(order, contacted, 'PROVIDER', start + 30 * 60_000), false);
  assert.equal(canReportNoShow({ ...order, startedAt: new Date(start).toISOString() }, contacted, 'CLIENT', start + 30 * 60_000), false);
});

test('only the counterparty can confirm the same reschedule proposal', () => {
  const proposed = { ...incident, rescheduleStatus: 'AWAITING_COUNTERPART_CONFIRMATION', rescheduleProposedByRole: 'CLIENT',
    proposedScheduledStart: new Date(start + 86400000).toISOString(), proposedScheduledEnd: new Date(start + 90000000).toISOString() };
  assert.equal(canConfirmReschedule(proposed, 'CLIENT'), false);
  assert.equal(canConfirmReschedule(proposed, 'PROVIDER'), true);
});

test('onsite commands use the five Gateway endpoints with the submitted receipt version', async (t) => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async (url) => { calls.push(['GET', url]); return { result: { orderId: 'o1' } }; });
  t.mock.method(axiosClient, 'post', async (url, body) => { calls.push(['POST', url, body]); return { result: { orderId: 'o1' } }; });
  const proposal = { orderId: 'o1', proposedStart: '2026-12-14T10:00:00Z', proposedEnd: '2026-12-14T11:00:00Z',
    reason: 'Đổi giờ', expectedVersion: 4 };
  await trustApi.getOnsiteIncident('o1');
  await trustApi.recordOnsiteContact({ orderId: 'o1', channel: 'CHAT', note: 'Đã liên hệ' });
  await trustApi.proposeOnsiteReschedule(proposal);
  await trustApi.confirmOnsiteReschedule(proposal);
  await trustApi.reportOnsiteIncident({ orderId: 'o1', incidentType: 'NO_SHOW', description: 'Không có mặt' });
  assert.deepEqual(calls.map(call => call[1]), [
    '/trust/disputes/orders/o1/onsite-incident', '/trust/disputes/onsite/contacts',
    '/trust/disputes/onsite/reschedule/propose', '/trust/disputes/onsite/reschedule/confirm',
    '/trust/disputes/onsite/incidents',
  ]);
  assert.deepEqual(calls[2][2], proposal);
  assert.deepEqual(calls[3][2], proposal);
});
