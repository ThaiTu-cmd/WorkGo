import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

test('resuming a top-up inside Finance forwards its ID to the shell', () => {
  const source = readFileSync(new URL('../src/components/pages/finance/FinancePage.tsx', import.meta.url), 'utf8');
  const helper = source.match(/  const navigateWithin = \([\s\S]*?\n  };/)?.[0];
  assert.ok(helper);
  const calls = [];
  const code = ts.transpileModule(helper, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('onOpenTab', 'onNavigate', `${code}\nnavigateWithin('payment-gateway', { topUpId: 'topup-1' });`)(
    tab => calls.push({ tab }), (page, params) => calls.push({ page, params }),
  );
  assert.deepEqual(calls, [{ page: 'finance', params: { topUpId: 'topup-1', tab: 'deposit' } }]);
});
