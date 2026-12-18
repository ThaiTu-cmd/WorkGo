import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as policy from '../src/components/admin/adminPolicy.js';
import { adminApi } from '../src/marketplace/api/adminApi.js';
import axiosClient, { ApiError } from '../src/marketplace/api/axiosClient.js';
import { ADMIN_NAV, resolveQuickJump } from '../src/components/admin/adminNav.ts';
import {
  chunkActorIds,
  loadActors,
  resetActorDirectoryCache,
  formatActorLabel,
} from '../src/components/admin/useActorDirectory.ts';

function loadReauthHelper() {
  const require = createRequire(import.meta.url);
  const source = readFileSync(new URL('../src/components/admin/ReauthDialog.tsx', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  const mockedRequire = (name) => {
    if (name === 'next-intl') return { useTranslations: () => (k) => k };
    if (name === '@/components/shell/backend') return { ApiError, authApi: {}, decodeToken: () => null, useAuthToken: () => null };
    if (name === '@/components/pages/auth/PasswordInput') return { default: () => null };
    if (name === './ui') return { cx: (...xs) => xs.filter(Boolean).join(' '), errorMessage: (e) => String(e) };
    if (name.endsWith('.css')) return { default: {} };
    return require(name);
  };
  vm.runInNewContext(compiled, { exports, require: mockedRequire, window: {}, document: {} });
  return exports;
}

const { isReauthRequiredError } = loadReauthHelper();

const token = roles =>
  `x.${Buffer.from(JSON.stringify({ sub: 'admin-user', scope: roles.map(r => `ROLE_${r}`).join(' ') })).toString('base64url')}.x`;

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('getAdminRoles returns only ADMIN and SUPER_ADMIN roles in canonical order', () => {
  assert.deepEqual(policy.getAdminRoles(null), []);
  assert.deepEqual(policy.getAdminRoles(token(['CLIENT', 'PROVIDER'])), []);
  assert.deepEqual(policy.getAdminRoles(token(['SUPER_ADMIN', 'CLIENT', 'ADMIN'])), ['ADMIN', 'SUPER_ADMIN']);
  assert.deepEqual(policy.getAdminRoles(token(['SUPER_ADMINISTRATOR'])), []);
});

test('ADMIN opens monitoring and escrow read-only while staying blocked from SUPER_ADMIN-only routes', () => {
  const adminToken = token(['ADMIN']);
  for (const section of ['monitoring', 'escrow', 'audit']) {
    assert.equal(policy.canAccessAdminPath(adminToken, section), true, `access ${section}`);
    assert.equal(policy.canMutateAdminSection(adminToken, section), false, `mutate ${section}`);
    assert.equal(policy.isReadOnlyOversight(adminToken, section), true, `readOnly ${section}`);
  }
  for (const section of ['users', 'providers', 'verifications', 'sanctions', 'score-reviews', 'categories', 'fees', 'support']) {
    assert.equal(policy.canAccessAdminPath(adminToken, section), false, `blocked ${section}`);
    assert.equal(policy.canMutateAdminSection(adminToken, section), false, `mutate blocked ${section}`);
    assert.equal(policy.isReadOnlyOversight(adminToken, section), false, `not readOnly when blocked ${section}`);
  }
});

test('SUPER_ADMIN opens ADMIN operational queues in read-only oversight mode', () => {
  const superToken = token(['SUPER_ADMIN']);
  for (const section of ['disputes', 'reports', 'reviews', 'jobs', 'services', 'payouts', 'reconciliation', 'order-support', 'reward-reviews']) {
    assert.equal(policy.canAccessAdminPath(superToken, section), true, `access ${section}`);
    assert.equal(policy.canMutateAdminSection(superToken, section), false, `mutate ${section}`);
    assert.equal(policy.isReadOnlyOversight(superToken, section), true, `readOnly ${section}`);
  }
  for (const section of ['users', 'providers', 'verifications', 'sanctions', 'score-reviews', 'categories', 'fees', 'support']) {
    assert.equal(policy.canAccessAdminPath(superToken, section), true, `access ${section}`);
    assert.equal(policy.canMutateAdminSection(superToken, section), true, `mutate ${section}`);
    assert.equal(policy.isReadOnlyOversight(superToken, section), false, `not readOnly ${section}`);
  }
  assert.equal(policy.canMutateAdminSection(superToken, 'audit-export'), true);
});

test('dual-role account has mutate permission on every mutable admin section', () => {
  const bothToken = token(['ADMIN', 'SUPER_ADMIN']);
  const allMutable = [
    'jobs', 'services', 'reviews', 'reports', 'disputes', 'cases', 'order-support', 'reward-reviews', 'payouts', 'reconciliation',
    'users', 'providers', 'verifications', 'sanctions', 'score-reviews', 'categories', 'fees', 'support', 'audit-export',
  ];
  for (const section of allMutable) {
    assert.equal(policy.canMutateAdminSection(bothToken, section), true, `dual mutate ${section}`);
    if (section !== 'audit-export') {
      assert.equal(policy.canAccessAdminPath(bothToken, section), true, `dual access ${section}`);
      assert.equal(policy.isReadOnlyOversight(bothToken, section), false, `dual not readOnly ${section}`);
    }
  }
});

test('adminApi supports all 7 audit sources including order', async (t) => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => {
    calls.push([path, options]);
    if (options?.responseType === 'audit-page') {
      return { blob: new Blob(['id,action\n1,ORDER_ACTION\n']), nextCursor: null, contentType: 'text/csv' };
    }
    return { result: { content: [{ id: 'log-order-1', action: 'ORDER_ACTION' }], number: 0, size: 20, totalElements: 1 } };
  });
  for (const source of ['identity', 'catalog', 'payment', 'order', 'communication', 'job', 'trust']) {
    const res = await adminApi.listAuditLogs(source, { page: 0 });
    assert.equal(res.result.data[0].adminActionLogId, 'log-order-1');
  }
  const csv = await adminApi.exportAuditLogs('order', { from: '2026-12-01T00:00:00Z', to: '2026-12-02T00:00:00Z' });
  assert.match(await csv.text(), /ORDER_ACTION/);
  assert.ok(calls.some(([path]) => path === '/order/admin/audit-logs'));
  assert.ok(calls.some(([path]) => path === '/order/admin/audit-logs/export'));
  await assert.rejects(() => adminApi.listAuditLogs('invalid', { page: 0 }));
});

test('new adminApi contracts preserve backward compatibility and match backend routes', async (t) => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => {
    calls.push(['GET', path, options?.params]);
    if (path.endsWith('/payments') || path.endsWith('/top-ups') || path.endsWith('/refunds')
      || path.endsWith('/financial-restrictions') || path.endsWith('/onsite-incidents')
      || path.endsWith('/jobs') || path.endsWith('/reviews') || path.endsWith('/reports') || path.endsWith('/disputes')) {
      return { result: { content: [], number: 0, totalElements: 0, totalPages: 0 } };
    }
    return { result: [] };
  });
  t.mock.method(axiosClient, 'post', async (path, body, options) => {
    calls.push(['POST', path, body, options?.headers]);
    return { result: [] };
  });
  t.mock.method(axiosClient, 'put', async (path, body) => {
    calls.push(['PUT', path, body]);
    return { result: body };
  });
  t.mock.method(axiosClient, 'delete', async (path, options) => {
    calls.push(['DELETE', path, options?.params]);
    return { result: {} };
  });

  await adminApi.lookupActors([uuid(1)]);
  await adminApi.getStats('order');
  await adminApi.unlockUser('u-1', { reason: 'Verified', version: 2 });
  await adminApi.listUsers({ status: 'DISABLE', role: 'CLIENT' });
  await adminApi.listSanctions({ activeOnly: true, page: 1 });
  await adminApi.revokeSanction('p-1', 's-1', { reason: 'Appeal accepted', expectedVersion: 3 });
  await adminApi.securitySupport();
  await adminApi.securitySupport({ status: 'ALL' });
  await adminApi.resolveSecuritySupport('t-1', { status: 'RESOLVED', resolutionNote: 'Done' });
  await adminApi.listSkills({ includeInactive: false });
  await adminApi.createSkill({ name: 'Design' });
  await adminApi.updateSkill('sk-1', { name: 'UI Design' });
  await adminApi.deleteSkill('sk-1', 'Duplicate');
  await adminApi.actionInputSupport('o-1', { action: 'CLOSE', reason: 'Resolved' });
  await adminApi.actionRevisionSupport('o-1', 'r-1', { action: 'OVERRIDE', reason: 'Resolved' });
  await adminApi.listOnsiteIncidents({ orderId: 'o-1' });
  await adminApi.listEscrows(2);
  await adminApi.listEscrows({ page: 1, size: 10, status: 'FROZEN', orderId: 'o-1' });
  await adminApi.getEscrow('e-1');
  await adminApi.listPayments({ status: 'SUCCEEDED', page: 0 });
  await adminApi.listTopUps({ status: 'UNKNOWN' });
  await adminApi.listRefunds({ orderId: 'o-1' });
  await adminApi.listFinancialRestrictions({ restrictedOnly: true });
  await adminApi.listPayouts('REQUESTED');
  await adminApi.listPayouts({ status: 'PAID', query: 'abc', userId: 'u-1' });
  await adminApi.broadcastNotification({ recipientIds: [uuid(1)], title: 'Hi', body: 'Msg', reason: 'Ops' }, 'idem-1');
  await adminApi.listModerationJobs(1, { hidden: true });

  assert.deepEqual(calls, [
    ['POST', '/identity/admin/actors/lookup', { ids: [uuid(1)] }, undefined],
    ['GET', '/order/admin/stats', undefined],
    ['POST', '/identity/users/u-1/unlock', { reason: 'Verified', version: 2 }, undefined],
    ['GET', '/identity/users', { page: 0, size: 10, status: 'DISABLE', role: 'CLIENT' }],
    ['GET', '/identity/admin/sanctions', { activeOnly: true, page: 1 }],
    ['POST', '/identity/providers/p-1/sanctions/s-1/revoke', { reason: 'Appeal accepted', expectedVersion: 3 }, undefined],
    ['GET', '/identity/admin/security-support', { status: 'OPEN' }],
    ['GET', '/identity/admin/security-support', { status: 'ALL' }],
    ['POST', '/identity/admin/security-support/t-1/resolve', { status: 'RESOLVED', resolutionNote: 'Done' }, undefined],
    ['GET', '/identity/admin/skills', { includeInactive: false }],
    ['POST', '/identity/admin/skills', { name: 'Design' }, undefined],
    ['PUT', '/identity/admin/skills/sk-1', { name: 'UI Design' }],
    ['DELETE', '/identity/admin/skills/sk-1', { reason: 'Duplicate' }],
    ['POST', '/order/admin/input-support/o-1/actions', { action: 'CLOSE', reason: 'Resolved' }, undefined],
    ['POST', '/order/admin/revision-support/o-1/r-1/actions', { action: 'OVERRIDE', reason: 'Resolved' }, undefined],
    ['GET', '/trust/admin/onsite-incidents', { orderId: 'o-1' }],
    ['GET', '/payment/admin/escrows', { page: 2 }],
    ['GET', '/payment/admin/escrows', { page: 1, size: 10, status: 'FROZEN', orderId: 'o-1' }],
    ['GET', '/payment/admin/escrows/e-1', undefined],
    ['GET', '/payment/admin/payments', { status: 'SUCCEEDED', page: 0 }],
    ['GET', '/payment/admin/top-ups', { status: 'UNKNOWN' }],
    ['GET', '/payment/admin/refunds', { orderId: 'o-1' }],
    ['GET', '/payment/admin/financial-restrictions', { restrictedOnly: true }],
    ['GET', '/payment/admin/payouts', { status: 'REQUESTED' }],
    ['GET', '/payment/admin/payouts', { status: 'PAID', query: 'abc', userId: 'u-1' }],
    ['POST', '/communication/admin/notifications/broadcast', { recipientIds: [uuid(1)], title: 'Hi', body: 'Msg', reason: 'Ops' }, { 'Idempotency-Key': 'idem-1' }],
    ['GET', '/job/admin/jobs', { page: 1, hidden: true }],
  ]);
});

test('useActorDirectory batches > 50 unique UUIDs, deduplicates inflight, and clears cache on sessionGeneration change', async () => {
  resetActorDirectoryCache();
  const ids = Array.from({ length: 120 }, (_, i) => uuid(i + 1));
  const withDupesAndInvalid = [...ids, uuid(1).toUpperCase(), 'not-a-uuid', null, undefined];
  assert.deepEqual(chunkActorIds(withDupesAndInvalid).map(b => b.length), [50, 50, 20]);

  let generation = 'gen-1';
  const batches = [];
  const lookup = async (batch) => {
    batches.push([...batch]);
    await new Promise(r => setTimeout(r, 10));
    return {
      result: batch.map(id => ({
        userId: id,
        displayName: `User ${id.slice(-3)}`,
        userName: `u${id.slice(-3)}`,
        roles: ['CLIENT'],
      })),
    };
  };

  // Concurrent callers share inflight work and split into <= 50 batches.
  const [first, second] = await Promise.all([
    loadActors(withDupesAndInvalid, { lookup, getGeneration: () => generation }),
    loadActors(ids.slice(0, 60), { lookup, getGeneration: () => generation }),
  ]);
  assert.deepEqual(batches.map(b => b.length), [50, 50, 20]);
  assert.equal(first[uuid(1)].displayName, 'User 001');
  assert.equal(second[uuid(60)].displayName, 'User 060');
  assert.equal(formatActorLabel(first[uuid(1)], uuid(1)), 'User 001 (@u001)');
  assert.equal(formatActorLabel({ userId: uuid(999), businessName: 'Acme Studio' }, uuid(999)), 'Acme Studio');

  // Same generation serves from cache without hitting lookup.
  await loadActors(ids.slice(0, 10), { lookup, getGeneration: () => generation });
  assert.equal(batches.length, 3);

  // Increasing/changing sessionGeneration clears cache and triggers fresh lookup.
  generation = 'gen-2';
  await loadActors([uuid(1)], { lookup, getGeneration: () => generation });
  assert.equal(batches.length, 4);
  assert.deepEqual(batches[3], [uuid(1)]);
});

test('ADMIN_NAV defines 6 pillars and resolveQuickJump respects RBAC', () => {
  assert.deepEqual(ADMIN_NAV.map(g => g.title), ['overview', 'identity', 'marketplace', 'operations', 'finance', 'governance']);
  const identityPaths = ADMIN_NAV.find(g => g.title === 'identity').items.map(i => i.path);
  assert.deepEqual(identityPaths, ['users', 'providers', 'sanctions']);
  const sampleId = uuid(42);
  assert.equal(resolveQuickJump('vi', sampleId, 'order', token(['ADMIN'])), `/vi/admin/monitoring?orderId=${sampleId}`);
  assert.equal(resolveQuickJump('vi', sampleId, 'dispute', token(['SUPER_ADMIN'])), `/vi/admin/disputes?id=${sampleId}`);
  assert.equal(resolveQuickJump('vi', sampleId, 'user', token(['ADMIN'])), null);
  assert.equal(resolveQuickJump('en', sampleId, 'user', token(['SUPER_ADMIN'])), `/en/admin/users?query=${sampleId}`);
  assert.equal(resolveQuickJump('vi', 'payouts', 'order', token(['ADMIN'])), '/vi/admin/payouts');
  assert.equal(resolveQuickJump('vi', 'fees', 'order', token(['ADMIN'])), null);
});

test('ReauthDialog recognizes code 1034 and AdminShell keeps PasswordInput and stable account key', () => {
  assert.equal(isReauthRequiredError(new ApiError(403, { code: 1034, message: 'Reauth required' })), true);
  assert.equal(isReauthRequiredError(new ApiError(403, { code: 1007, message: 'Forbidden' })), false);
  assert.equal(isReauthRequiredError({ code: 1034 }), true);
  const shell = readFileSync(new URL('../src/components/admin/AdminShell.tsx', import.meta.url), 'utf8');
  assert.match(shell, /PasswordInput/);
  assert.doesNotMatch(shell, /<main key=\{token\}/);
  const reauth = readFileSync(new URL('../src/components/admin/ReauthDialog.tsx', import.meta.url), 'utf8');
  assert.match(reauth, /PasswordInput/);
  assert.match(reauth, /reauthenticate/);
});
