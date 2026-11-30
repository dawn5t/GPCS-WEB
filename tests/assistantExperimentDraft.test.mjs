import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSSRApp, h } from 'vue';
import { compileScript, parse } from 'vue/compiler-sfc';
import { renderToString } from 'vue/server-renderer';
import { createAssistantExperimentDraft } from '../src/utils/assistantExperimentDraft.js';

const root = '/assistant/experiment-uploads';
const file = new File(['synthetic'], 'example.csv');
const requestId = 'c92e6373-5310-490d-8ec8-eb8fd0925144';

async function renderDraft(client) {
  const filename = new URL('../src/components/AssistantExperimentDraft.vue', import.meta.url);
  const { descriptor } = parse(await readFile(filename, 'utf8'));
  const { content } = compileScript(descriptor, { id: 'experiment-draft-test', inlineTemplate: true });
  const module = content.replaceAll(/from ['"]vue['"]/g, `from '${import.meta.resolve('vue')}'`);
  const { default: DraftEditor } = await import(`data:text/javascript;base64,${Buffer.from(module).toString('base64')}`);
  const app = createSSRApp({ render: () => h(DraftEditor, { state: client.state }) });
  app.config.globalProperties.$t = key => key;
  return renderToString(app);
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
    values,
  };
}

function draft(draftId, patch = {}) {
  return Response.json({ draftId, version: 1, status: 'ready', targetLabel: 'Isolated',
    experimentName: 'Draft experiment', sourceName: file.name,
    fields: { author: 'Default', date: '2026-12-01', methodId: 1, methodName: 'Default method' },
    issues: [], changes: [], requestId: null, receipt: null, clarification: null, ...patch });
}

test('the draft identity is saved before the multipart request and restored by GET after a lost response', async () => {
  const storage = memoryStorage();
  let draftUrl;
  const client = createAssistantExperimentDraft({ getStorage: () => storage, fetch: async (url, options) => {
    assert.equal(options.method, 'POST');
    assert.deepEqual([...options.body.keys()], ['file']);
    assert.equal(options.body.get('file').name, file.name);
    const [id] = storage.values.values();
    assert.match(id, /^[\da-f-]{36}$/);
    assert.equal(url, `${root}/drafts/${id}`);
    draftUrl = url;
    throw new TypeError('Network lost');
  } });
  await client.open(true);
  await client.create(file);

  const reopened = createAssistantExperimentDraft({ getStorage: () => storage, fetch: async (url, options) => {
    assert.equal(url, draftUrl);
    assert.equal(options.method, 'GET');
    return draft(url.split('/').at(-1));
  } });
  await reopened.open(true);
  assert.equal(reopened.state.draft.sourceName, 'example.csv');
  assert.equal(reopened.state.draft.version, 1);
});

test('a version conflict refreshes the displayed version without replaying the attempted confirmation', async () => {
  const storage = memoryStorage();
  const requests = [];
  let id;
  const client = createAssistantExperimentDraft({ getStorage: () => storage, fetch: async (url, options) => {
    requests.push([options.method, url]);
    if (options.body instanceof FormData) { id = url.split('/').at(-1); return draft(id); }
    if (options.method === 'GET') return draft(id, { version: 2 });
    assert.deepEqual(JSON.parse(options.body), { version: 1 });
    return new Response(null, { status: 409 });
  } });
  await client.open(true);
  await client.create(file);
  await client.confirm(1);
  await client.confirm(1);
  assert.deepEqual(requests.slice(1), [['POST', `${root}/drafts/${id}/confirm`], ['GET', `${root}/drafts/${id}`]]);
  assert.equal(client.state.draft.version, 2);
  assert.equal(client.state.error, 'version_conflict');
});

test('a lost confirm response only permits read recovery and uses the returned QC receipt', async () => {
  let id;
  const storage = memoryStorage();
  const client = createAssistantExperimentDraft({ getStorage: () => storage, fetch: async (url, options) => {
    if (options.body instanceof FormData) { id = url.split('/').at(-1); return draft(id); }
    assert.equal(url, `${root}/drafts/${id}/confirm`);
    assert.deepEqual(JSON.parse(options.body), { version: 1 });
    throw new TypeError('Connection lost');
  } });
  await client.open(true);
  await client.create(file);
  await client.confirm(1);
  assert.equal(client.state.canConfirm, false);
  assert.equal(client.state.error, 'confirm_unknown');

  const reportUrl = `${root}/${requestId}/report`;
  const resumed = createAssistantExperimentDraft({ getStorage: () => storage, fetch: async (url, options) => {
    assert.equal(options.method, 'GET');
    assert.equal(url, `${root}/drafts/${id}`);
    return draft(id, { status: 'confirmed', requestId, receipt: { requestId, status: 'verified', experimentId: 12, reportUrl } });
  } });
  await resumed.open(true);
  assert.equal(resumed.state.draft.receipt.reportUrl, reportUrl);
  assert.equal(resumed.state.draft.receipt.experimentId, 12);
  assert.equal(resumed.state.canConfirm, false);
});

test('closing an authorized view suppresses an out-of-order suggestion and exposes no private fields', async () => {
  const storage = memoryStorage();
  let id;
  let finishSuggestion;
  const client = createAssistantExperimentDraft({ getStorage: () => storage, fetch: async (url, options) => {
    if (options.body instanceof FormData) { id = url.split('/').at(-1); return draft(id); }
    if (options.method === 'GET') return draft(id, { version: 3 });
    assert.equal(url, `${root}/drafts/${id}/suggest`);
    assert.deepEqual(JSON.parse(options.body), { version: 1, instruction: 'Update this draft' });
    return new Promise(resolve => { finishSuggestion = resolve; });
  } });
  await client.open(true);
  await client.create(file);
  const pending = client.suggest(1, 'Update this draft');
  client.close();
  await client.open(false);
  assert.equal(client.state.draft, null);
  await client.open(true);
  finishSuggestion(draft(id, { version: 2 }));
  await pending;
  assert.equal(client.state.draft.version, 3);
});

test('a mismatch offers readback of the same confirmed version and keeps its experiment and request IDs', async () => {
  const storage = memoryStorage();
  const experimentId = 12;
  const reportUrl = `${root}/${requestId}/report`;
  const receipt = { requestId, experimentId, reportUrl };
  let id;
  const client = createAssistantExperimentDraft({ getStorage: () => storage, fetch: async (url, options) => {
    if (options.body instanceof FormData) { id = url.split('/').at(-1); return draft(id); }
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { version: 1 });
    assert.ok([`${root}/drafts/${id}/confirm`, `${root}/drafts/${id}/recheck`].includes(url));
    const status = url.endsWith('/confirm') ? 'mismatch' : 'verified';
    return draft(id, { status: 'confirmed', requestId, receipt: { ...receipt, status } });
  } });
  await client.open(true);
  await client.create(file);
  await client.confirm(1);
  const mismatch = await renderDraft(client);
  assert.match(mismatch, /data-testid="experiment-draft-recover"[^>]*>assistant\.upload\.refresh<\/button>/);
  assert.doesNotMatch(mismatch, /data-testid="experiment-draft-confirm"/);
  await client.recheck(1);
  assert.deepEqual(client.state.draft.receipt, { ...receipt, status: 'verified' });
  assert.doesNotMatch(await renderDraft(client), /data-testid="experiment-draft-recover"/);
});

test('an invalidated draft can open its previous QC report without resuming the blocked request', async () => {
  let id;
  const reportUrl = `${root}/${requestId}/report`;
  const client = createAssistantExperimentDraft({ getStorage: () => memoryStorage(), fetch: async (url, options) => {
    if (options.body instanceof FormData) { id = url.split('/').at(-1); return draft(id); }
    assert.equal(url, `${root}/drafts/${id}/confirm`);
    return draft(id, {
      version: 2, status: 'needs_review', requestId: null,
      previousReceipts: [
        { requestId, status: 'blocked', experimentId: null, reportUrl },
        { requestId: 'b3b5ddab-a04a-4c01-a852-d0d6ff917e54', status: 'blocked', experimentId: null,
          reportUrl: '/unrelated' },
      ],
    });
  } });
  await client.open(true);
  await client.create(file);
  await client.confirm(1);
  const html = await renderDraft(client);
  assert.ok(html.includes(`href="${reportUrl}"`));
  assert.doesNotMatch(html, /href="\/unrelated"/);
  assert.doesNotMatch(html, /data-testid="experiment-draft-confirm"/);
  assert.equal(client.state.draft.requestId, null);
});
