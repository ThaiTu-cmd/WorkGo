import test from 'node:test';
import assert from 'node:assert/strict';
import { createTranslator } from 'next-intl';
import en from '../src/dictionaries/en.json' with { type: 'json' };
import vi from '../src/dictionaries/vi.json' with { type: 'json' };
import { authApi } from '../src/marketplace/api/authApi.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';
import * as policy from '../src/marketplace/utils/postingEligibility.js';

test('posting eligibility uses the self-service Identity endpoint and requests provider checks', async t => {
  const response = { code: 1000, result: { personal: { userId: 'provider-user' } } };
  const get = t.mock.method(axiosClient, 'get', async () => response);

  assert.equal(await authApi.getPostingEligibility(true), response);
  assert.equal(await authApi.getPostingEligibility(), response);
  assert.deepEqual(get.mock.calls.map(call => call.arguments), [
    ['/identity/users/myInfo/posting-eligibility', { params: { provider: true } }],
    ['/identity/users/myInfo/posting-eligibility', { params: { provider: false } }],
  ]);
});

test('service setup translates its error and retry states in Vietnamese and English', () => {
  const locales = [
    ['vi', vi, 'Thử lại', 'Quay lại Dịch vụ của tôi', 'Tạo dịch vụ mới'],
    ['en', en, 'Retry', 'Back to my services', 'Create a new service'],
  ];
  for (const [locale, messages, retryLabel, backLabel, title] of locales) {
    const translate = createTranslator({ locale, messages, namespace: 'posting', onError: error => { throw error; } });
    assert.equal(translate('retry'), retryLabel);
    assert.equal(translate('backToServices'), backLabel);
    assert.equal(translate('setupTitle'), title);
    for (const key of ['setupIntro', 'title', 'unavailable', 'loading']) {
      assert.ok(translate(key).trim(), `${locale}: ${key}`);
    }
    assert.match(translate('draftPublishFailed', { reason: 'test reason' }), /test reason/);
  }
});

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
