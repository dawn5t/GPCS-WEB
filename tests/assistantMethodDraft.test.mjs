import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssistantMethodDraft } from '../src/utils/assistantMethodDraft.js';

const uploadRoot = '/assistant/experiment-uploads';
const methodRoot = `${uploadRoot}/methods`;
const storageKey = 'gpcs.assistant.method-draft';
const fields = {
  name: 'Synthetic record review',
  author: '合成记录审阅员',
  date: '2026-12-01',
  operations: [
    { name: ' 核对标签 ', description: '读取测试标签。\r\n记录原始值。' },
    { name: 'Compare the fixture', description: 'Compare both records in input order.' },
  ],
};
const normalizedFields = {
  ...fields,
  operations: [
    { name: '核对标签', description: '读取测试标签。\n记录原始值。' },
    fields.operations[1],
  ],
};

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

function response(id, patch = {}) {
  return Response.json({ draftId: id, version: 1, status: 'ready', targetLabel: 'Isolated methods', fields: normalizedFields, issues: [], receipt: null, ...patch });
}

test('method preflight saves its own UUID before POST and returns normalized steps in input order', async () => {
  const storage = memoryStorage();
  storage.setItem('gpcs.assistant.experiment-draft', 'experimental-id');
  let draftUrl;
  const client = createAssistantMethodDraft({ getStorage: () => storage, fetch: async (url, options) => {
    const id = storage.getItem(storageKey);
    assert.match(id, /^[\da-f-]{36}$/);
    assert.equal(storage.getItem('gpcs.assistant.experiment-draft'), 'experimental-id');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.equal(url, `${methodRoot}/drafts/${id}`);
    assert.deepEqual(JSON.parse(options.body), fields);
    draftUrl = url;
    return response(id);
  } });
  await client.open(true);
  await client.create(fields);
  assert.equal(client.state.canConfirm, true);
  assert.deepEqual(client.state.draft.fields, normalizedFields);

  const freshTab = createAssistantMethodDraft({ getStorage: () => storage, fetch: async (url, options) => {
    assert.equal(url, draftUrl);
    assert.equal(options.method, 'GET');
    return response(url.split('/').at(-1));
  } });
  await freshTab.open(true);
  assert.deepEqual(freshTab.state.draft.fields.operations, normalizedFields.operations);
});

test('a stale method edit refreshes the newer version and does not resubmit the user’s changes', async () => {
  const storage = memoryStorage();
  const attemptedTitle = 'My edit';
  let id;
  let submitted = 0;
  const client = createAssistantMethodDraft({ getStorage: () => storage, fetch: async (url, options) => {
    const root = `${methodRoot}/drafts/${id}`;
    if (options.method === 'GET') {
      assert.equal(url, root);
      return response(id, { version: 2, fields: { ...normalizedFields, name: 'Another tab’s method' } });
    }
    if (!id) { id = url.split('/').at(-1); return response(id); }
    assert.equal(url, `${root}/edit`);
    assert.deepEqual(JSON.parse(options.body), { version: 1, ...fields, name: attemptedTitle });
    submitted++;
    return new Response(null, { status: 409 });
  } });
  await client.open(true);
  await client.create(fields);
  await client.edit(1, { ...fields, name: attemptedTitle });
  await client.edit(1, { ...fields, name: attemptedTitle });
  assert.equal(submitted, 1);
  assert.equal(client.state.error, 'version_conflict');
  assert.equal(client.state.draft.version, 2);
  assert.equal(client.state.draft.fields.name, 'Another tab’s method');
});

test('a lost method confirmation must recover before an explicit continuation and only rechecks a known ID', async () => {
  const storage = memoryStorage();
  const requestId = 'c92e6373-5310-490d-8ec8-eb8fd0925144';
  const reportUrl = `${methodRoot}/receipts/${requestId}/report`;
  let confirms = 0;
  let reads = 0;
  let id;
  const client = createAssistantMethodDraft({ getStorage: () => storage, fetch: async (url, options) => {
    if (!id) { id = url.split('/').at(-1); return response(id); }
    const root = `${methodRoot}/drafts/${id}`;
    if (url === root && options.method === 'GET') {
      reads++;
      return response(id, { status: 'confirmed', receipt: null });
    }
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { version: 1 });
    if (url === `${root}/confirm`) {
      if (++confirms === 1) throw new TypeError('Lost response');
      return response(id, { status: 'confirmed', receipt: { requestId, status: 'mismatch', objectId: 12, reportUrl: `//example.org${reportUrl}` } });
    }
    assert.equal(url, `${root}/recheck`);
    return response(id, { status: 'confirmed', receipt: { requestId, status: 'verified', objectId: 12, reportUrl } });
  } });
  await client.open(true);
  await client.create(fields);
  await client.confirm(1);
  await client.confirm(1);
  assert.equal(confirms, 1);
  assert.equal(client.state.error, 'confirm_unknown');
  await client.recover();
  assert.equal(reads, 1);
  assert.equal(confirms, 1);
  assert.equal(client.state.canConfirm, true);
  await client.confirm(1);
  assert.equal(client.state.draft.receipt.reportUrl, null);
  assert.equal(client.state.canConfirm, false);
  await client.recheck(1);
  assert.deepEqual(client.state.draft.receipt, { requestId, status: 'verified', objectId: 12, reportUrl });
  assert.equal(confirms, 2);
});

test('revoking method permission drops private fields and ignores a previously pending response', async () => {
  const storage = memoryStorage();
  let read;
  const client = createAssistantMethodDraft({ getStorage: () => storage, fetch: async (url, options) => {
    if (url === uploadRoot) return Response.json({ available: true, entryTypes: [] });
    const id = url.split('/').at(-1);
    if (options.method === 'POST') return response(id);
    if (!read) return new Promise(resolve => { read = () => resolve(response(id)); });
    return new Response(null, { status: 404 });
  } });
  await client.open(true);
  await client.create(fields);
  const delayed = client.recover();
  client.close();
  await client.open(true);
  read();
  await delayed;
  assert.equal(client.state.error, 'denied');
  assert.equal(client.state.draft, null);
  assert.equal(client.state.available, false);
});

for (const status of ['rejected', 'reservation_conflict']) {
  test(`a ${status} method registration can reopen a new version and retain its original QC report`, async () => {
    const storage = memoryStorage();
    const requestId = 'c92e6373-5310-490d-8ec8-eb8fd0925144';
    const reportUrl = `${methodRoot}/receipts/${requestId}/report`;
    const receipt = { requestId, status, objectId: null, reportUrl };
    const wrongRequestId = 'bb0056f4-e7cd-4371-88d1-ebb481174d7e';
    let id;
    let rechecks = 0;
    const client = createAssistantMethodDraft({ getStorage: () => storage, fetch: async (url, options) => {
      if (!id) { id = url.split('/').at(-1); return response(id); }
      assert.equal(options.method, 'POST');
      assert.deepEqual(JSON.parse(options.body), { version: 1 });
      if (url.endsWith('/confirm')) return response(id, { status: 'confirmed', receipt });
      assert.equal(url, `${methodRoot}/drafts/${id}/recheck`);
      rechecks++;
      return response(id, { version: 2, previousReceipts: [receipt,
        { requestId: wrongRequestId, status, objectId: 0, reportUrl },
      ] });
    } });
    await client.open(true);
    await client.create(fields);
    await client.confirm(1);
    assert.equal(client.state.canRecheck, true);
    assert.equal(client.state.canConfirm, false);
    await client.recheck(1);
    assert.equal(rechecks, 1);
    assert.equal(client.state.draft.version, 2);
    assert.equal(client.state.draft.receipt, null);
    assert.deepEqual(client.state.draft.previousReceipts, [receipt, { requestId: wrongRequestId, status, objectId: null, reportUrl: null }]);
    assert.equal(client.state.canConfirm, true);
  });
}
