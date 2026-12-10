import test from 'node:test';
import assert from 'node:assert/strict';
import * as policy from '../src/marketplace/utils/postingEligibility.js';

test('personal information must be complete before posting, without requiring an avatar or address', () => {
  assert.deepEqual(policy.validatePostingProfile('', ''), { fullName: 'nameInvalid', phone: 'phoneInvalid' });
  assert.deepEqual(policy.validatePostingProfile('Nguyễn Văn A', '0912345678'), {});
  assert.deepEqual(policy.validatePostingProfile('<b></b>', '09123'), { fullName: 'nameInvalid', phone: 'phoneInvalid' });
});

test('provider may draft after completing personal data but must explicitly enable orders before publishing', () => {
  const eligibility = { personal: { profileComplete: true }, provider: { mayReceiveNewOrders: false, reasons: ['NOT_ACCEPTING_ORDERS'] } };
  assert.equal(policy.mayCreatePost(eligibility, true), true);
  assert.equal(policy.mayPublishService(eligibility), false);
  assert.equal(policy.mayCreatePost({ personal: { profileComplete: false } }, false), false);
  assert.equal(policy.mayCreatePost({ personal: { profileComplete: true } }, false), true);
  assert.equal(policy.mayCreatePost({ personal: { profileComplete: true }, provider: null }, true), false);
  assert.equal(policy.mayPublishService({ ...eligibility, provider: { mayReceiveNewOrders: true }, financiallyRestricted: false }), true);
  assert.equal(policy.mayPublishService({ ...eligibility, provider: { mayReceiveNewOrders: true }, financiallyRestricted: true }), false);
});
