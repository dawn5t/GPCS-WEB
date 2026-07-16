import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildGpcsRelationshipIndex,
  selectPartRelationships,
} from '../src/utils/gpcsRelationshipIndex.js';
import {
  createRelationshipSnapshot,
} from './helpers/gpcsRelationshipFixtures.mjs';

test('separates direct records, structural Contexts, and Context-expanded experiments', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.records.push({
    ...snapshot.records[1],
    experimentID: 1,
    experimentName: 'Direct experiment',
    recordID: 12,
  });

  const index = buildGpcsRelationshipIndex(snapshot);
  const result = selectPartRelationships(index, 3);

  assert.equal(result.partID, '3');
  assert.deepEqual(result.directRecords.map(item => item.key), ['1:10']);
  assert.deepEqual(result.structuralContexts.map(context => context.ID), [2]);
  assert.deepEqual(result.contextExpandedRecords.map(item => item.key), ['2:11']);
  assert.equal(result.directRecords[0].experiment.name, 'Direct experiment');
  assert.equal(result.directRecords[0].context.name, 'Context 2');
  assert.equal(result.directRecords[0].method.name, 'Method 7');
});

test('deduplicates repeated Part IDs and returns stable empty arrays', () => {
  const index = buildGpcsRelationshipIndex(createRelationshipSnapshot());

  assert.equal(index.partToDirectRecords.get('3').length, 1);
  assert.equal(index.partToStructuralContexts.get('3').length, 1);
  assert.deepEqual(selectPartRelationships(index, 999), {
    partID: '999',
    directRecords: [],
    structuralContexts: [],
    contextExpandedRecords: [],
  });
});

test('reports missing Context and Method without dropping direct evidence', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.contexts = [];
  snapshot.methods = snapshot.methods.filter(method => method.ID !== 7);

  const index = buildGpcsRelationshipIndex(snapshot);
  const result = selectPartRelationships(index, 3);

  assert.equal(result.directRecords.length, 1);
  assert.equal(result.directRecords[0].context, null);
  assert.equal(result.directRecords[0].method, null);
  assert.deepEqual(result.directRecords[0].missing, ['context', 'method']);
  assert.deepEqual(index.diagnostics.map(item => item.type), [
    'missing-context',
    'missing-context',
    'missing-method',
  ]);
});

test('reports missing Experiment and Part while preserving explicit record links', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.experiments = snapshot.experiments.filter(experiment => experiment.ID !== 2);
  snapshot.parts = snapshot.parts.filter(part => part.ID !== 3);

  const index = buildGpcsRelationshipIndex(snapshot);
  const result = selectPartRelationships(index, 3);

  assert.deepEqual(result.directRecords.map(item => item.key), ['1:10']);
  assert.equal(result.structuralContexts.length, 1);
  assert.equal(index.diagnostics.some(item =>
    item.type === 'missing-experiment' && item.ID === '2'), true);
  assert.equal(index.diagnostics.some(item =>
    item.type === 'missing-part' && item.ID === '3'), true);
});

test('does not interpret an external LabDatabase reference as a Part relationship', () => {
  const snapshot = createRelationshipSnapshot();
  const index = buildGpcsRelationshipIndex(snapshot);

  assert.equal(index.partToStructuralContexts.has('8039'), false);
  assert.equal(index.externalReferences.length, 1);
  assert.equal(index.externalReferences[0].ID, 8039);
});
