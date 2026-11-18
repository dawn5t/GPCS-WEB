import assert from 'node:assert/strict';
import {afterEach, beforeEach, test} from 'node:test';
import axios from 'axios';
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

test('already aborted collection and legacy search issue no request', async () => {
    const signal = AbortSignal.abort();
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
