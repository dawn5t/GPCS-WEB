import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssistantContextDraft } from '../src/utils/assistantContextDraft.js';

test('Context stores its UUID independently, accepts provenance without a Part label and keeps an unknown outcome recoverable', async () => {
  const root = '/assistant/experiment-uploads/contexts';
  const requestId = 'c92e6373-5310-490d-8ec8-eb8fd0925144';
  const reportUrl = `${root}/receipts/${requestId}/report`;
  const entries = new Map([['gpcs.assistant.part-draft', 'previous part']]);
  const storage = { getItem: key => entries.get(key), setItem: (key, value) => entries.set(key, value) };
  const file = new File(['synthetic fixture'], 'fixture.gb');
  const fields = { name: 'Fixture context', host: 'Fixture host', contextType: 'transcription' };
  const source = { fileName: file.name, size: file.size, sha256: 'f'.repeat(64) };
  const uncertain = { requestId, status: 'uncertain', objectId: null, reportUrl };
  const requests = [];
  const client = createAssistantContextDraft({ getStorage: () => storage, fetch: async (url, options) => {
    const draftId = entries.get('gpcs.assistant.context-draft');
    const path = `${root}/drafts/${draftId}`;
    assert.match(draftId, /^[\da-f-]{36}$/);
    assert.equal(entries.get('gpcs.assistant.part-draft'), 'previous part');
    requests.push([options.method, url]);
    if (options.body instanceof FormData) {
      assert.equal(url, path);
      assert.deepEqual([...options.body.keys()], ['file', 'data']);
      assert.equal(options.body.get('file').name, file.name);
      assert.deepEqual(JSON.parse(options.body.get('data')), fields);
      return Response.json({ draftId, version: 1, status: 'ready', fields, source, issues: [], receipt: null });
    }
    if (url === `${path}/confirm`) throw new TypeError('Lost response');
    assert.ok(url === path && options.method === 'GET' || url === `${path}/recheck` && options.method === 'POST');
    return Response.json({ draftId, version: 1, status: 'confirmed', fields, source, issues: [], receipt: uncertain,
      previousReceipts: [{ ...uncertain, reportUrl: `/assistant/experiment-uploads/parts/receipts/${requestId}/report` }] });
  } });
  await client.open(true);
  await client.create(file, fields);
  assert.deepEqual(client.state.draft.source, source);
  await client.confirm(1);
  await client.confirm(1);
  assert.equal(client.state.error, 'confirm_unknown');
  await client.recover();
  assert.equal(client.state.canConfirm, false);
  assert.equal(client.state.canReplace, false);
  await client.recheck(1);
  assert.deepEqual(client.state.draft.receipt, uncertain);
  assert.equal(client.state.draft.previousReceipts[0].reportUrl, null);
  assert.deepEqual(requests.map(([method, url]) => [method, url.split('/').at(-1)]), [
    ['POST', client.state.draftId], ['POST', 'confirm'], ['GET', client.state.draftId], ['POST', 'recheck'],
  ]);
});
