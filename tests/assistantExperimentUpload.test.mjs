import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssistantExperimentUpload } from '../src/utils/researchAssistant.js';

const endpoint = '/assistant/experiment-uploads';
const file = new File(['synthetic'], 'example.csv', { type: 'text/csv' });

function sessionStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

test('a lost upload response is recovered after reload with a read and the original UUID', async () => {
  const storage = sessionStorage();
  let receiptUrl;
  let release;
  let sent;
  const client = createAssistantExperimentUpload({ getStorage: () => storage, fetch: async (url, options) => {
    if (url === endpoint) return Response.json({ available: true, targetLabel: 'Isolated' });
    if (receiptUrl) assert.fail('Repeat submission reached the server');
    receiptUrl = url;
    sent = options;
    await new Promise(resolve => { release = resolve; });
    throw new TypeError('connection lost');
  } });

  await client.open();
  assert.equal(client.state.targetLabel, 'Isolated');
  assert.equal(receiptUrl, undefined);
  const sending = client.submit(file);
  await client.submit(file);
  assert.equal(sent.method, 'POST');
  assert.deepEqual([...sent.body.keys()], ['file']);
  assert.equal(sent.body.get('file').name, file.name);
  const requestId = receiptUrl.split('/').at(-1);
  assert.match(requestId, /^[\da-f-]{36}$/);
  assert.equal(client.state.status, 'processing');
  release();
  await sending;
  assert.equal(client.state.error, 'submit_unknown');

  const reopened = createAssistantExperimentUpload({ getStorage: () => storage, fetch: async (url, options) => {
    assert.equal(options.method, 'GET');
    if (url === endpoint) return Response.json({ available: true });
    assert.equal(url, receiptUrl);
    return Response.json({ requestId, status: 'verified', experimentId: 12, reportUrl: `${url}/report` });
  } });
  await reopened.open();
  assert.equal(reopened.state.status, 'verified');
  assert.equal(reopened.state.experimentId, 12);
  assert.equal(reopened.state.reportUrl, `${receiptUrl}/report`);
});

test('upload stays unavailable on a query-only deployment', async () => {
  const client = createAssistantExperimentUpload({ fetch: async (url, options) => {
    assert.equal(url, endpoint);
    assert.equal(options.method, 'GET');
    return Response.json({ available: false });
  } });
  await client.open();
  await client.submit(file);
  assert.equal(client.state.available, false);
  assert.equal(client.state.requestId, null);
});

for (const type of ['method', 'part', 'context']) test(`a ${type}-only deployment preserves a prior experiment receipt without requesting it`, async () => {
  const storage = sessionStorage();
  const key = 'gpcs.assistant.experiment-upload';
  const previousRequestId = 'c92e6373-5310-490d-8ec8-eb8fd0925144';
  storage.setItem(key, previousRequestId);
  const client = createAssistantExperimentUpload({ getStorage: () => storage, fetch: async (url, options) => {
    assert.equal(url, endpoint);
    assert.equal(options.method, 'GET');
    return Response.json({ available: true, targetLabel: 'Isolated target', draftsAvailable: false, entryTypes: [type], experimentAvailable: false });
  } });
  await client.open();
  await client.refresh();
  await client.submit(file);
  assert.equal(client.state.available, true);
  assert.equal(client.state[`${type}Available`], true);
  assert.equal(client.state.experimentAvailable, false);
  assert.equal(client.state.requestId, null);
  assert.equal(storage.getItem(key), previousRequestId);
});

test('a missing receipt permits only a manual re-submission with the saved UUID after access is checked', async () => {
  const storage = sessionStorage();
  let authorized = true;
  const posts = [];
  const client = createAssistantExperimentUpload({ getStorage: () => storage, fetch: async (url, options) => {
    if (url === endpoint) return Response.json({ available: authorized });
    if (options.method === 'GET') return new Response(null, { status: 404 });
    posts.push(url);
    if (posts.length === 1) throw new TypeError('offline before delivery');
    return Response.json({ requestId: url.split('/').at(-1), status: 'verified', experimentId: 41 });
  } });
  await client.open();
  await client.submit(file);
  await client.submit(file);
  assert.equal(posts.length, 1);

  authorized = false;
  await client.refresh();
  assert.equal(client.state.error, 'denied');
  await client.submit(file);
  assert.equal(posts.length, 1);

  authorized = true;
  await client.refresh();
  assert.equal(client.state.error, 'receipt_missing');
  assert.equal(client.state.canResubmit, true);
  assert.equal(posts.length, 1);
  await client.submit(file);
  assert.deepEqual(posts, [posts[0], posts[0]]);
  assert.equal(client.state.status, 'verified');
  assert.equal(client.state.canResubmit, false);
});

test('a definite file rejection permits a new upload and an existing result links to its QC report', async () => {
  const storage = sessionStorage();
  let rejectedUrl;
  const client = createAssistantExperimentUpload({ getStorage: () => storage, fetch: async (url, options) => {
    if (url === endpoint) return Response.json({ available: true });
    assert.equal(options.method, 'POST');
    if (!rejectedUrl) {
      rejectedUrl = url;
      return new Response(null, { status: 413 });
    }
    assert.notEqual(url, rejectedUrl);
    return Response.json({ requestId: url.split('/').at(-1), status: 'existing', experimentId: 43, reportUrl: `${url}/report` });
  } });
  await client.open();
  await client.submit(file);
  assert.equal(client.state.error, 'file_too_large');
  assert.equal(client.state.requestId, null);
  await client.submit(file);
  assert.equal(client.state.status, 'existing');
  assert.equal(client.state.experimentId, 43);
  assert.equal(client.state.reportUrl, `${endpoint}/${client.state.requestId}/report`);
  client.startNew();
  assert.equal(client.state.requestId, null);
  assert.equal(client.state.reportUrl, null);
});

test('an uncertain result only allows readback and rejects links outside its own report route', async () => {
  const storage = sessionStorage();
  let postUrl;
  const client = createAssistantExperimentUpload({ getStorage: () => storage, fetch: async (url, options) => {
    if (url === endpoint) return Response.json({ available: true });
    const requestId = url.split('/').at(-1);
    if (!postUrl) {
      assert.equal(options.method, 'POST');
      postUrl = url;
      return Response.json({ requestId, status: 'uncertain', reportUrl: `//example.org${url}/report` });
    }
    assert.equal(url, postUrl);
    assert.equal(options.method, 'GET');
    return Response.json({ requestId, status: 'blocked', reportUrl: `${url}/report` });
  } });
  await client.open();
  await client.submit(file);
  assert.equal(client.state.status, 'uncertain');
  assert.equal(client.state.reportUrl, null);
  client.startNew();
  await client.submit(file);
  assert.equal(client.state.status, 'uncertain');
  await client.refresh();
  assert.equal(client.state.status, 'blocked');
  assert.equal(client.state.reportUrl, `${postUrl}/report`);
});
