import test from 'node:test';
import assert from 'node:assert/strict';
import { readCheckoutDraft } from '../src/features/checkout/checkoutDraft.js';

test('checkout draft belongs to the current account key', () => {
  const first = { service: { serviceId: 's1' }, pkg: { id: 'p1' } };
  const data = new Map([['workgo.checkout:user-a', JSON.stringify(first)]]);
  const storage = { getItem: (key) => data.get(key) ?? null };
  assert.deepEqual(readCheckoutDraft(storage, 'workgo.checkout:user-a'), first);
  assert.equal(readCheckoutDraft(storage, 'workgo.checkout:user-b'), null);
});

test('corrupt or incomplete drafts are ignored', () => {
  const storage = { getItem: () => '{invalid' };
  assert.equal(readCheckoutDraft(storage, 'workgo.checkout:user-a'), null);
  assert.equal(readCheckoutDraft({ getItem: () => JSON.stringify({ service: { serviceId: 's1' } }) }, 'key'), null);
});
