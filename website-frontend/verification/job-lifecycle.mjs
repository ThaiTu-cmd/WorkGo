import test from 'node:test';
import assert from 'node:assert/strict';
import { jobApi } from '../src/marketplace/api/jobApi.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';

test('job lifecycle uses owner and application routes with pagination', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => { calls.push([path, options?.params]); return { result: { data: [] } }; });
  await jobApi.getMyJobs({ page: 2 });
  await jobApi.getMyApplications({ page: 1 });
  await jobApi.getJobApplications('job-1', { page: 3 });
  await jobApi.getJob('job-1');
  assert.deepEqual(calls.map(call => call[0]), [
    '/job/jobs/my-jobs', '/job/applications/my-applications', '/job/jobs/job-1/applications', '/job/jobs/job-1',
  ]);
  assert.equal(calls[0][1].page, 2);
  assert.equal(calls[2][1].page, 3);
});

test('draft creation, publication and deletion keep the same job identity', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'post', async (path, body, options) => { calls.push(['POST', path, options?.headers]); return { result: { jobId: 'job-1', status: 'PAUSED' } }; });
  t.mock.method(axiosClient, 'put', async (path, body) => { calls.push(['PUT', path, body]); return { result: { jobId: 'job-1', status: body.status } }; });
  t.mock.method(axiosClient, 'delete', async path => { calls.push(['DELETE', path]); return { code: 1000 }; });
  const key = 'create-key-123';
  const draft = await jobApi.createDraft({ title: 'A job' }, key);
  assert.equal(draft.result.status, 'PAUSED');
  await jobApi.updateJob(draft.result.jobId, { status: 'OPEN' });
  await jobApi.deleteJob(draft.result.jobId);
  assert.deepEqual(calls, [
    ['POST', '/job/jobs/drafts', { 'Idempotency-Key': key }],
    ['PUT', '/job/jobs/job-1', { status: 'OPEN' }],
    ['DELETE', '/job/jobs/job-1'],
  ]);
});
