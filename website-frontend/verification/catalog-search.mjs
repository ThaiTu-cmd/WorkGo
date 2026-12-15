import test from 'node:test';
import assert from 'node:assert/strict';
import { listPublishedServices } from '../src/marketplace/api/catalogListing.js';

test('Catalog fetches only the requested page and preserves server counts and filters', async () => {
  const calls=[];
  const api={getRootCategories:async()=>({result:{data:[]}}),listServices:async filters=>{
    calls.push(filters); return {result:{data:[{serviceId:'s1',executionType:'DIGITAL'}],totalPages:15,totalElements:172,currentPage:2}};
  }};
  const result=await listPublishedServices({api,page:2,keyword:'studio',categoryId:'root',minRating:4,maxDeliveryDays:3,verifiedOnly:true});
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0],{page:2,size:12,sort:'POPULAR',keyword:'studio',categoryId:'root',minRating:4,maxDeliveryDays:3,verifiedOnly:true});
  assert.equal(result.totalElements,172); assert.equal(result.totalPages,15); assert.equal(result.currentPage,2);
});
