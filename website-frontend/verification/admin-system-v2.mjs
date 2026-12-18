import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as policy from '../src/components/admin/adminPolicy.js';
import { adminApi } from '../src/marketplace/api/adminApi.js';
import axiosClient, { ApiError, getAccessToken, setAccessToken } from '../src/marketplace/api/axiosClient.js';
import { authApi } from '../src/marketplace/api/authApi.js';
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
    if (name === './ui') return {
      cx: (...xs) => xs.filter(Boolean).join(' '),
      errorMessage: (e, t) => (e instanceof ApiError && e.status === 403 ? t('forbidden') : e instanceof Error ? e.message : t('failedRequest')),
    };
    if (name.endsWith('.css')) return { default: {} };
    return require(name);
  };
  vm.runInNewContext(compiled, { exports, require: mockedRequire, window: {}, document: {} });
  return exports;
}

const { isReauthRequiredError, runReauthAction } = loadReauthHelper();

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

test('loadActors coalesces concurrent single-ID calls via microtask, retries after failure, and guards stale generation', async () => {
  resetActorDirectoryCache();
  let generation = 'coalesce-1';
  const calls = [];
  let shouldFail = true;

  const lookup = async (batch) => {
    calls.push([...batch]);
    await new Promise(r => setTimeout(r, 5));
    if (shouldFail) throw new Error('Transient failure');
    return {
      result: batch.map(id => ({ userId: id, displayName: `Actor ${id.slice(-3)}`, userName: `a${id.slice(-3)}` })),
    };
  };

  // 75 standalone 1-ID calls in the same tick coalesce into 2 batches (50 + 25), not 75 requests.
  const ids = Array.from({ length: 75 }, (_, i) => uuid(500 + i));
  const failedResults = await Promise.all(ids.map(id => loadActors([id], { lookup, getGeneration: () => generation })));
  assert.deepEqual(calls.map(b => b.length), [50, 25]);
  assert.ok(failedResults.every(res => Object.keys(res).length === 0));

  // Failed batches are not cached as missing, so retry succeeds in one coalesced batch.
  shouldFail = false;
  const retrySubset = ids.slice(0, 10);
  const retried = await Promise.all(retrySubset.map(id => loadActors([id], { lookup, getGeneration: () => generation })));
  assert.equal(calls.length, 3);
  assert.equal(calls[2].length, 10);
  assert.equal(retried[0][retrySubset[0]].displayName, `Actor ${retrySubset[0].slice(-3)}`);

  // Changing generation before the microtask flushes drops the stale queued lookup.
  const staleCall = loadActors([uuid(999)], { lookup, getGeneration: () => generation });
  generation = 'coalesce-2';
  const staleResult = await staleCall;
  assert.deepEqual(staleResult, {});
  assert.equal(calls.length, 3);
});

test('ADMIN_NAV defines 6 pillars and resolveQuickJump enforces UUID, @username, prefix, and RBAC rules', () => {
  assert.deepEqual(ADMIN_NAV.map(g => g.title), ['overview', 'identity', 'marketplace', 'operations', 'finance', 'governance']);
  const identityPaths = ADMIN_NAV.find(g => g.title === 'identity').items.map(i => i.path);
  assert.deepEqual(identityPaths, ['users', 'providers', 'sanctions']);
  const sampleId = uuid(42);
  assert.equal(resolveQuickJump('vi', sampleId, 'order', token(['ADMIN'])), `/vi/admin/monitoring?orderId=${sampleId}`);
  assert.equal(resolveQuickJump('vi', `order:${sampleId}`, 'dispute', token(['ADMIN'])), `/vi/admin/monitoring?orderId=${sampleId}`);
  assert.equal(resolveQuickJump('vi', 'order:ORD-2026-001', 'order', token(['ADMIN'])), null);
  assert.equal(resolveQuickJump('vi', 'ORD-2026-001', 'order', token(['ADMIN'])), null);
  assert.equal(resolveQuickJump('vi', sampleId, 'dispute', token(['SUPER_ADMIN'])), `/vi/admin/disputes?id=${sampleId}`);
  assert.equal(resolveQuickJump('vi', sampleId, 'user', token(['ADMIN'])), null);
  assert.equal(resolveQuickJump('en', sampleId, 'user', token(['SUPER_ADMIN'])), `/en/admin/users?query=${sampleId}`);
  assert.equal(resolveQuickJump('vi', `user:${sampleId}`, 'order', token(['SUPER_ADMIN'])), `/vi/admin/users?query=${sampleId}`);
  assert.equal(resolveQuickJump('vi', 'user:alice', 'order', token(['SUPER_ADMIN'])), '/vi/admin/users?query=alice');
  assert.equal(resolveQuickJump('vi', '@alice.dev', 'order', token(['SUPER_ADMIN'])), '/vi/admin/users?query=alice.dev');
  assert.equal(resolveQuickJump('vi', '@alice.dev', 'order', token(['ADMIN'])), null);
  assert.equal(resolveQuickJump('vi', '@', 'order', token(['SUPER_ADMIN'])), null);
  assert.equal(resolveQuickJump('vi', 'payouts', 'order', token(['ADMIN'])), '/vi/admin/payouts');
  assert.equal(resolveQuickJump('vi', 'fees', 'order', token(['ADMIN'])), null);
});

test('ReauthDialog isolates callback 401 errors from wrong-password errors and authApi.reauthenticate keeps active token on 401', async (t) => {
  assert.equal(isReauthRequiredError(new ApiError(403, { code: 1034, message: 'Reauth required' })), true);
  assert.equal(isReauthRequiredError(new ApiError(403, { code: 1007, message: 'Forbidden' })), false);
  assert.equal(isReauthRequiredError({ code: 1034 }), true);

  const dict = {
    reauthInvalidPassword: 'WRONG_PASSWORD_MSG',
    reauthMismatchAccount: 'MISMATCH_MSG',
    forbidden: 'FORBIDDEN_MSG',
    failedRequest: 'FAILED_MSG',
  };
  const tr = (k) => dict[k];

  let cleared = false;
  const wrongPw = await runReauthAction({
    userName: 'super',
    password: 'bad',
    reauthenticate: async () => { throw new ApiError(401, { message: 'Unauthorized' }); },
    onAuthSuccess: () => { cleared = true; },
    onReauthenticated: async () => { throw new Error('should not run'); },
    t: tr,
  });
  assert.deepEqual({ ...wrongPw }, { ok: false, stage: 'reauth', error: 'WRONG_PASSWORD_MSG' });
  assert.equal(cleared, false);

  const callback401 = await runReauthAction({
    userName: 'super',
    password: 'good',
    reauthenticate: async () => 'fresh-token',
    onAuthSuccess: () => { cleared = true; },
    onReauthenticated: async () => { throw new ApiError(401, { message: 'Downstream session error' }); },
    t: tr,
  });
  assert.deepEqual({ ...callback401 }, { ok: false, stage: 'callback', error: 'Downstream session error' });
  assert.equal(cleared, true);

  // authApi.reauthenticate must keep the existing accessToken untouched on HTTP 401.
  const store = new Map([['accessToken', 'existing-admin-token']]);
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  t.after(() => {
    setAccessToken(null);
    delete globalThis.localStorage;
  });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ message: 'Authentication rejected' }, { status: 401 }));
  await assert.rejects(() => authApi.reauthenticate('super', 'wrong'), (err) => err instanceof ApiError && err.status === 401);
  assert.equal(getAccessToken(), 'existing-admin-token');

  const shell = readFileSync(new URL('../src/components/admin/AdminShell.tsx', import.meta.url), 'utf8');
  assert.match(shell, /PasswordInput/);
  assert.doesNotMatch(shell, /<main key=\{token\}/);
  const reauth = readFileSync(new URL('../src/components/admin/ReauthDialog.tsx', import.meta.url), 'utf8');
  assert.match(reauth, /PasswordInput/);
  assert.match(reauth, /reauthenticate/);
});
