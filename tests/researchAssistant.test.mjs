import test from 'node:test';
import assert from 'node:assert/strict';
import { createResearchAssistant } from '../src/utils/researchAssistant.js';

const scope = { available: true, scopeKey: 'shared-v1', scopeLabel: 'Synthetic', readOnly: true };
const response = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const answer = request => ({ requestId: request.requestId, scopeKey: request.scopeKey, conversationId: 'conversation', status: 'answer', summary: 'Measured zero', facts: [{ value: 0 }], sources: [] });

test('opening shows verified scope and a submitted question keeps its page object', async () => {
  const client = createResearchAssistant({ fetch: async (url, options) => response(url.endsWith('capabilities') ? scope : answer(JSON.parse(options.body))) });
  await client.open();
  assert.equal(client.state.phase, 'ready');
  assert.equal(client.state.scope.scopeLabel, 'Synthetic');
  await client.send('Measurements?', { type: 'part', id: '12' });
  assert.deepEqual(client.state.turns[0].pageObject, { type: 'part', id: '12' });
  assert.equal(client.state.turns[0].answer.facts[0].value, 0);
});

test('network retry preserves request ID and object; explicit failure starts a new request', async () => {
  const bodies = [];
  let mode = 'network';
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    const body = JSON.parse(options.body); bodies.push(body);
    if (mode === 'network') throw new TypeError('offline');
    if (mode === 'failure') return response({ code: 'query_timeout' }, 504);
    return response(answer(body));
  }});
  await client.open(); await client.send('this?', { type: 'part', id: '12' });
  assert.equal(client.state.retryable, true);
  mode = 'failure'; await client.retry();
  assert.deepEqual(bodies[0], bodies[1]);
  assert.equal(client.state.retryable, false);
  mode = 'ok'; await client.send('this?', { type: 'experiment', id: '8' });
  assert.notEqual(bodies[1].requestId, bodies[2].requestId);
  assert.equal(client.state.turns[0].pageObject.id, '8');
});

test('permission failure clears previous evidence and scope change blocks sending', async () => {
  let currentScope = scope; let denied = false;
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(currentScope);
    return denied ? response({ code: 'forbidden' }, 403) : response(answer(JSON.parse(options.body)));
  }});
  await client.open(); await client.send('first');
  denied = true; await client.send('second');
  assert.equal(client.state.turns.length, 0);
  assert.equal(client.state.scope, null);
  denied = false; await client.open(); await client.send('third');
  currentScope = { ...scope, scopeKey: 'v2' }; await client.send('fourth');
  assert.equal(client.state.turns.length, 0);
  assert.equal(client.state.error, 'scope_changed');
});

test('closing discards a late answer and reopening can recover the same request', async () => {
  let finish; let delayed = true;
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    const result = response(answer(JSON.parse(options.body)));
    if (!delayed) return result;
    return new Promise(resolve => { finish = () => resolve(result); });
  }});
  await client.open(); const sending = client.send('first');
  while (!finish) await new Promise(resolve => setImmediate(resolve));
  client.close(); finish(); await sending;
  assert.equal(client.state.phase, 'closed'); assert.equal(client.state.turns.length, 0);
  delayed = false; await client.open(); await client.retry();
  assert.equal(client.state.turns.length, 1);
});

test('candidate followup carries only candidate ID and current page context', async () => {
  const bodies = [];
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    const body = JSON.parse(options.body); bodies.push(body);
    return response({ ...answer(body), status: bodies.length === 1 ? 'clarification' : 'answer', candidates: [{ candidateId: 'choice', type: 'sample', id: 'A' }] });
  }});
  await client.open(); await client.send('find');
  assert.equal(client.state.phase, 'choosing');
  await client.send('A', { type: 'experiment', id: '9' }, { candidateId: 'choice', id: 'forged' });
  assert.deepEqual(bodies[1].selection, { candidateId: 'choice' });
  assert.equal(bodies[1].conversationId, 'conversation');
  assert.equal(client.state.turns[0].pageObject, null);
  assert.equal(client.state.turns[1].pageObject.id, '9');
});

test('source destinations preserve access context and measurements preserve zero versus missing', async () => {
  const { assistantSourceRoute, assistantDisplayValue } = await import('../src/utils/researchAssistant.js');
  assert.deepEqual(assistantSourceRoute({ entityType: 'experiment', entityId: 8 }, 'current-context'), { name: 'experiment', params: { ID: '8' }, query: { context: 'current-context' } });
  assert.equal(assistantSourceRoute({ entityType: 'sample', entityId: 'javascript:alert(1)' }), null);
  assert.equal(assistantDisplayValue(0, 'missing'), '0');
  assert.equal(assistantDisplayValue(null, 'missing'), 'missing');
  assert.equal(assistantDisplayValue('', 'missing'), 'missing');
});

test('unavailable capabilities prevent queries and retain the reason', async () => {
  const client = createResearchAssistant({ fetch: async url => {
    assert.ok(url.endsWith('capabilities'));
    return response({ ...scope, available: false, reasonCode: 'scope_unresolved' });
  }});
  await client.open(); await client.send('anything');
  assert.equal(client.state.scope.available, false);
  assert.equal(client.state.error, 'scope_unresolved');
  assert.equal(client.state.turns.length, 0);
});

test('transport uses same-origin cookies and existing context without upload authorization', async () => {
  const optionsSeen = [];
  const client = createResearchAssistant({ getContext: () => 'existing', fetch: async (url, options) => {
    optionsSeen.push(options);
    return response(url.endsWith('capabilities') ? scope : answer(JSON.parse(options.body)));
  }});
  await client.open(); await client.send('query');
  assert.equal(client.state.phase, 'ready');
  assert.equal(optionsSeen.at(-1).credentials, 'same-origin');
  assert.equal(optionsSeen.at(-1).headers.Authorization, 'Context existing');
  assert.equal(JSON.parse(optionsSeen.at(-1).body).context, undefined);
});

test('assistant proxy only matches assistant path boundaries', async () => {
  const { default: config } = await import('../vite.config.js');
  const value = await config({ command: 'build', mode: 'test' });
  const entries = Object.entries(value.server.proxy);
  assert.equal(entries.length, 1);
  const pattern = new RegExp(entries[0][0]);
  for (const path of ['/assistant', '/assistant/query', '/assistant?check=1']) assert.ok(pattern.test(path));
  for (const path of ['/assistantx', '/api/part', '/user/login']) assert.equal(pattern.test(path), false);
  assert.equal(entries[0][1].proxyTimeout, 130000);
});

test('queries work on HTTP intranet pages without randomUUID', async () => {
  const original = globalThis.crypto.randomUUID;
  globalThis.crypto.randomUUID = undefined;
  try {
    const client = createResearchAssistant({ fetch: async (url, options) => {
      if (url.endsWith('capabilities')) return response(scope);
      const body = JSON.parse(options.body);
      assert.match(body.requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      return response(answer(body));
    }});
    await client.open(); await client.send('query');
    assert.equal(client.state.phase, 'ready');
  } finally { globalThis.crypto.randomUUID = original; }
});

test('experiment conditions render declared name/value/unit rows without changing units or zero', async () => {
  const { assistantEnvironmentText } = await import('../src/utils/researchAssistant.js');
  const labels = { missing: '未记录', unknown: '未知', distribution: '分布' };
  assert.equal(assistantEnvironmentText([{ name: 'test temperature', value: 25, distribution: null, unit: 'C' }, { name: 'blank', value: 0, unit: 'mM' }], labels), 'test temperature: 25 C\nblank: 0 mM');
  assert.equal(assistantEnvironmentText([], labels), '未记录');
  assert.equal(assistantEnvironmentText(null, labels), '未知');
  assert.equal(assistantEnvironmentText([{ name: 'temperature', value: null, unit: 'C' }], labels), 'temperature: 未知 C');
});
