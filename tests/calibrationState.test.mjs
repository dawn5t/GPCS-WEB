import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const script = readFileSync(new URL('../src/utils/calibrationPage.js', import.meta.url), 'utf8')
    .replace("import axios from 'axios';", '').replace('export const calibrationPage =', 'return');
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };
function harness(get = async () => ({ data: { names: [] } }), post = async () => ({ data: { message: '' } })) {
    const page = new Function('axios', script)({ get, post });
    const vm = { ...page.data(), $i18n: { locale: 'en' }, $t: x => x, $nextTick: async () => {}, $el: { querySelector: () => null } };
    for (const [key, value] of Object.entries(page.methods)) vm[key] = value.bind(vm);
    for (const [key, value] of Object.entries(page.computed)) Object.defineProperty(vm, key, { get: () => value.call(vm) });
    return { vm, page };
}
function valid(vm) {
    Object.assign(vm, { name: 'Example', author: 'Author', currentPartID: 0, experiments: [{ ID: 1 }], experimentMeasures: { 1: ['A'] }, measureSelected: { A: true }, partProperties: ['First', 'Second'], propertySelected: { First: true } });
}
test('empty calibration reports actionable fields without sending POST', async () => {
    let posts = 0; const { vm } = harness(undefined, async () => posts++);
    await vm.submit(); assert.equal(posts, 0); assert.ok(vm.errors.some(e => e.id === 'author'));
});
test('latest selected property and valid zero ID are submitted once during pending save', async () => {
    const pending = deferred(), calls = [];
    const { vm } = harness(undefined, (_, data) => { calls.push(data); return pending.promise; }); valid(vm);
    vm.onPropertySelectionChanged({ target: { checked: true } }, 'Second');
    const saving = vm.submit(); await vm.submit();
    assert.equal(calls.length, 1); assert.equal(calls[0].propertyName, 'Second'); assert.equal(calls[0].partID, 0);
    pending.resolve({ data: { message: '' } }); await saving; assert.equal(vm.statusKind, 'success');
});
test('late properties cannot overwrite a newly selected part or its loading state', async () => {
    const a = deferred(), b = deferred(), calls = [a, b]; const { vm } = harness(() => calls.shift().promise);
    const old = vm.fetchPartProperties(1), current = vm.fetchPartProperties(2);
    a.resolve({ data: { names: ['Old'] } }); await old;
    assert.equal(vm.propertiesLoading, true); assert.deepEqual(vm.partProperties, []);
    b.resolve({ data: { names: ['Current'] } }); await current; assert.deepEqual(vm.partProperties, ['Current']);
});
test('removed and readded experiment ignores its old measure response', async () => {
    const a = deferred(), b = deferred(), calls = [a, b]; const { vm } = harness(() => calls.shift().promise);
    vm.experiments = [{ ID: 1 }]; const old = vm.fetchExperimentMeasures(1); vm.removeExperiment(1);
    vm.experiments = [{ ID: 1 }]; const current = vm.fetchExperimentMeasures(1);
    a.resolve({ data: { names: ['Old'] } }); await old; assert.deepEqual(vm.sourceMeasures, []);
    b.resolve({ data: { names: ['New'] } }); await current; assert.deepEqual(vm.sourceMeasures, ['New']);
});
test('option failure blocks submission and retry restores availability', async () => {
    let fail = true, posts = 0;
    const { vm } = harness(async () => { if (fail) throw Error('offline'); return { data: { names: ['First'] } }; }, async () => { posts++; return { data: { message: '' } }; }); valid(vm);
    await vm.fetchPartProperties(0); await vm.submit(); assert.equal(posts, 0); assert.equal(vm.propertiesError, true);
    fail = false; await vm.fetchPartProperties(0); vm.propertySelected = { First: true }; await vm.submit(); assert.equal(posts, 1);
});
test('failed save preserves user selections and permits explicit retry', async () => {
    const { vm } = harness(undefined, async () => { throw Error('offline'); }); valid(vm);
    await vm.submit(); assert.equal(vm.statusKind, 'error'); assert.equal(vm.isSubmitting, false);
    assert.equal(vm.author, 'Author'); assert.equal(vm.measureSelected.A, true); assert.deepEqual(vm.experimentIDs, [1]);
});
test('completed save from previous route cannot display success on the next target', async () => {
    const pending = deferred(); const { vm, page } = harness(undefined, () => pending.promise); valid(vm);
    const saving = vm.submit(); page.watch.partID.call(vm, '4');
    pending.resolve({ data: { message: '' } }); await saving;
    assert.equal(vm.currentPartID, '4'); assert.equal(vm.status, ''); assert.equal(vm.isSubmitting, false);
});
