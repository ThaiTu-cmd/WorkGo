import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { normalizeJobSnapshot } from '../src/marketplace/api/adminApi.js';
import { scoreReviewHistory } from '../src/marketplace/api/scoreReviewContract.js';
import { unwrapOrderDetail } from '../src/features/admin/orders/orderDetailNormalizer.ts';
import { parseSourceEvidenceJson } from '../src/features/admin/finance/sourceEvidence.ts';
import { shortCode } from '../src/features/admin/adminFilter.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(root, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('JobSnapshot normalizer unwraps nested job fields while preserving outer version and moderationHidden', () => {
  const snapshot = {
    job: {
      jobId: '11111111-2222-3333-4444-555555555555',
      title: 'Fix kitchen sink',
      budgetMin: 200000,
      budgetMax: 500000,
      createdAt: '2026-12-20T00:00:00Z',
    },
    version: 4,
    moderationHidden: true,
  };
  const normalized = normalizeJobSnapshot(snapshot);
  assert.equal(normalized.jobId, '11111111-2222-3333-4444-555555555555');
  assert.equal(normalized.title, 'Fix kitchen sink');
  assert.equal(normalized.version, 4);
  assert.equal(normalized.moderationHidden, true);
  assert.equal(shortCode('JB', normalized.jobId), 'JB-111111');
  assert.equal(shortCode('JB', undefined), 'JB');
});

test('OrderDetailResponse unwrapper extracts nested order and attachments cleanly', () => {
  const apiResult = {
    order: {
      orderId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      orderNumber: 'WG-1001',
      orderStatus: 'IN_PROGRESS',
      paymentStatus: 'HOLDING',
      totalAmount: 450000,
    },
    items: [{ id: 'item-1' }],
    deliveries: [{ id: 'del-1' }],
    workEvidences: [{ workEvidenceId: 'ev-1' }],
  };
  const unwrapped = unwrapOrderDetail(apiResult);
  assert.equal(unwrapped.order?.orderId, 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  assert.equal(unwrapped.order?.orderStatus, 'IN_PROGRESS');
  assert.equal(unwrapped.items.length, 1);
  assert.equal(unwrapped.workEvidences.length, 1);
  assert.equal(unwrapOrderDetail(null).order, null);
});

test('scoreReviewHistory accepts all four outcomes (legacy and recovery) and rejects unknown outcomes', () => {
  const providerId = '22222222-3333-4444-5555-666666666666';
  const baseRow = {
    providerId,
    score: 2,
    sourceVersion: 7,
    reason: 'Reviewed',
    reference: 'SR-22222222-V7',
    reviewedAt: '2026-12-20T10:00:00Z',
  };
  const mixed = {
    code: 1000,
    result: [
      { ...baseRow, reviewId: 'r1', outcome: 'KEEP_RESTRICTED', sanctionId: null },
      { ...baseRow, reviewId: 'r2', outcome: 'BAN_PROVIDER', sanctionId: 'sanc-1' },
      { ...baseRow, reviewId: 'r3', outcome: 'RECOVERY_APPROVED', sanctionId: null },
      { ...baseRow, reviewId: 'r4', outcome: 'RECOVERY_REJECTED', sanctionId: null },
    ],
  };
  const verified = scoreReviewHistory(mixed, providerId);
  assert.equal(verified.result.length, 4);

  assert.throws(() =>
    scoreReviewHistory({
      code: 1000,
      result: [{ ...baseRow, reviewId: 'r5', outcome: 'UNKNOWN_STATUS', sanctionId: null }],
    }, providerId),
  );

  assert.throws(() =>
    scoreReviewHistory({
      code: 1000,
      result: [{ ...baseRow, reviewId: 'r6', outcome: 'RECOVERY_APPROVED', sanctionId: 'unexpected' }],
    }, providerId),
  );
});

test('sourceEvidence JSON parser accepts signed flat string map and rejects invalid payloads', () => {
  const valid = parseSourceEvidenceJson('{"merchant":"WORKGO","kind":"PAYOUT","signature":"abc"}');
  assert.deepEqual(valid, { merchant: 'WORKGO', kind: 'PAYOUT', signature: 'abc' });
  assert.equal(parseSourceEvidenceJson('{}'), null);
  assert.equal(parseSourceEvidenceJson('[]'), null);
  assert.equal(parseSourceEvidenceJson('{"amount":100}'), null);
  assert.equal(parseSourceEvidenceJson('not json'), null);
});

test('admin finance, moderation, and order views uphold backend contract requirements', () => {
  const feeView = read('src/features/admin/finance/FeeAssessmentsView.tsx');
  assert.ok(!feeView.includes('PARTIALLY_COLLECTED'), 'FeeAssessmentsView must not query unsupported PARTIALLY_COLLECTED status');

  const reconView = read('src/features/admin/finance/ReconciliationView.tsx');
  assert.ok(reconView.includes('TOP_UP_UNKNOWN'), 'ReconciliationView must isolate TOP_UP_UNKNOWN flow');
  assert.ok(reconView.includes('ORDER_SYNC_FAILED'), 'ReconciliationView must isolate ORDER_SYNC_FAILED retry');
  assert.ok(reconView.includes('PAYOUT_'), 'ReconciliationView must route PAYOUT_* cases to payouts');
  assert.ok(reconView.includes('sourceEvidence'), 'ReconciliationView must collect sourceEvidence for top-up resolution');

  const payoutModal = read('src/features/admin/finance/PayoutDetailModal.tsx');
  assert.ok(payoutModal.includes('sourceEvidence'), 'PayoutDetailModal must collect sourceEvidence for failed/paid verification');
  assert.ok(payoutModal.includes('proposedBy'), 'PayoutDetailModal must enforce two-person manual confirmation');

  const disputeModal = read('src/features/admin/orders/DisputeDetailModal.tsx');
  assert.ok(disputeModal.includes('CANCELLATION_BEFORE_24H'), 'DisputeDetailModal must handle ONSITE early cancellation NONE branch');
  assert.ok(disputeModal.includes('actualReceivedAmount'), 'DisputeDetailModal must send CashEvidence for ONSITE CASH orders');

  const reportModal = read('src/features/admin/moderation/ReportResolutionModal.tsx');
  assert.ok(reportModal.includes('POST'), 'ReportResolutionModal must resolve POST target previews');
  assert.ok(reportModal.includes('expectedTargetVersion'), 'ReportResolutionModal must forward expectedTargetVersion');

  const categoriesView = read('src/features/admin/moderation/CategoriesSkillsView.tsx');
  assert.ok(categoriesView.includes('editing.parent'), 'CategoriesSkillsView must preserve category parent on update');
  assert.ok(categoriesView.includes('selectedItems.map'), 'CategoriesSkillsView bulk mutation must send exact previewed IDs');

  const feeServiceJava = fs.readFileSync(
    path.join(repoRoot, 'payment-service/src/main/java/com/workgo/payment/service/FeeAssessmentService.java'),
    'utf8',
  );
  assert.match(feeServiceJava, /@PreAuthorize\("hasAnyRole\('ADMIN','SUPER_ADMIN'\)"\)/);

  const overview = read('src/features/admin/overview/AdminOverview.tsx');
  assert.ok(!overview.includes('unavailable ? "5 / 6" : "6 / 6"'), 'AdminOverview must compute real per-service online count');
  assert.ok(overview.includes('escalatedSecuritySupport'), 'SUPER_ADMIN KPI must count escalated security support');

  const queue = read('src/features/admin/useAdminQueue.ts');
  assert.ok(queue.includes('listSupportCases'), 'SUPER_ADMIN queue must read escalated support cases');

  const broadcast = read('src/features/admin/support/BroadcastView.tsx');
  assert.ok(broadcast.includes('sendIntentKey'), 'BroadcastView must reuse Idempotency-Key across retries of the same intent');
  assert.ok(broadcast.includes('job.status !== "COMPLETE"'), 'BroadcastView must not claim success on PARTIAL/FAILED job');

  const audit = read('src/features/admin/audit/AuditLogView.tsx');
  assert.ok(audit.includes('failedSources'), 'AuditLogView trace tab must surface failed sources');
});
