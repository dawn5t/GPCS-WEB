import assert from 'node:assert/strict';
import {afterEach, beforeEach, test} from 'node:test';
import axios from 'axios';
import {fetchPartCatalogPage} from '../src/utils/partCatalogPage.js';
import {clearPartSearchCache, collectPartPages, searchPartItems} from '../src/utils/partSearch.js';

const originalAdapter = axios.defaults.adapter;
let calls;
let respond;
beforeEach(() => {
    calls = [];
    clearPartSearchCache();
    respond = () => ({items: [], pagination: {itemCount: 0}});
    axios.defaults.adapter = async config => {
        calls.push(config);
        return {data: await respond(config), status: 200, statusText: 'OK', headers: {}, config};
    };
});
afterEach(() => {
    axios.defaults.adapter = originalAdapter;
    clearPartSearchCache();
});

for (const filter of ['', 'ID=42', 'name#123']) {
    test(`catalog requests work without AbortSignal.throwIfAborted: ${filter}`, async () => {
        const controller = new AbortController();
        Object.defineProperty(controller.signal, 'throwIfAborted', {value: undefined});
        respond = () => filter === 'ID=42'
            ? {ID: 42, name: '123'}
            : {items: [{ID: 42, name: '123'}], pagination: {itemCount: 1}};
        const result = await fetchPartCatalogPage({filter, signal: controller.signal});
        assert.equal(result.items[0].ID, 42);
        assert.ok(calls.length > 0);
    });
}

test('legacy signal still prevents requests when already aborted', async () => {
    const controller = new AbortController();
    Object.defineProperty(controller.signal, 'throwIfAborted', {value: undefined});
    controller.abort();
    await assert.rejects(fetchPartCatalogPage({signal: controller.signal}), {name: 'AbortError'});
    assert.equal(calls.length, 0);
});

test('ordinary name filtering fetches just the requested service page and ignores global count', async () => {
    const items = Array.from({length: 20}, (_, ID) => ({ID, name: 'BCD8'}));
    respond = () => ({items, pagination: {itemCount: 5000}});
    const result = await fetchPartCatalogPage({filter: 'name#BCD8', page: 3});
    assert.deepEqual(result, {items, total: null, hasNext: true, limited: false, mode: 'page'});
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].params, {filter: 'name#BCD8', propertyFilter: '', pageIndex: 3, pageSize: 20});
});

test('short filtered page ends pagination without exposing global count', async () => {
    respond = () => ({items: [{ID: 2}], pagination: {itemCount: 900}});
    const result = await fetchPartCatalogPage({filter: 'functionality#promoter'});
    assert.equal(result.total, null);
    assert.equal(result.hasNext, false);
});

test('unfiltered page can use the database count', async () => {
    respond = () => ({items: [{ID: 21}], pagination: {itemCount: 21}});
    const result = await fetchPartCatalogPage({page: 2});
    assert.equal(result.total, 21);
    assert.equal(result.hasNext, false);
});

for (const pagination of [undefined, null, {}, {itemCount: null}, {itemCount: '21'},
    {itemCount: -1}, {itemCount: 1.5}]) {
    test(`missing or malformed pagination count stays unknown: ${JSON.stringify(pagination)}`, async () => {
        const items = Array.from({length: 20}, (_, ID) => ({ID}));
        respond = () => ({items, pagination});
        const result = await fetchPartCatalogPage();
        assert.equal(result.total, null);
        assert.equal(result.hasNext, true);
    });
}

test('obsolete top-level itemCount is not mistaken for the pagination count', async () => {
    respond = () => ({items: [{ID: 1}], itemCount: 500});
    const result = await fetchPartCatalogPage();
    assert.equal(result.total, null);
    assert.equal(result.hasNext, false);
});

test('zero nested count is a known empty database total', async () => {
    const result = await fetchPartCatalogPage();
    assert.equal(result.total, 0);
    assert.equal(result.hasNext, false);
});

test('property filtering invalidates the database count and is passed to the service', async () => {
    respond = () => ({items: [{ID: 1}], pagination: {itemCount: 21}});
    const result = await fetchPartCatalogPage({propertyFilter: 'strength>2'});
    assert.equal(result.total, null);
    assert.equal(calls[0].params.propertyFilter, 'strength>2');
});

test('exact numeric ID uses detail and treats 404 as an empty result', async () => {
    respond = () => { throw Object.assign(new Error('Not found'), {response: {status: 404}}); };
    assert.deepEqual(await fetchPartCatalogPage({filter: 'ID=42'}), {
        items: [], total: 0, hasNext: false, limited: false, mode: 'page'
    });
    assert.equal(calls[0].url, '/api/part/detail/42');
});

test('exact ID detail errors propagate and never become empty results', async () => {
    respond = () => { throw Object.assign(new Error('Unavailable'), {response: {status: 503}}); };
    await assert.rejects(fetchPartCatalogPage({filter: 'ID=42'}), /Unavailable/);
});

test('exact ID returns its known total and respects pages after the first', async () => {
    respond = () => ({ID: 42, name: 'BCD8'});
    const first = await fetchPartCatalogPage({filter: 'ID=42'});
    assert.equal(first.total, 1);
    assert.equal(first.items[0].ID, 42);
    assert.deepEqual((await fetchPartCatalogPage({filter: 'ID=42', page: 2})).items, []);
});

test('exact ID with property constraint uses the filtered view endpoint', async () => {
    await fetchPartCatalogPage({filter: 'ID=42', propertyFilter: 'strength>2'});
    assert.equal(calls[0].url, '/api/part/view');
    assert.equal(calls[0].params.filter, 'ID=42');
});

for (const [filter, expected] of [
    ['ID#12', [12, 123]],
    ['ID@12', [12, 123]],
    ['name#001', [12]],
    ['name=001', [12]],
    ['name#A=B', [123]],
    ['name#A@B', [8]],
    ['name#A>B', [9]],
    ['name#A#B', [10]]
]) {
    test(`compatibility preserves legacy comparison for ${filter}`, async () => {
        respond = () => ({items: [
            {ID: 12, name: '001'}, {ID: 123, name: 'a=b'},
            {ID: 8, name: 'a@b'}, {ID: 9, name: 'a>b'}, {ID: 10, name: 'a#b'}
        ], pagination: {itemCount: 500}});
        const result = await fetchPartCatalogPage({filter});
        assert.deepEqual(result.items.map(item => item.ID), expected);
        assert.equal(result.total, expected.length);
        assert.equal(result.mode, 'compatibility');
        assert.equal(result.limited, false);
        assert.equal(calls[0].params.filter, '');
    });
}

test('compatibility keeps safe basic and property constraints at the endpoint', async () => {
    respond = () => ({items: [{ID: 12, name: '001'}]});
    await fetchPartCatalogPage({filter: 'name#001,functionality#promoter,note#verified', propertyFilter: 'strength>2'});
    assert.equal(calls[0].params.filter, 'functionality#promoter,note#verified');
    assert.equal(calls[0].params.propertyFilter, 'strength>2');
});

for (const name of ['1_000', '００１', '9'.repeat(400)]) {
    test(`Python numeric-looking name retains literal comparison (${name.slice(0, 12)})`, async () => {
        respond = () => ({items: [{ID: 1, name}, {ID: 2, name: '1'}]});
        const result = await fetchPartCatalogPage({filter: `name=${name}`});
        assert.equal(result.mode, 'compatibility');
        assert.deepEqual(result.items.map(item => item.ID), [1]);
    });
}

test('unknown fields are preserved for endpoint validation, also with compatibility clauses', async () => {
    respond = () => { throw new Error('invalid field'); };
    await assert.rejects(fetchPartCatalogPage({filter: 'unknown=abc'}), /invalid field/);
    await assert.rejects(fetchPartCatalogPage({filter: 'unknown=abc,name#001'}), /invalid field/);
    assert.equal(calls[0].params.filter, 'unknown=abc');
    assert.equal(calls[1].params.filter, 'unknown=abc');
});

test('unsafe note expression explicitly rejects because catalog previews omit note', async () => {
    await assert.rejects(fetchPartCatalogPage({filter: 'note#001'}),
        error => error.code == 'UNSUPPORTED_CATALOG_FILTER');
    assert.equal(calls.length, 0);
});

test('bounded compatibility has unknown total and only pages within collected matches', async () => {
    respond = ({params}) => ({items: Array.from({length: 20}, (_, index) => ({
        ID: (params.pageIndex - 1) * 20 + index, name: '001'
    }))});
    const result = await fetchPartCatalogPage({filter: 'name#001', page: 60});
    assert.equal(calls.length, 60);
    assert.equal(result.items.length, 20);
    assert.equal(result.items[0].ID, 1180);
    assert.equal(result.total, null);
    assert.equal(result.limited, true);
    assert.equal(result.hasNext, false);
});

test('compatibility progress has no total until completion', async () => {
    respond = () => ({items: [{ID: 1, name: '001'}]});
    const progress = [];
    const result = await fetchPartCatalogPage({filter: 'name#001', onProgress: value => progress.push(value)});
    assert.equal(progress[0].total, null);
    assert.equal(result.total, 1);
});

test('legacy collection rejects a failed tail page and evicts the failed cache entry', async () => {
    respond = ({params}) => {
        if (params.pageIndex == 2)
            throw new Error('tail failed');
        return {items: [{ID: 1}]};
    };
    await assert.rejects(collectPartPages({pageSize: 1}), /tail failed/);
    await assert.rejects(collectPartPages({pageSize: 1}), /tail failed/);
    assert.equal(calls.length, 4);
});

test('aborting progress prevents subsequent compatibility page requests', async () => {
    const controller = new AbortController();
    respond = () => ({items: Array.from({length: 20}, (_, ID) => ({ID, name: '001'}))});
    await assert.rejects(fetchPartCatalogPage({
        filter: 'name#001', signal: controller.signal,
        onProgress: () => controller.abort()
    }), error => error.name == 'AbortError');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].signal, controller.signal);
});

test('already aborted page, collection and legacy search issue no request', async () => {
    const signal = AbortSignal.abort();
    await assert.rejects(fetchPartCatalogPage({signal}), error => error.name == 'AbortError');
    await assert.rejects(collectPartPages({signal}), error => error.name == 'AbortError');
    await assert.rejects(searchPartItems('ID=1', {signal}), error => error.name == 'AbortError');
    assert.equal(calls.length, 0);
});

test('signal callers bypass shared cache while ordinary legacy callers retain it', async () => {
    respond = () => ({items: [{ID: 1}]});
    await collectPartPages();
    await collectPartPages();
    assert.equal(calls.length, 1);
    const signal = new AbortController().signal;
    await collectPartPages({signal});
    await collectPartPages({signal});
    assert.equal(calls.length, 3);
    await collectPartPages();
    assert.equal(calls.length, 3);
});
