import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'vue/compiler-sfc';
import { createRelationshipQuery } from '../src/utils/gpcsRelationshipQuery.js';

const request = { entityType: 'part', ID: '3', kind: 'direct-records', page: 1, pageSize: 3 };
function response(overrides = {}) {
  return {
    entityType: 'part', entityID: '3', kind: 'direct-records', indexVersion: '7',
    counts: { directRecords: 0, structuralContexts: 0, contextRecords: 0 },
    items: [], pagination: { page: 1, pageSize: 3, total: 0, hasMore: false },
    partial: false, ...overrides,
  };
}
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('loads only the requested object and selected preview, with encoded ID', async () => {
  const calls = [];
  const query = createRelationshipQuery({ client: { get: async (url, options) => {
    calls.push({ url, params: options.params });
    return { data: response({ entityID: 'a/b' }) };
  } } });
  await query.load({ entityType: 'part', ID: 'a/b', kind: 'direct-records' });
  assert.deepEqual(calls, [{ url: '/api/part/a%2Fb/relationships', params: {
    kind: 'direct-records', page: 1, pageSize: 3,
  } }]);
});

test('does not cache without an explicit dataset identity', async () => {
  let calls = 0;
  const query = createRelationshipQuery({ client: { get: async () => {
    calls += 1;
    return { data: response() };
  } } });
  await query.load(request);
  await query.load(request);
  assert.equal(calls, 2);
});

test('dataset-scoped instance cache isolates objects and invalidates requested object', async () => {
  const calls = [];
  const query = createRelationshipQuery({ datasetIdentity: 'private-test', client: { get: async url => {
    calls.push(url);
    return { data: response({ entityID: url.split('/')[3] }) };
  } } });
  await query.load(request);
  await query.load(request);
  await query.load({ ...request, ID: '4' });
  query.invalidate({ entityType: 'part', ID: '3' });
  await query.load(request);
  await query.load({ ...request, ID: '4' });
  assert.equal(calls.length, 3);
});

test('separate instances never share authenticated data even with same dataset identity', async () => {
  let calls = 0;
  const client = { get: async () => { calls += 1; return { data: response() }; } };
  await createRelationshipQuery({ client, datasetIdentity: 'same' }).load(request);
  await createRelationshipQuery({ client, datasetIdentity: 'same' }).load(request);
  assert.equal(calls, 2);
});

test('cancellation cannot populate a cache even when transport ignores the signal', async () => {
  const pending = deferred();
  let calls = 0;
  const controller = new AbortController();
  const query = createRelationshipQuery({ datasetIdentity: 'test', client: { get: async () => {
    calls += 1;
    return calls === 1 ? pending.promise : { data: response() };
  } } });
  const first = query.load({ ...request, signal: controller.signal });
  controller.abort();
  pending.resolve({ data: response() });
  await assert.rejects(first, { name: 'AbortError' });
  await query.load(request);
  assert.equal(calls, 2);
});

test('invalidation rejects an in-flight response and cannot cache it', async () => {
  const pending = deferred();
  let calls = 0;
  const query = createRelationshipQuery({ datasetIdentity: 'test', client: { get: async () => {
    calls += 1;
    return calls === 1 ? pending.promise : { data: response() };
  } } });
  const first = query.load(request);
  query.invalidate({ entityType: 'part', ID: '3' });
  pending.resolve({ data: response() });
  await assert.rejects(first, { name: 'AbortError' });
  await query.load(request);
  assert.equal(calls, 2);
});

test('version change clears old pages and reports reset, including across kinds', async () => {
  let version = '7';
  let calls = 0;
  const query = createRelationshipQuery({ datasetIdentity: 'test', client: { get: async (_, { params }) => {
    calls += 1;
    return { data: response({ kind: params.kind, indexVersion: version,
      pagination: { page: params.page, pageSize: params.pageSize, total: 0, hasMore: false } }) };
  } } });
  assert.equal((await query.load(request)).versionChanged, false);
  version = '8';
  assert.equal((await query.load({ ...request, kind: 'structural-contexts' })).versionChanged, true);
  const refreshed = await query.load(request);
  assert.equal(refreshed.indexVersion, '8');
  assert.equal(refreshed.versionChanged, false);
  assert.equal(calls, 3);
});

test('a new version invalidates concurrent older requests', async () => {
  const pending = deferred();
  let calls = 0;
  const query = createRelationshipQuery({ client: { get: async (_, { params }) => {
    calls += 1;
    if (calls === 2) return pending.promise;
    return { data: response({ kind: params.kind, indexVersion: calls === 1 ? '7' : '8' }) };
  } } });
  await query.load(request);
  const old = query.load(request);
  await query.load({ ...request, kind: 'structural-contexts' });
  pending.resolve({ data: response() });
  await assert.rejects(old, { name: 'AbortError' });
});

test('the first out-of-order response cannot replace a newer completed response', async () => {
  const pending = deferred();
  let calls = 0;
  const query = createRelationshipQuery({ client: { get: async () => {
    calls += 1;
    return calls === 1 ? pending.promise : { data: response({ indexVersion: '8' }) };
  } } });
  const old = query.load(request);
  await query.load(request);
  pending.resolve({ data: response({ indexVersion: '7' }) });
  await assert.rejects(old, { name: 'AbortError' });
  assert.equal((await query.load(request)).versionChanged, false);
});

test('unavailable API errors are retained and retry never falls back to collection', async () => {
  const failure = Object.assign(new Error('unavailable'), { response: { status: 503 } });
  const calls = [];
  const query = createRelationshipQuery({ client: { get: async url => {
    calls.push(url);
    if (calls.length === 1) throw failure;
    return { data: response() };
  } } });
  await assert.rejects(query.load(request), error => error === failure);
  await query.load(request);
  assert.deepEqual(calls, ['/api/part/3/relationships', '/api/part/3/relationships']);
});

test('rejects invalid inputs without making a request', async () => {
  let calls = 0;
  const query = createRelationshipQuery({ client: { get: async () => { calls += 1; } } });
  for (const change of [
    { entityType: 'experiment' }, { ID: '' }, { kind: 'records' },
    { page: 0 }, { page: 1.5 }, { pageSize: 51 }, { pageSize: 0 },
  ]) await assert.rejects(query.load({ ...request, ...change }), TypeError);
  assert.equal(calls, 0);
});

test('rejects wrong identity, kind, version, pagination, counts and malformed items', async () => {
  const invalid = [
    { entityID: '4' }, { entityType: 'context' }, { kind: 'context-records' },
    { indexVersion: '' }, { partial: 'false' }, { counts: {} }, { items: {} },
    { pagination: { page: 2, pageSize: 3, total: 0, hasMore: false } },
    { pagination: { page: 1, pageSize: 10, total: 0, hasMore: false } },
    { pagination: { page: 1, pageSize: 3, total: 0, hasMore: true } },
    { items: [{ key: 'x', missing: 'context' }] },
  ];
  for (const patch of invalid) {
    const query = createRelationshipQuery({ client: { get: async () => ({ data: response(patch) }) } });
    await assert.rejects(query.load(request), { code: 'INVALID_RELATIONSHIP_RESPONSE' });
  }
});

test('accepts record count semantics and preserves missing references', async () => {
  const row = { key: '1:10', experimentID: '1', recordID: '10', recordIndex: 0,
    contextID: '2', methodID: '7', partIDs: ['3'], name: 'measurement', value: 0,
    unit: '', missing: ['context', 'method'] };
  const query = createRelationshipQuery({ client: { get: async () => ({ data: response({
    items: [row], counts: { directRecords: 1, structuralContexts: 0, contextRecords: 0 },
    pagination: { page: 1, pageSize: 3, total: 1, hasMore: false }, partial: true,
  }) }) } });
  assert.deepEqual((await query.load(request)).items, [row]);
});

test('supports context kinds and pagination without loading unrelated groups', async () => {
  const calls = [];
  const query = createRelationshipQuery({ client: { get: async (url, { params }) => {
    calls.push(url);
    return { data: { entityType: 'context', entityID: '2', kind: params.kind, indexVersion: '9',
      counts: { records: 0, structuralParts: 0 }, items: [], partial: false,
      pagination: { page: params.page, pageSize: params.pageSize, total: 0, hasMore: false } } };
  } } });
  await query.load({ entityType: 'context', ID: 2, kind: 'structural-parts', page: 2, pageSize: 10 });
  assert.deepEqual(calls, ['/api/context/2/relationships']);
});

// Exercise the production component methods as well as the transport. This
// follows the existing selection-export lifecycle harness without adding a DOM
// test dependency; real rendering and routing are checked in browser acceptance.
const { descriptor } = parse(readFileSync(
  new URL('../src/components/RelationshipBrowser.vue', import.meta.url), 'utf8',
));
const componentScript = descriptor.script.content
  .replace(/^import[\s\S]*?;\s*$/gm, '').replace('export default', 'return');
function browserHarness(get) {
  const component = new Function('axios', 'markRaw', 'createRelationshipQuery', componentScript)(
    { get }, value => value, createRelationshipQuery,
  );
  const vm = { ...component.data(), ID: '3', entityType: 'part', $i18n: { locale: 'en' } };
  for (const [key, method] of Object.entries(component.methods)) vm[key] = method.bind(vm);
  for (const [key, getter] of Object.entries(component.computed))
    Object.defineProperty(vm, key, { get: () => getter.call(vm) });
  component.created.call(vm);
  return { vm, component };
}
const settle = () => new Promise(resolve => setImmediate(resolve));
function populatedPage(params, version = '7', ID = '3') {
  const total = params.kind === 'direct-records' ? 14 : 0;
  const start = (params.page - 1) * params.pageSize;
  return response({ entityID: ID, indexVersion: version, kind: params.kind,
    counts: { directRecords: 14, structuralContexts: 0, contextRecords: 0 },
    items: Array.from({ length: Math.min(params.pageSize, Math.max(0, total - start)) }, (_, offset) => ({
      key: `${version}:${start + offset}`, experimentID: '1', partIDs: ['3'], missing: [],
    })),
    pagination: { ...params, total, hasMore: params.page * params.pageSize < total },
  });
}

test('browser mounts one preview, lazily opens groups, and expands with a 10-row first page', async () => {
  const calls = [];
  const { vm, component } = browserHarness(async (_, { params }) => {
    calls.push(params);
    return { data: populatedPage(params) };
  });
  component.mounted.call(vm);
  await settle();
  assert.deepEqual(calls, [{ kind: 'direct-records', page: 1, pageSize: 3 }]);
  assert.equal(vm.active.data.items.length, 3);
  vm.selectGroup('structural-contexts');
  await settle();
  assert.equal(calls.length, 2);
  vm.selectGroup('direct-records');
  await vm.loadPage(1, 10);
  assert.equal(vm.active.data.items.length, 10);
  assert.deepEqual(calls.at(-1), { kind: 'direct-records', page: 1, pageSize: 10 });
  await vm.loadPage(2, 10);
  assert.equal(vm.active.data.items.length, 4);
  assert.equal(vm.active.data.items[0].key, '7:10');
});

test('browser discards late old-ID results even if their transport ignores abort', async () => {
  const pending = deferred();
  const signals = [];
  const { vm, component } = browserHarness(async (url, { params, signal }) => {
    signals.push(signal);
    if (url.includes('/3/')) return pending.promise;
    return { data: populatedPage(params, '7', '4') };
  });
  component.mounted.call(vm);
  vm.ID = '4';
  component.watch.ID.call(vm);
  await settle();
  assert.equal(signals[0].aborted, true);
  assert.equal(vm.active.data.entityID, '4');
  pending.resolve({ data: populatedPage({ kind: 'direct-records', page: 1, pageSize: 3 }) });
  await settle();
  assert.equal(vm.active.data.entityID, '4');
  assert.equal(vm.active.loading, false);
  assert.equal(vm.active.error, null);
});

test('browser resets all groups and reloads page one when pagination observes a new version', async () => {
  let version = '7';
  const calls = [];
  const { vm, component } = browserHarness(async (_, { params }) => {
    calls.push(params);
    return { data: populatedPage(params, version) };
  });
  component.mounted.call(vm);
  await settle();
  vm.selectGroup('structural-contexts');
  await settle();
  assert.ok(vm.groups['structural-contexts'].data);
  vm.selectGroup('direct-records');
  await vm.loadPage(1, 10);
  version = '8';
  await vm.loadPage(2, 10);
  assert.deepEqual(calls.slice(-2).map(params => params.page), [2, 1]);
  assert.equal(vm.active.data.pagination.page, 1);
  assert.equal(vm.active.data.items.length, 10);
  assert.equal(vm.active.data.items[0].key, '8:0');
  assert.equal(vm.groups['structural-contexts'].data, null);
  assert.equal(vm.versionChanged, true);
});

test('browser failure leaves counts unknown and retry requests only its failed page', async () => {
  let unavailable = true;
  const calls = [];
  const { vm, component } = browserHarness(async (url, { params }) => {
    calls.push({ url, params });
    if (unavailable) throw Object.assign(new Error('offline'), { response: { status: 503 } });
    return { data: populatedPage(params) };
  });
  component.mounted.call(vm);
  await settle();
  assert.equal(vm.counts, null);
  assert.equal(vm.active.data, null);
  assert.match(vm.errorText, /unavailable/);
  unavailable = false;
  vm.retry();
  await settle();
  assert.equal(vm.counts.directRecords, 14);
  assert.equal(vm.active.error, null);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls.length, 2);
});

test('browser retains links to available parts when only a different referenced part is missing', () => {
  const { vm } = browserHarness(async () => {});
  const item = { missing: ['part'], missingPartIDs: ['4'] };
  assert.equal(vm.missing(item, 'part', '3'), false);
  assert.equal(vm.missing(item, 'part', '4'), true);
});

test('browser clears every old group after an unavailable index and rechecks a previously loaded group', async () => {
  let unavailable = false;
  const calls = [];
  const { vm, component } = browserHarness(async (_, { params }) => {
    calls.push(params);
    if (unavailable) throw Object.assign(new Error('index dirty'), { response: { status: 503 } });
    return { data: populatedPage(params) };
  });
  component.mounted.call(vm);
  await settle();
  assert.equal(vm.groups['direct-records'].data.items.length, 3);
  unavailable = true;
  vm.selectGroup('structural-contexts');
  await settle();
  assert.equal(vm.groups['direct-records'].data, null);
  vm.selectGroup('direct-records');
  await settle();
  assert.deepEqual(calls.map(params => params.kind), [
    'direct-records', 'structural-contexts', 'direct-records',
  ]);
  assert.equal(vm.active.data, null);
  assert.equal(vm.counts, null);
  assert.match(vm.errorText, /unavailable/);
});

test('browser preserves the failed page request for retry while clearing old results', async () => {
  let unavailable = false;
  const calls = [];
  const { vm, component } = browserHarness(async (_, { params }) => {
    calls.push(params);
    if (unavailable) throw Object.assign(new Error('index dirty'), { response: { status: 503 } });
    return { data: populatedPage(params) };
  });
  component.mounted.call(vm);
  await settle();
  await vm.loadPage(1, 10);
  unavailable = true;
  await vm.loadPage(2, 10);
  assert.equal(vm.active.data, null);
  assert.deepEqual(vm.active.requested, { page: 2, pageSize: 10 });
  unavailable = false;
  vm.retry();
  await settle();
  assert.deepEqual(calls.at(-1), { kind: 'direct-records', page: 2, pageSize: 10 });
  assert.equal(vm.active.data.items[0].key, '7:10');
});
