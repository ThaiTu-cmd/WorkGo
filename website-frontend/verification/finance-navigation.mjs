import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localizedPagePath } from '../src/lib/routes.ts';

test('resuming a top-up inside Finance routes to deposit tab with topUpId', () => {
  const source = readFileSync(new URL('../src/features/finance/FinancePage.tsx', import.meta.url), 'utf8');
  assert.match(source, /const active = topUpId \? "deposit" : tab === "payout" \|\| tab === "deposit" \? tab : "wallet";/);
  assert.match(source, /<TopUpPanel key=\{amount\} initialAmount=\{amount\} initialTopUpId=\{topUpId\} \/>/);
  assert.equal(localizedPagePath('vi', 'payment-gateway', { topUpId: 'topup-1' }), '/vi/finance?tab=deposit&topUpId=topup-1');
  assert.equal(localizedPagePath('en', 'payout-settings'), '/en/finance?tab=payout');
});
