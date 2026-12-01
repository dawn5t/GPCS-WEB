import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssistantPartDraft } from '../src/utils/assistantPartDraft.js';

const endpoint = '/assistant/experiment-uploads/parts';
const storageKey = 'gpcs.assistant.part-draft';
const requestId = 'c92e6373-5310-490d-8ec8-eb8fd0925144';
const filename = 'fixture.gbk';
const file = new File(['inert fixture bytes'], filename);
const fields = { name: 'Fixture label', functionality: 'promoter', note: '合成核对说明' };
const sha256 = '4411d3edb436ee23b61a4f7d0b978cc4554e45a35e210dd9d2e123e872f4edae';
const source = { fileName: filename, size: file.size, sha256, matchedLabel: 'Fixture label' };

function memoryStorage() {
  const entries = new Map();
  return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) };
}

function draft(id, patch = {}) {
  return Response.json({ draftId: id, version: 1, status: 'ready', targetLabel: 'Isolated parts', fields, source, issues: [], receipt: null, ...patch });
}

test('part preflight saves its UUID before sending one original and explicit metadata and restores server provenance', async () => {
  const storage = memoryStorage();
  storage.setItem('gpcs.assistant.method-draft', 'method-id');
  let path;
  const client = createAssistantPartDraft({ getStorage: () => storage, fetch: async (url, options) => {
    const id = storage.getItem(storageKey);
    assert.match(id, /^[\da-f-]{36}$/);
    assert.equal(url, `${endpoint}/drafts/${id}`);
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    assert.deepEqual([...options.body.keys()], ['file', 'data']);
    assert.equal(options.body.get('file').name, filename);
    assert.equal(await options.body.get('file').text(), 'inert fixture bytes');
    assert.deepEqual(JSON.parse(options.body.get('data')), fields);
    assert.equal(storage.getItem('gpcs.assistant.method-draft'), 'method-id');
    path = url;
    return draft(id);
  } });
  await client.open(true);
  await client.create(file, fields);
  assert.deepEqual(client.state.draft.source, source);
  assert.equal(client.state.canConfirm, true);

  const reopened = createAssistantPartDraft({ getStorage: () => storage, fetch: async (url, options) => {
    assert.equal(url, path);
    assert.equal(options.method, 'GET');
    return draft(url.split('/').at(-1));
  } });
  await reopened.open(true);
  assert.deepEqual(reopened.state.draft.source, source);
});

test('a lost part confirmation first recovers with GET and rechecks the same known part with its trusted QC route', async () => {
  const storage = memoryStorage();
  const reportUrl = `${endpoint}/receipts/${requestId}/report`;
  const receipt = { requestId, objectId: 41 };
  let id;
  let confirms = 0;
  const client = createAssistantPartDraft({ getStorage: () => storage, fetch: async (url, options) => {
    if (options.body instanceof FormData) { id = url.split('/').at(-1); return draft(id); }
    const root = `${endpoint}/drafts/${id}`;
    if (url === root && options.method === 'GET') {
      return draft(id, { status: 'confirmed', receipt: { ...receipt, status: 'awaiting_readback', reportUrl: `//untrusted.example${reportUrl}` } });
    }
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { version: 1 });
    if (url === `${root}/confirm`) { confirms++; throw new TypeError('Lost connection'); }
    assert.equal(url, `${root}/recheck`);
    return draft(id, { status: 'confirmed', receipt: { ...receipt, status: 'verified', reportUrl } });
  } });
  await client.open(true);
  await client.create(file, fields);
  await client.confirm(1);
  await client.confirm(1);
  assert.equal(confirms, 1);
  assert.equal(client.state.error, 'confirm_unknown');
  await client.recover();
  assert.equal(client.state.canConfirm, false);
  assert.equal(client.state.draft.receipt.reportUrl, null);
  await client.recheck(1);
  assert.deepEqual(client.state.draft.receipt, { ...receipt, status: 'verified', reportUrl });
  assert.equal(confirms, 1);
});

test('reopening a rejected part retains only trusted report links and keeps the original file provenance', async () => {
  const storage = memoryStorage();
  const reportUrl = `${endpoint}/receipts/${requestId}/report`;
  const rejected = { requestId, objectId: null, status: 'rejected', reportUrl };
  const wrongType = { requestId: 'bb0056f4-e7cd-4371-88d1-ebb481174d7e', objectId: 41, status: 'existing',
    reportUrl: `/assistant/experiment-uploads/methods/receipts/bb0056f4-e7cd-4371-88d1-ebb481174d7e/report` };
  let id;
  let reopened;
  const client = createAssistantPartDraft({ getStorage: () => storage, fetch: async (url, options) => {
    if (options.body instanceof FormData) { id = url.split('/').at(-1); return draft(id); }
    const root = `${endpoint}/drafts/${id}`;
    if (url === `${root}/confirm`) return draft(id, { status: 'confirmed', receipt: rejected });
    if (url === `${root}/recheck`) {
      assert.deepEqual(JSON.parse(options.body), { version: 1 });
      reopened = { version: 2, previousReceipts: [rejected, wrongType] };
      return draft(id, reopened);
    }
    assert.equal(url, root);
    assert.equal(options.method, 'GET');
    return draft(id, reopened);
  } });
  await client.open(true);
  await client.create(file, fields);
  await client.confirm(1);
  assert.equal(client.state.canRecheck, true);
  assert.equal(client.state.canConfirm, false);
  await client.recheck(1);
  await client.open(true);
  assert.equal(client.state.draft.version, 2);
  assert.deepEqual(client.state.draft.source, source);
  assert.deepEqual(client.state.draft.previousReceipts, [rejected, { ...wrongType, reportUrl: null }]);
});
