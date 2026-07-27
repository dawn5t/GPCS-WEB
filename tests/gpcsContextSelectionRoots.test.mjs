import assert from 'node:assert/strict';
import test from 'node:test';

import {
  resolveContextSelectionRoots,
} from '../src/utils/gpcsContextSelectionRoots.js';

test('reuses supplied and snapshot Contexts before requesting missing roots', async () => {
  const requested = [];
  const result = await resolveContextSelectionRoots({
    snapshot: {
      contexts: [{ ID: 2, name: 'Snapshot Context' }],
    },
    rootContextIDs: [2, 4, 5],
    suppliedContexts: [{ ID: 4, name: 'Supplied Context' }],
    client: {
      async get(url) {
        requested.push(url);
        return { data: { ID: 5, name: 'Fetched Context' } };
      },
    },
  });

  assert.deepEqual(result.contexts.map(context => context.ID), [2, 4, 5]);
  assert.deepEqual(requested, ['/api/context/detail/5']);
  assert.deepEqual(result.failures, []);
});

test('prefers a supplied Context over the relationship snapshot', async () => {
  const result = await resolveContextSelectionRoots({
    snapshot: {
      contexts: [{ ID: 2, name: 'Snapshot Context' }],
    },
    rootContextIDs: [2],
    suppliedContexts: [{ ID: 2, name: 'Current Context' }],
    client: { get: async () => assert.fail('request should not run') },
  });

  assert.equal(result.contexts[0].name, 'Current Context');
});

test('deduplicates and numerically sorts root Context IDs', async () => {
  const result = await resolveContextSelectionRoots({
    snapshot: {
      contexts: [
        { ID: 10, name: 'Context 10' },
        { ID: 2, name: 'Context 2' },
      ],
    },
    rootContextIDs: [10, '2', 2],
    client: { get: async () => assert.fail('request should not run') },
  });

  assert.deepEqual(result.contexts.map(context => context.ID), [2, 10]);
});

test('records a root Context failure instead of fabricating data', async () => {
  const result = await resolveContextSelectionRoots({
    snapshot: { contexts: [] },
    rootContextIDs: [99],
    client: {
      async get() {
        throw new Error('HTTP 500');
      },
    },
  });

  assert.deepEqual(result.contexts, []);
  assert.deepEqual(result.failures, [{ ID: 99, error: 'HTTP 500' }]);
});

test('stops Context root resolution before requests when cancelled', async () => {
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    resolveContextSelectionRoots({
      snapshot: { contexts: [] },
      rootContextIDs: [8],
      client: { get: async () => ({ data: { ID: 8 } }) },
      signal: controller.signal,
    }),
    error => error.name === 'AbortError',
  );
});
