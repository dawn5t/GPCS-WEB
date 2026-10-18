import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {parse} from 'vue/compiler-sfc';

const {descriptor} = parse(readFileSync(new URL('../src/pages/DataExport.vue', import.meta.url), 'utf8'));
const script = descriptor.script.content
    .replace(/^import[\s\S]*?;\s*$/gm, '')
    .replace('export default', 'return');
const snapshot = {experiments: [], records: [], contexts: [], methods: [], parts: []};
const archive = (status = 'COMPLETE') => ({data: 'zip', fileName: 'gpcs-export.zip', manifest: {
    status, counts: {exportedExperiments: 0, records: 0, exportedContexts: 0, exportedMethods: 0, exportedParts: 0},
    failures: status === 'COMPLETE' ? {} : {parts: [{ID: 0, error: 'unavailable'}]},
}});
function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return {promise, resolve, reject};
}
function harness({collect, pack} = {}) {
    const calls = {collections: [], archives: [], created: [], revoked: []};
    const dependencies = {
        axios: {}, PageHeader: {},
        collectGpcsExport: options => {
            calls.collections.push(options);
            return collect ? collect(options) : Promise.resolve(snapshot);
        },
        createExportArchive: (data, options) => {
            calls.archives.push(options);
            return pack ? pack(data, options) : Promise.resolve(archive());
        },
        URL: {
            createObjectURL: data => { calls.created.push(data); return `blob:${calls.created.length}`; },
            revokeObjectURL: url => calls.revoked.push(url),
        },
        console: {error() {}},
    };
    const component = new Function(...Object.keys(dependencies), script)(...Object.values(dependencies));
    const vm = {...component.data(), $t: key => key, $te: () => true, $i18n: {locale: 'en'}};
    for (const [name, method] of Object.entries(component.methods)) vm[name] = method.bind(vm);
    for (const [name, getter] of Object.entries(component.computed))
        Object.defineProperty(vm, name, {get: () => getter.call(vm)});
    return {vm, calls, component};
}

test('opening the page does not collect; explicit start keeps zero counts and archive filename', async () => {
    const {vm, calls, component} = harness();
    component.mounted?.call(vm);
    assert.equal(calls.collections.length, 0);
    await vm.startExport();
    assert.equal(vm.state, 'ready');
    assert.deepEqual(Object.values(vm.counts), [0, 0, 0, 0, 0]);
    assert.equal(vm.downloadFileName, 'gpcs-export.zip');
    component.beforeUnmount.call(vm);
    assert.deepEqual(calls.revoked, ['blob:1']);
});

test('collection cancellation is immediate and ignores late progress, results and cleanup from the old run', async () => {
    const first = deferred(), second = deferred();
    let run = 0;
    const {vm, calls} = harness({collect: () => (++run === 1 ? first : second).promise});
    const oldRun = vm.startExport();
    vm.cancelExport();
    assert.equal(vm.state, 'cancelled');
    assert.equal(calls.collections[0].signal.aborted, true);
    const newRun = vm.startExport();
    const controller = vm.controller;
    calls.collections[0].onProgress({stage: 'part', completed: 99, total: 100, counts: {parts: 99}});
    first.resolve(snapshot);
    await oldRun;
    assert.equal(vm.state, 'collecting');
    assert.equal(vm.controller, controller);
    assert.equal(vm.counts.parts, 0);
    assert.equal(vm.progress.completed, 0);
    assert.equal(calls.archives.length, 0);
    second.resolve(snapshot);
    await newRun;
    assert.equal(vm.state, 'ready');
});

for (const action of ['cancel', 'unmount']) {
    test(`${action} during packaging ignores late callbacks and never creates an obsolete URL`, async () => {
        const pending = deferred();
        const {vm, calls, component} = harness({pack: () => pending.promise});
        const run = vm.startExport();
        await Promise.resolve();
        assert.equal(vm.state, 'packaging');
        if (action === 'cancel') vm.cancelExport();
        else component.beforeUnmount.call(vm);
        const progress = vm.progress;
        calls.archives[0].onProgress(90);
        pending.resolve(archive());
        await run;
        assert.equal(vm.progress, progress);
        assert.equal(vm.downloadUrl, '');
        assert.deepEqual(calls.created, []);
    });
}

test('cancelled packaging cannot replace a new archive or clear its controller even on late rejection', async () => {
    const first = deferred(), second = deferred();
    let run = 0;
    const {vm, calls} = harness({pack: () => (++run === 1 ? first : second).promise});
    const oldRun = vm.startExport();
    await Promise.resolve();
    vm.cancelExport();
    const newRun = vm.startExport();
    await Promise.resolve();
    const controller = vm.controller;
    calls.archives[1].onProgress(20);
    calls.archives[0].onProgress(99);
    first.reject(new Error('late failure'));
    await oldRun;
    assert.equal(vm.state, 'packaging');
    assert.equal(vm.progress.completed, 20);
    assert.equal(vm.errorMessage, '');
    assert.equal(vm.controller, controller);
    second.resolve(archive('INCOMPLETE'));
    await newRun;
    assert.equal(vm.state, 'ready-incomplete');
    assert.equal(vm.downloadUrl, 'blob:1');
    assert.match(vm.downloadLabel, /incomplete/i);
    assert.equal(vm.failureGroups[0].failures[0].ID, 0);
});

test('retry revokes previous download and current failures remain distinct from cancellation', async () => {
    let run = 0;
    const {vm, calls} = harness({collect: () => ++run === 1 ? Promise.resolve(snapshot) : Promise.reject(new Error('offline'))});
    await vm.startExport();
    await vm.startExport();
    assert.deepEqual(calls.revoked, ['blob:1']);
    assert.equal(vm.downloadUrl, '');
    assert.equal(vm.state, 'failed');
    assert.equal(vm.errorMessage, 'offline');
});

test('an old successful archive cannot replace a newer ready download or leak a URL', async () => {
    const pending = deferred();
    let run = 0;
    const {vm, calls} = harness({pack: () => ++run === 1 ? pending.promise : Promise.resolve(archive())});
    const oldRun = vm.startExport();
    await Promise.resolve();
    vm.cancelExport();
    await vm.startExport();
    const progress = vm.progress;
    pending.resolve({...archive(), fileName: 'obsolete.zip'});
    await oldRun;
    calls.collections[1].onProgress({stage: 'part', completed: 9, total: 10, counts: {parts: 9}});
    calls.archives[0].onProgress(99);
    calls.archives[1].onProgress(99);
    assert.equal(vm.state, 'ready');
    assert.equal(vm.downloadFileName, 'gpcs-export.zip');
    assert.equal(vm.progress, progress);
    assert.equal(vm.counts.parts, 0);
    assert.deepEqual(calls.created, ['zip']);
});

test('leaving during collection ignores late rejection and aborts only the page-owned signal', async () => {
    const pending = deferred();
    const {vm, calls, component} = harness({collect: () => pending.promise});
    const run = vm.startExport();
    component.beforeUnmount.call(vm);
    const state = vm.state;
    pending.reject(new Error('late network failure'));
    await run;
    assert.equal(calls.collections[0].signal.aborted, true);
    assert.equal(vm.state, state);
    assert.equal(vm.errorMessage, '');
    assert.equal(calls.archives.length, 0);
});
