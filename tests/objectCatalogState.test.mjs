import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import { hasActiveExtraParameters } from '../src/utils/viewSearch.js';

function load(name, dependencies) {
    const { descriptor } = parse(readFileSync(new URL(`../src/pages/${name}.vue`, import.meta.url), 'utf8'));
    const script = descriptor.script.content.replace(/^import[\s\S]*?;\s*$/gm, '').replace('export default', 'return');
    return new Function(...Object.keys(dependencies), script)(...Object.values(dependencies));
}
function harness(get, context = false) {
    const base = load('BaseView', { axios: { get }, PageHeader: {}, collectViewPages: null, hasActiveExtraParameters });
    const component = context ? load('ContextView', { axios: { get }, BaseView: base, ContextSelectionExport: {}, PaginationBar: {}, SearchBar: {}, updateContextSelection: null }) : base;
    const vm = { ...base.data(), ...(context ? component.data() : {}), $refs: {}, entityType: context ? 'context' : 'method' };
    for (const [key, value] of Object.entries({ ...base.methods, ...component.methods })) vm[key] = value.bind(vm);
    return { vm, component, base };
}
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const response = ID => ({ data: { items: [{ ID, type: 'other', host: '' }], pagination: { itemCount: 1, pageIndex: 1 } } });

for (const context of [false, true]) {
    test(`${context ? 'Context' : 'base'} catalog keeps latest results and loading state under reversed completion`, async () => {
        const first = deferred(), second = deferred(), calls = [first, second];
        const { vm } = harness(() => calls.shift().promise, context);
        const old = vm.fetchList(), current = vm.fetchList(2);
        first.resolve(response(1)); await old;
        assert.equal(vm.listLoading, true);
        assert.deepEqual(vm.items, []);
        second.resolve(response(2)); await current;
        assert.equal(vm.listLoading, false);
        assert.equal(vm.items[0].ID, 2);
        assert.equal(vm.pageIndex, 2);
    });
    test(`${context ? 'Context' : 'base'} catalog invalidates pending updates on unmount`, async () => {
        const pending = deferred();
        const { vm, component } = harness(() => pending.promise, context);
        const request = vm.fetchList(); component.beforeUnmount.call(vm);
        pending.resolve(response(1)); await request;
        assert.deepEqual(vm.items, []);
    });
}
test('Context facet options are lazy, deduplicated while loading, and cached after expansion', async () => {
    const pending = deferred(); let calls = 0;
    const { vm, component } = harness(() => { calls++; return pending.promise; }, true);
    component.mounted.call(vm);
    assert.equal(calls, 0);
    vm.onFacetToggle({ target: { open: false } }); assert.equal(calls, 0);
    vm.onFacetToggle({ target: { open: true } });
    vm.onFacetToggle({ target: { open: true } }); assert.equal(calls, 1);
    pending.resolve(response(1)); await new Promise(r => setImmediate(r));
    assert.equal(vm.facetsLoaded, true); assert.equal(vm.facetsLoading, false);
    vm.onFacetToggle({ target: { open: true } }); assert.equal(calls, 1);
});
