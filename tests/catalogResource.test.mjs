import test from 'node:test';
import assert from 'node:assert/strict';
import { createCatalogResource } from '../src/utils/catalogResource.js';

test('filtered catalog requests one page, uses matching total, and ignores late responses', async () => {
  const pending = [];
  const resource = createCatalogResource('experiment', { client: { get: (url, options) =>
    new Promise(resolve => pending.push({url, options, resolve})) } });
  const old = resource.load({ page: 1, pageSize: 20, dateFrom: '2025-01-01' });
  const current = resource.load({ page: 2, pageSize: 20, dateFrom: '2026-01-01' });
  assert.equal(pending.length, 2);
  assert.equal(pending[0].options.signal.aborted, true);
  pending[1].resolve({ data: {items: [{ID: 22}], pagination: {itemCount: 23}} });
  await current;
  pending[0].resolve({ data: {items: [{ID: 1}], pagination: {itemCount: 100}} });
  await old;
  assert.deepEqual(resource.state.items, [{ID: 22}]);
  assert.equal(resource.state.total, 23);
  assert.equal(resource.state.loading, false);
  assert.equal(pending[1].options.params.pageIndex, 2);
  assert.equal(pending[1].options.params.dateFrom, '2026-01-01');
});

test('leaving the catalog discards late completion and clears old totals while loading', async () => {
  let complete;
  const resource = createCatalogResource('method', { client: {get: () => new Promise(r => {complete = r;})} });
  const pending = resource.load({page: 1, pageSize: 20});
  assert.equal(resource.state.total, null);
  resource.cancel();
  complete({data: {items: [{ID: 1}], pagination: {itemCount: 1}}});
  await pending;
  assert.deepEqual(resource.state.items, []);
  assert.equal(resource.state.loading, false);
});
