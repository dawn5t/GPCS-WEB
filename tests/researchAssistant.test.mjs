import test from 'node:test';
import assert from 'node:assert/strict';

test('experiment pagination continues its original query and merges display pages without changing stored turns', async () => {
  const { createResearchAssistant, assistantDisplayTurns } = await import('../src/utils/researchAssistant.js');
  const requests = [];
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return Response.json({ available: true, scopeKey: 'scope' });
    const body = JSON.parse(options.body); requests.push(body);
    const ids = body.pageCursor ? ['2', '3'] : ['1', '2'];
    return Response.json({ requestId: body.requestId, scopeKey: 'scope', conversationId: 'conversation', status: 'answer', summary: '', notices: [],
      sources: ids.map(id => ({ sourceId: 'experiment:' + id, entityId: id, entityType: 'experiment', label: id })),
      experimentSearch: { queryId: requests[0].requestId, items: ids.map(id => ({ experimentId: id, name: id, methodId: null, contextIds: [], recordIds: [], conditions: [] })),
        coverage: { complete: !!body.pageCursor, total: 3, verified: 2, hasMore: !body.pageCursor, nextCursor: body.pageCursor ? null : 'opaque-next' } },
    });
  } });
  await client.open();
  await client.send('酿酒酵母宿主的所有实验');
  await client.moreExperiments();
  assert.equal(requests[1].pageCursor, 'opaque-next');
  assert.equal(requests[1].message, requests[0].message);
  assert.equal(requests[1].conversationId, 'conversation');
  const display = assistantDisplayTurns(client.state.turns);
  assert.equal(client.state.turns.length, 2);
  assert.equal(display.length, 1);
  assert.deepEqual(display[0].answer.experimentSearch.items.map(item => item.experimentId), ['1', '2', '3']);
  assert.equal(display[0].answer.sources.length, 3);
  assert.equal(display[0].answer.experimentSearch.coverage.complete, true);
  assert.equal(client.state.turns[0].answer.experimentSearch.items.length, 2);
  await client.moreExperiments();
  assert.equal(requests.length, 2);
  const separate = structuredClone(client.state.turns); separate[1].answer.experimentSearch.queryId = 'another-query';
  assert.equal(assistantDisplayTurns(separate).length, 2);
});
import { createResearchAssistant, shouldSubmitComposerKey } from '../src/utils/researchAssistant.js';

const scope = { available: true, scopeKey: 'shared-v1', scopeLabel: 'Synthetic', readOnly: true };
const response = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const answer = request => ({ requestId: request.requestId, scopeKey: request.scopeKey, conversationId: 'conversation', status: 'answer', summary: 'Measured zero', facts: [{ value: 0 }], sources: [] });

test('sending freezes locale and page before refresh, and retries keep the original request', async () => {
  let locale = 'en-US', release, delay = false, offline = true;
  const bodies = [];
  const client = createResearchAssistant({ getLocale: () => locale, fetch: async (url, options) => {
    if (url.startsWith('/assistant/capabilities')) {
      if (delay) await new Promise(resolve => { release = resolve; });
      return response(scope);
    }
    const body = JSON.parse(options.body); bodies.push(body);
    if (offline) throw new TypeError('offline');
    return response({ ...answer(body), answerLanguage: body.locale });
  } });
  await client.open(); delay = true;
  const page = { type: 'part', id: '84' };
  const sending = client.send('Which experiments?', page);
  locale = 'zh-CN'; page.id = '99'; release(); await sending;
  assert.equal(bodies[0].locale, 'en');
  assert.deepEqual(bodies[0].pageObject, { type: 'part', id: '84' });
  offline = false; delay = false; await client.retry();
  assert.deepEqual(bodies[1], bodies[0]);
  await client.send('你好');
  assert.equal(bodies[2].locale, 'zh');
  assert.equal(client.state.turns[0].answer.answerLanguage, 'en');
});

test('candidate and page continuations keep the answered language after the UI changes', async () => {
  let locale = 'en';
  const bodies = [];
  const client = createResearchAssistant({ getLocale: () => locale, fetch: async (url, options) => {
    if (url.startsWith('/assistant/capabilities')) return response(scope);
    const body = JSON.parse(options.body); bodies.push(body);
    return response({ ...answer(body), answerLanguage: 'en', experimentSearch: { coverage: { nextCursor: 'page-two' } } });
  } });
  await client.open(); await client.send('find yeast'); locale = 'zh';
  await client.send('选择', null, { selection: { candidateId: 'choice' } });
  await client.moreExperiments();
  assert.equal(bodies[1].locale, 'en');
  assert.equal(bodies[2].locale, 'en');
  assert.equal(bodies[2].pageCursor, 'page-two');
});

test('display pagination never combines different saved languages or styles', async () => {
  const { assistantDisplayTurns } = await import('../src/utils/researchAssistant.js');
  const turn = { message: 'query', answer: { scopeKey: 'scope', conversationId: 'one', sources: [], notices: [],
    answerLanguage: 'en', responseStyle: 'brief', experimentSearch: { queryId: 'one', items: [], coverage: {} } } };
  for (const change of [{ answerLanguage: 'zh' }, { responseStyle: 'default' }, { display: { sourcePlacement: 'afterTable' } }]) {
    const next = structuredClone(turn); Object.assign(next.answer, change);
    assert.equal(assistantDisplayTurns([turn, next]).length, 2);
  }
  assert.equal(assistantDisplayTurns([turn, structuredClone(turn)]).length, 1);
});

test('a paging network retry keeps the opaque cursor and revocation removes every earlier page', async () => {
  const requests = [];
  let mode = 'first';
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    const body = JSON.parse(options.body); requests.push(body);
    if (mode === 'offline') throw new TypeError('offline');
    if (mode === 'denied') return response({ code: 'forbidden' }, 403);
    return response({ ...answer(body), experimentSearch: { queryId: body.requestId, items: [], coverage: { nextCursor: 'next', hasMore: true } } });
  } });
  await client.open(); await client.send('experiments with host yeast');
  mode = 'offline'; await client.moreExperiments();
  assert.equal(client.state.retryable, true);
  assert.equal(client.state.turns.length, 1);
  mode = 'denied'; await client.retry();
  assert.deepEqual(requests[1], requests[2]);
  assert.equal(requests[2].pageCursor, 'next');
  assert.equal(client.state.turns.length, 0);
  assert.equal(client.state.scope, null);
});

for (const changedCode of ['search_changed', 'source_changed']) test(`${changedCode} keeps its previous answer but cannot continue a stale page token`, async () => {
  let count = 0;
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    const body = JSON.parse(options.body); count++;
    if (body.pageCursor) return response({ code: changedCode }, 409);
    return response({ ...answer(body), experimentSearch: { queryId: body.requestId, items: [], coverage: { nextCursor: 'stale', hasMore: true } } });
  } });
  await client.open(); await client.send('original query'); await client.moreExperiments();
  assert.equal(client.state.error, changedCode);
  assert.equal(client.state.turns.length, 1);
  await client.moreExperiments();
  assert.equal(count, 2);
});

test('merged pages retain unresolved method failures and clear them only after that method is verified', async () => {
  const { assistantDisplayTurns } = await import('../src/utils/researchAssistant.js');
  const turn = (experimentId, methodId, verified) => ({ message: 'methods', answer: {
    requestId: experimentId, conversationId: 'one', scopeKey: 'scope', status: verified ? 'answer' : 'partial',
    sources: [{ sourceId: `experiment:${experimentId}`, entityType: 'experiment', entityId: experimentId, label: experimentId },
      ...(verified ? [{ sourceId: `method:${methodId}`, entityType: 'method', entityId: methodId, label: methodId }] : [])],
    notices: verified ? [] : [{ code: 'method_unavailable', text: 'Some registered methods could not be read.' }],
    experimentSearch: { queryId: 'query', methodsRequested: true,
      items: [{ experimentId, methodId }], coverage: { complete: true, verified: 1, hasMore: false },
      methodsCoverage: { requested: 1, verified: verified ? 1 : 0, complete: verified } },
  } });
  const unresolved = assistantDisplayTurns([turn('1', '8', false), turn('2', '9', true)])[0].answer;
  assert.equal(unresolved.status, 'partial');
  assert.deepEqual(unresolved.experimentSearch.methodsCoverage, { requested: 2, verified: 1, complete: false });
  assert.ok(unresolved.notices.some(item => item.code === 'method_unavailable'));
  const resolved = assistantDisplayTurns([turn('1', '8', false), turn('2', '8', true)])[0].answer;
  assert.equal(resolved.experimentSearch.methodsCoverage.complete, true);
  assert.equal(resolved.status, 'answer');
  assert.ok(!resolved.notices.some(item => item.code === 'method_unavailable'));
  const lost = assistantDisplayTurns([turn('1', '8', true), turn('2', '8', false)])[0].answer;
  assert.equal(lost.experimentSearch.methodsCoverage.complete, false);
  assert.ok(!lost.sources.some(item => item.sourceId === 'method:8'));
});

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
    if (mode === 'failure') return response({ code: 'query_timeout', requestId: body.requestId }, 504);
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

test('confirmed failed query retries the same task with a fresh ID after navigation', async () => {
  const bodies = [];
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.startsWith('/assistant/capabilities')) return response(scope);
    const body = JSON.parse(options.body); bodies.push(body);
    if (bodies.length === 1) return response({ requestId: body.requestId, code: 'query_timeout', retryable: true, conversationId: 'conversation' }, 504);
    return response(answer(body));
  } });
  await client.open();
  await client.send('这个元件呢？', { type: 'part', id: '84' });
  assert.equal(client.state.retryable, true);
  await client.retry();
  assert.notEqual(bodies[0].requestId, bodies[1].requestId);
  assert.deepEqual(bodies[1], { ...bodies[0], requestId: bodies[1].requestId, conversationId: 'conversation' });
  assert.equal(client.state.turns.length, 1);
});

test('a gateway outage before send and a cache verification outage preserve the original task', async () => {
  let mode = 'ok';
  const posts = [], preflightIds = [];
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) {
      preflightIds.push(options.headers['X-Assistant-Request-ID']);
      return mode === 'gateway' ? new Response('Unavailable', {status: 503}) : response(scope);
    }
    const body = JSON.parse(options.body);
    posts.push(body);
    if (mode === 'network') throw new TypeError('lost response');
    if (mode === 'postGateway') return response({requestId: null, code: 'gpcs_unavailable'}, 503);
    if (mode === 'verification') return response({requestId: body.requestId, code: 'gpcs_unavailable', recoverRequest: true}, 503);
    return response(answer(body));
  } });
  await client.open();
  mode = 'gateway';
  await client.send('original question', {type: 'part', id: '84'});
  assert.equal(client.state.retryable, true);
  assert.equal(posts.length, 0);
  mode = 'network'; await client.retry();
  mode = 'postGateway'; await client.retry();
  assert.equal(client.state.retryable, true);
  mode = 'verification'; await client.retry();
  assert.equal(client.state.retryable, true);
  mode = 'ok'; await client.retry();
  assert.equal(posts.length, 4);
  assert.deepEqual(posts[0], posts[1]);
  assert.deepEqual(posts[1], posts[2]);
  assert.deepEqual(posts[2], posts[3]);
  assert.equal(preflightIds[0], undefined);
  assert.deepEqual(preflightIds.slice(1), Array(5).fill(posts[0].requestId));
  assert.equal(client.state.turns.length, 1);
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
  await client.send('A', { type: 'experiment', id: '9' }, { selection: { candidateId: 'choice', id: 'forged' } });
  assert.deepEqual(bodies[1].selection, { candidateId: 'choice' });
  assert.equal(bodies[1].conversationId, 'conversation');
  assert.equal(client.state.turns[0].pageObject, null);
  assert.equal(client.state.turns[1].pageObject.id, '9');
});

test('source destinations preserve access context and measurements preserve zero versus missing', async () => {
  const { assistantSourceRoute, assistantDisplayValue } = await import('../src/utils/researchAssistant.js');
  assert.deepEqual(assistantSourceRoute({ entityType: 'experiment', entityId: 8 }, 'current-context'), { name: 'experiment', params: { ID: '8' }, query: { context: 'current-context' } });
  assert.deepEqual(assistantSourceRoute({ entityType: 'method', entityId: 3 }, 'current-context'), { name: 'method', params: { ID: '3' }, query: { context: 'current-context' } });
  assert.deepEqual(assistantSourceRoute({ entityType: 'context', entityId: 4 }, 'current-context'), { name: 'context', params: { ID: '4' }, query: { context: 'current-context' } });
  assert.equal(assistantSourceRoute({ entityType: 'method', entityId: '../3' }), null);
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

test('new conversation clears the current transcript and object without reusing its ID', async () => {
  const bodies = [];
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    const body = JSON.parse(options.body); bodies.push(body);
    return response(answer(body));
  }});
  await client.open(); await client.send('old', { type: 'part', id: '12' });
  client.newConversation();
  assert.deepEqual(client.state.turns, []);
  assert.equal(client.state.conversationId, null);
  await client.send('new');
  assert.equal(bodies.at(-1).conversationId, null);
  assert.equal(bodies.at(-1).pageObject, null);
});

test('a refreshed client lists and opens persistent history, and expired history remains readable', async () => {
  let queries = 0;
  const archived = { conversationId: 'old', scopeKey: scope.scopeKey, title: 'old question', resumable: false, turns: [{ sequence: 1, message: 'old question', pageObject: null, answer: { ...answer({ requestId: 'old-turn', scopeKey: scope.scopeKey }), conversationId: 'old' } }], hasMore: false, nextBefore: null };
  const transport = async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    if (url.includes('/conversations/old')) return response(archived);
    if (url.includes('/conversations?')) return response({ scopeKey: scope.scopeKey, items: [{ conversationId: 'old', title: 'old question', updatedAt: '2026-11-09T00:00:00Z', turnCount: 1, resumable: false }], total: 1, hasMore: false });
    queries++; return response(answer(JSON.parse(options.body)));
  };
  const client = createResearchAssistant({ fetch: transport });
  await client.open(); await client.loadConversations();
  assert.equal(client.state.conversations[0].title, 'old question');
  await client.loadConversation('old');
  assert.equal(client.state.turns[0].message, 'old question');
  assert.equal(client.state.resumable, false);
  await client.send('continue');
  assert.equal(queries, 0);
  assert.equal(client.state.turns[0].answer.facts[0].value, 0);
});

test('switching to a new conversation discards a late history response', async () => {
  let finish;
  const client = createResearchAssistant({ fetch: async url => {
    if (url.endsWith('capabilities')) return response(scope);
    return new Promise(resolve => { finish = () => resolve(response({ conversationId: 'old', scopeKey: scope.scopeKey, title: 'old', resumable: true, turns: [{ message: 'late', answer: answer({ requestId: 'old', scopeKey: scope.scopeKey }) }], hasMore: false, nextBefore: null })); });
  }});
  await client.open();
  const loading = client.loadConversation('old');
  while (!finish) await new Promise(resolve => setImmediate(resolve));
  client.newConversation(); finish(); await loading;
  assert.equal(client.state.conversationId, null);
  assert.deepEqual(client.state.turns, []);
  assert.equal(client.state.phase, 'ready');
});

test('history pagination keeps earlier messages and deletion clears the selected conversation', async () => {
  const seen = [];
  const client = createResearchAssistant({ fetch: async (url, options) => {
    seen.push({ url, method: options.method });
    if (url.endsWith('capabilities')) return response(scope);
    if (options.method === 'DELETE') return response({ conversationId: 'old', deleted: true });
    const earlier = new URL(url, 'http://local').searchParams.has('before');
    const sequence = earlier ? 1 : 2;
    return response({ conversationId: 'old', scopeKey: scope.scopeKey, resumable: true, turns: [{ sequence, message: 'question ' + sequence, pageObject: null, answer: answer({ requestId: String(sequence), scopeKey: scope.scopeKey }) }], hasMore: !earlier, nextBefore: earlier ? null : 2 });
  }});
  await client.open(); await client.loadConversation('old');
  await client.loadConversation('old', { earlier: true });
  assert.deepEqual(client.state.turns.map(turn => turn.message), ['question 1', 'question 2']);
  assert.equal(client.state.hasEarlier, false);
  await client.deleteConversation('old');
  assert.equal(client.state.conversationId, null);
  assert.deepEqual(client.state.turns, []);
  assert.ok(seen.some(request => request.method === 'DELETE' && request.url.includes('scopeKey=shared-v1')));
});

test('history permission denial removes both previous answers and conversation titles', async () => {
  let denied = false;
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    if (url.includes('/conversations?')) return denied ? response({ code: 'forbidden' }, 403) : response({ scopeKey: scope.scopeKey, items: [{ conversationId: 'old', title: 'private title' }], total: 1, hasMore: false });
    return response(answer(JSON.parse(options.body)));
  }});
  await client.open(); await client.send('question'); await client.loadConversations();
  denied = true; await client.loadConversations();
  assert.equal(client.state.scope, null);
  assert.deepEqual(client.state.turns, []);
  assert.deepEqual(client.state.conversations, []);
});

test('a failed history switch preserves recovery of an uncertain query and a clarification remains selectable', async () => {
  const bodies = []; let mode = 'offline';
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    if (url.includes('/conversations/')) throw new TypeError('offline');
    const request = JSON.parse(options.body); bodies.push(request);
    if (mode === 'offline') throw new TypeError('offline');
    return response({ ...answer(request), status: 'clarification', candidates: [{ candidateId: 'candidate', type: 'part', id: '12' }] });
  }});
  await client.open(); await client.send('uncertain');
  await client.loadConversation('other');
  assert.equal(client.state.retryable, true);
  mode = 'ok'; await client.retry();
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0].requestId, bodies[1].requestId);
  assert.equal(client.state.phase, 'choosing');
  await client.loadConversation('other');
  assert.equal(client.state.phase, 'choosing');
});

test('deletions are serialized and switching to a new conversation does not abandon a completed server deletion', async () => {
  let finish;
  const saved = new Set(['A', 'B']);
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    if (options.method !== 'DELETE') return response({ scopeKey: scope.scopeKey, items: [...saved].map(conversationId => ({ conversationId, title: conversationId })), total: saved.size, hasMore: false });
    const id = new URL(url, 'http://local').pathname.split('/').at(-1);
    saved.delete(id);
    if (id === 'A') return new Promise(resolve => { finish = () => resolve(response({ conversationId: id, deleted: true })); });
    return response({ conversationId: id, deleted: true });
  }});
  await client.open(); await client.loadConversations();
  const deleting = client.deleteConversation('A');
  while (!finish) await new Promise(resolve => setImmediate(resolve));
  await client.deleteConversation('B');
  assert.equal(client.state.historyDeleting, 'A');
  client.newConversation(); finish(); await deleting;
  assert.deepEqual([...saved], ['B']);
  assert.deepEqual(client.state.conversations.map(item => item.conversationId), ['B']);
  assert.equal(client.state.historyTotal, 1);
  await client.deleteConversation('B');
  assert.deepEqual(client.state.conversations, []);
  assert.equal(client.state.historyTotal, 0);
});

test('a deletion failure keeps the conversation and identifies the failed operation', async () => {
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    if (options.method === 'DELETE') throw new TypeError('offline');
    return response({ scopeKey: scope.scopeKey, items: [{ conversationId: 'old', title: 'question' }], total: 1, hasMore: false });
  }});
  await client.open(); await client.loadConversations();
  await client.deleteConversation('old');
  assert.equal(client.state.historyErrorOperation, 'delete');
  assert.equal(client.state.historyError, 'network_error');
  assert.equal(client.state.historyTotal, 1);
  assert.equal(client.state.conversations[0].conversationId, 'old');
});

test('an already missing conversation is cleared only after the refreshed list confirms it is gone', async () => {
  let gone = false;
  const client = createResearchAssistant({ fetch: async (url, options) => {
    if (url.endsWith('capabilities')) return response(scope);
    if (options.method === 'DELETE') { gone = true; return response({ code: 'conversation_not_found' }, 404); }
    return response({ scopeKey: scope.scopeKey, items: gone ? [] : [{ conversationId: 'old', title: 'question' }], total: gone ? 0 : 1, hasMore: false });
  }});
  await client.open(); await client.loadConversations();
  await client.deleteConversation('old');
  assert.deepEqual(client.state.conversations, []);
  assert.equal(client.state.historyTotal, 0);
  assert.equal(client.state.historyError, null);
});

test('malformed or incomplete deletion confirmations retain the conversation and report failure', async () => {
  for (const invalid of [
    { items: [], total: 1, hasMore: false },
    { items: [{}], total: 1, hasMore: false },
    { items: [{ conversationId: 'other' }, { conversationId: 'other' }], total: 2, hasMore: false },
  ]) {
    let deleted = false;
    const client = createResearchAssistant({ fetch: async (url, options) => {
      if (url.endsWith('capabilities')) return response(scope);
      if (options.method === 'DELETE') { deleted = true; return response({ code: 'conversation_not_found' }, 404); }
      return response({ scopeKey: scope.scopeKey, ...(deleted ? invalid : { items: [{ conversationId: 'old' }], total: 1, hasMore: false }) });
    }});
    await client.open(); await client.loadConversations();
    await client.deleteConversation('old');
    assert.equal(client.state.conversations[0].conversationId, 'old');
    assert.equal(client.state.historyTotal, 1);
    assert.equal(client.state.historyErrorOperation, 'delete');
  }
});

test('shouldSubmitComposerKey submits on Enter/Ctrl+Enter/Meta+Enter while preserving Shift+Enter and IME composition', () => {
  assert.equal(shouldSubmitComposerKey({ key: 'Enter' }), true);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', ctrlKey: true }), true);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', metaKey: true }), true);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', shiftKey: true }), false);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', altKey: true }), false);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', ctrlKey: true, shiftKey: true }), false);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', metaKey: true, shiftKey: true }), false);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', isComposing: true }), false);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', keyCode: 229 }), false);
  assert.equal(shouldSubmitComposerKey({ key: 'Enter', which: 229 }), false);
  assert.equal(shouldSubmitComposerKey({ key: 'a' }), false);
});
