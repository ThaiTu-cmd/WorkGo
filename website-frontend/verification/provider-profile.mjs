import test from 'node:test';
import assert from 'node:assert/strict';
import { toProvider } from '../src/marketplace/api/adapters.js';
import { certificationNames, portfolioMediaUrls, portfolioDraftBody, skillSelectionBody } from '../src/marketplace/api/providerShowcase.js';
import { reputationCap, canAppealSanction } from '../src/marketplace/api/providerReputation.js';

test('provider profile adapter retains real public identity and profile fields', () => {
  const provider = toProvider({
    providerProfileId: 'provider-1', userId: 'user-1', businessName: 'Studio A',
    avatarUrl: '/api/v1/identity/profile-media/11111111-1111-4111-8111-111111111111/content',
    coverUrl: '/api/v1/identity/profile-media/22222222-2222-4222-8222-222222222222/content',
    headline: 'Design', serviceArea: 'Hanoi', yearsOfExperience: 5,
    languages: 'vi,en', workingHours: 'Mon-Fri', certificationsJson: '[]',
    ratingAvg: 4.7, ratingCount: 9, completedOrderCount: 20,
    isFinanciallyRestricted: true, isAcceptingOrders: false,
  });
  assert.equal(provider.userId, 'user-1');
  assert.equal(provider.avatarUrl, '/api/v1/identity/profile-media/11111111-1111-4111-8111-111111111111/content');
  assert.equal(provider.avatar, provider.avatarUrl);
  assert.equal(provider.coverUrl, '/api/v1/identity/profile-media/22222222-2222-4222-8222-222222222222/content');
  assert.equal(provider.headline, 'Design');
  assert.equal(provider.ratingCount, 9);
  assert.equal(provider.completedOrderCount, 20);
  assert.equal(provider.financiallyRestricted, true);
  assert.equal(provider.acceptingOrders, false);
});

test('portfolio payload accepts only owned media paths and safe project links', () => {
  const coverUrl = '/api/v1/identity/profile-media/11111111-1111-4111-8111-111111111111/content';
  assert.deepEqual(portfolioDraftBody({ title: '  Project  ', description: 'Description', coverUrl,
    mediaUrls: [coverUrl], projectUrl: 'https://example.com/project', completedDate: '2026-12-01', status: 'PUBLISHED' }), {
    title: 'Project', description: 'Description', coverUrl, mediaUrls: [coverUrl],
    projectUrl: 'https://example.com/project', completedDate: '2026-12-01', status: 'PUBLISHED',
  });
  assert.equal(portfolioDraftBody({ title: 'Project', coverUrl: 'data:image/png;base64,abc' }), null);
  assert.equal(portfolioDraftBody({ title: 'Project', projectUrl: 'javascript:alert(1)' }), null);
});

test('portfolio and certification JSON is parsed without exposing malformed records', () => {
  assert.deepEqual(portfolioMediaUrls('{bad'), []);
  assert.deepEqual(certificationNames('["Certificate A", 42, " Certificate B "]'), ['Certificate A', 'Certificate B']);
  assert.deepEqual(certificationNames('{bad'), []);
});

test('skill selection rejects duplicate, unknown and oversized selections', () => {
  const catalog = [{ skillId: 'a', name: 'A' }, { skillId: 'b', name: 'B' }];
  assert.deepEqual(skillSelectionBody([{ skillId: 'a', level: 'ADVANCED' }], catalog), [{ skillId: 'a', level: 'ADVANCED' }]);
  assert.equal(skillSelectionBody([{ skillId: 'a', level: 'ADVANCED' }, { skillId: 'a', level: 'ADVANCED' }], catalog), null);
  assert.equal(skillSelectionBody([{ skillId: 'c', level: 'ADVANCED' }], catalog), null);
});

test('reputation cap follows D09 score bands and the new-provider limit', () => {
  assert.equal(reputationCap(80, false), 5);
  assert.equal(reputationCap(80, true), 1);
  assert.equal(reputationCap(65, false), 3);
  assert.equal(reputationCap(45, false), 2);
  assert.equal(reputationCap(25, false), 1);
  assert.equal(reputationCap(10, false), 0);
  assert.equal(reputationCap(3, false), 0);
  assert.equal(reputationCap(null, false), null);
});

test('appeal action is limited to the owner’s seven-day window', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  assert.equal(canAppealSanction({ effectiveAt: '2026-12-10T12:00:00Z' }, now), true);
  assert.equal(canAppealSanction({ effectiveAt: '2026-12-05T12:00:00Z' }, now), false);
  assert.equal(canAppealSanction({ effectiveAt: '2026-12-10T12:00:00Z', revokedAt: '2026-12-11T00:00:00Z' }, now), false);
});
