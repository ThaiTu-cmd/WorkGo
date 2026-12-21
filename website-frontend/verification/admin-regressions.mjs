import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adminDayStart, inAdminRange, feeAmounts, collectPages, toggleRecipient, supportPageParams, recipientQuery} from '../src/features/admin/adminData.js';

test('page scans stop at the configured limit and handle absent pages',async()=>{
  let calls=0;
  await assert.rejects(collectPages(async()=>({data:[++calls],totalPages:100}),undefined,2), /limit/i);
  assert.equal(calls,2);
  assert.deepEqual(await collectPages(async()=>undefined),[]);
  assert.deepEqual(await collectPages(async()=>({data:{}})),[]);
});
test('Vietnam admin dates use an exclusive end across year boundaries',()=>{
  assert.equal(adminDayStart('2026-12-31'), '2026-12-30T17:00:00.000Z');
  assert.equal(adminDayStart('2026-12-31',1), '2026-12-31T17:00:00.000Z');
  assert.equal(inAdminRange(Date.parse('2026-12-31T16:59:59.999Z'),'2026-12-31','2026-12-31'),true);
  assert.equal(inAdminRange(Date.parse('2026-12-31T17:00:00Z'),'2026-12-31','2026-12-31'),false);
});

test('fees accept exact hundredths and reject empty, excess precision and fractional VND', () => {
  assert.deepEqual(feeAmounts('3.14','7.2','0'), {successFeeRate:0.0314,cancellationFeeRate:0.072,cancellationFeeCap:0});
  for (const bad of ['', ' ', '1.234', '-1','50.01','1e1']) {
    assert.equal(feeAmounts(bad,'0','1'), null);
    assert.equal(feeAmounts('1',bad,'1'), null);
  }
  for(const bad of ['', '1.2', '9007199254740993']) assert.equal(feeAmounts('1','0',bad), null);
  for(let i=0;i<=5000;i++) assert.equal(feeAmounts((i/100).toFixed(2),'0','1').successFeeRate,i/10000);
});

test('support with exactly two full pages does not truncate the oldest cases', async () => {
  const cases=Array.from({length:200},(_,id)=>({id}));
  const rows=await collectPages(async (page,size)=>({data:cases.slice(page*size,(page+1)*size)}));
  assert.deepEqual(rows,cases);
});

test('unfiltered support requests omit status and filtered requests preserve it',()=>{
  assert.equal(new URLSearchParams(supportPageParams('',0,100)).has('status'),false);
  assert.deepEqual(supportPageParams('RECEIVED',1,100),{page:1,size:100,status:'RECEIVED'});
});

test('broadcast server search accepts the displayed short user code',()=>{
  assert.equal(recipientQuery(' US-1A2B3C '),'1A2B3C');
  assert.equal(recipientQuery(' user@example.com '),'user@example.com');
});

test('audit includes matches after page 1 even when the server caps page size',async ()=>{
  const rows=await collectPages(async page=>({data:[{id:page}],totalPages:3}));
  assert.deepEqual(rows.filter(row=>row.id===2),[{id:2}]);
});

test('broadcast preserves selections across search results and pages',()=>{
  const first={userId:'1'},last={userId:'101'};
  const both=toggleRecipient(toggleRecipient([],first),last);
  assert.deepEqual(both,[first,last]);
  assert.deepEqual(toggleRecipient(both,first),[last]);
});
