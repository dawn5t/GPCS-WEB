import assert from 'node:assert/strict';
import test from 'node:test';

import {
  compareGpcsIDs,
  createGpcsRecordKey,
  normalizeGpcsID,
} from '../src/utils/gpcsRecordIdentity.js';

test('normalizes numeric and string IDs to the same value', () => {
  assert.equal(normalizeGpcsID(3), '3');
  assert.equal(normalizeGpcsID('3'), '3');
  assert.equal(normalizeGpcsID(''), null);
  assert.equal(normalizeGpcsID(null), null);
});

test('uses an explicit record ID when one is available', () => {
  assert.equal(
    createGpcsRecordKey({
      experimentID: 1,
      recordID: 10,
      recordIndex: 2,
    }),
    '1:10',
  );
  assert.equal(
    createGpcsRecordKey(
      { ID: 10 },
      { experimentID: 1, recordIndex: 2 },
    ),
    '1:10',
  );
});

test('falls back to the one-based record index', () => {
  assert.equal(
    createGpcsRecordKey({
      experimentID: 2,
      recordIndex: 3,
    }),
    '2:index-3',
  );
});

test('sorts numeric IDs numerically and other IDs lexically', () => {
  assert.equal(compareGpcsIDs('2', '10') < 0, true);
  assert.equal(compareGpcsIDs('A', 'B') < 0, true);
});
