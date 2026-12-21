import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { authApi } from '../src/marketplace/api/authApi.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';

test('password change sends only the two passwords to the protected Identity endpoint', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'post', async (path, body) => { calls.push({ path, body }); return { code: 1000 }; });
  await authApi.changePassword('old-secret', 'new-secret-123');
  assert.deepEqual(calls, [{ path: '/identity/auth/password', body: { currentPassword: 'old-secret', newPassword: 'new-secret-123' } }]);
});

test('security settings form signs out after a successful password change', () => {
  const source = readFileSync(new URL('../src/features/settings/SecuritySettings.tsx', import.meta.url), 'utf8');
  assert.match(source, /await authApi\.changePassword\(current, password\);[\s\S]*await authApi\.logout\(\)/);
  assert.match(source, /router\.replace\(localizedPagePath\(locale, "login"\)\)/);
});
