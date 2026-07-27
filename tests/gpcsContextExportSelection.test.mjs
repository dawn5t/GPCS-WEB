import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildContextExportSelection,
  updateContextSelection,
} from '../src/utils/gpcsContextExportSelection.js';
import {
  buildGpcsRelationshipIndex,
} from '../src/utils/gpcsRelationshipIndex.js';
import {
  createPhase2CRelationshipSnapshot,
} from './helpers/gpcsRelationshipFixtures.mjs';

function buildSelection(options = {}) {
  const snapshot = createPhase2CRelationshipSnapshot();
  const index = buildGpcsRelationshipIndex(snapshot);
  return buildContextExportSelection({
    snapshot,
    index,
    rootContextIDs: [2],
    rootContexts: snapshot.contexts.filter(context => context.ID === 2),
    ...options,
  });
}

test('exports only root Contexts when related data is disabled', () => {
  const selection = buildSelection({ includeRelatedData: false });

  assert.deepEqual(selection.scope, {
    mode: 'selection',
    rootType: 'context',
    rootIDs: [2],
    relationMode: 'none',
    includedTypes: ['contexts'],
    relationEvidence: {
      structuralPartIDs: [],
      recordPartIDs: [],
    },
    counts: {
      parts: 0,
      sequences: 0,
      records: 0,
      experiments: 0,
      contexts: 1,
      methods: 0,
    },
  });
  assert.deepEqual(selection.snapshot.contexts.map(item => item.ID), [2]);
  assert.deepEqual(selection.snapshot.experiments, []);
  assert.deepEqual(selection.snapshot.records, []);
  assert.deepEqual(selection.snapshot.parts, []);
});

test('selects Context structural Parts and direct Record relationships', () => {
  const selection = buildSelection();

  assert.deepEqual(selection.scope.relationEvidence, {
    structuralPartIDs: [3, 5],
    recordPartIDs: [3, 4],
  });
  assert.deepEqual(
    selection.snapshot.records.map(record => record.recordID),
    [10, 11],
  );
  assert.deepEqual(
    selection.snapshot.experiments.map(experiment => ({
      ID: experiment.ID,
      recordIDs: experiment.records.map(record => record.ID),
    })),
    [
      { ID: 1, recordIDs: [10] },
      { ID: 2, recordIDs: [11] },
    ],
  );
  assert.deepEqual(selection.snapshot.contexts.map(item => item.ID), [2]);
  assert.deepEqual(selection.snapshot.methods.map(item => item.ID), [7, 8]);
  assert.deepEqual(selection.snapshot.parts.map(item => item.ID), [3, 4, 5]);
  assert.deepEqual(selection.counts, {
    parts: 3,
    sequences: 3,
    records: 2,
    experiments: 2,
    contexts: 1,
    methods: 2,
  });
});

test('does not expand through related Experiments or Context structural Parts', () => {
  const selection = buildSelection();

  assert.equal(
    selection.snapshot.records.some(record => record.recordID === 12),
    false,
  );
  assert.equal(
    selection.snapshot.parts.some(part => part.ID === 6 || part.ID === 9),
    false,
  );
});

test('deduplicates multiple root Contexts and their shared entities', () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  const selection = buildContextExportSelection({
    snapshot,
    index: buildGpcsRelationshipIndex(snapshot),
    rootContextIDs: [6, 2, '2'],
    rootContexts: snapshot.contexts,
  });

  assert.deepEqual(selection.scope.rootIDs, [2, 6]);
  assert.deepEqual(
    selection.snapshot.records.map(record => record.recordID),
    [10, 11, 12],
  );
  assert.deepEqual(selection.snapshot.parts.map(item => item.ID), [
    3, 4, 5, 6, 9,
  ]);
});

test('keeps requested counts for missing related Parts', () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  snapshot.parts = snapshot.parts.filter(part => part.ID !== 5);
  const selection = buildContextExportSelection({
    snapshot,
    index: buildGpcsRelationshipIndex(snapshot),
    rootContextIDs: [2],
    rootContexts: snapshot.contexts.filter(context => context.ID === 2),
  });

  assert.equal(selection.snapshot.requested.parts, 3);
  assert.equal(selection.snapshot.parts.length, 2);
  assert.deepEqual(
    selection.scope.relationEvidence.structuralPartIDs,
    [3, 5],
  );
});

test('rejects selection when a root Context detail is unavailable', () => {
  const snapshot = createPhase2CRelationshipSnapshot();

  assert.throws(
    () => buildContextExportSelection({
      snapshot,
      index: buildGpcsRelationshipIndex(snapshot),
      rootContextIDs: [2, 99],
      rootContexts: snapshot.contexts,
    }),
    /Missing root Context details: 99/,
  );
});

test('adds, deduplicates, and removes catalog Context selections', () => {
  assert.deepEqual(updateContextSelection([], 2, true), ['2']);
  assert.deepEqual(updateContextSelection(['2'], 2, true), ['2']);
  assert.deepEqual(updateContextSelection(['2'], 6, true), ['2', '6']);
  assert.deepEqual(updateContextSelection(['2', '6'], '2', false), ['6']);
});
