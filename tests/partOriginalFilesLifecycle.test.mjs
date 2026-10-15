import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'vue/compiler-sfc';
import { computed, ref } from 'vue';

const { descriptor } = parse(readFileSync(new URL('../src/components/PartOriginalFiles.vue', import.meta.url), 'utf8'));
const script = descriptor.scriptSetup.content.replace(/^import[^\n]*\n/gm, '')
    + '\nreturn {load, download, records, failed, loading, downloading, downloadFailed};';
function deferred() {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}
function harness(get) {
    const props = { partID: 1, sourceFiles: [{ uploadID: 'original-1' }] };
    const calls = { requests: [], created: [], revoked: [], clicks: 0 };
    let dispose;
    const dependencies = {
        defineProps: () => props, computed, ref, useI18n: () => ({ locale: ref('zh') }),
        watch: () => {}, onBeforeUnmount: callback => { dispose = callback; },
        axios: { get: (...args) => { calls.requests.push(args); return get(...args); }, isCancel: error => error.name === 'CanceledError' },
        URL: { createObjectURL: data => { calls.created.push(data); return 'blob:test'; }, revokeObjectURL: url => calls.revoked.push(url) },
        document: { body: { appendChild() {} }, createElement: () => ({ click: () => calls.clicks++, remove() {} }) },
        setTimeout: callback => callback(),
    };
    const vm = new Function(...Object.keys(dependencies), script)(...Object.values(dependencies));
    return { vm, calls, props, dispose: () => dispose() };
}

test('legacy parts without archived upload IDs make no original request', async () => {
    const { vm, calls, props } = harness(() => { throw Error('unexpected request'); });
    props.sourceFiles = [{ sha256: 'legacy-file-hash' }];
    await vm.load();
    assert.equal(calls.requests.length, 0);
    assert.equal(vm.loading.value, false);
});

test('late original lists and failures cannot replace a newly selected part', async () => {
    const first = deferred(), second = deferred();
    let count = 0;
    const { vm, calls, props } = harness(() => (++count === 1 ? first : second).promise);
    const old = vm.load();
    props.partID = 2;
    const current = vm.load();
    assert.equal(calls.requests[0][1].signal.aborted, true);
    first.reject(Error('late failure'));
    await old;
    assert.equal(vm.failed.value, false);
    second.resolve({ data: { items: [{ uploadID: 'original-2' }] } });
    await current;
    assert.equal(vm.records.value[0].uploadID, 'original-2');
});

test('download retains axios context and releases blob URLs after clicking', async () => {
    const payload = new Blob(['synthetic original bytes']);
    const { vm, calls } = harness(url => Promise.resolve({ data: url.endsWith('/download') ? payload : { items: [] } }));
    await vm.load();
    await vm.download({ uploadID: 'original-1', filename: 'fixture.gb' });
    assert.equal(calls.requests[1][0], '/api/part/1/originals/original-1/download');
    assert.equal(calls.requests[1][1].responseType, 'blob');
    assert.equal(calls.clicks, 1);
    assert.deepEqual(calls.created, [payload]);
    assert.deepEqual(calls.revoked, ['blob:test']);
});

test('leaving the page during a download prevents a stale browser download', async () => {
    const pending = deferred();
    const { vm, calls, dispose } = harness(url => url.endsWith('/download') ? pending.promise : Promise.resolve({ data: { items: [] } }));
    await vm.load();
    const download = vm.download({ uploadID: 'original-1', filename: 'fixture.gb' });
    dispose();
    assert.equal(calls.requests[1][1].signal.aborted, true);
    pending.resolve({ data: new Blob(['late']) });
    await download;
    assert.equal(calls.created.length, 0);
});

test('failed original requests and downloads allow a retry', async () => {
    let failing = true;
    const { vm } = harness(url => failing ? Promise.reject(Error('offline'))
        : Promise.resolve({ data: url.endsWith('/download') ? new Blob(['bytes']) : { items: [] } }));
    await vm.load();
    assert.equal(vm.failed.value, true);
    failing = false;
    await vm.load();
    assert.equal(vm.failed.value, false);
    failing = true;
    await vm.download({ uploadID: 'original-1', filename: 'fixture.gb' });
    assert.equal(vm.downloadFailed.value, true);
    assert.equal(vm.downloading.value, null);
    failing = false;
    await vm.download({ uploadID: 'original-1', filename: 'fixture.gb' });
    assert.equal(vm.downloadFailed.value, false);
});
