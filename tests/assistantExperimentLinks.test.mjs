import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExperimentLinkRequest, createExperimentLinkSelection, experimentLinkOutcome, normalizeExperimentReferences } from '../src/utils/assistantExperimentLinks.js';
import { createAssistantExperimentDraft } from '../src/utils/assistantExperimentDraft.js';

const expId = '37f89c80-cbb2-4017-9db0-0fb765026127';
const objectId = 'ed4e9773-6f28-4cf0-aba9-cbfbf98621a0';
const requestId = 'c92e6373-5310-490d-8ec8-eb8fd0925144';
const method = { kind: 'method', alias: null, locations: ['methodId'] };
const part = { kind: 'part', alias: '源称 A', locations: ['Row 2', 'Row 3'] };
const context = { kind: 'context', alias: '背景 B', locations: ['Row 2', 'Row 3'] };
const draft = { draftId: expId, version: 1, status: 'needs_review', missingReferences: [method, part, context] };

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

test('pending links survive reload, only open enabled missing kinds, and are discarded at another experiment version', () => {
  const storage = memoryStorage();
  const client = createExperimentLinkSelection({ getStorage: () => storage });
  assert.equal(client.begin(draft, context, ['method', 'part']), null);
  assert.equal(client.begin(draft, { ...part, alias: '源称 a' }, ['part']), null);
  const pending = client.begin(draft, part, ['method', 'part']);
  assert.deepEqual(pending, { draftId: expId, version: 1, kind: 'part', alias: part.alias });

  const reopened = createExperimentLinkSelection({ getStorage: () => storage });
  assert.deepEqual(reopened.restore(draft, ['part']), pending);
  assert.equal(reopened.restore({ ...draft, version: 2 }, ['part']), null);
  assert.equal(reopened.restore(draft, ['part']), null);
});

test('only a positive verified receipt from the selected type builds a link request for the original version', () => {
  const pending = { draftId: expId, version: 1, kind: 'method', alias: null };
  const verified = { draftId: objectId, status: 'confirmed', receipt: { requestId, status: 'verified', objectId: 12 } };
  assert.deepEqual(buildExperimentLinkRequest(draft, pending, 'method', verified, ['method']), {
    version: 1, kind: 'method', alias: null, objectDraftId: objectId,
  });
  assert.equal(buildExperimentLinkRequest(draft, pending, 'part', verified, ['method', 'part']), null);
  assert.equal(buildExperimentLinkRequest(draft, pending, 'method', verified, []), null);
  assert.equal(buildExperimentLinkRequest({ ...draft, version: 2 }, pending, 'method', verified, ['method']), null);
  assert.equal(buildExperimentLinkRequest({ ...draft, status: 'confirmed' }, pending, 'method', verified, ['method']), null);
  for (const status of ['existing', 'uncertain', 'mismatch', 'awaiting_readback']) {
    assert.equal(buildExperimentLinkRequest(draft, pending, 'method', { ...verified, receipt: { ...verified.receipt, status } }, ['method']), null);
  }
  assert.equal(buildExperimentLinkRequest(draft, pending, 'method', { ...verified, receipt: { ...verified.receipt, objectId: 0 } }, ['method']), null);
});

test('linked QC paths must match both receipt UUID and object class', () => {
  const partReport = `/assistant/experiment-uploads/parts/receipts/${requestId}/report`;
  const contextReport = `/assistant/experiment-uploads/contexts/receipts/${requestId}/report`;
  const link = (kind, alias, reportUrl) => ({ kind, alias, requestId, reportUrl, objectId: 7, objectName: 'Sample' });
  assert.deepEqual(normalizeExperimentReferences({}), { missingReferences: [], linkedReferences: [] });
  const references = normalizeExperimentReferences({ missingReferences: [method, part, context], linkedReferences: [
    link('part', part.alias, partReport), link('context', context.alias, partReport), link('context', context.alias, '//malicious.example' + contextReport),
  ] });
  assert.deepEqual(references.missingReferences, [method, part, context]);
  assert.deepEqual(references.linkedReferences.map(item => item.reportUrl), [partReport, null, null]);
});

test('link recovery retains the selection on an upstream rejection and only succeeds for the selected receipt', () => {
  const pending = { draftId: expId, version: 1, kind: 'part', alias: part.alias };
  const receipt = { requestId, objectId: 41 };
  for (const error of ['link_unverified', 'link_unavailable', 'status_unavailable']) {
    assert.equal(experimentLinkOutcome(draft, pending, receipt, error), 'pending');
  }
  const linked = { ...draft, version: 2, missingReferences: [method, context], linkedReferences: [{ ...part, ...receipt }] };
  assert.equal(experimentLinkOutcome(linked, pending, receipt, 'link_check'), 'linked');
  assert.equal(experimentLinkOutcome(linked, pending, { ...receipt, objectId: 42 }, 'link_check'), 'stale');
  assert.equal(experimentLinkOutcome(linked, pending, { ...receipt, requestId: objectId }, 'link_check'), 'stale');
  assert.equal(experimentLinkOutcome({ ...draft, version: 2 }, pending, receipt), 'stale');
  assert.equal(experimentLinkOutcome(draft, pending, receipt, 'version_conflict'), 'stale');
});

test('link posts only the displayed missing reference, refreshes conflicts and returns a new draft without confirming it', async () => {
  const store = memoryStorage();
  store.setItem('gpcs.assistant.experiment-draft', expId);
  const expPath = `/assistant/experiment-uploads/drafts/${expId}`;
  const reportUrl = `/assistant/experiment-uploads/parts/receipts/${requestId}/report`;
  const requests = [];
  let version = 1;
  const client = createAssistantExperimentDraft({ getStorage: () => store, fetch: async (url, options) => {
    requests.push([options.method, url]);
    if (options.method === 'POST') {
      assert.equal(url, `${expPath}/link`);
      assert.deepEqual(JSON.parse(options.body), { version, kind: 'part', alias: part.alias, objectDraftId: objectId });
      if (version++ === 1) return new Response(null, { status: 409 });
    } else assert.equal(url, expPath);
    return Response.json({ ...draft, version, status: version === 3 ? 'ready' : 'needs_review',
      fields: { author: 'Test', date: '2026-12-01', methodId: 12, methodName: 'Test Method' }, issues: [], changes: [],
      missingReferences: version === 3 ? [] : [part], linkedReferences: version === 3 ? [{ kind: 'part', alias: part.alias,
        objectId: 41, objectName: 'Verified object', requestId, reportUrl }] : [], requestId: null, receipt: null });
  } });
  await client.open(true);
  await client.link({ version: 1, kind: 'part', alias: 'wrong', objectDraftId: objectId });
  const link = { version: 1, kind: 'part', alias: part.alias, objectDraftId: objectId };
  await client.link(link);
  assert.equal(client.state.error, 'version_conflict');
  assert.equal(client.state.draft.version, 2);
  await client.link(link);
  await client.link({ ...link, version: 2 });
  assert.equal(client.state.draft.version, 3);
  assert.equal(client.state.draft.linkedReferences[0].reportUrl, reportUrl);
  assert.equal(client.state.canConfirm, true);
  assert.deepEqual(requests, [['GET', expPath], ['POST', `${expPath}/link`], ['GET', expPath], ['POST', `${expPath}/link`]]);
});
