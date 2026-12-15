import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

test('saving a draft uploads its files and never publishes; failures preserve the pending command', async () => {
  const source = readFileSync(new URL('../src/components/pages/jobs/JobPostPage.tsx', import.meta.url), 'utf8');
  const start = source.indexOf('      if(saveOnly || files.length)');
  const end = source.indexOf('\n      if(!mounted.current)return;', source.indexOf("throw new Error('Missing published job receipt')", start));
  assert.ok(start > 0 && end > start);
  const code = ts.transpileModule(source.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const execute = new Function('jobApi', 'files', `return (async () => {
    const saveOnly=true, receipt=null, body={}, key='creation-key', token='token';
    const decodeToken=()=>({userId:'client-1'}), draft={current:null}, draftPayload={current:null};
    const mounted={current:true}, identity='files';
    ${code}
  })();`);
  const calls = [];
  const api = {
    createDraft: async () => ({ result: { jobId: 'draft-1', clientId: 'client-1', status: 'PAUSED' } }),
    uploadAttachment: async (id, file) => calls.push([id, file.name]),
    updateJob: async () => { throw new Error('Draft must not publish'); },
  };
  await execute(api, [{ name: 'brief.pdf' }, { name: 'design.png' }]);
  assert.deepEqual(calls, [['draft-1', 'brief.pdf'], ['draft-1', 'design.png']]);
  await assert.rejects(execute({ ...api, uploadAttachment: async () => { throw new Error('offline'); } }, [{ name: 'brief.pdf' }]), /offline/);
});
