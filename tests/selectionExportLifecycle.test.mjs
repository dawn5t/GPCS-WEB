import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'vue/compiler-sfc';
import {selectionExportLifecycle} from '../src/utils/selectionExportLifecycle.js';

const deferred = () => {let resolve; const promise = new Promise(r => {resolve = r;}); return {promise, resolve};};
for (const entity of ['Context', 'Experiment']) {
  test(`${entity} export ignores late preparation after cancellation and retry`, async () => {
    const {descriptor} = parse(readFileSync(new URL(`../src/components/${entity}SelectionExport.vue`, import.meta.url), 'utf8'));
    const script = descriptor.script.content.replace(/^import[\s\S]*?;\s*$/gm, '').replace('export default', 'return');
    const first = deferred(), second = deferred(); let count = 0;
    const dependencies = {axios: {}, selectionExportLifecycle, buildManifest: () => ({}), createExportArchive: () => {},
      buildContextExportSelection: options => ({snapshot: options}), buildExperimentExportSelection: options => ({snapshot: options}),
      resolveContextSelectionRoots: () => (++count === 1 ? first : second).promise,
      resolveExperimentSelectionData: () => (++count === 1 ? first : second).promise,
      gpcsRelationshipSession: {getState: () => ({}), cancel: () => {}},
    };
    const component = new Function(...Object.keys(dependencies), script)(...Object.values(dependencies));
    const vm = {...component.data(), [`root${entity}IDs`]: [1], rootContexts: [], $t: key => key};
    for (const [key, fn] of Object.entries(component.methods)) vm[key] = fn.bind(vm);
    for (const [key, fn] of Object.entries(component.computed)) Object.defineProperty(vm, key, {get: () => fn.call(vm)});
    vm.includeRelatedData = false;
    const previous = vm.preparePreview(); vm.cancelPreparation(); const current = vm.preparePreview();
    first.resolve({contexts: [{ID: 99}], failures: entity === 'Context' ? [] : {experiments: []}});
    await previous;
    assert.equal(vm.state, 'resolving');
    assert.equal(vm.selection, null);
    second.resolve({contexts: [{ID: 1}], failures: entity === 'Context' ? [] : {experiments: []}});
    await current;
    assert.equal(vm.state, 'preview');
  });
}
