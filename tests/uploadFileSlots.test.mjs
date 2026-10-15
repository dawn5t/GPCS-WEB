import test from 'node:test';
import assert from 'node:assert/strict';
import { uploadFileSlots, filesForSlot, flattenFileSlots } from '../src/utils/uploadFileSlots.js';

test('GenBank alternatives occupy one slot and accept uppercase file extensions', () => {
    const slots = uploadFileSlots({ defaultSuffixes: ['.gb'], acceptedSuffixes: [['.gb', '.gbk']] });
    assert.equal(slots.length, 1);
    assert.deepEqual(filesForSlot([{ name: 'sample.GBK' }, { name: 'wrong.dna' }], slots[0]), [{ name: 'sample.GBK' }]);
    assert.deepEqual(uploadFileSlots({ defaultSuffixes: ['.gb'] }), slots);
});

test('replacing or clearing one slot preserves other slots and submission order', () => {
    const slots = uploadFileSlots({ defaultSuffixes: ['.csv', '.json'] });
    const selected = [filesForSlot([{ name: 'data.csv' }], slots[0]), filesForSlot([{ name: 'meta.json' }], slots[1])];
    selected[0] = filesForSlot([{ name: 'revised.csv' }], slots[0]);
    assert.deepEqual(flattenFileSlots(selected).map(file => file.name), ['revised.csv', 'meta.json']);
    selected[0] = [];
    assert.deepEqual(flattenFileSlots(selected).map(file => file.name), ['meta.json']);
});

test('multiple selections retain accepted alternatives while a single slot takes only one', () => {
    const files = [{ name: 'a.gb' }, { name: 'b.GBK' }, { name: 'wrong.txt' }];
    assert.equal(filesForSlot(files, ['.gb', '.gbk'], true).length, 2);
    assert.equal(filesForSlot(files, ['.gb', '.gbk']).length, 1);
});
