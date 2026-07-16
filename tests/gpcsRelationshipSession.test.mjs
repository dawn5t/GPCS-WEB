import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createGpcsRelationshipSession,
} from '../src/utils/gpcsRelationshipSession.js';
import {
  createRelationshipSnapshot,
} from './helpers/gpcsRelationshipFixtures.mjs';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

const fakeClient = { get() {} };

test('reuses one in-flight Promise and one successful snapshot', async () => {
  const pending = deferred();
  let calls = 0;
  const session = createGpcsRelationshipSession({
    collect: () => {
      calls += 1;
      return pending.promise;
    },
  });

  const first = session.load({ client: fakeClient });
  const second = session.load({ client: fakeClient });

  assert.equal(first, second);
  assert.equal(calls, 1);

  pending.resolve(createRelationshipSnapshot());
  const result = await first;

  assert.equal(result.manifest.status, 'COMPLETE');
  assert.equal(session.getState().status, 'ready');
  assert.equal(await session.load({ client: fakeClient }), result);
  assert.equal(calls, 1);
});

test('publishes collection progress and an incomplete result', async () => {
  const states = [];
  const snapshot = createRelationshipSnapshot();
  snapshot.failures.parts.push({ ID: 1219, error: 'HTTP 500' });
  const session = createGpcsRelationshipSession({
    collect: async ({ onProgress }) => {
      onProgress({
        stage: 'part',
        completed: 2,
        total: 3,
        counts: { parts: 2 },
        message: 'Loaded 2/3 Part details',
      });
      return snapshot;
    },
  });
  const unsubscribe = session.subscribe(state => states.push(state));

  await session.load({ client: fakeClient });
  unsubscribe();

  assert.equal(states.some(state => state.progress.stage === 'part'), true);
  assert.equal(session.getState().status, 'ready-incomplete');
  assert.equal(session.getState().result.manifest.failures.parts.length, 1);
});

test('cancels the shared load and allows a clean reload', async () => {
  let calls = 0;
  const session = createGpcsRelationshipSession({
    collect: ({ signal }) => {
      calls += 1;
      if (calls === 2)
        return Promise.resolve(createRelationshipSnapshot());
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          const error = new Error('cancelled');
          error.name = 'AbortError';
          reject(error);
        }, { once: true });
      });
    },
  });

  const first = session.load({ client: fakeClient });
  session.cancel();

  await assert.rejects(first, error => error.name === 'AbortError');
  assert.equal(session.getState().status, 'cancelled');

  const result = await session.load({ client: fakeClient });
  assert.equal(result.manifest.status, 'COMPLETE');
  assert.equal(calls, 2);
});

test('stops publishing state after a subscriber unsubscribes', async () => {
  const states = [];
  const session = createGpcsRelationshipSession({
    collect: async () => createRelationshipSnapshot(),
  });
  const unsubscribe = session.subscribe(state => states.push(state.status));
  unsubscribe();

  await session.load({ client: fakeClient });

  assert.deepEqual(states, ['idle']);
});
