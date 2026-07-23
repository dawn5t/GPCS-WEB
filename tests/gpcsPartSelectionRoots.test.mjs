import assert from 'node:assert/strict';
import test from 'node:test';

import { resolvePartSelectionRoots } from '../src/utils/gpcsPartSelectionRoots.js';

test('reuses supplied and snapshot Parts before requesting missing roots', async () => {
  const requested = [];
  const result = await resolvePartSelectionRoots({
    snapshot: {
      parts: [{ ID: 3, name: 'Snapshot Part', sequence: 'ATGC' }],
    },
    rootPartIDs: [3, 4, 5],
    suppliedParts: [{ ID: 4, name: 'Supplied Part', sequence: 'GG' }],
    client: {
      async get(url) {
        requested.push(url);
        return { data: { ID: 5, name: 'Fetched Part', sequence: 'TT' } };
      },
    },
  });

  assert.deepEqual(result.parts.map(part => part.ID), [3, 4, 5]);
  assert.deepEqual(requested, ['/api/part/detail/5']);
  assert.deepEqual(result.failures, []);
});

test('prefers a supplied Part over the relationship snapshot', async () => {
  const result = await resolvePartSelectionRoots({
    snapshot: {
      parts: [{ ID: 3, name: 'Snapshot Part', sequence: 'ATGC' }],
    },
    rootPartIDs: [3],
    suppliedParts: [{ ID: 3, name: 'Current Part', sequence: 'GG' }],
    client: { get: async () => assert.fail('request should not run') },
  });

  assert.equal(result.parts[0].name, 'Current Part');
});

test('deduplicates and numerically sorts root Part IDs', async () => {
  const result = await resolvePartSelectionRoots({
    snapshot: {
      parts: [
        { ID: 10, name: 'Part 10' },
        { ID: 2, name: 'Part 2' },
      ],
    },
    rootPartIDs: [10, '2', 2],
    suppliedParts: [],
    client: { get: async () => assert.fail('request should not run') },
  });

  assert.deepEqual(result.parts.map(part => part.ID), [2, 10]);
});

test('records a root Part failure instead of fabricating data', async () => {
  const result = await resolvePartSelectionRoots({
    snapshot: { parts: [] },
    rootPartIDs: [99],
    suppliedParts: [],
    client: {
      async get() {
        throw new Error('HTTP 500');
      },
    },
  });

  assert.deepEqual(result.parts, []);
  assert.deepEqual(result.failures, [{ ID: 99, error: 'HTTP 500' }]);
});

test('stops before requests when cancelled', async () => {
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    resolvePartSelectionRoots({
      snapshot: { parts: [] },
      rootPartIDs: [8],
      suppliedParts: [],
      client: { get: async () => ({ data: { ID: 8 } }) },
      signal: controller.signal,
    }),
    error => error.name === 'AbortError',
  );
});
