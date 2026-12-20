import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildCaseFilters } from '../src/components/admin/catalogModerationModel.ts';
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
    if (name === './PasswordInput' || name === '@/components/admin/PasswordInput') return { default: () => null };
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

test('dispute ownership and report target filters reach the correct queues; oversight cannot decide', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => {
    calls.push([path, options.params]);
    return { result: { content: [], totalElements: 0, totalPages: 0 } };
  });
  const draft = { status: 'OPEN', orderId: uuid(5), mine: true, from: '2026-01-01T00:00:00Z', to: '', targetType: 'ORDER' };
  const dispute = buildCaseFilters('disputes', draft, uuid(7));
  assert.equal(dispute.error, null);
  await adminApi.listModerationDisputes(0, dispute.params);
  await adminApi.listModerationReports(0, buildCaseFilters('reports', { ...draft, status: 'PENDING' }, uuid(7)).params);
  assert.deepEqual(calls, [
    ['/trust/admin/disputes', { page: 0, status: 'OPEN', assignedAdminId: uuid(7), orderId: uuid(5), from: '2026-01-01T00:00:00.000Z' }],
    ['/trust/admin/reports', { page: 0, status: 'PENDING', targetType: 'ORDER' }],
  ]);
  assert.ok(buildCaseFilters('disputes', { ...draft, orderId: 'bad' }, uuid(7)).error);
  assert.ok(buildCaseFilters('disputes', { ...draft, to: '2025-01-01' }, uuid(7)).error);
  assert.equal(policy.canMutateAdminSection(token(['SUPER_ADMIN']), 'disputes'), false);
});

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

function createTranslator(dict, namespace) {
  const table = dict?.[namespace] ?? {};
  return (key, values = {}) => {
    const raw = table[key];
    if (typeof raw !== 'string') {
      throw new Error(`Missing i18n key ${namespace}.${key}`);
    }
    return raw.replace(/\{(\w+)\}/g, (_, k) => (values[k] !== undefined ? String(values[k]) : `{${k}}`));
  };
}

test('OrderContextCard renders matching contract and escrow, checklist, evidence and paged history in both locales', async () => {
  const require = createRequire(import.meta.url);
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const source = readFileSync(new URL('../src/components/admin/OrderContextCard.tsx', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const orderId = uuid(20);
  const order = { orderId, orderNumber: 'ORD-20', clientId: uuid(21), providerId: uuid(22), currency: 'VND', paymentMethod: 'CASH', totalAmount: 100 };
  const detail = { order, snapshot: { serviceSnapshot: { title: 'Signed service' } },
    inputChecklist: { requirements: 'Measurements' }, workEvidences: [{ workEvidenceId: 'file', phase: 'BEFORE_WORK' }],
    latestTimer: { remainingSeconds: 420, pausedAt: '2026-01-01T00:00:00Z' } };
  const escrow = { escrowAccountId: 'esc', orderId, status: 'FROZEN', heldAmount: 100, currency: 'VND' };
  let tab;
  let locale;
  let dict;
  let loadDetail;
  let loadEscrow;
  let loadHistory;
  let otherOrder = false;
  const calls = [];
  const api = {
    getOrder: async id => { calls.push(['order', id]); return { result: detail }; },
    listEscrows: async params => { calls.push(['escrow', params.orderId, params.page]); return { result: { content: [otherOrder ? { ...escrow, orderId: uuid(25) } : escrow] } }; },
    getOrderHistory: async (id, page) => { calls.push(['history', id, page]); return { result: { data: [] } }; },
  };
  const fragment = ({ children }) => React.createElement(React.Fragment, null, children);
  const mockedRequire = name => {
    if (name === 'react') return { ...React, useState: initial => React.useState(initial === 'orderOverview' ? tab : initial) };
    if (name === 'next-intl') return { useTranslations: ns => createTranslator(dict, ns), useLocale: () => locale };
    if (name === '@/components/shell/backend') return { adminApi: api };
    if (name === './ui') return {
      cx: () => '', ListState: () => null, ActorBadge: ({ id }) => id, StatusBadge: ({ status }) => status,
      AdminTable: fragment, formatMoney: (_locale, amount) => String(amount ?? ''), formatDate: value => value ?? '—',
      useAdminArray: loader => { loadDetail = loader; return { items: [detail] }; },
      useAdminList: loader => {
        if (tab === 'history') loadHistory = loader;
        else loadEscrow = loader;
        return { items: tab === 'history' ? [] : [escrow] };
      },
    };
    if (name.endsWith('.css')) return { default: {} };
    return require(name);
  };
  const mod = { exports: {} };
  vm.runInNewContext(compiled, { exports: mod.exports, require: mockedRequire });
  for (locale of ['en', 'vi']) {
    dict = JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), 'utf8'));
    const render = value => {
      tab = value;
      return renderToStaticMarkup(React.createElement(mod.exports.default, { orderId }));
    };
    const overview = render('orderOverview');
    for (const value of ['Signed service', 'FROZEN', 'CASH', uuid(21), uuid(22)]) assert.ok(overview.includes(value));
    const inputs = render('orderInputs');
    assert.match(inputs, /Measurements/);
    assert.match(inputs, /BEFORE_WORK/);
    assert.match(render('orderTimer'), /420/);
    render('history');
  }
  await Promise.all([loadDetail(), loadEscrow(0), loadHistory(2)]);
  assert.deepEqual(calls, [['order', orderId], ['escrow', orderId, 0], ['history', orderId, 2]]);
  otherOrder = true;
  await assert.rejects(loadEscrow(0));
});

async function loadDashboardSsr({ roles, locale = 'vi' }) {
  const require = createRequire(import.meta.url);
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const dict = JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), 'utf8'));
  const authToken = token(roles);

  const compileTsModule = (relPath, customRequire) => {
    const source = readFileSync(new URL(relPath, import.meta.url), 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    const mod = { exports: {} };
    vm.runInNewContext(compiled, {
      exports: mod.exports,
      module: mod,
      require: customRequire,
      Intl,
      URL,
      console,
      Promise,
    });
    return mod.exports;
  };

  const stylesProxy = new Proxy({}, { get: (_, prop) => String(prop) });
  const tr = createTranslator(dict, 'adminOperations');

  const uiStubs = {
    cx: (...xs) => xs.filter(Boolean).join(' '),
    formatMoney: (loc, amount, currency = 'VND') =>
      amount == null ? '—' : new Intl.NumberFormat(loc, { style: 'currency', currency }).format(amount),
    errorMessage: (err, tFn) => (err instanceof ApiError && err.status === 403 ? tFn('forbidden') : err instanceof Error ? err.message : tFn('failedRequest')),
    PageHeader: ({ title, sub, children }) =>
      React.createElement('header', { 'data-testid': 'page-header' },
        React.createElement('h1', null, title),
        sub ? React.createElement('p', null, sub) : null,
        children ?? null),
    Notice: ({ tone, children }) =>
      React.createElement('div', { role: tone === 'error' ? 'alert' : 'status', 'data-tone': tone ?? 'info' }, children),
    KpiCard: ({ label, value, hint, href, tone }) => {
      const inner = [
        React.createElement('span', { key: 'l' }, label),
        React.createElement('span', { key: 'v' }, value),
        hint ? React.createElement('span', { key: 'h' }, hint) : null,
      ];
      return href
        ? React.createElement('a', { href, 'data-tone': tone ?? 'default' }, inner)
        : React.createElement('div', { 'data-tone': tone ?? 'default' }, inner);
    },
  };

  let commandCenterModelCache;
  const resolveMocked = (name) => {
    if (name === 'react') return React;
    if (name === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (name === 'next/link') {
      return { __esModule: true, default: ({ href, children, ...rest }) => React.createElement('a', { href, ...rest }, children) };
    }
    if (name === 'next/navigation') {
      return { useParams: () => ({ locale }) };
    }
    if (name === 'next-intl') {
      return { useTranslations: (ns) => createTranslator(dict, ns) };
    }
    if (name === 'lucide-react') {
      return new Proxy({}, {
        get: (_, iconName) => {
          if (iconName === '__esModule') return true;
          return ({ size, ...rest }) =>
            React.createElement('svg', { 'data-icon': String(iconName), width: size, height: size, ...rest });
        },
      });
    }
    if (name === '@/components/shell/backend') {
      return { adminApi, useAuthToken: () => authToken, ApiError };
    }
    if (name === '@/components/admin/adminPolicy' || name === './adminPolicy.js') {
      return policy;
    }
    if (name === '@/components/admin/adminNav') {
      return { ADMIN_NAV, adminHref: (loc, path) => (path ? `/${loc}/admin/${path}` : `/${loc}/admin`) };
    }
    if (name === '@/components/admin/ui') {
      return uiStubs;
    }
    if (name === '@/components/admin/commandCenterModel') {
      if (!commandCenterModelCache) {
        commandCenterModelCache = compileTsModule('../src/components/admin/commandCenterModel.ts', resolveMocked);
      }
      return commandCenterModelCache;
    }
    if (name.endsWith('.css')) return { default: stylesProxy };
    return require(name);
  };

  const pageMod = compileTsModule('../src/app/[locale]/admin/page.tsx', resolveMocked);
  const AdminDashboardPage = pageMod.default;
  const html = renderToStaticMarkup(React.createElement(AdminDashboardPage));
  return { html, tr };
}

test('commandCenterModel fetches 6 stats sources with partial-failure isolation and builds role-aware queues, KPIs, and guides', async () => {
  const model = await import('../src/components/admin/commandCenterModel.ts');
  assert.deepEqual([...model.STATS_SOURCES], ['identity', 'catalog', 'job', 'order', 'payment', 'trust']);

  const samplePayloads = {
    identity: {
      totalUsers: 1200,
      activeUsers: 1150,
      disabledUsers: 50,
      pendingProviders: 4,
      verifiedProviders: 90,
      suspendedProviders: 2,
      pendingVerifications: 3,
      pendingSanctionAppeals: 1,
      pendingScoreReviews: 2,
      openSecuritySupport: 5,
    },
    catalog: {
      totalCategories: 18,
      totalServices: 240,
      publishedServices: 210,
      hiddenServices: 3,
    },
    job: {
      totalJobs: 85,
      openJobs: 60,
      hiddenJobs: 2,
    },
    order: {
      totalOrders: 500,
      inProgressOrders: 40,
      deliveredOrders: 15,
      completedOrders: 420,
      cancelledOrders: 25,
      inputSupportCount: 2,
      revisionSupportCount: 1,
      previewSupportCount: 3,
    },
    payment: {
      holdingEscrowCount: 32,
      holdingEscrowAmount: 45000000,
      frozenEscrowCount: 2,
      frozenEscrowAmount: 3500000,
      requestedPayoutCount: 6,
      requestedPayoutAmount: 12000000,
      unknownPayoutCount: 1,
      reconciliationCaseCount: 2,
      outstandingFeeCount: 4,
      outstandingFeeAmount: 850000,
      financiallyRestrictedProviders: 2,
      collectedPlatformFeeAmount: 19500000,
    },
    trust: {
      openDisputes: 5,
      underReviewDisputes: 3,
      needsReconciliationDecisions: 2,
      pendingReports: 7,
      reviewingReports: 2,
      hiddenReviews: 4,
      pendingRewardReviews: 3,
      openOnsiteIncidents: 1,
    },
  };

  const requested = [];
  const partialStats = await model.loadAllAdminStats(async (service) => {
    requested.push(service);
    if (service === 'payment') {
      throw new ApiError(503, { message: 'Payment stats unavailable' });
    }
    return { result: samplePayloads[service] };
  });

  assert.deepEqual(requested, ['identity', 'catalog', 'job', 'order', 'payment', 'trust']);
  assert.equal(partialStats.order.status, 'ok');
  assert.equal(partialStats.order.data.completedOrders, 420);
  assert.equal(partialStats.payment.status, 'error');
  assert.equal(partialStats.payment.error, 'Payment stats unavailable');

  const fullStats = await model.loadAllAdminStats(async (service) => ({ result: samplePayloads[service] }));
  const adminToken = token(['ADMIN']);
  const superToken = token(['SUPER_ADMIN']);
  const dualToken = token(['ADMIN', 'SUPER_ADMIN']);

  const adminKpis = model.buildFinancialKpis(fullStats, adminToken);
  assert.deepEqual(adminKpis.map(k => k.key), ['completedOrders', 'holdingEscrow', 'frozenEscrow', 'collectedPlatformFee', 'outstandingFee']);
  assert.equal(adminKpis.find(k => k.key === 'collectedPlatformFee').path, 'escrow');
  assert.equal(adminKpis.find(k => k.key === 'outstandingFee').tone, 'danger');
  assert.equal(adminKpis.find(k => k.key === 'frozenEscrow').tone, 'warning');

  const superKpis = model.buildFinancialKpis(fullStats, superToken);
  assert.equal(superKpis.find(k => k.key === 'collectedPlatformFee').path, 'fees');
  assert.equal(superKpis.find(k => k.key === 'outstandingFee').path, 'fees');

  const adminQueues = model.buildActionQueues(fullStats, adminToken);
  const adminQueueKeys = adminQueues.flatMap(g => g.items.map(i => i.key));
  assert.ok(adminQueueKeys.includes('openDisputes'));
  assert.ok(adminQueueKeys.includes('needsReconciliationDecisions'));
  assert.ok(adminQueueKeys.includes('inputSupportCount'));
  assert.ok(adminQueueKeys.includes('openOnsiteIncidents'));
  assert.ok(adminQueueKeys.includes('pendingReports'));
  assert.ok(adminQueueKeys.includes('requestedPayoutCount'));
  assert.ok(adminQueueKeys.includes('reconciliationCaseCount'));
  assert.ok(adminQueueKeys.includes('escrowHoldings'));
  assert.equal(adminQueues.some(g => g.key === 'identityAndGovernance'), false);
  for (const blocked of ['pendingProviders', 'pendingVerifications', 'pendingSanctionAppeals', 'pendingScoreReviews', 'openSecuritySupport']) {
    assert.equal(adminQueueKeys.includes(blocked), false, `ADMIN must not see ${blocked}`);
  }
  const sagaCard = adminQueues.flatMap(g => g.items).find(i => i.key === 'needsReconciliationDecisions');
  assert.equal(sagaCard.tone, 'danger');
  assert.equal(adminQueues.flatMap(g => g.items).find(i => i.key === 'openDisputes').tone, 'warning');

  const superQueues = model.buildActionQueues(fullStats, superToken);
  const superQueueKeys = superQueues.flatMap(g => g.items.map(i => i.key));
  for (const gov of ['pendingProviders', 'pendingVerifications', 'pendingSanctionAppeals', 'pendingScoreReviews', 'openSecuritySupport']) {
    assert.ok(superQueueKeys.includes(gov), `SUPER_ADMIN should see ${gov}`);
  }
  assert.equal(superQueues.find(g => g.key === 'disputesAndDecisions').readOnly, true);
  assert.equal(superQueues.find(g => g.key === 'identityAndGovernance').readOnly, false);

  const dualQueues = model.buildActionQueues(fullStats, dualToken);
  assert.equal(dualQueues.find(g => g.key === 'disputesAndDecisions').readOnly, false);
  assert.equal(dualQueues.find(g => g.key === 'identityAndGovernance').readOnly, false);

  const health = model.buildServiceHealth(partialStats);
  assert.equal(health.length, 6);
  assert.equal(health.find(h => h.service === 'payment').status, 'error');
  assert.equal(health.filter(h => h.status === 'ok').length, 5);

  assert.equal(model.resolveGuideMode(['ADMIN']), 'admin');
  assert.equal(model.resolveGuideMode(['SUPER_ADMIN']), 'superAdmin');
  assert.equal(model.resolveGuideMode(['ADMIN', 'SUPER_ADMIN']), 'dual');
  assert.equal(model.resolveGuideMode([]), 'none');
});

test('AdminDashboardPage SSR renders role-aware action queues, 6 service health chips, and dynamic guide without misleading Provider copy for ADMIN', async () => {
  const { html: adminViHtml } = await loadDashboardSsr({ roles: ['ADMIN'], locale: 'vi' });

  for (const allowedHref of [
    '/vi/admin/disputes',
    '/vi/admin/reports',
    '/vi/admin/order-support',
    '/vi/admin/payouts',
    '/vi/admin/reconciliation',
    '/vi/admin/escrow',
    '/vi/admin/jobs',
    '/vi/admin/services',
    '/vi/admin/reward-reviews',
  ]) {
    assert.match(adminViHtml, new RegExp(allowedHref.replace(/\//g, '\\/')), `ADMIN HTML should link to ${allowedHref}`);
  }

  for (const blockedHref of [
    '/vi/admin/providers',
    '/vi/admin/verifications',
    '/vi/admin/users',
    '/vi/admin/sanctions',
    '/vi/admin/score-reviews',
    '/vi/admin/support',
    '/vi/admin/fees',
  ]) {
    assert.doesNotMatch(adminViHtml, new RegExp(blockedHref.replace(/\//g, '\\/')), `ADMIN HTML must not link to ${blockedHref}`);
  }

  // Must remove the misleading hardcoded "Quản lý Provider" / "Quy trình duyệt Provider" guide for ADMIN.
  assert.doesNotMatch(adminViHtml, /Quản lý Provider|Quy trình duyệt Provider|Làm Provider/);
  for (const svc of ['identity', 'catalog', 'job', 'order', 'payment', 'trust']) {
    assert.match(adminViHtml, new RegExp(`data-service="${svc}"`), `Health chip rendered for ${svc}`);
  }
  assert.match(adminViHtml, /data-guide-mode="admin"/);

  const { html: superViHtml } = await loadDashboardSsr({ roles: ['SUPER_ADMIN'], locale: 'vi' });
  for (const govHref of [
    '/vi/admin/providers',
    '/vi/admin/verifications',
    '/vi/admin/sanctions',
    '/vi/admin/score-reviews',
    '/vi/admin/support',
    '/vi/admin/fees',
  ]) {
    assert.match(superViHtml, new RegExp(govHref.replace(/\//g, '\\/')), `SUPER_ADMIN HTML should link to ${govHref}`);
  }
  assert.match(superViHtml, /data-guide-mode="superAdmin"/);

  const { html: dualEnHtml } = await loadDashboardSsr({ roles: ['ADMIN', 'SUPER_ADMIN'], locale: 'en' });
  assert.match(dualEnHtml, /\/en\/admin\/disputes/);
  assert.match(dualEnHtml, /\/en\/admin\/providers/);
  assert.match(dualEnHtml, /data-guide-mode="dual"/);
});

test('identityWorkspaceModel covers D09 bands, sanction filters/payloads, financial restriction, KYC aggregation, and account unlock/reauth recovery', async (t) => {
  const model = await import('../src/components/admin/identityWorkspaceModel.ts');

  assert.deepEqual([...model.USER_STATUS_FILTERS], ['ALL', 'ACTIVE', 'DISABLE']);
  assert.deepEqual([...model.USER_ROLE_FILTERS], ['ALL', 'CLIENT', 'PROVIDER', 'ADMIN', 'SUPER_ADMIN']);
  assert.deepEqual([...model.PROVIDER_STATUS_FILTERS], ['ALL', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED']);
  assert.deepEqual([...model.SANCTION_SCOPES], ['PROVIDER', 'ACCOUNT', 'SECURITY']);

  // D09 reputation bands
  assert.deepEqual(model.getReputationBand(95, 10), { key: 'band80', maxOrders: 5, tone: 'success', isNew: false });
  assert.deepEqual(model.getReputationBand(85, 2), { key: 'band80New', maxOrders: 1, tone: 'success', isNew: true });
  assert.deepEqual(model.getReputationBand(72, 10), { key: 'band60', maxOrders: 3, tone: 'info', isNew: false });
  assert.deepEqual(model.getReputationBand(45, 5), { key: 'band40', maxOrders: 2, tone: 'warning', isNew: false });
  assert.deepEqual(model.getReputationBand(25, 5), { key: 'band20', maxOrders: 1, tone: 'warning', isNew: false });
  assert.deepEqual(model.getReputationBand(12, 5), { key: 'band5', maxOrders: 0, tone: 'danger', isNew: false });
  assert.deepEqual(model.getReputationBand(2, 5), { key: 'band0', maxOrders: 0, tone: 'danger', isNew: false });
  assert.deepEqual(model.getReputationBand(null, 0), { key: 'unknown', maxOrders: null, tone: 'default', isNew: true });

  // Sanction status & filter query builder
  const now = Date.parse('2026-12-18T12:00:00Z');
  assert.equal(model.getSanctionStatus({ effectiveAt: '2026-12-18T10:00:00Z', expiresAt: null, revokedAt: null }, now), 'ACTIVE');
  assert.equal(model.getSanctionStatus({ effectiveAt: '2026-12-18T10:00:00Z', revokedAt: '2026-12-18T11:00:00Z' }, now), 'REVOKED');
  assert.equal(model.getSanctionStatus({ effectiveAt: '2026-12-17T10:00:00Z', expiresAt: '2026-12-18T11:59:59Z' }, now), 'EXPIRED');
  assert.equal(model.getSanctionStatus({ effectiveAt: '2026-12-19T10:00:00Z', expiresAt: null }, now), 'SCHEDULED');

  assert.deepEqual(
    model.buildSanctionsQueryParams({ status: 'ACTIVE', scope: 'ALL', providerId: '', page: 1, size: 15 }),
    { activeOnly: true, page: 1, size: 15 },
  );
  assert.deepEqual(
    model.buildSanctionsQueryParams({ status: 'ALL', scope: 'SECURITY', providerId: uuid(9), page: 0, size: 20 }),
    { scope: 'SECURITY', providerId: uuid(9), page: 0, size: 20 },
  );

  // Sanction payload validation (indefinite vs timed)
  assert.deepEqual(
    model.buildSanctionPayload({
      scope: 'PROVIDER',
      reason: ' Repeated no-show ',
      reference: ' CASE-42 ',
      expiryMode: 'INDEFINITE',
      expiresAt: '',
      nowIso: '2026-12-18T12:00:00.000Z',
    }),
    {
      scope: 'PROVIDER',
      reason: 'Repeated no-show',
      reference: 'CASE-42',
      effectiveAt: '2026-12-18T12:00:00.000Z',
      expiresAt: null,
    },
  );
  assert.equal(
    model.buildSanctionPayload({
      scope: 'ACCOUNT',
      reason: 'Fraud check',
      reference: 'CASE-43',
      expiryMode: 'TIMED',
      expiresAt: '2026-12-25T12:00:00.000Z',
      nowIso: '2026-12-18T12:00:00.000Z',
    })?.expiresAt,
    '2026-12-25T12:00:00.000Z',
  );
  assert.equal(
    model.buildSanctionPayload({
      scope: 'ACCOUNT',
      reason: 'Expired date',
      reference: 'CASE-44',
      expiryMode: 'TIMED',
      expiresAt: '2026-12-17T12:00:00.000Z',
      nowIso: '2026-12-18T12:00:00.000Z',
    }),
    null,
  );
  assert.equal(
    model.buildSanctionPayload({ scope: 'INVALID', reason: 'x', reference: 'y', expiryMode: 'INDEFINITE' }),
    null,
  );

  // Financial restriction handles both ProviderProfileResponse and AdminActorSummaryResponse field names
  assert.equal(model.isProviderFinanciallyRestricted({ financiallyRestricted: true }, null), true);
  assert.equal(model.isProviderFinanciallyRestricted({ isFinanciallyRestricted: true }, null), true);
  assert.equal(model.isProviderFinanciallyRestricted({ financiallyRestricted: false }, { isFinanciallyRestricted: true }), false);
  assert.equal(model.isProviderFinanciallyRestricted(null, { isFinanciallyRestricted: true }), true);
  assert.equal(model.isProviderFinanciallyRestricted({}, {}), false);

  // KYC verification uses the provider-scoped endpoint and follows its pages.
  const targetPid = uuid(77);
  const kycCalls = [];
  const kycRes = await model.fetchVerificationsForProvider(
    targetPid,
    async (providerId, { page, size }) => {
      kycCalls.push({ providerId, page, size });
      return { result: { totalPages: 2, data: [{
        providerVerificationId: `v-${page + 1}`,
        providerProfileId: providerId,
        verificationStatus: page === 0 ? 'PENDING' : 'VERIFIED',
      }] } };
    },
  );
  assert.deepEqual(kycCalls, [{ providerId: targetPid, page: 0, size: 100 }, { providerId: targetPid, page: 1, size: 100 }]);
  assert.deepEqual(kycRes.items.map(v => v.providerVerificationId), ['v-1', 'v-2']);
  assert.equal(kycRes.partialError, false);

  // Account action execution + 1034 re-auth recovery preserves draft and reason
  const sent = [];
  let reauthAttempts = 0;
  t.mock.method(axiosClient, 'post', async (path, body) => {
    sent.push(['POST', path, body]);
    if (path.endsWith('/unlock') && reauthAttempts === 0) {
      reauthAttempts += 1;
      throw new ApiError(403, { code: 1034, message: 'Reauth required' });
    }
    return { code: 1000, result: {} };
  });
  t.mock.method(axiosClient, 'delete', async (path, options) => {
    sent.push(['DELETE', path, options?.data]);
    return { code: 1000, result: {} };
  });
  t.mock.method(axiosClient, 'put', async (path, body) => {
    sent.push(['PUT', path, body]);
    return { code: 1000, result: {} };
  });

  const disabledUser = {
    userId: uuid(10),
    userName: 'locked_user',
    firstName: 'An',
    lastName: 'Nguyen',
    email: 'an@example.com',
    phone: '0912345678',
    status: 'DISABLE',
    version: 4,
  };
  const unlockPayload = { reason: '  Identity confirmed via support  ', draft: { firstName: 'An', lastName: 'Nguyen', email: 'an@example.com', phone: '0912345678' } };

  // First unlock fails with 1034 and signals reauthRequired without losing reason/draft
  await assert.rejects(
    () => model.executeAccountAction({ user: disabledUser, action: 'unlock' }, unlockPayload, adminApi),
    (err) => isReauthRequiredError(err),
  );
  // After re-auth, retrying with preserved state succeeds and hits POST /identity/users/{id}/unlock
  await model.executeAccountAction({ user: disabledUser, action: 'unlock' }, unlockPayload, adminApi);
  await model.executeAccountAction(
    { user: { ...disabledUser, status: 'ACTIVE', version: 5 }, action: 'lock' },
    { reason: 'Policy violation', draft: unlockPayload.draft },
    adminApi,
  );
  await adminApi.revokeSanction(uuid(20), uuid(30), { reason: 'Appeal approved', expectedVersion: 2 });

  assert.deepEqual(sent, [
    ['POST', `/identity/users/${uuid(10)}/unlock`, { reason: 'Identity confirmed via support', version: 4 }],
    ['POST', `/identity/users/${uuid(10)}/unlock`, { reason: 'Identity confirmed via support', version: 4 }],
    ['DELETE', `/identity/users/${uuid(10)}`, { reason: 'Policy violation', version: 5 }],
    ['POST', `/identity/providers/${uuid(20)}/sanctions/${uuid(30)}/revoke`, { reason: 'Appeal approved', expectedVersion: 2 }],
  ]);
});

test('Task 9 pages & workspaces uphold Next.js exports, zero uiCopy hashes, no security-support leak, and zero hardcoded Vietnamese copy', () => {
  const files = [
    '../src/app/[locale]/admin/users/page.tsx',
    '../src/app/[locale]/admin/providers/page.tsx',
    '../src/app/[locale]/admin/verifications/page.tsx',
    '../src/components/admin/AdminProvidersWorkspace.tsx',
    '../src/components/admin/ProviderPicker.tsx',
    '../src/components/admin/AdminSanctions.tsx',
    '../src/components/admin/AdminScoreReviews.tsx',
    '../src/components/admin/identityWorkspaceModel.ts',
  ];
  const VIETNAMESE_COPY_RE = /[À-ÖØ-öø-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;

  const sources = Object.fromEntries(files.map(f => [f, readFileSync(new URL(f, import.meta.url), 'utf8')]));

  for (const [file, src] of Object.entries(sources)) {
    assert.doesNotMatch(src, /uiCopy\s*\(/, `${file} must not use uiCopy hash keys`);
    const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const ast = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind);
    const bad = [];
    const visit = (node) => {
      let value;
      if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
        value = node.text;
      }
      if (value && VIETNAMESE_COPY_RE.test(value)) {
        bad.push(`${file}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}: ${value.trim()}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
    assert.deepEqual(bad, [], `Hardcoded Vietnamese text found in ${file}`);
  }

  // Next.js App Router pages only export default
  for (const page of [
    '../src/app/[locale]/admin/users/page.tsx',
    '../src/app/[locale]/admin/providers/page.tsx',
    '../src/app/[locale]/admin/verifications/page.tsx',
  ]) {
    const src = sources[page];
    const exports = src.match(/export\s+(?!default\b)(?:async\s+)?(?:function|const|let|var|class)\s+\w+/g) ?? [];
    assert.deepEqual(exports, [], `${page} must only export default`);
    assert.match(src, /Suspense/, `${page} must wrap client query reader in Suspense`);
  }

  // Users page integrates ReauthDialog, unlockUser, status/role filters, and User 360 drawer
  assert.match(sources['../src/app/[locale]/admin/users/page.tsx'], /ReauthDialog/);
  assert.match(sources['../src/app/[locale]/admin/users/page.tsx'], /isReauthRequiredError/);
  assert.match(sources['../src/app/[locale]/admin/users/page.tsx'], /unlockUser|executeAccountAction/);
  assert.match(sources['../src/app/[locale]/admin/users/page.tsx'], /listOrders/);
  assert.match(sources['../src/app/[locale]/admin/users/page.tsx'], /Drawer/);
  assert.match(sources['../src/app/[locale]/admin/users/page.tsx'], /useSearchParams/);

  // Providers workspace handles both tabs, D09, financiallyRestricted, and objectURL revocation
  assert.match(sources['../src/app/[locale]/admin/providers/page.tsx'], /AdminProvidersWorkspace/);
  assert.match(sources['../src/app/[locale]/admin/verifications/page.tsx'], /AdminProvidersWorkspace/);
  assert.match(sources['../src/components/admin/AdminProvidersWorkspace.tsx'], /getReputation/);
  assert.match(sources['../src/components/admin/AdminProvidersWorkspace.tsx'], /getSanctions/);
  assert.match(sources['../src/components/admin/AdminProvidersWorkspace.tsx'], /isProviderFinanciallyRestricted/);
  assert.match(sources['../src/components/admin/AdminProvidersWorkspace.tsx'], /URL\.revokeObjectURL/);
  assert.match(sources['../src/components/admin/AdminProvidersWorkspace.tsx'], /Drawer/);

  // Sanctions hub removes security-support, embeds AdminScoreReviews, uses ProviderPicker & ActorBadge & revokeSanction
  assert.doesNotMatch(sources['../src/components/admin/AdminSanctions.tsx'], /securitySupport|security-support/);
  assert.match(sources['../src/components/admin/AdminSanctions.tsx'], /listSanctions/);
  assert.match(sources['../src/components/admin/AdminSanctions.tsx'], /revokeSanction/);
  assert.match(sources['../src/components/admin/AdminSanctions.tsx'], /ProviderPicker/);
  assert.match(sources['../src/components/admin/AdminSanctions.tsx'], /ActorBadge/);
  assert.match(sources['../src/components/admin/AdminSanctions.tsx'], /AdminScoreReviews/);
  assert.match(sources['../src/components/admin/AdminSanctions.tsx'], /approveRecovery/);
  assert.match(sources['../src/components/admin/AdminSanctions.tsx'], /completeRecovery/);
  assert.match(sources['../src/components/admin/AdminSanctions.tsx'], /initializeProviderReputation/);
  assert.match(sources['../src/components/admin/AdminScoreReviews.tsx'], /ScoreReviewHistory/);
  assert.match(sources['../src/components/admin/AdminScoreReviews.tsx'], /retry/);
});

test('Task 9 Round 1 fixes: dialogError visibility, separate drawer errors, error/empty mutual exclusion, URL reset sync, and Escape drawer guards', async () => {
  const model = await import('../src/components/admin/identityWorkspaceModel.ts');

  // URL param sync helper clears query on reset/empty and updates status cleanly
  const afterReset = model.buildProviderWorkspaceUrlParams('status=PENDING&query=acme', { status: 'ALL', query: null });
  assert.equal(afterReset.get('status'), 'ALL');
  assert.equal(afterReset.has('query'), false);

  const afterBlank = model.buildProviderWorkspaceUrlParams('status=VERIFIED&query=old', { query: '   ' });
  assert.equal(afterBlank.get('status'), 'VERIFIED');
  assert.equal(afterBlank.has('query'), false);

  const afterSearch = model.buildProviderWorkspaceUrlParams('status=VERIFIED', { query: ' beta ' });
  assert.equal(afterSearch.toString(), 'status=VERIFIED&query=beta');

  // Stacked Escape/close guard on drawers
  assert.equal(model.shouldCloseDrawer({ hasDialogOpen: false, busy: false }), true);
  assert.equal(model.shouldCloseDrawer({ hasDialogOpen: true, busy: false }), false);
  assert.equal(model.shouldCloseDrawer({ hasDialogOpen: false, busy: true }), false);
  assert.equal(model.shouldCloseDrawer({ hasDialogOpen: true, busy: true }), false);

  // Error/empty mutual exclusion helper
  assert.equal(model.shouldShowEmptyState({ loading: false, error: null, count: 0 }), true);
  assert.equal(model.shouldShowEmptyState({ loading: false, error: 'boom', count: 0 }), false);
  assert.equal(model.shouldShowEmptyState({ loading: false, error: true, count: 0 }), false);
  assert.equal(model.shouldShowEmptyState({ loading: true, error: null, count: 0 }), false);
  assert.equal(model.shouldShowEmptyState({ loading: false, error: null, count: 2 }), false);

  // Source wiring checks for all 4 review findings
  const sanctionsSrc = readFileSync(new URL('../src/components/admin/AdminSanctions.tsx', import.meta.url), 'utf8');
  const scoreSrc = readFileSync(new URL('../src/components/admin/AdminScoreReviews.tsx', import.meta.url), 'utf8');
  const usersSrc = readFileSync(new URL('../src/app/[locale]/admin/users/page.tsx', import.meta.url), 'utf8');
  const providersSrc = readFileSync(new URL('../src/components/admin/AdminProvidersWorkspace.tsx', import.meta.url), 'utf8');

  // (1) SanctionAppealsTab renders dialogError inside ConfirmDialog, handles stale transition, clears on cancel
  assert.match(sanctionsSrc, /dialogError\s*&&\s*<Notice tone="error">\{dialogError\}<\/Notice>/);
  assert.match(sanctionsSrc, /INVALID_STATE_TRANSITION/);
  assert.match(sanctionsSrc, /setDialogError\(null\);\s*setDecision\(null\);/);
  assert.match(sanctionsSrc, /shouldCloseDrawer\(\{\s*hasDialogOpen:\s*Boolean\(revokeTarget\),\s*busy:\s*creating \|\| revoking/);

  // (2) Separate client/provider order errors & error suppressing empty state across all drawers/score reviews
  assert.match(scoreSrc, /empty=\{!loading && !error && rows\.length === 0\}/);
  assert.match(usersSrc, /clientOrdersError/);
  assert.match(usersSrc, /providerOrdersError/);
  assert.doesNotMatch(usersSrc, /\bordersError\b/);
  assert.match(usersSrc, /shouldShowEmptyState\(\{[\s\S]*error:\s*state\.clientOrdersError/);
  assert.match(usersSrc, /shouldShowEmptyState\(\{[\s\S]*error:\s*state\.providerOrdersError/);
  assert.match(providersSrc, /shouldShowEmptyState\(\{[\s\S]*error:\s*state\.sanctionsError/);
  assert.match(providersSrc, /shouldShowEmptyState\(\{[\s\S]*error:\s*state\.kycPartial/);
  assert.match(providersSrc, /state\.reputationError\s*\?\s*\(\s*<Notice tone="error">/);

  // (3) Providers workspace derives filters from URL and clears query on reset
  assert.match(providersSrc, /buildProviderWorkspaceUrlParams\(searchParams\.toString\(\), patch\)/);
  assert.match(providersSrc, /updateUrlParams\(\{\s*status:\s*"ALL",\s*query:\s*null\s*\}\)/);
  assert.match(providersSrc, /updateUrlParams\(\{\s*query:\s*searchText\.trim\(\)\s*\|\|\s*null\s*\}\)/);

  // (4) Escape / close guards on User360Drawer and Provider360Drawer
  assert.match(usersSrc, /shouldCloseDrawer\(\{\s*hasDialogOpen:\s*Boolean\(selection \|\| reauthOpen\),\s*busy\s*\}\)/);
  assert.match(providersSrc, /shouldCloseDrawer\(\{\s*hasDialogOpen:\s*Boolean\(pendingProfile \|\| pendingKyc\),\s*busy\s*\}\)/);

  // SSR smoke test: AdminProvidersWorkspace reflects URL query/status changes immediately
  const require = createRequire(import.meta.url);
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const dict = JSON.parse(readFileSync(new URL('../src/dictionaries/en.json', import.meta.url), 'utf8'));
  const stylesProxy = new Proxy({}, { get: (_, prop) => String(prop) });
  const renderWorkspace = (qs) => {
    const sp = new URLSearchParams(qs);
    const compileTs = (relPath, customRequire) => {
      const source = readFileSync(new URL(relPath, import.meta.url), 'utf8');
      const compiled = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
      }).outputText;
      const mod = { exports: {} };
      vm.runInNewContext(compiled, { exports: mod.exports, module: mod, require: customRequire, URL, URLSearchParams, Intl, Promise, console });
      return mod.exports;
    };
    const mockedRequire = (name) => {
      if (name === 'react') return React;
      if (name === 'react/jsx-runtime') return require('react/jsx-runtime');
      if (name === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }) => React.createElement('a', { href, ...rest }, children) };
      if (name === 'next/navigation') return { useRouter: () => ({ replace: () => {} }), usePathname: () => '/en/admin/providers', useSearchParams: () => sp };
      if (name === 'next-intl') return { useTranslations: (ns) => createTranslator(dict, ns), useLocale: () => 'en' };
      if (name === 'lucide-react') return new Proxy({}, { get: (_, icon) => (icon === '__esModule' ? true : () => null) });
      if (name === '@/components/shell/backend') return { adminApi, trustApi: { getReputation: async () => ({}), getSanctions: async () => ({ result: [] }) }, joinFullName: () => '' };
      if (name === '@/components/ui') return {
        DataTable: ({ children }) => React.createElement('table', null, React.createElement('tbody', null, children)),
      };
      if (name === './identityWorkspaceModel') return model;
      if (name === './ui') return {
        cx: (...xs) => xs.filter(Boolean).join(' '),
        errorMessage: (e) => String(e),
        formatDate: (v) => String(v ?? '—'),
        shortId: (v) => String(v ?? '—'),
        downloadAdminFile: () => {},
        VERIFICATION_TRANSITIONS: {},
        ActorBadge: () => null,
        AdminTable: () => null,
        ConfirmDialog: () => null,
        Drawer: () => null,
        FilterBar: ({ children }) => React.createElement('form', null, children),
        ListState: () => null,
        Notice: ({ children }) => React.createElement('div', null, children),
        PageHeader: ({ title }) => React.createElement('h1', null, title),
        Pagination: () => null,
        StatusBadge: () => null,
        useAdminArray: () => ({ items: [], loading: false, error: null, reload: () => {} }),
        useAdminList: () => ({ items: [], loading: false, error: null, page: 0, totalPages: 0, totalElements: 0, setPage: () => {}, reload: () => {} }),
      };
      if (name.endsWith('.css')) return { default: stylesProxy };
      return require(name);
    };
    const mod = compileTs('../src/components/admin/AdminProvidersWorkspace.tsx', mockedRequire);
    return renderToStaticMarkup(React.createElement(mod.default, { initialTab: 'profiles' }));
  };

  const verifiedHtml = renderWorkspace('status=VERIFIED&query=acme');
  assert.match(verifiedHtml, /value="acme"/);
  assert.match(verifiedHtml, /aria-selected="true"[^>]*>Verified</);

  const pendingHtml = renderWorkspace('status=PENDING&query=beta');
  assert.match(pendingHtml, /value="beta"/);
  assert.match(pendingHtml, /aria-selected="true"[^>]*>Pending</);
});

test('catalogModerationModel builds hierarchical category tree, filters with auto-expand, guards cycles, handles CATEGORY_IN_USE deactivation, and validates skills', async () => {
  const model = await import('../src/components/admin/catalogModerationModel.ts');

  const rawCategories = [
    { categoryId: uuid(102), name: 'Lập trình Web', slug: 'lap-trinh-web', parent: uuid(100), isActive: true, sortOrder: 2 },
    { categoryId: uuid(100), name: 'Công nghệ', slug: 'cong-nghe', parent: null, isActive: true, sortOrder: 10 },
    { categoryId: uuid(101), name: 'Mobile App', slug: 'mobile-app', parent: uuid(100), isActive: false, sortOrder: 1 },
    { categoryId: uuid(103), name: 'Thiết kế', slug: 'thiet-ke', parent: null, isActive: true, sortOrder: 5 },
    { categoryId: uuid(104), name: 'Cycle A', slug: 'cycle-a', parent: uuid(105), isActive: true, sortOrder: 20 },
    { categoryId: uuid(105), name: 'Cycle B', slug: 'cycle-b', parent: uuid(104), isActive: true, sortOrder: 21 },
  ];

  assert.equal(model.slugifyCatalogText('Dịch vụ Vệ sinh & Điện lạnh'), 'dich-vu-ve-sinh-dien-lanh');

  const tree = model.buildCategoryTree(rawCategories);
  // Roots sorted by sortOrder asc: Thiết kế (5), Công nghệ (10), plus cycle broken cleanly without hanging.
  assert.equal(tree[0].categoryId, uuid(103));
  assert.equal(tree[1].categoryId, uuid(100));
  assert.deepEqual(tree[1].childrenNodes.map(c => c.categoryId), [uuid(101), uuid(102)]);
  assert.equal(tree[1].descendantCount, 2);
  assert.equal(tree[1].directChildCount, 2);

  // Collapsing root hides its children while broken cycle stays reachable without hanging.
  assert.deepEqual(
    model.flattenVisibleCategoryTree(tree, new Set([uuid(100)])).map(n => n.categoryId),
    [uuid(103), uuid(100), uuid(104), uuid(105)],
  );
  assert.deepEqual(
    model.flattenVisibleCategoryTree(tree, new Set([uuid(100), uuid(104)])).map(n => n.categoryId),
    [uuid(103), uuid(100), uuid(104)],
  );
  assert.equal(model.flattenVisibleCategoryTree(tree, new Set()).length, 6);

  // Descendants helper includes self + children (for cycle-free parent picker & category filter).
  const techDescendants = model.collectDescendantIds(tree, uuid(100));
  assert.deepEqual([...techDescendants].sort(), [uuid(100), uuid(101), uuid(102)].sort());

  // Filtering by child slug keeps ancestor chain and auto-expands parent.
  const filtered = model.filterCategoryTree(tree, 'mobile-app', 'ALL');
  assert.equal(filtered.nodes.length, 1);
  assert.equal(filtered.nodes[0].categoryId, uuid(100));
  assert.deepEqual(filtered.nodes[0].childrenNodes.map(c => c.categoryId), [uuid(101)]);
  assert.equal(filtered.autoExpandedIds.has(uuid(100)), true);

  // Status filter keeps only inactive leaf + ancestor context.
  const inactiveOnly = model.filterCategoryTree(tree, '', 'INACTIVE');
  assert.equal(inactiveOnly.nodes.length, 1);
  assert.equal(inactiveOnly.nodes[0].childrenNodes[0].categoryId, uuid(101));

  // Deactivate payload preserves parent, name, slug, description, and sortOrder while setting isActive: false.
  assert.deepEqual(
    model.buildCategoryDeactivatePayload({
      categoryId: uuid(102),
      name: 'Web Dev',
      slug: 'web-dev',
      description: 'Sites',
      parent: uuid(100),
      isActive: true,
      sortOrder: 3,
    }),
    { name: 'Web Dev', slug: 'web-dev', description: 'Sites', parent: uuid(100), isActive: false, sortOrder: 3 },
  );

  // CATEGORY_IN_USE detection covers code 1063 and error message fallback (and avoids colliding with 1060 SERVICE_PRICE_ALREADY_SET).
  assert.equal(model.isCategoryInUseError(new ApiError(409, { code: 1063, message: 'Conflict' })), true);
  assert.equal(model.isCategoryInUseError(new ApiError(409, { code: '1063', message: 'Conflict' })), true);
  assert.equal(model.isCategoryInUseError(new ApiError(409, { code: 1060, message: 'A service can have only one price' })), false);
  assert.equal(model.isCategoryInUseError(new Error('CATEGORY_IN_USE: referenced')), true);
  assert.equal(model.isCategoryInUseError(new ApiError(409, { code: 1008, message: 'Exists' })), false);

  // Skills filter + payload validation.
  const skills = [
    { skillId: uuid(201), name: 'React', slug: 'react', description: 'UI library', isActive: true },
    { skillId: uuid(202), name: 'Plumbing', slug: 'plumbing', description: 'Pipes', isActive: false },
  ];
  assert.deepEqual(model.filterSkills(skills, 'pipe', 'ALL').map(s => s.skillId), [uuid(202)]);
  assert.deepEqual(model.filterSkills(skills, '', 'ACTIVE').map(s => s.skillId), [uuid(201)]);
  assert.deepEqual(model.filterSkills(skills, '', 'INACTIVE').map(s => s.skillId), [uuid(202)]);

  assert.equal(model.buildSkillPayload({ name: '   ', slug: 'x', description: '', isActive: true, reason: 'Add' }).ok, false);
  assert.equal(model.buildSkillPayload({ name: 'a'.repeat(81), slug: 'a', description: '', isActive: true, reason: 'Add' }).error, 'nameTooLong');
  assert.equal(model.buildSkillPayload({ name: 'UI/UX', slug: '', description: '  Figma  ', isActive: true, reason: '   ' }).error, 'reasonRequired');
  assert.equal(model.buildSkillPayload({ name: 'UI/UX', slug: '', description: '  Figma  ', isActive: true, reason: '  Launch  ' }).ok, true);
  assert.deepEqual(
    model.buildSkillPayload({ name: 'UI/UX', slug: '', description: '  Figma  ', isActive: false, reason: '  Deprecate  ' }).payload,
    { name: 'UI/UX', slug: 'ui-ux', description: 'Figma', isActive: false, reason: 'Deprecate' },
  );
});

test('catalogModerationModel serializes jobs/reviews filters, rejects invalid UUIDs & date ranges, and filters services across category tree', async (t) => {
  const model = await import('../src/components/admin/catalogModerationModel.ts');

  const tree = model.buildCategoryTree([
    { categoryId: uuid(300), name: 'Design', slug: 'design', parent: null, sortOrder: 1 },
    { categoryId: uuid(301), name: 'Logo', slug: 'logo', parent: uuid(300), sortOrder: 2 },
    { categoryId: uuid(302), name: 'Code', slug: 'code', parent: null, sortOrder: 3 },
  ]);

  const services = [
    { serviceId: uuid(401), providerId: uuid(501), categoryId: uuid(301), title: 'Minimal Logo', slug: 'minimal-logo', moderationHidden: false },
    { serviceId: uuid(402), providerId: uuid(502), categoryId: uuid(302), title: 'Next.js API', slug: 'nextjs-api', moderationHidden: true },
  ];
  assert.deepEqual(model.filterServiceRows(services, { keyword: '', categoryId: uuid(300), visibility: 'ALL' }, tree).map(s => s.serviceId), [uuid(401)]);
  assert.deepEqual(model.filterServiceRows(services, { keyword: 'api', categoryId: '', visibility: 'HIDDEN' }, tree).map(s => s.serviceId), [uuid(402)]);
  assert.deepEqual(model.filterServiceRows(services, { keyword: '', categoryId: '', visibility: 'VISIBLE' }, tree).map(s => s.serviceId), [uuid(401)]);

  // Jobs filter serialization & guards
  assert.deepEqual(
    model.buildJobModerationParams({
      status: 'OPEN',
      categoryId: uuid(300),
      executionType: 'DIGITAL',
      hidden: 'true',
      from: '2026-12-01T00:00:00Z',
      to: '2026-12-10T00:00:00Z',
    }),
    {
      params: {
        status: 'OPEN',
        categoryId: uuid(300),
        executionType: 'DIGITAL',
        hidden: true,
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-10T00:00:00.000Z',
      },
      error: null,
    },
  );
  assert.equal(model.buildJobModerationParams({ categoryId: 'not-a-uuid' }).error, 'invalidCategoryId');
  assert.equal(model.buildJobModerationParams({ from: '2026-12-10T00:00:00Z', to: '2026-12-01T00:00:00Z' }).error, 'invalidDateRange');

  // Reviews filter serialization & guards
  assert.deepEqual(
    model.buildReviewModerationParams({
      status: 'HIDDEN',
      direction: 'CLIENT_TO_PROVIDER',
      orderId: uuid(600),
      sort: 'rating,desc',
      from: '2026-12-01T00:00:00Z',
      to: '2026-12-15T00:00:00Z',
    }),
    {
      params: {
        status: 'HIDDEN',
        direction: 'CLIENT_TO_PROVIDER',
        orderId: uuid(600),
        sort: 'rating,desc',
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-15T00:00:00.000Z',
      },
      error: null,
    },
  );
  assert.equal(model.buildReviewModerationParams({ orderId: 'bad-id' }).error, 'invalidOrderId');
  assert.equal(model.buildReviewModerationParams({ from: '2026-12-15T00:00:00Z', to: '2026-12-15T00:00:00Z' }).error, 'invalidDateRange');
  assert.equal(model.buildReviewModerationParams({ from: 'not-a-date' }).error, 'invalidDate');

  // Forward serialized params through adminApi
  const calls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => {
    calls.push([path, options?.params]);
    return { result: { content: [], number: 0, totalElements: 0, totalPages: 0 } };
  });
  t.mock.method(axiosClient, 'post', async (path, body) => { calls.push(['POST', path, body]); return { result: body }; });
  t.mock.method(axiosClient, 'put', async (path, body) => { calls.push(['PUT', path, body]); return { result: body }; });
  t.mock.method(axiosClient, 'delete', async (path, options) => { calls.push(['DELETE', path, options?.params]); return { result: { deleted: true } }; });

  const jobQuery = model.buildJobModerationParams({ status: 'OPEN', categoryId: uuid(300), hidden: 'false' }).params;
  const reviewQuery = model.buildReviewModerationParams({ status: 'APPROVED', direction: 'PROVIDER_TO_CLIENT', orderId: uuid(600), sort: 'rating,asc' }).params;
  await adminApi.listModerationJobs(0, jobQuery);
  await adminApi.listModerationReviews(1, reviewQuery);
  await adminApi.listSkills({ includeInactive: true });
  await adminApi.createSkill({ name: 'SEO', slug: 'seo', description: 'Search', isActive: true, reason: 'Add' });
  await adminApi.updateSkill(uuid(700), { name: 'SEO Pro', slug: 'seo', description: 'Search', isActive: false, reason: 'Pause' });
  await adminApi.deleteSkill(uuid(700), 'Cleanup');

  assert.deepEqual(calls, [
    ['/job/admin/jobs', { page: 0, status: 'OPEN', categoryId: uuid(300), hidden: false }],
    ['/trust/admin/reviews', { page: 1, status: 'APPROVED', direction: 'PROVIDER_TO_CLIENT', orderId: uuid(600), sort: 'rating,asc' }],
    ['/identity/admin/skills', { includeInactive: true }],
    ['POST', '/identity/admin/skills', { name: 'SEO', slug: 'seo', description: 'Search', isActive: true, reason: 'Add' }],
    ['PUT', `/identity/admin/skills/${uuid(700)}`, { name: 'SEO Pro', slug: 'seo', description: 'Search', isActive: false, reason: 'Pause' }],
    ['DELETE', `/identity/admin/skills/${uuid(700)}`, { reason: 'Cleanup' }],
  ]);
});

async function createServicesRenderer() {
  const model = await import('../src/components/admin/catalogModerationModel.ts');
  const require = createRequire(import.meta.url);
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const dict = JSON.parse(readFileSync(new URL('../src/dictionaries/en.json', import.meta.url), 'utf8'));
  const stylesProxy = new Proxy({}, { get: (_, prop) => String(prop) });

  const routes = await import('../src/lib/routes.ts');

  return (roles, { filters, categories, listHook, client = axiosClient } = {}) => {
    const authToken = token(roles);
    const source = readFileSync(new URL('../src/components/admin/AdminServices.tsx', import.meta.url), 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    const mod = { exports: {} };
    const sampleRows = [{
      serviceId: uuid(801),
      providerId: uuid(901),
      categoryId: uuid(301),
      title: 'Brand Logo Kit',
      basePrice: 500000,
      currency: 'VND',
      status: 'PUBLISHED',
      moderationHidden: false,
      moderationReason: '',
      moderationVersion: 1,
    }];
    const mockedRequire = (name) => {
      if (name === 'react') return {
        ...React,
        useState(initial) {
          let value = initial;
          if (filters && initial === model.EMPTY_SERVICE_FILTERS) value = filters;
          if (categories && Array.isArray(initial)) value = categories;
          return React.useState(value);
        },
      };
      if (name === 'react/jsx-runtime') return require('react/jsx-runtime');
      if (name === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }) => React.createElement('a', { href, ...rest }, children) };
      if (name === 'next-intl') return { useTranslations: (ns) => createTranslator(dict, ns), useLocale: () => 'en' };
      if (name === 'lucide-react') return new Proxy({}, { get: (_, icon) => (icon === '__esModule' ? true : () => null) });
      if (name === '@/marketplace/api/axiosClient') return { __esModule: true, default: client };
      if (name === '@/components/shell/backend') return { adminApi, useAuthToken: () => authToken };
      if (name === '@/lib/routes') return routes;
      if (name === './adminPolicy') return policy;
      if (name === './catalogModerationModel') return model;
      if (name === './ui') return {
        cx: (...xs) => xs.filter(Boolean).join(' '),
        errorMessage: (e) => String(e),
        formatMoney: (_loc, v, c = 'VND') => `${v} ${c}`,
        ActorBadge: ({ id }) => React.createElement('span', { 'data-actor': id }, `actor:${id}`),
        IdBadge: ({ id }) => React.createElement('span', { 'data-id': id }, id ?? '—'),
        AdminTable: ({ children, list }) => (list && (list.loading || list.error))
          ? React.createElement('div', { 'data-state': list.loading ? 'loading' : 'error' }, list.error ?? 'Loading...')
          : React.createElement('table', null, React.createElement('tbody', null, children)),
        ConfirmDialog: () => null,
        FilterBar: ({ children }) => React.createElement('form', null, children),
        Notice: ({ children }) => React.createElement('div', null, children),
        PageHeader: ({ title }) => React.createElement('h1', null, title),
        ReadOnlyBanner: () => React.createElement('div', { 'data-testid': 'readonly-banner' }, 'Oversight mode'),
        useAdminList: listHook ?? (() => ({ items: sampleRows, loading: false, error: null, page: 0, totalPages: 1, totalElements: 1, setPage: () => {}, reload: () => {} })),
      };
      if (name.endsWith('.css')) return { default: stylesProxy };
      return require(name);
    };
    vm.runInNewContext(compiled, { exports: mod.exports, module: mod, require: mockedRequire, URL, Intl, Promise, console });
    return renderToStaticMarkup(React.createElement(mod.exports.default));
  };
}

test('AdminServices keeps a bounded batch across filter edits and late category loading', async () => {
  const render = await createServicesRenderer();
  const requests = [];
  const client = { get: async (url, { params }) => {
    assert.equal(url, '/catalog/admin/services');
    requests.push([params.page, params.size]);
    return { result: { totalPages: 6, data: [{
      serviceId: uuid(800 + params.page), title: `Logo pack ${params.page}`,
      categoryId: 'child', providerId: uuid(901), moderationHidden: false,
    }] } };
  } };
  let items = [];
  let load;
  let key;
  const listHook = (loader, requestKey) => {
    load = loader;
    key = requestKey;
    return { items, totalPages: 6, loading: false, error: null };
  };
  const filters = { keyword: '', categoryId: '', visibility: 'ALL' };
  const show = (changes, categories = []) => render(['ADMIN'], {
    filters: { ...filters, ...changes }, categories, listHook, client,
  });

  show({});
  const pagedKey = key;
  await load(2);
  show({ categoryId: 'parent' });
  const filteredKey = key;
  assert.notEqual(filteredKey, pagedKey);
  items = (await load(0)).result.data;
  assert.equal(items.length, 5);
  assert.doesNotMatch(show({ categoryId: 'parent' }), /Logo pack 4/);
  const tree = [{ categoryId: 'parent', name: 'Design' }, { categoryId: 'child', name: 'Logos', parent: 'parent' }];
  assert.match(show({ categoryId: 'parent' }, tree), /Logo pack 4/);
  assert.equal(key, filteredKey);
  const narrowed = show({ keyword: 'pack 2', visibility: 'VISIBLE' });
  assert.match(narrowed, /Logo pack 2/);
  assert.doesNotMatch(narrowed, /Logo pack 4/);
  assert.equal(key, filteredKey);
  show({});
  assert.equal(key, pagedKey);
  assert.deepEqual(requests, [[2, 12], [0, 100], [1, 100], [2, 100], [3, 100], [4, 100]]);
});

test('AdminServices SSR enforces read-only oversight for SUPER_ADMIN and Task 10 files uphold i18n & Next.js constraints', async () => {
  const renderServices = await createServicesRenderer();
  const superHtml = renderServices(['SUPER_ADMIN']);
  assert.match(superHtml, /data-testid="readonly-banner"/);
  assert.match(superHtml, new RegExp(`data-actor="${uuid(901)}"`));
  assert.doesNotMatch(superHtml, /Hide service/);

  const adminHtml = renderServices(['ADMIN']);
  assert.doesNotMatch(adminHtml, /data-testid="readonly-banner"/);
  assert.match(adminHtml, /Hide service/);

  // Static i18n, zero uiCopy hashes, Next.js default-only export, and Task 10 wiring checks
  const files = [
    '../src/app/[locale]/admin/categories/page.tsx',
    '../src/components/admin/AdminServices.tsx',
    '../src/components/admin/AdminModeration.tsx',
    '../src/components/admin/catalogModerationModel.ts',
  ];
  const VIETNAMESE_COPY_RE = /[À-ÖØ-öø-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;
  const sources = Object.fromEntries(files.map(f => [f, readFileSync(new URL(f, import.meta.url), 'utf8')]));

  for (const [file, src] of Object.entries(sources)) {
    assert.doesNotMatch(src, /uiCopy\s*\(/, `${file} must not use uiCopy hash keys`);
    const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const ast = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind);
    const bad = [];
    const visit = (node) => {
      let value;
      if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
        value = node.text;
      }
      if (value && VIETNAMESE_COPY_RE.test(value)) {
        bad.push(`${file}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}: ${value.trim()}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
    assert.deepEqual(bad, [], `Hardcoded Vietnamese text found in ${file}`);
  }

  const catSrc = sources['../src/app/[locale]/admin/categories/page.tsx'];
  const catExports = catSrc.match(/export\s+(?!default\b)(?:async\s+)?(?:function|const|let|var|class)\s+\w+/g) ?? [];
  assert.deepEqual(catExports, [], 'categories/page.tsx must only export default');
  assert.match(catSrc, /isCategoryInUseError/);
  assert.match(catSrc, /buildCategoryDeactivatePayload/);
  const deactivate = catSrc.match(/const deactivateInUseCategory = async \(\) => \{([\s\S]*?)\n  \};/)?.[1];
  assert.match(deactivate, /await adminApi\.updateCategory[\s\S]*?if \(editingCat\?\.categoryId === deletingCat\.categoryId\) startCreateCategory\(\);[\s\S]*?catch/);
  assert.match(catSrc, /listSkills/);
  assert.match(catSrc, /createSkill/);
  assert.match(catSrc, /updateSkill/);
  assert.match(catSrc, /deleteSkill/);

  const modSrc = sources['../src/components/admin/AdminModeration.tsx'];
  assert.match(modSrc, /ReadOnlyBanner/);
  assert.match(modSrc, /canMutateAdminSection/);
  assert.match(modSrc, /ActorBadge/);
  assert.match(modSrc, /buildJobModerationParams/);
  assert.match(modSrc, /buildReviewModerationParams/);
  assert.match(modSrc, /\/admin\/monitoring\?orderId=/);
  assert.match(modSrc, /\?page=detail&serviceId=/);
});

test('financeAndAuditModel handles 7-service cross-trace, UUID guards, partial failures, active fee policy, payout summaries, ledger filters, and broadcast parsing', async () => {
  const model = await import('../src/components/admin/financeAndAuditModel.ts');

  assert.deepEqual([...model.AUDIT_SOURCES], ['identity', 'catalog', 'payment', 'order', 'communication', 'job', 'trust']);
  assert.deepEqual([...model.ESCROW_STATUSES], ['HOLDING', 'FROZEN', 'RELEASED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'PENDING']);
  assert.deepEqual([...model.PAYMENT_GATEWAYS], ['MOMO', 'VNPAY', 'MOCK']);
  assert.equal(model.MAX_BROADCAST_RECIPIENTS, 100);

  // Ledger query param builders
  const orderId = uuid(101);
  const userId = uuid(102);
  assert.deepEqual(
    model.buildEscrowQueryParams({ status: 'FROZEN', orderId, page: 1, size: 20 }),
    { params: { status: 'FROZEN', orderId, page: 1, size: 20 }, error: null },
  );
  assert.equal(model.buildEscrowQueryParams({ status: 'ALL', orderId: 'bad', page: 0, size: 20 }).error, 'invalidOrderId');
  assert.deepEqual(
    model.buildPaymentQueryParams({ status: 'SUCCEEDED', paymentMethod: 'CASH', orderId, page: 0, size: 15 }),
    { params: { status: 'SUCCEEDED', paymentMethod: 'CASH', orderId, page: 0, size: 15 }, error: null },
  );
  assert.deepEqual(
    model.buildTopUpQueryParams({ status: 'UNKNOWN', gateway: 'MOMO', userId, page: 0, size: 15 }),
    { params: { status: 'UNKNOWN', gateway: 'MOMO', userId, page: 0, size: 15 }, error: null },
  );
  assert.equal(model.buildTopUpQueryParams({ status: 'ALL', gateway: 'ALL', userId: 'nope', page: 0, size: 15 }).error, 'invalidUserId');
  assert.deepEqual(
    model.buildRefundQueryParams({ status: 'COMPLETED', orderId, page: 2, size: 15 }),
    { params: { status: 'COMPLETED', orderId, page: 2, size: 15 }, error: null },
  );
  assert.deepEqual(
    model.buildPayoutQueryParams({ status: 'REQUESTED', query: '  VCB-123  ', userId }),
    { params: { status: 'REQUESTED', query: 'VCB-123', userId }, error: null },
  );
  assert.equal(model.buildPayoutQueryParams({ status: 'PAID', query: '', userId: 'bad-uuid' }).error, 'invalidUserId');

  // Active fee policy resolver selects latest effectiveFrom <= now (breaking ties by highest versionNo)
  const nowMs = Date.parse('2026-12-19T00:00:00Z');
  const versions = [
    { feePolicyVersionId: 'v1', versionNo: 1, successFeeRate: 0.1, cancellationFeeRate: 0.05, cancellationFeeCap: 50000, effectiveFrom: '2026-01-01T00:00:00Z' },
    { feePolicyVersionId: 'v2', versionNo: 2, successFeeRate: 0.08, cancellationFeeRate: 0.04, cancellationFeeCap: 40000, effectiveFrom: '2026-12-01T00:00:00Z' },
    { feePolicyVersionId: 'v3', versionNo: 3, successFeeRate: 0.07, cancellationFeeRate: 0.03, cancellationFeeCap: 30000, effectiveFrom: '2026-12-01T00:00:00Z' },
    { feePolicyVersionId: 'v4', versionNo: 4, successFeeRate: 0.05, cancellationFeeRate: 0.02, cancellationFeeCap: 20000, effectiveFrom: '2027-01-01T00:00:00Z' },
  ];
  assert.equal(model.resolveActiveFeePolicy(versions, nowMs)?.feePolicyVersionId, 'v3');
  assert.equal(model.resolveActiveFeePolicy([versions[3]], nowMs), null);

  // Payout summary totals
  assert.deepEqual(
    model.summarizePayouts([
      { amount: 250000, currency: 'VND' },
      { amount: 150000, currency: 'VND' },
    ]),
    { count: 2, totalAmount: 400000, currency: 'VND' },
  );
  assert.deepEqual(model.summarizePayouts([]), { count: 0, totalAmount: 0, currency: 'VND' });

  // Broadcast recipient parser: merges selected + pasted, deduplicates case-insensitively, catches invalid & >100
  const parsed = model.parseBroadcastRecipients(`${uuid(1).toUpperCase()}, ${uuid(2)}\n${uuid(3)}`, [uuid(1)]);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.ids, [uuid(1), uuid(2), uuid(3)]);
  assert.equal(parsed.duplicateCount, 1);
  assert.deepEqual(parsed.invalidTokens, []);
  assert.equal(parsed.exceedsLimit, false);

  const badParsed = model.parseBroadcastRecipients(`${uuid(1)}, not-a-uuid, not-a-uuid`);
  assert.equal(badParsed.ok, false);
  assert.deepEqual(badParsed.invalidTokens, ['not-a-uuid']);

  const overCap = model.parseBroadcastRecipients(Array.from({ length: 101 }, (_, i) => uuid(i + 1)).join('\n'));
  assert.equal(overCap.ok, false);
  assert.equal(overCap.exceedsLimit, true);
  assert.equal(overCap.ids.length, 101);

  assert.equal(model.buildBroadcastPayload({ recipientIds: [uuid(1)], title: '  Hi  ', body: '  Body ', reason: ' Ops ' }).ok, true);
  assert.equal(model.buildBroadcastPayload({ recipientIds: [uuid(1)], title: 'a'.repeat(161), body: 'b', reason: 'r' }).error, 'titleTooLong');
  assert.equal(model.buildBroadcastPayload({ recipientIds: [uuid(1)], title: 't', body: 'b'.repeat(1001), reason: 'r' }).error, 'bodyTooLong');
  assert.equal(model.buildBroadcastPayload({ recipientIds: [uuid(1)], title: 't', body: 'b', reason: 'r'.repeat(501) }).error, 'reasonTooLong');
  assert.equal(model.buildBroadcastPayload({ recipientIds: [], title: 't', body: 'b', reason: 'r' }).error, 'recipientsRequired');

  // Cross-Service Trace: targetId with non-UUID skips communication, job, trust cleanly without HTTP calls
  const targetCalls = [];
  const nonUuidTrace = await model.runCrossServiceTrace({
    mode: 'targetId',
    query: 'ORD-2026-001',
    fetchAuditLogs: async (source, params) => {
      targetCalls.push([source, params]);
      if (source === 'order') {
        return {
          result: {
            totalPages: 1,
            data: [{ adminActionLogId: 'o1', actorId: uuid(9), actorRole: 'ADMIN', action: 'ORDER_HOLD', targetType: 'ORDER', targetId: 'ORD-2026-001', createdAt: '2026-12-19T00:02:00Z' }],
          },
        };
      }
      if (source === 'payment') {
        throw new Error('Payment down');
      }
      return { result: { totalPages: 1, data: [] } };
    },
  });
  assert.equal(nonUuidTrace.error, null);
  assert.deepEqual(targetCalls.map(([s]) => s).sort(), ['catalog', 'identity', 'order', 'payment']);
  assert.equal(nonUuidTrace.statuses.find(s => s.source === 'communication').status, 'skipped');
  assert.equal(nonUuidTrace.statuses.find(s => s.source === 'job').status, 'skipped');
  assert.equal(nonUuidTrace.statuses.find(s => s.source === 'trust').status, 'skipped');
  assert.equal(nonUuidTrace.statuses.find(s => s.source === 'payment').status, 'error');
  assert.equal(nonUuidTrace.events.length, 1);
  assert.equal(nonUuidTrace.events[0].source, 'order');

  // Cross-Service Trace: targetId with UUID queries all 7 services and sorts ascending by createdAt
  const uuidCalls = [];
  const uuidTrace = await model.runCrossServiceTrace({
    mode: 'targetId',
    query: orderId,
    fetchAuditLogs: async (source, params) => {
      uuidCalls.push([source, params]);
      const tsMap = {
        payment: '2026-12-19T00:03:00Z',
        identity: '2026-12-19T00:01:00Z',
        trust: '2026-12-19T00:04:00Z',
        order: '2026-12-19T00:02:00Z',
      };
      if (!tsMap[source]) return { result: { totalPages: 1, data: [] } };
      return {
        result: {
          totalPages: source === 'payment' ? 2 : 1,
          data: [{ adminActionLogId: `id-${source}`, actorId: uuid(8), actorRole: 'ADMIN', action: `ACT_${source}`, targetType: 'ORDER', targetId: orderId, createdAt: tsMap[source] }],
        },
      };
    },
  });
  assert.equal(uuidCalls.length, 7);
  assert.equal(uuidCalls[0][1].size, 50);
  assert.deepEqual(uuidTrace.events.map(e => e.source), ['identity', 'order', 'payment', 'trust']);
  assert.equal(uuidTrace.truncated, true);
  assert.equal(uuidTrace.statuses.find(s => s.source === 'payment').truncated, true);

  // Cross-Service Trace: correlationId NEVER passes correlationId param, scans bounded pages, filters strictly, flags truncation
  const corrCalls = [];
  const corrTrace = await model.runCrossServiceTrace({
    mode: 'correlationId',
    query: 'corr-xyz-99',
    from: '2026-12-18T00:00:00Z',
    to: '2026-12-19T23:59:59Z',
    maxCorrelationPages: 2,
    fetchAuditLogs: async (source, params) => {
      corrCalls.push([source, params]);
      assert.equal('correlationId' in params, false, 'Backend does not accept correlationId query param');
      if (source === 'identity') {
        return {
          result: {
            totalPages: 5,
            data: params.page === 0
              ? [
                  { adminActionLogId: 'i1', actorId: uuid(1), actorRole: 'SUPER_ADMIN', action: 'MATCH', targetType: 'USER', correlationId: 'corr-xyz-99', createdAt: '2026-12-19T00:05:00Z' },
                  { adminActionLogId: 'i2', actorId: uuid(1), actorRole: 'SUPER_ADMIN', action: 'NO_MATCH', targetType: 'USER', correlationId: 'other', createdAt: '2026-12-19T00:04:00Z' },
                ]
              : [
                  { adminActionLogId: 'i3', actorId: uuid(1), actorRole: 'SUPER_ADMIN', action: 'MATCH_2', targetType: 'USER', correlationId: 'corr-xyz-99', createdAt: '2026-12-19T00:01:00Z' },
                ],
          },
        };
      }
      if (source === 'communication') {
        throw new Error('Mongo timeout');
      }
      return { result: { totalPages: 1, data: [] } };
    },
  });
  assert.equal(corrTrace.error, null);
  assert.equal(corrTrace.truncated, true);
  assert.equal(corrTrace.statuses.find(s => s.source === 'identity').truncated, true);
  assert.equal(corrTrace.statuses.find(s => s.source === 'identity').scannedCount, 3);
  assert.equal(corrTrace.statuses.find(s => s.source === 'communication').status, 'error');
  assert.deepEqual(corrTrace.events.map(e => e.adminActionLogId), ['i3', 'i1']);
  assert.equal(corrCalls.filter(([s]) => s === 'identity').length, 2);
  assert.equal(corrCalls.filter(([s]) => s === 'order').length, 1);
  assert.equal(corrCalls[0][1].size, 100);

  // Date range validation
  const badRange = await model.runCrossServiceTrace({
    mode: 'correlationId',
    query: 'corr-1',
    from: '2026-12-20T00:00:00Z',
    to: '2026-12-19T00:00:00Z',
    fetchAuditLogs: async () => { throw new Error('must not be called'); },
  });
  assert.equal(badRange.error, 'invalidDateRange');
});

async function renderTask12Component(
  relPath,
  exportName,
  { roles, props = {}, stateOverrides = {}, locale = 'en', searchParams = '', arrayOverride, listOverride },
) {
  const model = await import('../src/components/admin/financeAndAuditModel.ts');
  const { decodeToken } = await import('../src/marketplace/utils/jwt.js');
  const require = createRequire(import.meta.url);
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const dict = JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), 'utf8'));
  const authToken = token(roles);
  const stylesProxy = new Proxy({}, { get: (_, prop) => String(prop) });
  const sp = new URLSearchParams(searchParams);

  let stateIdx = 0;
  const compile = (file, customRequire) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    const out = ts.transpileModule(src, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    const mod = { exports: {} };
    vm.runInNewContext(out, { exports: mod.exports, module: mod, require: customRequire, URL, URLSearchParams, Intl, Promise, console, crypto: globalThis.crypto, Date, Set, Map, Math });
    return mod.exports;
  };

  const mockedRequire = (name) => {
    if (name === 'react') {
      return {
        ...React,
        useState(initial) {
          const idx = stateIdx++;
          const value = idx in stateOverrides ? stateOverrides[idx] : initial;
          return React.useState(value);
        },
      };
    }
    if (name === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (name === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }) => React.createElement('a', { href, ...rest }, children) };
    if (name === 'next/navigation') return { useRouter: () => ({ replace: () => {} }), usePathname: () => `/${locale}/admin`, useSearchParams: () => sp };
    if (name === 'next-intl') return { useTranslations: (ns) => createTranslator(dict, ns), useLocale: () => locale };
    if (name === 'lucide-react') return new Proxy({}, { get: (_, icon) => (icon === '__esModule' ? true : () => null) });
    if (name === '@/components/shell/backend') return { adminApi, useAuthToken: () => authToken, ApiError, decodeToken };
    if (name === './adminPolicy' || name === '@/components/admin/adminPolicy') return policy;
    if (name === './adminNav') return { adminHref: (loc, p) => (p ? `/${loc}/admin/${p}` : `/${loc}/admin`) };
    if (name === './financeAndAuditModel') return model;
    if (name === './catalogModerationModel') return { UUID_RE: model.UUID_RE };
    if (name === './identityWorkspaceModel') return { shouldShowEmptyState: ({ loading, error, count }) => !loading && !error && count === 0 };
    if (name === './OrderContextCard') return { __esModule: true, default: () => null };
    if (name === './orderSupportContract') return { submitSupportAction: async () => {}, supportActions: { input: [], revision: [] } };
    if (name === './ui') {
      return {
        cx: (...xs) => xs.filter(Boolean).join(' '),
        errorMessage: (e) => String(e),
        formatMoney: (_loc, v, c = 'VND') => (v == null ? '—' : `${v} ${c}`),
        formatDate: (v) => String(v ?? '—'),
        shortId: (v) => (v ? `${String(v).slice(0, 8)}…` : '—'),
        downloadAdminFile: () => {},
        ActorBadge: ({ id }) => React.createElement('span', { 'data-actor': id }, `actor:${id}`),
        IdBadge: ({ id }) => React.createElement('span', { 'data-id': id }, id ?? '—'),
        AdminTable: ({ children, list }) => (list && (list.loading || list.error))
          ? React.createElement('div', { 'data-state': list.loading ? 'loading' : 'error' }, list.error ?? 'Loading...')
          : React.createElement('table', null, React.createElement('tbody', null, children)),
        ConfirmDialog: () => null,
        Drawer: ({ open, children, title }) => (open ? React.createElement('aside', { 'data-testid': 'drawer' }, title, children) : null),
        FilterBar: ({ children }) => React.createElement('form', null, children),
        KpiCard: ({ label, value }) => React.createElement('div', { 'data-testid': 'kpi' }, label, ':', value),
        ListState: ({ loading, error, empty }) => {
          if (loading) return React.createElement('div', { 'data-state': 'loading' }, 'Loading...');
          if (error) return React.createElement('div', { 'data-state': 'error' }, error);
          if (empty) return React.createElement('div', { 'data-state': 'empty' }, 'No data');
          return null;
        },
        Notice: ({ tone, children }) => React.createElement('div', { 'data-tone': tone ?? 'info' }, children),
        PageHeader: ({ title, sub, children }) => React.createElement('header', null, React.createElement('h1', null, title), sub ? React.createElement('p', null, sub) : null, children),
        Pagination: () => null,
        ReadOnlyBanner: () => React.createElement('div', { 'data-testid': 'readonly-banner' }, 'Read-only oversight'),
        StatusBadge: ({ status }) => React.createElement('span', { 'data-status': status }, status),
        useAdminArray: (_loader, key) => {
          if (arrayOverride) {
            const custom = arrayOverride(key);
            if (custom) return custom;
          }
          if (key === 'feeVersions') {
            return {
              items: [
                { feePolicyVersionId: 'fv-1', versionNo: 1, successFeeRate: 0.1, cancellationFeeRate: 0.05, cancellationFeeCap: 50000, effectiveFrom: '2026-01-01T00:00:00Z', reason: 'Launch policy' },
                { feePolicyVersionId: 'fv-2', versionNo: 2, successFeeRate: 0.08, cancellationFeeRate: 0.04, cancellationFeeCap: 40000, effectiveFrom: '2026-11-01T00:00:00Z', reason: 'Winter promo' },
              ],
              loading: false,
              error: null,
              reload: () => {},
            };
          }
          if (key === 'REQUESTED' || String(key).startsWith('payouts:')) {
            return {
              items: [{
                payoutId: 'p-1',
                payoutCode: 'PO-001',
                userId: uuid(55),
                amount: 300000,
                currency: 'VND',
                bankCode: 'VCB',
                accountNumber: '123456',
                accountName: 'Alice',
                status: 'REQUESTED',
                createdAt: '2026-12-18T00:00:00Z',
              }],
              loading: false,
              error: null,
              reload: () => {},
            };
          }
          return { items: [], loading: false, error: null, reload: () => {} };
        },
        useAdminList: (_loader, key) => {
          if (listOverride) {
            const custom = listOverride(key);
            if (custom) return custom;
          }
          return { items: [], loading: false, error: null, page: 0, totalPages: 0, totalElements: 0, setPage: () => {}, reload: () => {} };
        },
      };
    }
    if (name.endsWith('.css')) return { default: stylesProxy };
    return require(name);
  };

  const mod = compile(relPath, mockedRequire);
  const Comp = exportName === 'default' ? mod.default : mod[exportName];
  return renderToStaticMarkup(React.createElement(Comp, props));
}

test('Task 12 SSR & static contracts: 4-tab ledger, payout oversight, active fee policy, 7-service audit trace, support/broadcast center, and i18n rules', async () => {
  const sampleEscrowId = uuid(601);
  const sampleOrderId = uuid(602);
  const sampleUserId = uuid(603);
  const sampleProviderId = uuid(604);

  // (a) AdminEscrow renders all 4 tabs + Detail Drawer (transactions, empty, and error states with mutual exclusion)
  const escrowHtml = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    listOverride: (key) => String(key).startsWith('escrows:')
      ? {
          items: [{ escrowAccountId: sampleEscrowId, orderId: sampleOrderId, clientId: sampleUserId, providerId: sampleProviderId, heldAmount: 500000, releasedAmount: 0, refundedAmount: 0, status: 'HOLDING', fundingSource: 'WALLET', currency: 'VND' }],
          loading: false, error: null, page: 0, totalPages: 1, totalElements: 1, setPage: () => {}, reload: () => {},
        }
      : null,
  });
  assert.match(escrowHtml, /role="tablist"/);
  assert.match(escrowHtml, /Escrows/);
  assert.match(escrowHtml, /Payments/);
  assert.match(escrowHtml, /Refunds/);
  assert.match(escrowHtml, /Financial Restrictions/);
  assert.match(escrowHtml, new RegExp(`data-actor="${sampleUserId}"`));
  assert.match(escrowHtml, /data-status="HOLDING"/);

  const drawerWithTx = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    searchParams: `escrowId=${sampleEscrowId}`,
    stateOverrides: {
      1: sampleEscrowId,
      2: {
        id: sampleEscrowId,
        detail: {
          escrow: { escrowAccountId: sampleEscrowId, orderId: sampleOrderId, clientId: sampleUserId, providerId: sampleProviderId, heldAmount: 500000, platformFeeAmount: 50000, providerNetAmount: 450000, releasedAmount: 0, refundedAmount: 0, status: 'HOLDING', fundingSource: 'VNPAY', currency: 'VND', holdTransactionId: 'hold-tx-1' },
          transactions: [{ escrowTransactionId: 'tx-1', escrowAccountId: sampleEscrowId, txnType: 'HOLD', amount: 500000, balanceAfter: 500000, triggeredBy: 'SYSTEM', actorId: sampleUserId, reasonCode: 'ORDER_PAID', createdAt: '2026-12-18T10:00:00Z' }],
        },
        error: null,
      },
    },
  });
  assert.match(drawerWithTx, /data-testid="drawer"/);
  assert.match(drawerWithTx, /hold-tx-1/);
  assert.match(drawerWithTx, /ORDER_PAID/);
  assert.doesNotMatch(drawerWithTx, /data-state="empty"/);

  const drawerEmptyTx = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    searchParams: `escrowId=${sampleEscrowId}`,
    stateOverrides: {
      1: sampleEscrowId,
      2: {
        id: sampleEscrowId,
        detail: {
          escrow: { escrowAccountId: sampleEscrowId, orderId: sampleOrderId, heldAmount: 0, status: 'PENDING', fundingSource: 'WALLET', currency: 'VND' },
          transactions: [],
        },
        error: null,
      },
    },
  });
  assert.match(drawerEmptyTx, /data-testid="drawer"/);
  assert.match(drawerEmptyTx, /data-state="empty"/);
  assert.doesNotMatch(drawerEmptyTx, /data-tone="error"/);

  const drawerError = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    searchParams: `escrowId=${sampleEscrowId}`,
    stateOverrides: {
      1: sampleEscrowId,
      2: { id: sampleEscrowId, detail: null, error: 'Escrow lookup failed' },
    },
  });
  assert.match(drawerError, /data-tone="error">Escrow lookup failed/);
  assert.doesNotMatch(drawerError, /data-state="empty"/);

  // (b) Payments, Top-ups, Refunds & Financial Restrictions tabs render non-empty rows
  const paymentsHtml = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    stateOverrides: { 0: 'payments', 3: 'PAYMENTS' },
    listOverride: (key) => String(key).startsWith('payments:')
      ? {
          items: [{ paymentId: 'pay-1', paymentCode: 'PAY-9001', orderId: sampleOrderId, payerId: sampleUserId, providerId: sampleProviderId, amount: 400000, platformFeeAmount: 40000, currency: 'VND', gateway: 'VNPAY', paymentMethod: 'QR', status: 'SUCCEEDED', orderSyncStatus: 'SYNCED', createdAt: '2026-12-18T11:00:00Z' }],
          loading: false, error: null, page: 0, totalPages: 1, totalElements: 1, setPage: () => {}, reload: () => {},
        }
      : null,
  });
  assert.match(paymentsHtml, /PAY-9001/);
  assert.match(paymentsHtml, /VNPAY/);
  assert.match(paymentsHtml, /SYNCED/);

  const topUpsHtml = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    stateOverrides: { 0: 'payments', 3: 'TOPUPS' },
    listOverride: (key) => String(key).startsWith('topups:')
      ? {
          items: [{ topUpId: 'tu-1', topUpCode: 'TOP-8001', userId: sampleUserId, amount: 200000, currency: 'VND', gateway: 'MOMO', paymentMethod: 'WALLET', status: 'UNKNOWN', gatewayTxnId: 'momo-tx-77', simulated: true, createdAt: '2026-12-18T12:00:00Z' }],
          loading: false, error: null, page: 0, totalPages: 1, totalElements: 1, setPage: () => {}, reload: () => {},
        }
      : null,
  });
  assert.match(topUpsHtml, /TOP-8001/);
  assert.match(topUpsHtml, /momo-tx-77/);
  assert.match(topUpsHtml, /Simulated/);

  const refundsHtml = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    stateOverrides: { 0: 'refunds' },
    listOverride: (key) => String(key).startsWith('refunds:')
      ? {
          items: [{ refundId: 'ref-7001-aaaa', orderId: sampleOrderId, amount: 150000, reasonCode: 'DISPUTE_REFUND', initiatedBy: 'ADMIN', status: 'COMPLETED', gatewayRef: 'gw-ref-99', createdAt: '2026-12-18T13:00:00Z' }],
          loading: false, error: null, page: 0, totalPages: 1, totalElements: 1, setPage: () => {}, reload: () => {},
        }
      : null,
  });
  assert.match(refundsHtml, /DISPUTE_REFUND/);
  assert.match(refundsHtml, /gw-ref-99/);
  assert.match(refundsHtml, /data-status="COMPLETED"/);

  const restrictionsHtml = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    stateOverrides: { 0: 'restrictions' },
    listOverride: (key) => String(key).startsWith('restrictions:')
      ? {
          items: [{ userId: sampleProviderId, providerId: uuid(605), restricted: true, reason: 'NEGATIVE_WALLET_AND_OUTSTANDING_FEE', walletAvailableBalance: -120000, outstandingFeeAmount: 50000, version: 3, identitySyncedVersion: 3, catalogSyncedVersion: 2, jobSyncedVersion: 3, lastError: 'Catalog sync timeout', updatedAt: '2026-12-18T14:00:00Z' }],
          loading: false, error: null, page: 0, totalPages: 1, totalElements: 1, setPage: () => {}, reload: () => {},
        }
      : null,
  });
  assert.match(restrictionsHtml, new RegExp(`data-actor="${sampleProviderId}"`));
  assert.match(restrictionsHtml, /Negative wallet balance &amp; outstanding fees/);
  assert.match(restrictionsHtml, /-120000 VND/);
  assert.match(restrictionsHtml, /Catalog sync timeout/);

  // AdminPayouts enforces read-only oversight for SUPER_ADMIN, shows ActorBadge + summary KPIs for ADMIN, and shows "—" during loading/error
  const superPayoutsHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'AdminPayouts', { roles: ['SUPER_ADMIN'] });
  assert.match(superPayoutsHtml, /data-testid="readonly-banner"/);
  assert.match(superPayoutsHtml, new RegExp(`data-actor="${uuid(55)}"`));
  assert.doesNotMatch(superPayoutsHtml, /Mark as processing|Confirm failed/);
  assert.match(superPayoutsHtml, /Payout Count:1/);
  assert.match(superPayoutsHtml, /Total Amount:300000 VND/);

  const adminPayoutsHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'AdminPayouts', { roles: ['ADMIN'] });
  assert.doesNotMatch(adminPayoutsHtml, /data-testid="readonly-banner"/);
  assert.match(adminPayoutsHtml, />Mark as processing</);
  assert.match(adminPayoutsHtml, />Confirm failed</);

  const loadingPayoutsHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'AdminPayouts', {
    roles: ['ADMIN'],
    arrayOverride: (key) => String(key).startsWith('payouts:')
      ? { items: [{ payoutId: 'stale', payoutCode: 'STALE', amount: 999999, currency: 'VND', bankCode: 'VCB', accountNumber: '1', accountName: 'Old', status: 'REQUESTED', createdAt: '2026-12-01T00:00:00Z' }], loading: true, error: null, reload: () => {} }
      : null,
  });
  assert.match(loadingPayoutsHtml, /Payout Count:—/);
  assert.match(loadingPayoutsHtml, /Total Amount:—/);
  assert.doesNotMatch(loadingPayoutsHtml, /999999/);

  const errorPayoutsHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'AdminPayouts', {
    roles: ['ADMIN'],
    arrayOverride: (key) => String(key).startsWith('payouts:')
      ? { items: [{ payoutId: 'stale', payoutCode: 'STALE', amount: 999999, currency: 'VND', bankCode: 'VCB', accountNumber: '1', accountName: 'Old', status: 'REQUESTED', createdAt: '2026-12-01T00:00:00Z' }], loading: false, error: 'Network down', reload: () => {} }
      : null,
  });
  assert.match(errorPayoutsHtml, /Payout Count:—/);
  assert.match(errorPayoutsHtml, /Total Amount:—/);

  // (d) AdminReconciliation read-only (SUPER_ADMIN) vs mutate (ADMIN) SSR
  const reconData = (key) => key === 'reconciliation'
    ? {
        items: [
          { caseType: 'TOP_UP_UNKNOWN', referenceId: 'rc-1', code: 'TOP-U1', amount: 100000, status: 'UNKNOWN', committedSteps: ['INITIATED'], pendingStep: 'CONFIRM', since: '2026-12-18T00:00:00Z' },
          { caseType: 'ORDER_SYNC_FAILED', referenceId: 'rc-2', orderId: sampleOrderId, amount: 250000, status: 'FAILED', committedSteps: ['PAID'], pendingStep: 'SYNC_ORDER', since: '2026-12-18T01:00:00Z' },
        ],
        loading: false, error: null, reload: () => {},
      }
    : null;
  const superReconHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'AdminReconciliation', { roles: ['SUPER_ADMIN'], arrayOverride: reconData });
  assert.match(superReconHtml, /data-testid="readonly-banner"/);
  assert.doesNotMatch(superReconHtml, /Resolve top-up|Retry order confirmation/);
  const adminReconHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'AdminReconciliation', { roles: ['ADMIN'], arrayOverride: reconData });
  assert.doesNotMatch(adminReconHtml, /data-testid="readonly-banner"/);
  assert.match(adminReconHtml, /Resolve top-up/);
  assert.match(adminReconHtml, /Retry order confirmation/);

  // FeePolicies shows active fee policy highlight BEFORE the creation form
  const feeHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'FeePolicies', { roles: ['SUPER_ADMIN'] });
  const activeIdx = feeHtml.indexOf('Active Fee Policy');
  const formIdx = feeHtml.indexOf('<form');
  assert.ok(activeIdx >= 0, 'Active Fee Policy card rendered');
  assert.ok(formIdx > activeIdx, 'Active Fee Policy card appears before create form');
  assert.match(feeHtml, /Winter promo/);

  // (c) AdminAudit includes "order" source, Trace tab, status chips, sorted rows, and truncation warning using executed mode (NOT live dropdown)
  const auditHtml = await renderTask12Component('../src/components/admin/AdminMonitoring.tsx', 'AdminAudit', { roles: ['SUPER_ADMIN'] });
  assert.match(auditHtml, /value="order"/);
  assert.match(auditHtml, /Cross-Service Trace/);

  const traceHtml = await renderTask12Component('../src/components/admin/AdminMonitoring.tsx', 'AdminAudit', {
    roles: ['SUPER_ADMIN'],
    stateOverrides: {
      0: 'trace',
      5: 'targetId', // live dropdown changed to targetId (window 50)
      6: 'corr-abc',
      10: {
        mode: 'correlationId', // executed mode was correlationId (window 300)
        result: {
          error: null,
          truncated: true,
          statuses: [
            { source: 'identity', status: 'ok', matchedCount: 1, scannedCount: 300, truncated: true },
            { source: 'trust', status: 'skipped', matchedCount: 0, scannedCount: 0, truncated: false, reason: 'invalidUuid' },
            { source: 'payment', status: 'error', matchedCount: 0, scannedCount: 0, truncated: false, error: 'Payment 503' },
          ],
          events: [
            { adminActionLogId: 'e1', source: 'identity', actorId: sampleUserId, actorRole: 'SUPER_ADMIN', action: 'USER_UNLOCKED', targetType: 'USER', targetId: sampleUserId, correlationId: 'corr-abc', createdAt: '2026-12-18T10:00:00Z' },
            { adminActionLogId: 'e2', source: 'order', actorId: sampleProviderId, actorRole: 'ADMIN', action: 'ORDER_HOLD', targetType: 'ORDER', targetId: sampleOrderId, correlationId: 'corr-abc', createdAt: '2026-12-18T10:05:00Z' },
          ],
        },
      },
    },
  });
  assert.match(traceHtml, /1 matched \/ 300 scanned/);
  assert.match(traceHtml, /Skipped \(requires UUID\)/);
  assert.match(traceHtml, /Payment 503/);
  assert.match(traceHtml, /USER_UNLOCKED/);
  assert.match(traceHtml, /ORDER_HOLD/);
  assert.ok(traceHtml.indexOf('USER_UNLOCKED') < traceHtml.indexOf('ORDER_HOLD'), 'Trace rows rendered in ascending order');
  assert.match(traceHtml, /\(300 per service\)/, 'Truncation warning must use executedTraceMode (300), not live dropdown (50)');

  // (e) AdminSupportCenter SecuritySupportTab renders non-empty open & resolved tickets and forbids ADMIN-only
  const superSupportHtml = await renderTask12Component('../src/components/admin/AdminSupportCenter.tsx', 'default', {
    roles: ['SUPER_ADMIN'],
    arrayOverride: (key) => String(key).startsWith('security-support:')
      ? {
          items: [
            { id: 'sec-1111-aaaa', contact: 'locked@example.com', description: 'Cannot sign in', status: 'OPEN', createdAt: '2026-12-18T09:00:00Z' },
            { id: 'sec-2222-bbbb', contact: 'done@example.com', description: 'Reset requested', status: 'RESOLVED', createdAt: '2026-12-17T09:00:00Z', resolvedAt: '2026-12-17T10:00:00Z', resolvedBy: sampleUserId, resolutionNote: 'Verified ID' },
          ],
          loading: false, error: null, reload: () => {},
        }
      : null,
  });
  assert.match(superSupportHtml, /Security Support/);
  assert.match(superSupportHtml, /Broadcast Notification/);
  assert.match(superSupportHtml, /locked@example\.com/);
  assert.match(superSupportHtml, /Verified ID/);
  assert.match(superSupportHtml, new RegExp(`data-actor="${sampleUserId}"`));
  assert.match(superSupportHtml, /Resolve/);
  assert.match(superSupportHtml, /Reject/);

  const adminSupportHtml = await renderTask12Component('../src/components/admin/AdminSupportCenter.tsx', 'default', { roles: ['ADMIN'] });
  assert.match(adminSupportHtml, /data-tone="error"/);
  assert.doesNotMatch(adminSupportHtml, /Broadcast Notification/);

  // (f) BroadcastTab renders user picker rows, parsed summary (dedup + invalid UUIDs), and exact server receipt
  const broadcastHtml = await renderTask12Component('../src/components/admin/AdminSupportCenter.tsx', 'default', {
    roles: ['SUPER_ADMIN'],
    stateOverrides: {
      0: 'broadcast',
      4: [sampleUserId],
      5: `${sampleUserId.toUpperCase()}, bad-id-token`,
      13: { broadcastId: 'bc-9999', totalRecipients: 2, createdCount: 1, replayedCount: 1 },
    },
    listOverride: (key) => String(key).startsWith('bc-users:')
      ? {
          items: [{ userId: sampleUserId, firstName: 'Minh', lastName: 'Tran', email: 'minh@example.com', status: 'ACTIVE', roles: [{ roleName: 'PROVIDER' }] }],
          loading: false, error: null, page: 0, totalPages: 1, totalElements: 1, setPage: () => {}, reload: () => {},
        }
      : null,
  });
  assert.match(broadcastHtml, /Minh Tran/);
  assert.match(broadcastHtml, /1 \/ 100 unique recipients \(1 duplicates skipped\)/);
  assert.match(broadcastHtml, /Invalid UUIDs: bad-id-token/);
  assert.match(broadcastHtml, /bc-9999/);
  assert.match(broadcastHtml, /Total Recipients[\s\S]*?2/);
  assert.match(broadcastHtml, /Created[\s\S]*?1/);
  assert.match(broadcastHtml, /Replayed[\s\S]*?1/);

  // Behavioral check: ActorBadge copy button calls e.stopPropagation() so clickable rows do not open drawers
  const require = createRequire(import.meta.url);
  const React = require('react');
  const uiSrc = readFileSync(new URL('../src/components/admin/ui.tsx', import.meta.url), 'utf8');
  const uiCompiled = ts.transpileModule(uiSrc, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const uiMod = { exports: {} };
  const dictEn = JSON.parse(readFileSync(new URL('../src/dictionaries/en.json', import.meta.url), 'utf8'));
  const copiedValues = [];
  const origUseState = React.useState;
  vm.runInNewContext(uiCompiled, {
    exports: uiMod.exports,
    module: uiMod,
    window: { setTimeout: () => 0 },
    navigator: { clipboard: { writeText: (v) => { copiedValues.push(v); return Promise.resolve(); } } },
    require: (name) => {
      if (name === 'react') return { ...React, useState: (init) => [init, () => {}] };
      if (name === 'react/jsx-runtime') return require('react/jsx-runtime');
      if (name === 'next-intl') return { useTranslations: (ns) => createTranslator(dictEn, ns) };
      if (name === 'next/link') return { __esModule: true, default: (p) => React.createElement('a', p, p.children) };
      if (name === 'lucide-react') return new Proxy({}, { get: (_, k) => (k === '__esModule' ? true : () => null) });
      if (name === '@/components/shell/backend') return { ApiError };
      if (name === '@/components/ui') {
        const pass = ({ children }) => React.createElement(React.Fragment, null, children);
        return {
          Badge: ({ children }) => React.createElement('span', null, children),
          Button: ({ children, onClick, disabled }) => React.createElement('button', { type: 'button', onClick, disabled }, children),
          DataTable: pass,
          Drawer: ({ open, children }) => (open ? React.createElement('div', null, children) : null),
          EmptyState: () => null,
          ErrorState: () => null,
          LoadingState: () => null,
          Modal: ({ open, children }) => (open ? React.createElement('div', null, children) : null),
          Pagination: () => null,
        };
      }
      if (name === './useActorDirectory') return { useActorDirectory: () => ({}), formatActorLabel: (_a, id) => id ?? '' };
      if (name.endsWith('.css')) return { default: new Proxy({}, { get: (_, p) => String(p) }) };
      return require(name);
    },
  });
  assert.equal(React.useState, origUseState);
  const badgeTree = uiMod.exports.ActorBadge({ id: sampleUserId });
  const findCopyBtn = (node) => {
    if (!node || typeof node !== 'object') return null;
    if (node.type === 'button' && node.props?.onClick) return node;
    const kids = node.props?.children;
    for (const c of Array.isArray(kids) ? kids : [kids]) {
      const hit = findCopyBtn(c);
      if (hit) return hit;
    }
    return null;
  };
  const copyBtn = findCopyBtn(badgeTree);
  assert.ok(copyBtn, 'ActorBadge renders copy button');
  let stopped = false;
  copyBtn.props.onClick({ stopPropagation: () => { stopped = true; } });
  assert.equal(stopped, true, 'ActorBadge copy button must call e.stopPropagation()');
  assert.deepEqual(copiedValues, [sampleUserId]);

  // Review regression source assertions
  const supportSrc = readFileSync(new URL('../src/components/admin/AdminSupportCenter.tsx', import.meta.url), 'utf8');
  assert.match(supportSrc, /err instanceof ApiError && \(err\.code === 1028 \|\| err\.status === 409\)/);
  assert.doesNotMatch(supportSrc, /msg\.includes\("INVALID_STATE_TRANSITION"\)/);

  const monitoringSrc = readFileSync(new URL('../src/components/admin/AdminMonitoring.tsx', import.meta.url), 'utf8');
  assert.match(monitoringSrc, /traceReqRef\.current !== reqId/);
  assert.match(monitoringSrc, /setTraceFrom\(""\);\s*setTraceTo\(""\);/);
  assert.match(monitoringSrc, /executedTraceMode === "correlationId"/);

  // Static checks: support/page.tsx exports only default, zero hardcoded Vietnamese, zero new uiCopy hashes
  const files = [
    '../src/components/admin/financeAndAuditModel.ts',
    '../src/components/admin/AdminEscrow.tsx',
    '../src/components/admin/AdminFinance.tsx',
    '../src/components/admin/AdminMonitoring.tsx',
    '../src/components/admin/AdminSupportCenter.tsx',
    '../src/app/[locale]/admin/support/page.tsx',
  ];
  const VIETNAMESE_COPY_RE = /[À-ÖØ-öø-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;
  for (const file of files) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    // Only pre-existing evidence-file label in AdminFinance.tsx is tolerated
    const uiCopyMatches = src.match(/uiCopy\s*\(\s*['"]([^'"]+)['"]\s*\)/g) ?? [];
    const unexpected = uiCopyMatches.filter(m => !(file.endsWith('AdminFinance.tsx') && m.includes('c1e2f14a857')));
    assert.deepEqual(unexpected, [], `${file} must not introduce new uiCopy hash keys`);

    const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const ast = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind);
    const bad = [];
    const visit = (node) => {
      let value;
      if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
        value = node.text;
      }
      if (value && VIETNAMESE_COPY_RE.test(value)) {
        bad.push(`${file}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}: ${value.trim()}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
    assert.deepEqual(bad, [], `Hardcoded Vietnamese text found in ${file}`);
  }

  const supportPageSrc = readFileSync(new URL('../src/app/[locale]/admin/support/page.tsx', import.meta.url), 'utf8');
  const supportExports = supportPageSrc.match(/export\s+(?!default\b)(?:async\s+)?(?:function|const|let|var|class)\s+\w+/g) ?? [];
  assert.deepEqual(supportExports, [], 'support/page.tsx must only export default');

  const sectionPageSrc = readFileSync(new URL('../src/app/[locale]/admin/[section]/page.tsx', import.meta.url), 'utf8');
  assert.match(sectionPageSrc, /<Suspense[^>]*>\s*<AdminEscrow\s*\/>\s*<\/Suspense>/);
  assert.match(sectionPageSrc, /<Suspense[^>]*>\s*<AdminPayouts\s*\/>\s*<\/Suspense>/);
  assert.match(sectionPageSrc, /<Suspense[^>]*>\s*<AdminOrderSupport\s*\/>\s*<\/Suspense>/);
});

test('final review wave: deep-link query init, sanction revoke guard, broadcast malformed response guard, skill reason, and hardening fixes', async (t) => {
  // 1. Deep-link ?tab= / ?status= initialization via SSR
  const previewSupportHtml = await renderTask12Component('../src/components/admin/AdminOrderSupport.tsx', 'default', {
    roles: ['ADMIN'],
    searchParams: 'tab=preview',
  });
  assert.match(previewSupportHtml, /aria-pressed="true"[^>]*>Preview/);

  const onsiteSupportHtml = await renderTask12Component('../src/components/admin/AdminOrderSupport.tsx', 'default', {
    roles: ['ADMIN'],
    searchParams: 'tab=onsite',
  });
  assert.match(onsiteSupportHtml, /aria-pressed="true"[^>]*>Onsite/);

  const badTabSupportHtml = await renderTask12Component('../src/components/admin/AdminOrderSupport.tsx', 'default', {
    roles: ['ADMIN'],
    searchParams: 'tab=invalid',
  });
  assert.match(badTabSupportHtml, /aria-pressed="true"[^>]*>Overdue inputs/);

  const payoutsUnknownHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'AdminPayouts', {
    roles: ['ADMIN'],
    searchParams: 'status=UNKNOWN',
  });
  assert.match(payoutsUnknownHtml, /<option[^>]*selected=""[^>]*>UNKNOWN<\/option>/);

  const payoutsBadHtml = await renderTask12Component('../src/components/admin/AdminFinance.tsx', 'AdminPayouts', {
    roles: ['ADMIN'],
    searchParams: 'status=BOGUS',
  });
  assert.match(payoutsBadHtml, /<option[^>]*selected=""[^>]*>REQUESTED<\/option>/);

  const escrowFrozenHtml = await renderTask12Component('../src/components/admin/AdminEscrow.tsx', 'default', {
    roles: ['ADMIN'],
    searchParams: 'status=FROZEN',
  });
  assert.match(escrowFrozenHtml, /<option[^>]*value="FROZEN"[^>]*selected=""/);
  assert.match(escrowFrozenHtml, /aria-selected="true"[^>]*>Escrows/);

  // AdminModeration deep-link ?status= for disputes, reports, jobs, reviews
  const renderModeration = async (section, searchParams) => {
    const modModel = await import('../src/components/admin/catalogModerationModel.ts');
    const require = createRequire(import.meta.url);
    const React = require('react');
    const { renderToStaticMarkup } = require('react-dom/server');
    const dict = JSON.parse(readFileSync(new URL('../src/dictionaries/en.json', import.meta.url), 'utf8'));
    const sp = new URLSearchParams(searchParams);
    const src = readFileSync(new URL('../src/components/admin/AdminModeration.tsx', import.meta.url), 'utf8');
    const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    const mod = { exports: {} };
    const authToken = token(['ADMIN']);
    vm.runInNewContext(out, {
      exports: mod.exports, module: mod, URL, URLSearchParams, Intl, Promise, console, Date, Set, Map, Math,
      require: (name) => {
        if (name === 'react') return React;
        if (name === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (name === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }) => React.createElement('a', { href, ...rest }, children) };
        if (name === 'next/navigation') return { useRouter: () => ({ replace: () => {} }), usePathname: () => `/en/admin/${section}`, useSearchParams: () => sp };
        if (name === 'next-intl') return { useTranslations: (ns) => createTranslator(dict, ns), useLocale: () => 'en' };
        if (name === 'lucide-react') return new Proxy({}, { get: (_, k) => (k === '__esModule' ? true : () => null) });
        if (name === '@/components/shell/backend') return { adminApi, decodeToken: () => ({ userId: uuid(1) }), hasRole: () => true, useAuthToken: () => authToken };
        if (name === '../common/PrivateAttachments') return { __esModule: true, default: () => null };
        if (name === './OrderContextCard') return { __esModule: true, default: () => null };
    if (name === './orderSupportContract') return { submitSupportAction: async () => {}, supportActions: { input: [], revision: [] } };
        if (name === './adminPolicy') return policy;
        if (name === './catalogModerationModel') return modModel;
        if (name === './moderationPolicy') return { disputeDecisionBody: () => null, moderationActions: () => [], moderationDetailVisible: () => false };
        if (name === './ui') return {
          cx: (...xs) => xs.filter(Boolean).join(' '), errorMessage: String, formatDate: String, formatMoney: String,
          shortId: String, downloadAdminFile: () => {}, ActorBadge: () => null, AdminTable: () => null, ConfirmDialog: () => null,
          FilterBar: ({ children }) => React.createElement('form', null, children), Notice: () => null,
          PageHeader: ({ title }) => React.createElement('h1', null, title), ReadOnlyBanner: () => null,
          StatusBadge: () => null, useAdminList: () => ({ items: [], loading: false, error: null, page: 0, totalPages: 0, totalElements: 0, setPage: () => {}, reload: () => {} }),
        };
        if (name.endsWith('.css')) return { default: new Proxy({}, { get: (_, p) => String(p) }) };
        return require(name);
      },
    });
    return renderToStaticMarkup(React.createElement(mod.exports.default, { section }));
  };

  assert.match(await renderModeration('disputes', 'status=UNDER_REVIEW'), /<option[^>]*selected=""[^>]*>UNDER_REVIEW<\/option>/);
  assert.match(await renderModeration('reports', 'status=PENDING'), /<option[^>]*selected=""[^>]*>PENDING<\/option>/);
  assert.match(await renderModeration('jobs', 'status=OPEN'), /<option[^>]*value="OPEN"[^>]*selected=""/);
  assert.match(await renderModeration('reviews', 'status=HIDDEN'), /<option[^>]*value="HIDDEN"[^>]*selected=""/);

  // 2. AdminSanctions hides Revoke button on EXPIRED and REVOKED, keeps ACTIVE and SCHEDULED revocable
  const sanctionsSrc = readFileSync(new URL('../src/components/admin/AdminSanctions.tsx', import.meta.url), 'utf8');
  assert.match(sanctionsSrc, /const canRevoke = \(st === "ACTIVE" \|\| st === "SCHEDULED"\) && s\.version != null;/);

  // 3. AdminSupportCenter BroadcastTab rejects missing res?.result before clearing state; SecuritySupportTab guards !canMutate
  const supportSrc = readFileSync(new URL('../src/components/admin/AdminSupportCenter.tsx', import.meta.url), 'utf8');
  assert.match(supportSrc, /if \(!canMutate \|\| !target \|\| busy\) return;/);
  assert.match(supportSrc, /if \(!data\) \{\s*throw new Error\(t\("failedRequest"\)\);\s*\}/);

  // 4. categories/page.tsx requires reason for skill create/edit/toggle/delete
  const catSrc = readFileSync(new URL('../src/app/[locale]/admin/categories/page.tsx', import.meta.url), 'utf8');
  assert.match(catSrc, /case "reasonRequired":/);
  assert.match(catSrc, /togglingSkill/);
  assert.match(catSrc, /!skillDeleteReason\.trim\(\)/);

  // 5. AdminFinance.tsx only clears filterError when !check.error
  const financeSrc = readFileSync(new URL('../src/components/admin/AdminFinance.tsx', import.meta.url), 'utf8');
  assert.match(financeSrc, /if \(!check\.error\) \{\s*setFilterError\(null\);\s*setApplied\(/);

  // 6. authApi.reauthenticate rejects tokens missing `sub` with 403 ACCOUNT_MISMATCH
  const noSubToken = `x.${Buffer.from(JSON.stringify({ userId: uuid(1), scope: 'ROLE_SUPER_ADMIN' })).toString('base64url')}.x`;
  t.mock.method(globalThis, 'fetch', async () => Response.json({ result: { token: noSubToken } }, { status: 200 }));
  await assert.rejects(
    () => authApi.reauthenticate('super-admin', 'pw'),
    (err) => err instanceof ApiError && err.status === 403 && err.code === 'ACCOUNT_MISMATCH',
  );

  // 7. adminApi.listModeration* keeps explicit page even when params contain a conflicting page
  const modCalls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => {
    modCalls.push([path, options.params]);
    return { result: { content: [], number: 0, totalElements: 0, totalPages: 0 } };
  });
  await adminApi.listModerationJobs(3, { page: 99, status: 'OPEN' });
  await adminApi.listModerationReviews(2, { page: 99, status: 'HIDDEN' });
  await adminApi.listModerationReports(1, { page: 99, status: 'PENDING' });
  await adminApi.listModerationDisputes(4, { page: 99, status: 'OPEN' });
  assert.deepEqual(modCalls, [
    ['/job/admin/jobs', { page: 3, status: 'OPEN' }],
    ['/trust/admin/reviews', { page: 2, status: 'HIDDEN' }],
    ['/trust/admin/reports', { page: 1, status: 'PENDING' }],
    ['/trust/admin/disputes', { page: 4, status: 'OPEN' }],
  ]);

  // 8. ProviderProfileService annotates getProvidersByVerificationStatus with @Transactional(readOnly = true)
  const providerSvcSrc = readFileSync(new URL('../../identity-service/src/main/java/com/workgo/identity/service/ProviderProfileService.java', import.meta.url), 'utf8');
  assert.match(providerSvcSrc, /@Transactional\(readOnly = true\)\s*@PreAuthorize\("hasRole\('SUPER_ADMIN'\)"\)\s*public PageResponse<ProviderProfileResponse> getProvidersByVerificationStatus/);
});
