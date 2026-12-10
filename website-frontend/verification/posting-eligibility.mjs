import test from 'node:test';
import assert from 'node:assert/strict';
import * as policy from '../src/marketplace/utils/postingEligibility.js';

test('personal information must be complete before posting, without requiring an avatar or address', () => {
  assert.deepEqual(policy.validatePostingProfile('', ''), { fullName: 'nameInvalid', phone: 'phoneInvalid' });
  assert.deepEqual(policy.validatePostingProfile('Nguyễn Văn A', '0912345678'), {});
  assert.deepEqual(policy.validatePostingProfile('<b></b>', '09123'), { fullName: 'nameInvalid', phone: 'phoneInvalid' });
});

test('provider cannot create a service or draft until every publishing requirement is complete', () => {
  const eligibility = { personal: { profileComplete: true }, provider: { mayReceiveNewOrders: false, reasons: ['NOT_ACCEPTING_ORDERS'] } };
  assert.equal(policy.mayCreatePost(eligibility, true), false);
  assert.equal(policy.mayPublishService(eligibility), false);
  assert.equal(policy.mayCreatePost({ personal: { profileComplete: false } }, false), false);
  assert.equal(policy.mayCreatePost({ personal: { profileComplete: true } }, false), true);
  assert.equal(policy.mayCreatePost({ personal: { profileComplete: true }, provider: null }, true), false);
  assert.equal(policy.mayPublishService({ ...eligibility, provider: { mayReceiveNewOrders: true }, financiallyRestricted: false }), true);
  assert.equal(policy.mayPublishService({ ...eligibility, provider: { mayReceiveNewOrders: true }, financiallyRestricted: true }), false);
  assert.equal(policy.mayCreatePost({ ...eligibility, provider: { mayReceiveNewOrders: true }, financiallyRestricted: false }, true), true);
  assert.equal(policy.mayCreatePost({ ...eligibility, provider: { mayReceiveNewOrders: true }, financiallyRestricted: true }, true), false);
});

test('new-service links require setup while editing an existing service keeps its route', () => {
  assert.equal(policy.serviceEntryPage('service-form'), 'service-setup');
  assert.equal(policy.serviceEntryPage('service-form', 'existing-service'), 'service-form');
  assert.equal(policy.serviceEntryPage('my-services'), 'my-services');
});
