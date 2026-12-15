import test from 'node:test';
import assert from 'node:assert/strict';
import { profileOverview, publicReviews } from '../src/marketplace/api/profileOverview.js';

test('profile overview reads server totals and wallet balance', () => {
  const summary = profileOverview({ result: { totalElements: 23 } },
    { result: { balance: 120000, currency: 'VND' } },
    { result: { totalElements: 2, data: [{ addressId: 'a' }] } },
    { result: { totalElements: 4, data: [{ reviewId: 'r' }] } },
    { result: { totalElements: 3 } });
  assert.deepEqual(summary, { orders: 23, balance: 120000, currency: 'VND', addresses: 2, reviews: 4, writtenReviews: 3 });
});

test('profile overview does not invent totals when an API is unavailable', () => {
  assert.deepEqual(profileOverview(null, null, null, null, null), {
    orders: null, balance: null, currency: 'VND', addresses: null, reviews: null, writtenReviews: null,
  });
});

test('public client reviews use the nested page and published records only', () => {
  const result = publicReviews({ result: {
    ratingAvg: 4.5, ratingCount: 2,
    reviews: { currentPage: 0, totalPages: 2, data: [
      { reviewId: 'a', rating: 5, comment: 'Good', isPublished: true },
      { reviewId: 'b', rating: 1, comment: 'Hidden', isPublished: false },
    ] },
  } });
  assert.equal(result.ratingAvg, 4.5);
  assert.equal(result.ratingCount, 2);
  assert.equal(result.totalPages, 2);
  assert.deepEqual(result.items.map(item => item.reviewId), ['a']);
});
