import assert from 'node:assert/strict';
import test from 'node:test';
import { createAssistantBatch } from '../src/utils/assistantBatch.js';
import { createAssistantExperimentUpload } from '../src/utils/researchAssistant.js';

const root = '/assistant/experiment-uploads/batches/';
const limits = { maxFiles: 6, maxFileBytes: 128, maxTotalBytes: 512 };
const file = (name, content = 'sample') => new File([content], name);
function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

test('reload uses the same file ID for a missing original and prepares only after all originals arrive', async () => {
  const storage = memoryStorage();
  let batchId, pendingId, prepareBody;
  let failed = false;
  const received = [];
  const payload = status => Response.json({ batchId, version: 1 + received.length,
    targetLabel: 'Test catalog', status, files: received, items: [], issues: [] });
  const request = async (path, options) => {
    const [id, action, fileId] = path.slice(root.length).split('/');
    if (!batchId) {
      assert.equal(options.method, 'POST');
      batchId = id;
    }
    assert.equal(id, batchId);
    if (action === 'files') {
      const original = options.body.get('file');
      if (original.name === 'sample-attachment.md') {
        if (!failed) { pendingId = fileId; failed = true; throw new Error('interrupted transfer'); }
        assert.equal(fileId, pendingId);
      }
      received.push({ fileId, name: original.name, size: original.size });
    }
    if (action === 'prepare') {
      prepareBody = JSON.parse(options.body);
      return payload('ready');
    }
    return payload('collecting');
  };
  const client = createAssistantBatch({ fetch: request, getStorage: () => storage });
  await client.open(limits);
  await client.addFiles([file('sample-table.csv'), file('sample-attachment.md')]);
  assert.deepEqual(client.state.files.map(entry => entry.status), ['received', 'failed']);
  assert.equal(prepareBody, undefined);

  const reopened = createAssistantBatch({ fetch: request, getStorage: () => storage });
  await reopened.open(limits);
  assert.deepEqual(reopened.state.files.map(entry => [entry.name, entry.status]), [
    ['sample-table.csv', 'received'], ['sample-attachment.md', 'reselect'],
  ]);
  await reopened.retryFile(pendingId, file('other.md'));
  assert.equal(received.length, 1);
  await reopened.retryFile(pendingId, file('sample-attachment.md'));
  assert.deepEqual(prepareBody, { version: 3, fileIds: received.map(entry => entry.fileId) });
  assert.equal(reopened.state.result.status, 'ready');
});

test('a server-accepted transfer is retained and a lost confirmation recovers its IDs and safe QC links', async () => {
  const storage = memoryStorage();
  const requests = [];
  const receipt = '22cc6183-d240-4763-b86a-45c7136f3973';
  let batchId, version = 1, status = 'collecting', attached;
  function result() {
    return Response.json({ batchId, version, status, targetLabel: 'Test catalog', files: attached ? [attached] : [], issues: [],
      reportUrl: status === 'complete' ? `${root}${batchId}/report` : `//invalid.example${root}${batchId}/report`,
      reviewUrl: `//invalid.example${root}${batchId}/report`,
      items: status === 'complete' ? [
        { itemId: 'experiment', name: 'Sample experiment', kind: 'experiment', status: 'verified', objectId: 419,
          reportUrl: `/assistant/experiment-uploads/${receipt}/report` },
        { itemId: 'method', name: 'Sample method', kind: 'method', status: 'existing', objectId: 41,
          reportUrl: `/assistant/experiment-uploads/parts/receipts/${receipt}/report` },
      ] : [] });
  }
  const client = createAssistantBatch({ getStorage: () => storage, fetch: async (path, options) => {
    const [id, action, fileId] = path.slice(root.length).split('/');
    batchId ??= id;
    requests.push([options.method, action]);
    if (action === 'files') {
      const original = options.body.get('file');
      attached = { fileId, name: original.name, size: original.size };
      ++version;
      throw new Error('lost response after accepting this file');
    }
    if (action === 'prepare') {
      assert.deepEqual(JSON.parse(options.body), { version: 2, fileIds: [attached.fileId] });
      status = 'ready';
      ++version;
    }
    if (action === 'confirm') {
      assert.deepEqual(JSON.parse(options.body), { version: 3 });
      status = 'complete';
      throw new Error('lost response after committing the result');
    }
    return result();
  } });
  await client.open(limits);
  await client.addFiles([file('test.csv')]);
  assert.equal(client.state.files[0].status, 'received');
  assert.equal(client.state.result.status, 'ready');
  assert.equal(client.state.result.reportUrl, null);
  assert.equal(client.state.result.reviewUrl, null);
  await Promise.all([client.confirm(), client.confirm()]);
  await client.confirm();
  assert.equal(client.state.result.status, 'complete');
  assert.deepEqual(client.state.result.items.map(entry => [entry.objectId, entry.reportUrl]), [
    [419, `/assistant/experiment-uploads/${receipt}/report`], [41, null],
  ]);
  assert.equal(client.state.result.reportUrl, `${root}${batchId}/report`);
  assert.deepEqual(requests, [['POST', undefined], ['POST', 'files'], ['GET', undefined], ['POST', 'prepare'],
    ['POST', 'confirm'], ['GET', undefined]]);
});

test('replacement frees file capacity with a new ID and fetches the version before preparing', async () => {
  const storage = memoryStorage();
  let batchId, originalId, version = 1, status = 'collecting', attached;
  const oneFileLimits = { ...limits, maxFiles: 1 };
  const client = createAssistantBatch({ getStorage: () => storage, fetch: async (path, options) => {
    const [id, action, fileId, remove] = path.slice(root.length).split('/');
    batchId ??= id;
    if (action === 'files' && remove === 'remove') {
      assert.equal(fileId, originalId);
      assert.deepEqual(JSON.parse(options.body), { version: 3 });
      attached = null;
      status = 'collecting';
      ++version;
    } else if (action === 'files') {
      assert.equal(attached, null);
      if (originalId) assert.notEqual(fileId, originalId);
      const original = options.body.get('file');
      attached = { fileId, name: original.name, size: original.size };
      ++version;
    } else if (action === 'prepare') {
      assert.deepEqual(JSON.parse(options.body), { version, fileIds: [attached.fileId], ...(originalId && { note: 'use the corrected file' }) });
      status = 'ready';
      ++version;
    } else {
      attached ??= null;
    }
    return Response.json({ batchId, version, status, targetLabel: 'Test catalog',
      files: attached ? [attached] : [], issues: [], items: [] });
  } });
  await client.open(oneFileLimits);
  await client.addFiles([file('previous.csv')]);
  originalId = client.state.files[0].fileId;
  await client.replaceFile(originalId, file('corrected.csv'), 'use the corrected file');
  assert.deepEqual(client.state.files.map(entry => [entry.status, entry.name]), [['received', 'corrected.csv']]);
  assert.equal(client.state.result.version, 6);
  assert.equal(client.state.result.status, 'ready');
  assert.equal(client.state.dirty, false);
});

test('batch-only capacity enables entry and older capability responses leave it unavailable', async () => {
  const client = createAssistantExperimentUpload({ fetch: async () => Response.json({
    available: true, experimentAvailable: false, batchAvailable: true, batchLimits: limits,
  }) });
  await client.open();
  assert.equal(client.state.available, true);
  assert.equal(client.state.experimentAvailable, false);
  assert.equal(client.state.batchAvailable, true);
  assert.deepEqual(client.state.batchLimits, limits);
  const legacy = createAssistantExperimentUpload({ fetch: async () => Response.json({ available: true }) });
  await legacy.open();
  assert.equal(legacy.state.experimentAvailable, true);
  assert.equal(legacy.state.batchAvailable, false);
});

test('rejected originals remain replaceable and do not prevent valid siblings from being received', async () => {
  const storage = memoryStorage();
  let batchId, version = 1, prepareBody;
  let status = 'collecting';
  const received = [];
  const fetch = async (url, options) => {
    const [id, action, fileId, remove] = url.slice(root.length).split('/');
    batchId ??= id;
    if (action === 'files') {
      assert.equal(remove, undefined, 'a pre-transfer rejection has no server original to remove');
      const original = options.body.get('file');
      received.push({ fileId, name: original.name, size: original.size });
      ++version;
    }
    if (action === 'prepare') {
      prepareBody = JSON.parse(options.body);
      status = 'ready';
      ++version;
    }
    return Response.json({ batchId, version, status, targetLabel: 'Fixture', files: received, issues: [], items: [] });
  };
  const client = createAssistantBatch({ fetch, getStorage: () => storage });
  await client.open({ ...limits, maxFiles: 2 });
  await client.addFiles([file('invalid.txt'), file('sample.csv'), file('oversize.gb', 'x'.repeat(129))]);
  assert.deepEqual(client.state.files.map(({ name, status, failure }) => [name, status, failure]), [
    ['invalid.txt', 'invalid', 'file_type'], ['sample.csv', 'received', null], ['oversize.gb', 'invalid', 'file_too_large'],
  ]);
  assert.deepEqual(received.map(entry => entry.name), ['sample.csv']);
  assert.equal(prepareBody, undefined);
  const reopened = createAssistantBatch({ fetch, getStorage: () => storage });
  await reopened.open({ ...limits, maxFiles: 2 });
  assert.deepEqual(reopened.state.files.map(entry => entry.status), ['invalid', 'received', 'invalid']);
  await reopened.removeFile(reopened.state.files[0].fileId);
  assert.equal(prepareBody, undefined);
  await reopened.replaceFile(reopened.state.files[1].fileId, file('corrected.gb'));
  assert.deepEqual(received.map(entry => entry.name), ['sample.csv', 'corrected.gb']);
  assert.deepEqual(prepareBody, { version: 3, fileIds: received.map(entry => entry.fileId) });
  assert.equal(reopened.state.result.status, 'ready');
});

test('accepted clarification survives reload and unrelated files until the user explicitly clears it', async () => {
  const storage = memoryStorage();
  let batchId, version = 1, status = 'collecting', appliedNote = '';
  const received = [];
  const notesSent = [];
  const explicitIDs = 'Use synthetic context #37 and part #12.';
  const fetch = async (url, options) => {
    const [id, action, fileId] = url.slice(root.length).split('/');
    batchId ??= id;
    if (action === 'files') {
      const original = options.body.get('file');
      received.push({ fileId, name: original.name, size: original.size });
      status = 'collecting';
      ++version;
    }
    if (action === 'prepare') {
      const { note } = JSON.parse(options.body);
      notesSent.push(note);
      appliedNote = note ?? appliedNote;
      status = appliedNote === explicitIDs ? 'ready' : 'needs_input';
      ++version;
    }
    const items = status === 'ready' ? [
      { itemId: 'context', kind: 'context', name: 'Context 37', status: 'reuse', objectId: 37 },
      { itemId: 'part', kind: 'part', name: 'Part 12', status: 'reuse', objectId: 12 },
    ] : [];
    return Response.json({ batchId, version, status, targetLabel: 'Fixture', files: received, issues: [], items, appliedNote });
  };
  const client = createAssistantBatch({ fetch, getStorage: () => storage });
  await client.open(limits);
  await client.addFiles([file('sample.csv')]);
  await client.prepare(explicitIDs);
  assert.deepEqual(client.state.result.items.map(item => item.objectId), [37, 12]);
  assert.equal(client.state.note, explicitIDs);
  const reopened = createAssistantBatch({ fetch, getStorage: () => storage });
  await reopened.open(limits);
  assert.equal(reopened.state.note, explicitIDs);
  await reopened.addFiles([file('unrelated.md')], reopened.state.note);
  assert.equal(reopened.state.result.status, 'ready');
  assert.deepEqual(reopened.state.result.items.map(item => item.objectId), [37, 12]);
  assert.deepEqual(notesSent, [undefined, explicitIDs, undefined]);
  await reopened.prepare('');
  assert.deepEqual(notesSent, [undefined, explicitIDs, undefined, '']);
  assert.equal(reopened.state.result.status, 'needs_input');
  const cleared = createAssistantBatch({ fetch, getStorage: () => storage });
  await cleared.open(limits);
  assert.equal(cleared.state.note, '');
});
