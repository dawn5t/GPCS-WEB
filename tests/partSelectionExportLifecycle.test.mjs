import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {parse} from 'vue/compiler-sfc';
import {selectionExportLifecycle} from '../src/utils/selectionExportLifecycle.js';

// Exercise the component's actual Options API methods with controlled async work.
// Only imports (including CSS) are replaced; production method bodies stay intact.
const {descriptor} = parse(readFileSync(
    new URL('../src/components/PartSelectionExport.vue', import.meta.url), 'utf8',
));
const script = descriptor.script.content
    .replace(/^import[\s\S]*?;\s*$/gm, '')
    .replace('export default', 'return');

function deferred() {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return {promise, resolve, reject};
}

function harness({load, validate, resolveRoots, archive} = {}) {
    const calls = {roots: [], targeted: [], checks: [], archives: [], created: [], revoked: []};
    const result = {snapshot: {}, dataVersion: {indexVersion: 'ready'}, manifest: {status: 'COMPLETE'}};
    const dependencies = {
        selectionExportLifecycle,
        axios: {},
        buildManifest: () => ({}),
        buildPartExportSelection: options => ({snapshot: options, scope: {}, counts: {parts: 1}}),
        markRaw: value => value,
        catalogDataContext: {value: null},
        resolvePartSelectionRoots: options => {
            calls.roots.push(options);
            return resolveRoots ? resolveRoots(options) : Promise.resolve({parts: [{ID: 1}], failures: []});
        },
        createExportArchive: (snapshot, options) => {
            calls.archives.push(options);
            return archive(snapshot, options);
        },
        prepareTargetedPartExport: options => {
            calls.targeted.push(options);
            return load ? load(options) : Promise.resolve(result);
        },
        validateTargetedPartExport: options => {
            calls.checks.push(options);
            return validate ? validate(options) : Promise.resolve();
        },
        URL: {
            createObjectURL: data => { calls.created.push(data); return `blob:${calls.created.length}`; },
            revokeObjectURL: url => { calls.revoked.push(url); },
        },
    };
    const component = new Function(...Object.keys(dependencies), script)(...Object.values(dependencies));
    const vm = {...component.data(), rootPartIDs: [1], rootParts: [], $t: key => key};
    for (const [name, method] of Object.entries(component.methods))
        vm[name] = method.bind(vm);
    for (const [name, getter] of Object.entries(component.computed))
        Object.defineProperty(vm, name, {get: () => getter.call(vm)});
    return {vm, component, calls};
}

test('closing during a targeted preview cancels the request and discards the result', async () => {
    const {vm, calls} = harness();
    const prepare = vm.preparePreview();
    assert.equal(vm.state, 'preparing');
    vm.cancelPreparation();
    assert.equal(vm.state, 'idle');
    await prepare;
    assert.equal(calls.targeted[0].signal.aborted, true);
    assert.equal(calls.roots.length, 0);
    assert.equal(vm.hasPreview, false);
});

test('batch progress is discarded when the selected roots change', async () => {
    const load = deferred();
    const {component, vm, calls} = harness({load: () => load.promise});
    const preparing = vm.preparePreview();
    calls.targeted[0].onProgress({completed: 1, total: 6});
    assert.deepEqual(vm.batchProgress, {completed: 1, total: 6});
    assert.equal(vm.hasPreview, false);
    vm.rootPartIDs = [7];
    component.watch.rootSignature.call(vm);
    calls.targeted[0].onProgress({completed: 5, total: 6});
    load.resolve({snapshot: {}, dataVersion: {indexVersion: 'stale'}});
    await preparing;
    assert.equal(vm.batchProgress, null);
    assert.equal(vm.cachedSelection, null);
    assert.equal(vm.hasPreview, false);
});

test('a batch denial or overall timeout clears the cached bundle and shows the cause', async () => {
    const cases = [
        [{response: {status: 403, data: {detail: {code: 'selection_read_denied'}}}}, 'Access changed'],
        [{code: 'selection_batch_total_exceeded'}, 'Batch total too large'],
    ];
    for (const [error, message] of cases) {
        const load = deferred();
        const {vm, calls} = harness({load: () => load.promise});
        vm.cachedSelection = {context: null, mode: 'direct', signature: 'previous'};
        vm.downloadUrl = 'blob:previous';
        const preparing = vm.preparePreview();
        calls.targeted[0].onProgress({completed: 1, total: 6});
        load.reject(error);
        await preparing;
        assert.equal(vm.state, 'failed');
        assert.equal(vm.errorMessage, 'partSelectionExport.' + message);
        assert.equal(vm.batchProgress, null);
        assert.equal(vm.cachedSelection, null);
        assert.equal(vm.hasPreview, false);
        assert(calls.revoked.includes('blob:previous'));
    }
});

test('cancelled roots cannot replace a newer preview or clear its controller', async () => {
    const first = deferred(), second = deferred();
    let request = 0;
    const {vm, calls} = harness({resolveRoots: () => (++request === 1 ? first : second).promise});
    vm.includeRelatedData = false;
    const oldPrepare = vm.preparePreview();
    vm.cancelPreparation();
    assert.equal(calls.roots[0].signal.aborted, true);
    const newPrepare = vm.preparePreview();
    const currentController = vm.rootController;
    first.resolve({parts: [{ID: 99}], failures: []});
    await oldPrepare;
    assert.equal(vm.state, 'resolving');
    assert.equal(vm.rootController, currentController);
    assert.equal(vm.activeSelection, null);
    second.resolve({parts: [{ID: 1}], failures: []});
    await newPrepare;
    assert.equal(vm.state, 'preview');
    assert.equal(vm.activeSelection.snapshot.rootParts[0].ID, 1);
});

test('late preparation failures cannot overwrite a replacement operation', async () => {
    const first = deferred(), second = deferred();
    let request = 0;
    const {vm} = harness({load: () => (++request === 1 ? first : second).promise});
    const oldPrepare = vm.preparePreview();
    const newPrepare = vm.preparePreview();
    first.reject(new Error('stale failure'));
    await oldPrepare;
    assert.equal(vm.state, 'preparing');
    assert.equal(vm.errorMessage, '');
    vm.cancelPreparation();
    second.resolve({snapshot: {}, index: {}});
    await newPrepare;
});

test('closing cancels the archive result even when compression cannot stop', async () => {
    const pending = deferred();
    const {vm, calls} = harness({archive: () => pending.promise});
    vm.includeRelatedData = false;
    await vm.preparePreview();
    const selection = vm.activeSelection;
    const packaging = vm.createArchive();
    vm.cancelPreparation();
    assert.equal(vm.state, 'idle');
    calls.archives[0].onProgress(50.5);
    assert.equal(vm.packagingPercent, 0);
    pending.resolve({data: 'zip', fileName: 'parts.zip'});
    await packaging;
    vm.cancelPreparation();
    assert.equal(vm.activeSelection, null);
    assert.equal(vm.state, 'idle');
    assert.equal(vm.downloadUrl, '');
    assert.deepEqual(calls.created, []);
    assert.deepEqual(calls.revoked, []);
});

for (const invalidate of ['root change', 'unmount']) {
    test(`${invalidate} invalidates packaging before any blob URL is created`, async () => {
        const pending = deferred();
        const {vm, component, calls} = harness({archive: () => pending.promise});
        vm.includeRelatedData = false;
        await vm.preparePreview();
        const packaging = vm.createArchive();
        if (invalidate === 'root change') {
            vm.rootPartIDs = [2];
            component.watch.rootSignature.call(vm);
        } else {
            component.beforeUnmount.call(vm);
        }
        calls.archives[0].onProgress(80);
        pending.resolve({data: 'obsolete zip', fileName: 'old.zip'});
        await packaging;
        assert.equal(vm.state, 'idle');
        assert.equal(vm.packagingPercent, 0);
        assert.equal(vm.downloadUrl, '');
        assert.deepEqual(calls.created, []);
    });
}

test('a replacement archive ignores the old progress and rejection', async () => {
    const first = deferred(), second = deferred();
    let request = 0;
    const {vm, calls, component} = harness({archive: () => (++request === 1 ? first : second).promise});
    vm.includeRelatedData = false;
    await vm.preparePreview();
    const oldArchive = vm.createArchive();
    const newArchive = vm.createArchive();
    calls.archives[1].onProgress(30);
    calls.archives[0].onProgress(90);
    first.reject(new Error('stale archive failure'));
    await oldArchive;
    assert.equal(vm.state, 'packaging');
    assert.equal(vm.packagingPercent, 30);
    assert.equal(vm.errorMessage, '');
    second.resolve({data: 'new zip', fileName: 'new.zip'});
    await newArchive;
    assert.equal(vm.downloadFileName, 'new.zip');
    component.beforeUnmount.call(vm);
    assert.deepEqual(calls.revoked, ['blob:1']);
});

test('same-component warm preview validates the existing result and download rejects a changed version', async () => {
    let versionChanged = false;
    const {vm, calls} = harness({
        validate: () => versionChanged
            ? Promise.reject(Object.assign(new Error('stale'), {code: 'selection_source_changed'}))
            : Promise.resolve(),
        archive: async () => ({data: 'zip', fileName: 'prepared.zip'}),
    });
    await vm.preparePreview();
    const preview = vm.activeSelection;
    vm.resetPreview();
    await vm.preparePreview();
    assert.equal(vm.activeSelection, preview);
    assert.equal(calls.targeted.length, 1);
    await vm.generateArchive();
    assert.equal(vm.downloadFileName, 'prepared.zip');
    versionChanged = true;
    await vm.downloadArchive();
    assert.equal(calls.checks.length, 3);
    assert.equal(vm.activeSelection, null);
    assert.equal(vm.state, 'failed');
    assert.equal(vm.downloadUrl, '');
    assert.deepEqual(calls.revoked, ['blob:1']);
});
