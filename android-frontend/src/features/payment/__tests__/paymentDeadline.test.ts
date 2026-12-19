import { paymentDeadline } from '../payment';

test('payment deadline follows provider acceptance and honors an earlier backend slot cutoff', () => {
  const accepted = { createdAt: '2026-11-12T10:00:00Z', providerAcceptedAt: '2026-11-12T10:25:00Z' };

  expect(paymentDeadline(accepted)?.toISOString()).toBe('2026-11-12T10:55:00.000Z');
  expect(paymentDeadline({ ...accepted, payableUntil: '2026-11-12T10:40:00Z' })?.toISOString()).toBe('2026-11-12T10:40:00.000Z');
});
