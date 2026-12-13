import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

test('Android job creation keeps the restored command and submitted payload DIGITAL', () => {
  const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/features/jobs/JobPostScreen.tsx'), 'utf8');
  assert.match(source, /b\.executionType !== 'DIGITAL'/);
  assert.match(source, /executionType:\s*'DIGITAL'/);
  assert.doesNotMatch(source, /setType\('ONSITE'\)/);
});
