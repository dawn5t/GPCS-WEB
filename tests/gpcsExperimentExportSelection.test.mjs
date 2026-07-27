import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildExperimentExportSelection,
  updateExperimentSelection,
} from '../src/utils/gpcsExperimentExportSelection.js';
import {
  createPhase2CRelationshipSnapshot,
} from './helpers/gpcsRelationshipFixtures.mjs';

function selectionData(rootExperimentIDs = [1]) {
  const snapshot = createPhase2CRelationshipSnapshot();
  return {
    rootExperimentIDs,
    experiments: snapshot.experiments,
    contexts: snapshot.contexts,
    methods: snapshot.methods,
    parts: snapshot.parts,
    failures: snapshot.failures,
  };
}

test('keeps all root Experiment records when related data is disabled', () => {
  const selection = buildExperimentExportSelection({
    selectionData: selectionData(),
    includeRelatedData: false,
  });

  assert.deepEqual(selection.scope, {
    mode: 'selection',
    rootType: 'experiment',
    rootIDs: [1],
    relationMode: 'none',
    includedTypes: ['experiments', 'records'],
    relationEvidence: {
      contextIDs: [],
      partIDs: [],
      methodIDs: [],
    },
    counts: {
      parts: 0,
      sequences: 0,
      records: 2,
      experiments: 1,
      contexts: 0,
      methods: 0,
    },
  });
  assert.deepEqual(
    selection.snapshot.records.map(record => record.recordID),
    [10, 12],
  );
  assert.deepEqual(selection.snapshot.contexts, []);
  assert.deepEqual(selection.snapshot.methods, []);
  assert.deepEqual(selection.snapshot.parts, []);
});

test('selects only direct Experiment references', () => {
  const selection = buildExperimentExportSelection({
    selectionData: selectionData(),
  });

  assert.deepEqual(selection.scope.relationEvidence, {
    contextIDs: [2, 6],
    partIDs: [3, 6],
    methodIDs: [7],
  });
  assert.deepEqual(selection.snapshot.experiments.map(item => item.ID), [1]);
  assert.deepEqual(selection.snapshot.contexts.map(item => item.ID), [2, 6]);
  assert.deepEqual(selection.snapshot.methods.map(item => item.ID), [7]);
  assert.deepEqual(selection.snapshot.parts.map(item => item.ID), [3, 6]);
  assert.equal(
    selection.snapshot.parts.some(part => [4, 5, 9].includes(part.ID)),
    false,
  );
});

test('deduplicates multiple root Experiments and their shared entities', () => {
  const selection = buildExperimentExportSelection({
    selectionData: selectionData([2, 1, '1']),
  });

  assert.deepEqual(selection.scope.rootIDs, [1, 2]);
  assert.deepEqual(
    selection.snapshot.records.map(record => record.recordID),
    [10, 12, 11],
  );
  assert.deepEqual(selection.snapshot.contexts.map(item => item.ID), [2, 6]);
  assert.deepEqual(selection.snapshot.methods.map(item => item.ID), [7, 8]);
  assert.deepEqual(selection.snapshot.parts.map(item => item.ID), [3, 4, 6]);
});

test('keeps requested counts for a missing direct Part', () => {
  const data = selectionData();
  data.parts = data.parts.filter(part => part.ID !== 6);
  data.failures.parts = [{ ID: 6, error: 'HTTP 500' }];
  const selection = buildExperimentExportSelection({
    selectionData: data,
  });

  assert.equal(selection.snapshot.requested.parts, 2);
  assert.equal(selection.snapshot.parts.length, 1);
  assert.deepEqual(selection.scope.relationEvidence.partIDs, [3, 6]);
});

test('rejects a selection with a missing root Experiment detail', () => {
  const data = selectionData([1, 99]);

  assert.throws(
    () => buildExperimentExportSelection({ selectionData: data }),
    /Missing root Experiment details: 99/,
  );
});

test('adds, deduplicates, and removes catalog Experiment selections', () => {
  assert.deepEqual(updateExperimentSelection([], 1, true), ['1']);
  assert.deepEqual(updateExperimentSelection(['1'], 1, true), ['1']);
  assert.deepEqual(updateExperimentSelection(['1'], 2, true), ['1', '2']);
  assert.deepEqual(
    updateExperimentSelection(['1', '2'], '1', false),
    ['2'],
  );
});
