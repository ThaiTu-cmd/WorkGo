import type { OrderDto } from '@/api/types';
import { cancelMode } from './cancellation';

const waiting = { orderStatus: 'PENDING_PROVIDER' } as OrderDto;

test('both parties can cancel before the provider accepts and no payment exists', () => {
  expect(cancelMode(waiting, 'CLIENT', null)).toBe('immediate');
  expect(cancelMode(waiting, 'PROVIDER', null)).toBe('immediate');
});
