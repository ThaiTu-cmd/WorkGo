import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleAuth } from '../src/lib/auth-bff.js';
import { authApi } from '../src/marketplace/api/authApi.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';
import { legacyRedirectPath, localizedPagePath, matchPath, routeAccess } from '../src/lib/routes.ts';
import {
  codeErrorKey, pendingFromLogin, readPendingVerification, savePendingVerification,
} from '../src/features/auth/verification.ts';

const read = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const generation = '00000000-0000-0000-0000-000000000001';
const login = upstream => handleAuth(new Request('https://workgo.test/api/auth/login', {
  method: 'POST', headers: { Origin: 'https://workgo.test', Host: 'workgo.test', 'X-WorkGo-Session': generation },
  body: JSON.stringify({ userName: 'a', password: 'b' }),
}), 'login', async () => upstream);

test('login BFF passes EMAIL_NOT_VERIFIED through without touching the session cookie', async () => {
  const response = await login(Response.json({ code: 1095, message: 'x' }, { status: 403 }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, 1095);
  assert.equal(response.headers.get('Set-Cookie'), null);
  const other = await login(Response.json({ code: 1007 }, { status: 403 }));
  assert.equal((await other.json()).code, undefined);
});

test('both login surfaces and both registration surfaces lead to the verification step', () => {
  assert.match(read('features/auth/LoginForm.tsx'), /code === EMAIL_NOT_VERIFIED[\s\S]*onVerifyEmail\(\)/);
  assert.match(read('features/auth/RegisterForm.tsx'), /emailVerificationRequired === true[\s\S]*requestCode: true[\s\S]*onVerify\(\)[\s\S]*onRegistered\(d\.userName\)/);
  for (const file of ['features/auth/AuthModal.tsx', 'features/auth/AuthPage.tsx']) {
    assert.match(read(file), /onVerifyEmail=\{goVerify\}/, file);
    assert.match(read(file), /onVerify=\{goVerify\}/, file);
  }
  assert.equal(localizedPagePath('vi', 'register-verification'), '/vi/register/verify');
  assert.equal(matchPath('/register/verify')?.page, 'register-verification');
  assert.equal(routeAccess('register-verification'), 'public');
});

test('automatic code request is consumed before sending so it runs once', () => {
  const source = read('features/auth/RecoveryPage.tsx');
  assert.match(source, /if \(!saved\?\.requestCode \|\| !saved\.email\) return;\s*savePendingVerification\(\{ email: saved\.email, userName: saved\.userName \}\);\s*void send\(\);/);
  assert.doesNotMatch(source, /[?&]email=/);
});

test('pending verification keeps the email out of the username and restores the countdown', () => {
  const data = new Map();
  globalThis.sessionStorage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  try {
    assert.deepEqual(pendingFromLogin(' a@b.co '), { email: 'a@b.co' });
    assert.deepEqual(pendingFromLogin('nguyenvana'), { email: '', userName: 'nguyenvana' });
    savePendingVerification({ email: 'a@b.co', challengeId: 'c1', resendAt: 100_000 });
    assert.equal(readPendingVerification(70_000).resendIn, 30);
    assert.equal(readPendingVerification(200_000).resendIn, 0);
    data.set('workgo.verify-registration', '{broken');
    assert.equal(readPendingVerification(), null);
  } finally { delete globalThis.sessionStorage; }
});

test('verification endpoints are called without the old token', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'post', async (path, body, config) => { calls.push({ path, body, config }); return { code: 1000 }; });
  await authApi.requestRegistrationCode('a@b.co');
  await authApi.confirmRegistrationCode('c1', '123456');
  assert.deepEqual(calls, [
    { path: '/identity/auth/registration-verification/request', body: { email: 'a@b.co' }, config: { skipAuth: true } },
    { path: '/identity/auth/registration-verification/confirm', body: { challengeId: 'c1', code: '123456' }, config: { skipAuth: true } },
  ]);
});

test('code errors separate a bad code from network, rate limit and outage', () => {
  assert.equal(codeErrorKey({ status: 400, code: 1092 }), 'invalid');
  assert.equal(codeErrorKey({ status: 429, code: 1093 }), 'rateLimited');
  assert.equal(codeErrorKey({ status: 0 }), 'network');
  assert.equal(codeErrorKey({ status: 503, code: 1091 }), 'unavailable');
  assert.equal(codeErrorKey(new Error('no challenge')), 'unavailable');
});

test('backend Google redirect reaches the callback route with every parameter intact', () => {
  for (const [locale, query] of [['vi', 'flowId=f1&ticket=t-_1'], ['en', 'flowId=f1&error=accountExists']]) {
    const url = new URL(legacyRedirectPath(locale, new URLSearchParams(`page=google-callback&${query}`)), 'https://workgo.test');
    assert.equal(url.pathname, `/${locale}/auth/google/callback`);
    assert.equal(url.search, `?${query}`);
  }
  assert.match(read('features/auth/GoogleCallbackPage.tsx'), /safeNext\(next, localizedPagePath\(locale, "catalog"\)\)/);
  assert.match(read('marketplace/api/googleLogin.js'), /at: Date\.now\(\), next \}/);
});
