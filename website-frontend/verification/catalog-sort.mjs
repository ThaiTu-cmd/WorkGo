import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogApi } from '../src/marketplace/api/catalogApi.js';
import axiosClient from '../src/marketplace/api/axiosClient.js';

test('catalog sort and server filters reach the paginated Gateway endpoint', async t => {
  const calls = [];
  t.mock.method(axiosClient, 'get', async (path, options) => { calls.push([path, options]); return { result: { data: [] } }; });
  await catalogApi.listServices({ keyword: 'logo', categoryId: 'c1', minPrice: 100, sort: 'PRICE_ASC', page: 2, size: 12 });
  assert.equal(calls[0][0], '/catalog/services');
  assert.deepEqual(calls[0][1].params, { page: 2, size: 12, keyword: 'logo', categoryId: 'c1', minPrice: 100, sort: 'PRICE_ASC' });
});
