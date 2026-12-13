import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as authValidation from '../src/components/pages/auth/authValidation.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('authValidation enforces matching confirmPassword on registration', () => {
  const src = readFileSync(join(root, 'src/components/pages/auth/authValidation.ts'), 'utf8');
  assert.match(src, /confirmPassword/, 'registerSchema must include confirmPassword');
  assert.match(src, /\.refine\(/, 'registerSchema must refine password === confirmPassword');
});

test('LoginPage, RegisterPage, AuthModal, and AdminShell use PasswordInput with eye toggle and Register flows include confirmPassword', () => {
  const login = readFileSync(join(root, 'src/components/pages/auth/LoginPage.tsx'), 'utf8');
  const reg = readFileSync(join(root, 'src/components/pages/auth/RegisterPage.tsx'), 'utf8');
  const modal = readFileSync(join(root, 'src/marketplace/components/common/AuthModal/AuthModal.jsx'), 'utf8');
  const admin = readFileSync(join(root, 'src/components/admin/AdminShell.tsx'), 'utf8');

  assert.match(login, /PasswordInput/, 'LoginPage must render PasswordInput');
  assert.match(reg, /PasswordInput/, 'RegisterPage must render PasswordInput');
  assert.match(reg, /confirmPassword/, 'RegisterPage must include confirmPassword');
  assert.match(modal, /PasswordInput/, 'AuthModal must render PasswordInput');
  assert.match(modal, /confirmPassword/, 'AuthModal register mode must include confirmPassword');
  assert.match(modal, /phoneSchema/, 'AuthModal register mode must validate the phone number');
  assert.match(modal, /security-support/, 'AuthModal must link to security support');
  assert.match(admin, /PasswordInput/, 'AdminShell login must render PasswordInput');
});

test('registerSchema and password confirmation helpers reject missing or mismatched confirmPassword at runtime', () => {
  const base = {
    name: 'Nguyen Van A',
    userName: 'nguyenvana',
    email: 'a@example.com',
    phone: '0901234567',
    password: 'secret123',
  };

  const missing = authValidation.registerSchema.safeParse({ ...base, confirmPassword: '' });
  assert.equal(missing.success, false, 'empty confirmPassword must fail registerSchema');
  assert.ok(missing.error.flatten().fieldErrors.confirmPassword?.[0], 'empty confirmPassword must produce field error');

  const mismatch = authValidation.registerSchema.safeParse({ ...base, confirmPassword: 'secret124' });
  assert.equal(mismatch.success, false, 'mismatched confirmPassword must fail registerSchema');
  assert.ok(mismatch.error.flatten().fieldErrors.confirmPassword?.[0], 'mismatched confirmPassword must produce field error');

  const matched = authValidation.registerSchema.safeParse({ ...base, confirmPassword: 'secret123' });
  assert.equal(matched.success, true, 'matching confirmPassword must pass registerSchema');

  assert.equal(typeof authValidation.validateRegisterPasswords, 'function', 'validateRegisterPasswords must be exported');
  assert.equal(typeof authValidation.validateConfirmPassword, 'function', 'validateConfirmPassword must be exported');
  assert.ok(authValidation.validateRegisterPasswords('12345', '12345'), 'short password must return error');
  assert.ok(authValidation.validateRegisterPasswords('secret123', ''), 'empty confirmPassword must return error');
  assert.ok(authValidation.validateRegisterPasswords('secret123', 'other123'), 'mismatched confirmPassword must return error');
  assert.equal(authValidation.validateRegisterPasswords('secret123', 'secret123'), undefined);
  assert.equal(authValidation.validateConfirmPassword('secret123', 'secret123'), undefined);
});
