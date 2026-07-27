import assert from 'node:assert/strict';
import test from 'node:test';

import {
  resolveExperimentSelectionData,
} from '../src/utils/gpcsExperimentSelectionData.js';
import {
  createPhase2CRelationshipSnapshot,
} from './helpers/gpcsRelationshipFixtures.mjs';

test('resolves only root Experiments when related data is disabled', async () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  const requested = [];
  const result = await resolveExperimentSelectionData({
    rootExperimentIDs: [1],
    client: {
      async get(url) {
        requested.push(url);
        return {
          data: snapshot.experiments.find(experiment => experiment.ID === 1),
        };
      },
    },
    includeRelatedData: false,
  });

  assert.deepEqual(requested, ['/api/experiment/detail/1']);
  assert.deepEqual(result.experiments.map(item => item.ID), [1]);
  assert.deepEqual(result.contexts, []);
  assert.deepEqual(result.methods, []);
  assert.deepEqual(result.parts, []);
});

test('loads only direct detail endpoints for related Experiment data', async () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  const requested = [];
  const entityCollections = {
    experiment: snapshot.experiments,
    context: snapshot.contexts,
    method: snapshot.methods,
    part: snapshot.parts,
  };
  const result = await resolveExperimentSelectionData({
    rootExperimentIDs: [1],
    client: {
      async get(url) {
        requested.push(url);
        const [, , entity, , rawID] = url.split('/');
        const item = entityCollections[entity]
          .find(candidate => String(candidate.ID) === rawID);
        return { data: item };
      },
    },
  });

  assert.deepEqual(requested.sort(), [
    '/api/context/detail/2',
    '/api/context/detail/6',
    '/api/experiment/detail/1',
    '/api/method/detail/7',
    '/api/part/detail/3',
    '/api/part/detail/6',
  ]);
  assert.equal(requested.some(url => url.endsWith('/view')), false);
  assert.deepEqual(result.referenced, {
    contextIDs: ['2', '6'],
    methodIDs: ['7'],
    partIDs: ['3', '6'],
  });
});

test('reuses detailed snapshot objects and ignores list-only Experiments', async () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  const requested = [];
  const result = await resolveExperimentSelectionData({
    snapshot,
    rootExperimentIDs: [1, 2],
    suppliedExperiments: [{ ID: 2, name: 'List row without records' }],
    client: {
      async get(url) {
        requested.push(url);
        assert.fail(`request should not run: ${url}`);
      },
    },
    includeRelatedData: false,
  });

  assert.deepEqual(requested, []);
  assert.deepEqual(result.experiments.map(item => item.ID), [1, 2]);
});

test('records a missing direct object without expanding the scope', async () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  const result = await resolveExperimentSelectionData({
    snapshot: {
      experiments: snapshot.experiments,
      contexts: snapshot.contexts,
      methods: snapshot.methods,
      parts: snapshot.parts.filter(part => part.ID !== 6),
    },
    rootExperimentIDs: [1],
    client: {
      async get(url) {
        if (url === '/api/part/detail/6')
          throw new Error('HTTP 500');
        assert.fail(`unexpected request: ${url}`);
      },
    },
  });

  assert.deepEqual(result.parts.map(item => item.ID), [3]);
  assert.deepEqual(result.failures.parts, [
    { ID: 6, error: 'HTTP 500' },
  ]);
});

test('stops Experiment resolution before requests when cancelled', async () => {
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    resolveExperimentSelectionData({
      rootExperimentIDs: [1],
      client: { get: async () => ({ data: { ID: 1, records: [] } }) },
      signal: controller.signal,
    }),
    error => error.name === 'AbortError',
  );
});
