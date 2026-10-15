import test from 'node:test';
import assert from 'node:assert/strict';
import { createDetailState, createObjectDetailLoader } from '../src/utils/objectDetailState.js';

function harness(kind = 'context') {
    const state = createDetailState();
    const requests = [];
    const loader = createObjectDetailLoader({ kind, state, get(url, options) {
        return new Promise((resolve, reject) => requests.push({ url, ...options, resolve, reject }));
    } });
    return { state, requests, loader };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

for (const kind of ['context', 'experiment', 'method']) {
    test(`${kind}: navigation aborts prior request and late success cannot replace current object`, async () => {
        const { state, requests, loader } = harness(kind);
        const first = loader.load('old');
        const second = loader.load('new');
        assert.equal(requests[0].signal.aborted, true);
        assert.equal(state.status, 'loading');
        assert.deepEqual(state.item, {});
        requests[1].resolve({ data: { ID: 'new', name: 'Synthetic current object' } });
        await second;
        requests[0].resolve({ data: { ID: 'old', methodID: 'outdated-method' } });
        await first;
        assert.equal(state.item.ID, 'new');
        assert.equal(state.status, 'ready');
        assert.equal(requests.length, 2);
    });
}

test('late failure does not overwrite newer success; failed detail can retry', async () => {
    const { state, requests, loader } = harness();
    const first = loader.load('old');
    const second = loader.load('new');
    requests[1].resolve({ data: { ID: 'new' } });
    await second;
    requests[0].reject(new Error('late failure'));
    await first;
    assert.equal(state.status, 'ready');
    const fail = loader.load('retry');
    requests[2].reject(new Error('offline'));
    await fail;
    assert.equal(state.status, 'error');
    const retry = loader.load('retry');
    requests[3].resolve({ data: { ID: 'retry' } });
    await retry;
    assert.equal(state.status, 'ready');
});

test('empty, 404 and malformed payloads have distinct truthful states', async () => {
    for (const value of [null, '', {}]) {
        const { state, requests, loader } = harness();
        const loading = loader.load('empty');
        requests[0].resolve({ data: value });
        await loading;
        assert.equal(state.status, 'empty');
    }
    for (const value of [[], 'unexpected response', 42]) {
        const { state, requests, loader } = harness();
        const loading = loader.load('invalid');
        requests[0].resolve({ data: value });
        await loading;
        assert.equal(state.status, 'error');
    }
    const { state, requests, loader } = harness();
    const loading = loader.load('404');
    requests[0].reject({ response: { status: 404 } });
    await loading;
    assert.equal(state.status, 'empty');
});

test('experiment immediately publishes records including zero while method loads independently', async () => {
    const { state, requests, loader } = harness('experiment');
    const loading = loader.load('e');
    const records = [{ sampleID: 0, value: 0, contextID: 0, partIDs: [0] }];
    requests[0].resolve({ data: { ID: 'e', records, methodID: 0 } });
    await loading;
    assert.equal(state.status, 'ready');
    assert.deepEqual(state.item.records, records);
    assert.equal(state.methodStatus, 'loading');
    assert.equal(requests[1].url, '/api/method/detail/0');
    requests[1].resolve({ data: { ID: 0, name: 'Synthetic method' } });
    await tick();
    assert.equal(state.methodStatus, 'ready');
});

test('method retry only fetches the associated method and keeps experiment records', async () => {
    const { state, requests, loader } = harness('experiment');
    const loading = loader.load('e');
    requests[0].resolve({ data: { ID: 'e', records: [{ value: 0 }], methodID: 'm' } });
    await loading;
    requests[1].reject({ response: { status: 503 } });
    await tick();
    assert.equal(state.methodStatus, 'error');
    const retry = loader.loadMethod();
    assert.equal(state.methodStatus, 'loading');
    assert.equal(requests[2].url, '/api/method/detail/m');
    requests[2].resolve({ data: { ID: 'm', name: 'Recovered method' } });
    await retry;
    assert.equal(state.method.name, 'Recovered method');
    assert.equal(state.item.records[0].value, 0);
    assert.equal(requests.filter(request => request.url.includes('/experiment/')).length, 1);
});

test('new experiment cancels pending method and ignores its late response', async () => {
    const { state, requests, loader } = harness('experiment');
    const first = loader.load('old');
    requests[0].resolve({ data: { ID: 'old', methodID: 'old-method' } });
    await first;
    const next = loader.load('new');
    assert.equal(requests[1].signal.aborted, true);
    requests[2].resolve({ data: { ID: 'new', methodID: 'new-method' } });
    await next;
    requests[3].resolve({ data: { ID: 'new-method' } });
    await tick();
    requests[1].resolve({ data: { ID: 'old-method' } });
    await tick();
    assert.equal(state.method.ID, 'new-method');
});

test('missing association makes no method request; missing method differs from method error', async () => {
    const { state, requests, loader } = harness('experiment');
    const first = loader.load('none');
    requests[0].resolve({ data: { ID: 'none' } });
    await first;
    assert.equal(state.methodStatus, 'missing');
    assert.equal(requests.length, 1);
    const second = loader.load('missing');
    requests[1].resolve({ data: { ID: 'missing', methodID: 'not-found' } });
    await second;
    requests[2].reject({ response: { status: 404 } });
    await tick();
    assert.equal(state.methodStatus, 'missing');
    const retry = loader.loadMethod();
    requests[3].resolve({ data: {} });
    await retry;
    assert.equal(state.methodStatus, 'missing');
});

test('unmount aborts detail and ignores ignored-abort transports', async () => {
    const { state, requests, loader } = harness();
    const loading = loader.load('pending');
    loader.dispose();
    assert.equal(requests[0].signal.aborted, true);
    requests[0].resolve({ data: { ID: 'pending' } });
    await loading;
    assert.deepEqual(state.item, {});
    await loader.load('after-unmount');
    assert.equal(requests.length, 1);
});

test('unmount aborts method, and late rejection cannot change cleared state', async () => {
    const { state, requests, loader } = harness('experiment');
    const loading = loader.load('e');
    requests[0].resolve({ data: { ID: 'e', methodID: 'm' } });
    await loading;
    loader.dispose();
    assert.equal(requests[1].signal.aborted, true);
    requests[1].reject(new Error('late method rejection'));
    await tick();
    assert.equal(state.methodStatus, 'idle');
    assert.equal(state.method, null);
});
