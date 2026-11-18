import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import { copyFormValue, metadataErrors, formMetadata } from '../src/utils/objectForm.js';

function load(name, dependencies, folder = 'pages') {
    const { descriptor } = parse(readFileSync(new URL(`../src/${folder}/${name}.vue`, import.meta.url), 'utf8'));
    const script = descriptor.script.content.replace(/^import[\s\S]*?;\s*$/gm, '').replace('export default', 'return');
    return new Function(...Object.keys(dependencies), script)(...Object.values(dependencies));
}
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const flush = () => new Promise(resolve => setImmediate(resolve));
function harness(kind = 'upload', axios = {}) {
    const dependencies = { axios: { get: async () => ({ data: [] }), post: async () => ({ data: { message: '' } }), ...axios }, PageHeader: {}, FormFeedback: {}, FileUploader: {}, copyFormValue, metadataErrors, formMetadata, clearPartSearchCache() {} };
    const base = load('BaseUpload', dependencies);
    const component = load(kind === 'upload' ? 'BaseFileUpload' : 'BaseUpdate', { ...dependencies, BaseUpload: base });
    const vm = { ...base.data(), ...component.data(), entityType: 'part', ID: '1', $i18n: { locale: 'en' }, $refs: {}, $t: (key, values) => key + (values ? JSON.stringify(values) : ''), $nextTick: async callback => callback?.() };
    for (const [name, method] of Object.entries({ ...base.methods, ...component.methods })) vm[name] = method.bind(vm);
    for (const [name, getter] of Object.entries({ ...base.computed, ...component.computed })) Object.defineProperty(vm, name, { get: getter.bind(vm) });
    vm.metadataInput = { values: { 1: 'draft' } };
    vm.metadataSpecs = [{ ID: 1, type: 'str', mandatory: true, name: 'Name', default: '' }];
    vm.metadataReady = true;
    if (kind === 'upload') { vm.fileTypesReady = true; vm.templatesReady = true; vm.selectedFileType = 'INPUT'; }
    else { vm.itemReady = true; vm.item = { references: ['ref'], operations: [{ name: 'existing', description: 'existing description' }] }; }
    return { vm, base, component };
}

test('required validation keeps zero and false, rejects blanks and empty lists, and validates numeric/list types', () => {
    const specs = [{ ID: 'zero', type: 'int', mandatory: true }, { ID: 'flag', type: 'bool', mandatory: true }, { ID: 'name', type: 'str', mandatory: true }, { ID: 'items', type: 'list', mandatory: true }];
    assert.deepEqual(metadataErrors(specs, { zero: 0, flag: false, name: 'name', items: ['one'] }, kind => kind), {});
    assert.deepEqual(metadataErrors(specs, { zero: '1.2', flag: false, name: '  ', items: [] }, kind => kind), { zero: 'integer', name: 'required', items: 'required' });
    assert.deepEqual(metadataErrors([{ ID: 1, type: 'float' }, { ID: 2, type: 'list' }], { 1: 'Infinity', 2: [''] }, kind => kind), { 1: 'number', 2: 'list' });
    assert.deepEqual(metadataErrors([{ ID: 2, type: 'list' }], { 2: 'not a list' }, kind => kind), { 2: 'list' });
});

test('metadata requests keep latest locale schema and preserve edited values', async () => {
    const first = deferred(), second = deferred(); let calls = 0;
    const { vm } = harness('upload', { get: () => (++calls === 1 ? first : second).promise });
    const old = vm.loadMetadata('/old', true), current = vm.loadMetadata('/new', true);
    first.resolve({ data: [{ ID: 1, default: 'old', name: 'old' }] }); await old;
    assert.equal(vm.metadataLoading, true); assert.equal(vm.metadataReady, false);
    second.resolve({ data: [{ ID: 1, default: 'new', name: 'new' }] }); await current;
    assert.equal(vm.metadataSpecs[0].name, 'new'); assert.equal(vm.metadataInput.values[1], 'draft'); assert.equal(vm.formReady, true);
});

test('metadata failure gates submit and successful retry preserves fields', async () => {
    let posts = 0, fail = true;
    const { vm } = harness('upload', { get: async () => { if (fail) throw Error('offline'); return { data: [{ ID: 1, type: 'str', default: 'server' }] }; }, post: async () => { posts++; } });
    await vm.loadMetadata('/specs', true); assert.equal(vm.formReady, false);
    await vm.submit(); assert.equal(posts, 0); assert.equal(vm.metadataInput.values[1], 'draft');
    fail = false; await vm.loadMetadata('/specs', true); assert.equal(vm.formReady, true); assert.equal(vm.metadataInput.values[1], 'draft');
});

test('format and template races cannot replace the latest format schema', async () => {
    const old = deferred(), current = deferred();
    const { vm } = harness('upload', { get: url => url.includes('/templates/A') ? old.promise : url.includes('/templates/B') ? current.promise : Promise.resolve({ data: [{ ID: 1, name: 'B metadata', default: 'B' }] }) });
    const first = vm.fetchFileTemplates('A'), second = vm.fetchFileTemplates('B');
    current.resolve({ data: [{ fileName: 'B' }] }); await second;
    old.resolve({ data: [{ fileName: 'A' }] }); await first;
    assert.equal(vm.fileTemplates[0].fileName, 'B'); assert.equal(vm.metadataSpecs[0].name, 'B metadata'); assert.equal(vm.formReady, true);
});

test('file type loading failure is retryable and gates registration', async () => {
    let fail = true;
    const { vm } = harness('upload', { get: async () => { if (fail) throw Error('offline'); return { data: { fileFormats: [{ name: 'DNA' }] } }; } });
    await vm.fetchFileTypes(); assert.equal(vm.fileTypesReady, false); assert.ok(vm.fileTypesError); assert.equal(vm.formReady, false);
    fail = false; await vm.fetchFileTypes(); assert.equal(vm.fileTypesReady, true); assert.equal(vm.fileTypesError, '');
});

test('upload locks before asynchronous file preflight and snapshots payload through POST', async () => {
    const preflight = deferred(), post = deferred(); let posts = 0, posted;
    const { vm } = harness('upload', { post: async (url, form) => { posts++; posted = JSON.parse(form.get('data')); return post.promise; } });
    vm.selectedFileType = 'DNA';
    const file = new Blob(['x']); file.name = 'sample.dna'; file.slice = () => ({ arrayBuffer: () => preflight.promise });
    vm.$refs.fileUploader = { files: [file] };
    const first = vm.submit(); assert.equal(vm.isSubmitting, true);
    await vm.submit(); assert.equal(posts, 0);
    vm.selectedFileType = 'GB'; vm.metadataInput.values[1] = 'changed';
    preflight.resolve(); await flush(); assert.equal(posts, 1); assert.equal(posted.fileType, 'DNA'); assert.equal(posted.metadata[0].value, 'draft');
    await vm.submit(); assert.equal(posts, 1);
    post.reject(Error('offline')); await first;
    assert.equal(vm.isSubmitting, false); assert.equal(vm.metadataInput.values[1], 'changed'); assert.equal(vm.$refs.fileUploader.files[0], file); assert.equal(vm.statusKind, 'error');
});

test('all file read errors release submission and retain files without POST', async () => {
    let posts = 0;
    const { vm } = harness('upload', { post: async () => { posts++; } });
    vm.selectedFileType = 'DNA'; const file = { name: 'bad.dna', slice: () => ({ arrayBuffer: async () => { throw Error('not DOMException'); } }) };
    vm.$refs.fileUploader = { files: [file] }; await vm.submit();
    assert.equal(posts, 0); assert.equal(vm.isSubmitting, false); assert.ok(vm.fileError); assert.equal(vm.$refs.fileUploader.files[0], file);
});

test('missing file produces linked file error and focus target', async () => {
    const { vm } = harness(); vm.selectedFileType = 'DNA'; let focused;
    vm.focusError = target => { focused = target; }; await vm.submit();
    assert.equal(focused, 'upload-files'); assert.equal(vm.errorLinks[0].target, 'upload-files');
});

test('Method INPUT reports nonempty server message as failure and retains operations', async () => {
    let data;
    const { vm } = harness('upload', { post: async (url, form) => { data = JSON.parse(form.get('data')); return { data: { message: 'rejected' } }; } });
    vm.entityType = 'method'; vm.operations = [{ name: 'draft', description: 'draft' }]; await vm.submit();
    assert.equal(vm.statusKind, 'error'); assert.match(vm.status, /rejected/); assert.deepEqual(data.operations, vm.operations);
});

test('update readback failure is saved state with GET-only retry and no duplicate POST', async () => {
    let posts = 0, gets = 0, payload;
    const { vm } = harness('update', { post: async (url, data) => { posts++; payload = data; return { data: { message: '' } }; }, get: async () => { if (++gets === 1) throw Error('offline'); return { data: { ID: '1', name: 'saved', features: [], featureCoordinateSystem: 'zero-based-half-open' } }; } });
    vm.entityType = 'method'; await vm.submit();
    assert.equal(posts, 1); assert.equal(vm.savedID, '1'); assert.ok(vm.readbackError); assert.equal(vm.metadataInput.values[1], 'draft');
    assert.deepEqual(payload.operations, vm.item.operations); assert.deepEqual(payload.references, ['ref']);
    await vm.submit(); assert.equal(posts, 1);
    await vm.retryReadback(); assert.equal(posts, 1); assert.equal(gets, 2); assert.equal(vm.readbackError, ''); assert.equal(vm.readbackItem.name, 'saved');
});

test('update failure retains values and never claims saved or performs readback', async () => {
    let gets = 0; const { vm } = harness('update', { post: async () => { throw Error('offline'); }, get: async () => { gets++; } });
    await vm.submit(); assert.equal(vm.savedID, null); assert.equal(gets, 0); assert.equal(vm.statusKind, 'error'); assert.equal(vm.metadataInput.values[1], 'draft');
});

test('Context editing submits the four standard types selected by their translated labels', async () => {
    const page = load('ContextUpdate', { BaseUpdate: {}, MetadataInput: {}, ReferenceListEdit: {} });
    for (const locale of ['en', 'zh']) {
        const labels = JSON.parse(readFileSync(new URL(`../src/locales/${locale}.json`, import.meta.url), 'utf8')).context.types;
        for (const kind of ['replication', 'transcription', 'translation', 'other']) {
            let posted;
            const { vm } = harness('update', {
                post: async (url, data) => { posted = { url, data }; return { data: { message: '' } }; }
            });
            Object.assign(vm, page.data());
            vm.metadataSpecs = [{ ID: 3, type: 'str', mandatory: true, name: 'Type' }];
            const option = vm.metadataEnumerations[3].find(entry => labels[entry.nameString.split('.').at(-1)] === labels[kind]);
            assert.ok(option, `${locale}: ${kind} is selectable`);
            vm.metadataInput.values = { 3: option.value };
            await vm.submit();
            assert.equal(posted.url, '/api/context/update');
            assert.deepEqual(posted.data.metadata, [{ ID: '3', value: kind }]);
        }
    }
});

test('update double submission stays locked through readback and old ID cannot overwrite current record', async () => {
    const post = deferred(), read = deferred(); let posts = 0;
    const { vm } = harness('update', { post: () => { posts++; return post.promise; }, get: () => read.promise });
    const request = vm.submit(); await vm.submit(); assert.equal(posts, 1);
    post.resolve({ data: { message: '' } }); await flush(); assert.equal(vm.readbackLoading, true); await vm.submit(); assert.equal(posts, 1);
    vm.ID = '2'; read.resolve({ data: { ID: '1' } }); await request; assert.equal(vm.readbackItem, null);
});

test('reversed detail responses keep latest ID and locale responses preserve editor drafts', async () => {
    const a = deferred(), b = deferred();
    const { vm } = harness('update', { get: url => url.endsWith('/detail/1') ? a.promise : url.endsWith('/detail/2') ? b.promise : Promise.resolve({ data: [{ ID: 1, default: 'current' }] }) });
    const first = vm.fetchItem(); vm.ID = '2'; const second = vm.fetchItem();
    b.resolve({ data: { ID: '2' } }); await second; a.resolve({ data: { ID: '1' } }); await first;
    assert.equal(vm.item.ID, '2'); assert.equal(vm.itemLoading, false); assert.equal(vm.formReady, true);
});

test('unmount invalidates asynchronous metadata responses', async () => {
    const pending = deferred(); const { vm, base } = harness('upload', { get: () => pending.promise });
    const request = vm.loadMetadata('/specs'); base.beforeUnmount.call(vm); pending.resolve({ data: [{ ID: 1, default: 'late' }] }); await request;
    assert.equal(vm.metadataInput.values[1], 'draft');
});

test('OperationEdit initial watch includes steps supplied before mount and never emits a blank replacement', () => {
    const component = load('OperationEdit', {}, 'components'); const emissions = [];
    const vm = { ...component.data(), $emit: (...args) => emissions.push(args) };
    for (const [name, method] of Object.entries(component.methods)) vm[name] = method.bind(vm);
    assert.equal(component.watch.stepList.immediate, true);
    component.watch.stepList.handler.call(vm, [{ name: 'existing', description: 'existing details' }]);
    assert.equal(vm.steps.length, 2); assert.equal(vm.steps[0].name, 'existing'); assert.deepEqual(emissions, []);
    vm.steps[0].description = 'edited'; vm.onStepDescriptionChanged(0);
    assert.deepEqual(emissions[0][1], [{ name: 'existing', description: 'edited' }]);
});

test('method partial steps produce linked validation and do not POST', async () => {
    let posts = 0; const { vm } = harness('upload', { post: async () => { posts++; } });
    vm.entityType = 'method'; vm.operations = [{ name: 'draft', description: '  ' }];
    await vm.submit(); assert.equal(posts, 0); assert.ok(vm.operationError); assert.equal(vm.errorLinks[0].target, 'operation-fields');
});

test('linked error focus opens optional metadata before focusing its control', () => {
    const { vm } = harness(); let focused = false; const details = { open: false };
    vm.$el = { querySelector: () => ({ closest: () => details, matches: () => true, focus: () => { focused = true; } }) };
    vm.focusError('meta-optional'); assert.equal(details.open, true); assert.equal(focused, true);
});

test('locale refresh preserves metadata values and latest readback response wins', async () => {
    const first = deferred(), second = deferred(); let reads = 0;
    const { vm, component } = harness('update', { get: url => url.includes('/specs/') ? Promise.resolve({ data: [{ ID: 1, default: 'server locale value' }] }) : (++reads === 1 ? first : second).promise });
    vm.savedID = '1'; const previous = vm.readSavedItem('1');
    component.watch['$i18n.locale'].call(vm, 'zh', 'en');
    second.resolve({ data: { ID: '1', name: 'current locale' } }); await flush();
    first.resolve({ data: { ID: '1', name: 'old locale' } }); await previous;
    assert.equal(vm.readbackItem.name, 'current locale'); assert.equal(vm.metadataInput.values[1], 'draft');
});

test('metadata text control stays stable while typing beyond 120 characters or deleting a long value', () => {
    const component = load('MetadataField', { EditableList: {} }, 'components');
    const vm = { entry: { type: 'str', default: '' }, modelValue: 'a'.repeat(120) };
    assert.equal(component.computed.longText.call(vm), false);
    vm.modelValue += 'b';
    assert.equal(component.computed.longText.call(vm), false);
    vm.modelValue += 'c'.repeat(500);
    assert.equal(component.computed.longText.call(vm), false);
    vm.entry = { type: 'str', default: 'x'.repeat(500) };
    assert.equal(component.computed.longText.call(vm), true);
    vm.modelValue = '';
    assert.equal(component.computed.longText.call(vm), true);
});

for (const kind of ['upload', 'update']) {
    for (const message of [undefined, null, 0, [], {}]) {
        test(`${kind} rejects a 2xx response with ${JSON.stringify(message) ?? 'missing'} message without claiming success`, async () => {
            let gets = 0, posts = 0;
            const { vm } = harness(kind, { post: async () => { posts++; return { data: { message } }; }, get: async () => { gets++; return { data: { ID: '1' } }; } });
            await vm.submit();
            assert.equal(posts, 1); assert.equal(gets, 0); assert.equal(vm.statusKind, 'error');
            assert.match(vm.status, /unexpected response/); assert.equal(vm.isSubmitting, false);
            assert.equal(vm.metadataInput.values[1], 'draft');
            if (kind === 'update') { assert.equal(vm.savedID, null); assert.equal(vm.readbackItem, null); }
        });
    }
}
