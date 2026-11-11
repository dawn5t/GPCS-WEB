import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyText} from '../src/utils/copyText.js';

test('copies exact sequence through available clipboard API', async t => {
    let copied;
    t.mock.getter(globalThis, 'navigator', () => ({clipboard: {writeText: async text => {copied = text;}}}));
    await copyText('AcGTNN');
    assert.equal(copied, 'AcGTNN');
});

for (const denied of [false, true]) {
    for (const succeeds of [false, true]) {
        test(`fallback copy: API denied=${denied}, copy succeeds=${succeeds}`, async t => {
            const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
            let selected = false, removed = false, focused = false, copied;
            const input = {style: {}, select() {selected = true;}, remove() {removed = true;}};
            Object.defineProperty(globalThis, 'document', {configurable: true, value: {
                activeElement: {focus() {focused = true;}}, getSelection: () => null,
                createElement: () => input, body: {appendChild() {}},
                execCommand(command) {assert.equal(command, 'copy'); assert.ok(selected); copied = input.value; return succeeds;},
            }});
            t.after(() => previous ? Object.defineProperty(globalThis, 'document', previous) : delete globalThis.document);
            t.mock.getter(globalThis, 'navigator', () => denied
                ? {clipboard: {writeText: async () => {throw new Error('Denied');}}} : {});
            if (succeeds) await copyText('AcGTNN');
            else await assert.rejects(copyText('AcGTNN'), /Copy unavailable/);
            assert.equal(copied, 'AcGTNN');
            assert.ok(removed && focused);
        });
    }
}
