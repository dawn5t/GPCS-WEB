import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalogSelection} from '../src/utils/catalogSelection.js';

test('cross-page selection, hidden removal and export snapshots are independent', () => {
  const selection = createCatalogSelection();
  selection.selectPage([{ID: 1, name: 'One'}, {ID: '02', name: 'Two'}], true);
  selection.select({ID: 3, name: 'Three'}, true);
  const frozen = selection.snapshot();
  selection.selectPage([{ID: 2, name: 'Two'}], false);
  assert.deepEqual(selection.ids.value, ['1', '3']);
  assert.deepEqual(frozen, ['1', '2', '3']);
  assert.equal(selection.offPage([{ID: 3}]), 1);
  selection.select({ID: 1}, false);
  assert.deepEqual(selection.ids.value, ['3']);
  selection.clear();
  assert.deepEqual(selection.ids.value, []);
});
