import test from 'node:test';
import assert from 'node:assert/strict';

const { toServiceDetail } = await import('../src/marketplace/api/adapters.js');

test('service detail uses published Trust reviews and rating summary', () => {
  const detail = toServiceDetail({
    service: { serviceId: 'service-id', providerId: 'provider-id', title: 'Dịch vụ', reviewCount: 0, avgRating: 0 },
    reviewSummary: {
      ratingAvg: 4.5, ratingCount: 2,
      reviews: { data: [
        { reviewId: 'review-id', reviewerId: 'user-id', rating: 5, comment: 'Tốt', isPublished: true, createdAt: '2026-12-01T00:00:00Z' },
      ] },
    },
  });
  assert.equal(detail.avgRating, 4.5);
  assert.equal(detail.reviewCount, 2);
  assert.deepEqual(detail.reviews.map(({ id, rating }) => [id, rating]), [['review-id', 5]]);
});
