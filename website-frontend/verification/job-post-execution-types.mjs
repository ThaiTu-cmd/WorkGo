import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('FE-MISMATCH-001 regression: JobType only allows BE DIGITAL/ONSITE; no DELIVERY/APPOINTMENT sent to job-service', () => {
  const types = readFileSync(join(root, 'src/components/pages/jobs/types.ts'), 'utf8');
  const page = readFileSync(join(root, 'src/components/pages/jobs/JobPostPage.tsx'), 'utf8');

  const typeMatch = types.match(/export type JobType =([^;]+);/);
  const listMatch = types.match(/export const JOB_TYPES[^=]*=\s*\[([^\]]+)\];/);
  assert.ok(typeMatch, 'JobType declaration');
  assert.ok(listMatch, 'JOB_TYPES declaration');

  const allowed = ['DIGITAL', 'ONSITE'];
  const rejected = ['DELIVERY', 'APPOINTMENT'];

  for (const value of allowed) {
    assert.ok(typeMatch[1].includes(value), `JobType missing ${value}`);
    assert.ok(listMatch[1].includes(value), `JOB_TYPES missing ${value}`);
  }
  for (const value of rejected) {
    assert.ok(!typeMatch[1].includes(value), `JobType contains ${value}`);
    assert.ok(!listMatch[1].includes(value), `JOB_TYPES contains ${value}`);
    assert.ok(!page.includes(value), `JobPostPage references ${value}`);
  }

  assert.ok(
    !/type === "ONSITE" \|\| type === "DELIVERY"/.test(page),
    'locationSnapshot still includes DELIVERY',
  );
});

test('the v1 job creation form sends DIGITAL only, including a restored draft', () => {
  const page = readFileSync(join(root, 'src/components/pages/jobs/JobPostPage.tsx'), 'utf8');
  assert.match(page, /saved\.body\.executionType !== 'DIGITAL'/);
  assert.match(page, /executionType:\s*'DIGITAL'/);
  assert.doesNotMatch(page, /JOB_TYPES\.map\(t\s*=>/);
});
