import test from 'node:test';
import assert from 'node:assert/strict';
import { contextTypeOptions } from '../src/utils/contextTypeOptions.js';

test('standard context types remain selectable in sparse datasets', () => {
  assert.deepEqual(contextTypeOptions(['replication', 'transcription']),
    ['replication', 'transcription', 'translation', 'other']);
});

test('additional and restored selected types remain visible without duplicates', () => {
  assert.deepEqual(contextTypeOptions(['other', 'custom'], ['custom', 'legacy']),
    ['replication', 'transcription', 'translation', 'other', 'custom', 'legacy']);
});
