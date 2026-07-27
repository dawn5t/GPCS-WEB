import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildPartExportSelection,
  diffPartExportCounts,
  updatePartSelection,
} from '../src/utils/gpcsPartExportSelection.js';
import { buildGpcsRelationshipIndex } from '../src/utils/gpcsRelationshipIndex.js';
import { createRelationshipSnapshot } from './helpers/gpcsRelationshipFixtures.mjs';

function select(rootPartIDs, includeContextExpanded = false) {
  const snapshot = createRelationshipSnapshot();
  const index = buildGpcsRelationshipIndex(snapshot);
  const rootParts = snapshot.parts.filter(part =>
    rootPartIDs.map(String).includes(String(part.ID)));
  return buildPartExportSelection({
    snapshot,
    index,
    rootPartIDs,
    rootParts,
    includeContextExpanded,
  });
}

test('selects one Part with direct evidence and structural Contexts', () => {
  const result = select([3]);

  assert.deepEqual(result.scope.rootParts, [3]);
  assert.equal(result.scope.relationMode, 'direct');
  assert.deepEqual(result.snapshot.records.map(item => item.recordID), [10]);
  assert.deepEqual(result.snapshot.experiments.map(item => item.ID), [1]);
  assert.deepEqual(result.snapshot.contexts.map(item => item.ID), [2]);
  assert.deepEqual(result.snapshot.methods.map(item => item.ID), [7]);
  assert.deepEqual(result.snapshot.parts.map(item => item.ID), [3]);
});

test('adds Context-expanded records only when explicitly enabled', () => {
  const direct = select([3], false);
  const expanded = select([3], true);

  assert.equal(direct.counts.records, 1);
  assert.equal(expanded.counts.records, 2);
  assert.deepEqual(expanded.snapshot.experiments.map(item => item.ID), [1, 2]);
  assert.deepEqual(expanded.snapshot.methods.map(item => item.ID), [7, 8]);
  assert.equal(expanded.scope.relationMode, 'context-expanded');
});

test('exports only root Parts and sequences when related data is disabled', () => {
  const snapshot = createRelationshipSnapshot();
  const rootParts = snapshot.parts.filter(part => [3, 4].includes(part.ID));
  const inaccessibleIndex = new Proxy({}, {
    get() {
      throw new Error('relationship index should not be read');
    },
  });

  const result = buildPartExportSelection({
    snapshot,
    index: inaccessibleIndex,
    rootPartIDs: [4, 3],
    rootParts,
    includeRelatedData: false,
    includeContextExpanded: true,
  });

  assert.equal(result.scope.relationMode, 'none');
  assert.deepEqual(result.scope.includedTypes, ['parts', 'sequences']);
  assert.deepEqual(result.scope.rootParts, [3, 4]);
  assert.deepEqual(result.counts, {
    parts: 2,
    sequences: 2,
    records: 0,
    experiments: 0,
    contexts: 0,
    methods: 0,
  });
  assert.deepEqual(result.snapshot.parts.map(part => part.ID), [3, 4]);
  assert.deepEqual(result.snapshot.records, []);
  assert.deepEqual(result.snapshot.experiments, []);
  assert.deepEqual(result.snapshot.contexts, []);
  assert.deepEqual(result.snapshot.methods, []);
  assert.deepEqual(result.selectedRecordKeys, []);
});

test('deduplicates multiple root Parts and their shared evidence', () => {
  const result = select([4, 3, '3']);

  assert.deepEqual(result.scope.rootParts, [3, 4]);
  assert.deepEqual(result.snapshot.records.map(item => item.recordID), [10, 11]);
  assert.deepEqual(result.snapshot.contexts.map(item => item.ID), [2]);
  assert.deepEqual(result.snapshot.parts.map(item => item.ID), [3, 4]);
});

test('exports a structural-only root without inventing experiments', () => {
  const result = select([5]);

  assert.deepEqual(result.snapshot.parts.map(item => item.ID), [5]);
  assert.deepEqual(result.snapshot.contexts.map(item => item.ID), [2]);
  assert.deepEqual(result.snapshot.records, []);
  assert.deepEqual(result.snapshot.experiments, []);
  assert.deepEqual(result.snapshot.methods, []);
});

test('does not promote Parts found through expanded records to roots', () => {
  const result = select([3], true);

  assert.deepEqual(result.snapshot.parts.map(item => item.ID), [3]);
  assert.equal(result.snapshot.parts.some(item => item.ID === 4), false);
});

test('filters raw Experiment records to the same selected record keys', () => {
  const result = select([3], false);

  assert.equal(result.snapshot.experiments.length, 1);
  assert.deepEqual(
    result.snapshot.experiments[0].records.map(record => record.ID),
    [10],
  );
  assert.deepEqual(result.selectedRecordKeys, ['1:10']);
});

test('keeps requested counts for missing selected evidence', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.methods = snapshot.methods.filter(method => method.ID !== 7);
  snapshot.failures.methods.push({ ID: 7, error: 'HTTP 500' });
  const index = buildGpcsRelationshipIndex(snapshot);
  const result = buildPartExportSelection({
    snapshot,
    index,
    rootPartIDs: [3],
    rootParts: snapshot.parts.filter(part => part.ID === 3),
    includeContextExpanded: false,
  });

  assert.equal(result.snapshot.requested.methods, 1);
  assert.equal(result.snapshot.methods.length, 0);
  assert.deepEqual(result.snapshot.failures.methods, [
    { ID: 7, error: 'HTTP 500' },
  ]);
});

test('rejects selection when a root Part detail is unavailable', () => {
  const snapshot = createRelationshipSnapshot();
  const index = buildGpcsRelationshipIndex(snapshot);

  assert.throws(
    () => buildPartExportSelection({
      snapshot,
      index,
      rootPartIDs: [99],
      rootParts: [],
      includeContextExpanded: false,
    }),
    /Missing root Part details: 99/,
  );
});

test('calculates non-negative additions between scope previews', () => {
  assert.deepEqual(
    diffPartExportCounts(
      { parts: 2, sequences: 2, records: 1, experiments: 1 },
      { parts: 2, sequences: 2, records: 4, experiments: 3 },
    ),
    {
      parts: 0,
      sequences: 0,
      records: 3,
      experiments: 2,
      contexts: 0,
      methods: 0,
    },
  );
});

test('adds, deduplicates, and removes catalog Part selections', () => {
  assert.deepEqual(updatePartSelection([], 3, true), ['3']);
  assert.deepEqual(updatePartSelection(['3'], '3', true), ['3']);
  assert.deepEqual(updatePartSelection(['3', '4'], 3, false), ['4']);
  assert.deepEqual(updatePartSelection(['3'], 4, true), ['3', '4']);
});
