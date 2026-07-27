import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildGpcsRelationshipIndex,
  selectContextRelationships,
  selectExperimentRelationships,
  selectPartRelationships,
} from '../src/utils/gpcsRelationshipIndex.js';
import {
  createPhase2CRelationshipSnapshot,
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

test('selects Context structural Parts and direct Record relationships separately', () => {
  const index = buildGpcsRelationshipIndex(createPhase2CRelationshipSnapshot());
  const result = selectContextRelationships(index, 2);

  assert.equal(result.contextID, '2');
  assert.equal(result.context.name, 'Context 2');
  assert.deepEqual(
    result.structuralParts.map(item => item.partID),
    ['3', '5'],
  );
  assert.deepEqual(
    result.structuralParts.map(item => item.part?.name),
    ['Part 3', 'Part 5'],
  );
  assert.deepEqual(
    result.records.map(item => item.key),
    ['1:10', '2:11'],
  );
  assert.deepEqual(
    result.experiments.map(item => ({
      ID: item.experimentID,
      recordKeys: item.recordKeys,
    })),
    [
      { ID: '1', recordKeys: ['1:10'] },
      { ID: '2', recordKeys: ['2:11'] },
    ],
  );
  assert.deepEqual(
    result.methods.map(item => item.methodID),
    ['7', '8'],
  );
  assert.deepEqual(
    result.recordParts.map(item => ({
      ID: item.partID,
      recordKeys: item.recordKeys,
    })),
    [
      { ID: '3', recordKeys: ['1:10'] },
      { ID: '4', recordKeys: ['2:11'] },
    ],
  );
});

test('selects only the root Experiment direct relationships', () => {
  const index = buildGpcsRelationshipIndex(createPhase2CRelationshipSnapshot());
  const result = selectExperimentRelationships(index, 1);

  assert.equal(result.experimentID, '1');
  assert.equal(result.experiment.name, 'Direct experiment');
  assert.equal(result.methodID, '7');
  assert.equal(result.method.name, 'Method 7');
  assert.deepEqual(
    result.records.map(item => item.key),
    ['1:10', '1:12'],
  );
  assert.deepEqual(
    result.contexts.map(item => ({
      ID: item.contextID,
      recordKeys: item.recordKeys,
    })),
    [
      { ID: '2', recordKeys: ['1:10'] },
      { ID: '6', recordKeys: ['1:12'] },
    ],
  );
  assert.deepEqual(
    result.parts.map(item => ({
      ID: item.partID,
      recordKeys: item.recordKeys,
    })),
    [
      { ID: '3', recordKeys: ['1:10'] },
      { ID: '6', recordKeys: ['1:12'] },
    ],
  );

  assert.equal(result.parts.some(item => item.partID === '4'), false);
  assert.equal(result.parts.some(item => item.partID === '5'), false);
  assert.equal(result.parts.some(item => item.partID === '9'), false);
});

test('preserves missing Context, Method, and Part links in phase 2C selectors', () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  snapshot.contexts = snapshot.contexts.filter(context => context.ID !== 6);
  snapshot.methods = snapshot.methods.filter(method => method.ID !== 7);
  snapshot.parts = snapshot.parts.filter(part => part.ID !== 5 && part.ID !== 6);

  const index = buildGpcsRelationshipIndex(snapshot);
  const contextResult = selectContextRelationships(index, 2);
  const experimentResult = selectExperimentRelationships(index, 1);

  assert.equal(
    contextResult.structuralParts.find(item => item.partID === '5').part,
    null,
  );
  assert.equal(contextResult.methods[0].method, null);
  assert.equal(
    experimentResult.contexts.find(item => item.contextID === '6').context,
    null,
  );
  assert.equal(
    experimentResult.parts.find(item => item.partID === '6').part,
    null,
  );
  assert.equal(experimentResult.method, null);
});

test('returns stable empty phase 2C relationship selections', () => {
  const index = buildGpcsRelationshipIndex(createRelationshipSnapshot());

  assert.deepEqual(selectContextRelationships(index, 999), {
    contextID: '999',
    context: null,
    structuralParts: [],
    records: [],
    experiments: [],
    methods: [],
    recordParts: [],
  });
  assert.deepEqual(selectExperimentRelationships(index, 999), {
    experimentID: '999',
    experiment: null,
    records: [],
    methodID: null,
    method: null,
    contexts: [],
    parts: [],
  });
});
