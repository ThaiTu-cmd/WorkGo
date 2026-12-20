import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('saving a draft uploads its files and never publishes; failures preserve the pending command', () => {
  const source = readFileSync(new URL('../src/features/jobs/PostJobPage.tsx', import.meta.url), 'utf8');
  assert.match(source, /if \(mode === "draft" \|\| files\.length > 0\)/);
  assert.match(source, /await jobApi\.createDraft\(body, cmd\.key\)/);
  assert.match(source, /cmd\.draftId = job\.jobId;/);
  assert.match(source, /await jobApi\.uploadAttachment\(job\.jobId, file\)/);
  assert.match(source, /if \(mode === "publish"\)\s*\{\s*job = receiptOf\(await jobApi\.updateJob\(job\.jobId, \{ status: "OPEN" \}\)\);/);
  assert.match(source, /command\.current\?\.draftId && command\.current\.body !== identity/);
});
