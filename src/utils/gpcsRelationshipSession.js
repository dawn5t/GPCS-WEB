import { collectGpcsExport } from './gpcsDataExport.js';
import { buildManifest } from './gpcsExportFiles.js';
import { buildGpcsRelationshipIndex } from './gpcsRelationshipIndex.js';

const EMPTY_PROGRESS = Object.freeze({
  stage: '',
  completed: 0,
  total: 0,
  counts: {},
  message: '',
});

function initialState() {
  return {
    status: 'idle',
    progress: { ...EMPTY_PROGRESS },
    result: null,
    error: null,
  };
}

export function createGpcsRelationshipSession({
  collect = collectGpcsExport,
  buildIndex = buildGpcsRelationshipIndex,
  makeManifest = buildManifest,
  now = () => new Date(),
} = {}) {
  let state = initialState();
  let activeRun = null;
  const listeners = new Set();

  function publish(patch) {
    state = { ...state, ...patch };
    for (const listener of listeners)
      listener(state);
  }

  function load({ client } = {}) {
    if (state.result)
      return Promise.resolve(state.result);
    if (activeRun)
      return activeRun.promise;

    const run = {
      controller: new AbortController(),
      promise: null,
    };
    activeRun = run;
    publish({
      status: 'loading',
      progress: { ...EMPTY_PROGRESS },
      result: null,
      error: null,
    });

    const updateProgress = progress => {
      if (activeRun !== run)
        return;
      publish({
        progress: {
          stage: progress.stage ?? '',
          completed: progress.completed ?? 0,
          total: progress.total ?? 0,
          counts: { ...(progress.counts ?? {}) },
          message: progress.message ?? '',
        },
      });
    };

    let collectionPromise;
    try {
      collectionPromise = collect({
        client,
        signal: run.controller.signal,
        onProgress: updateProgress,
      });
    } catch (error) {
      collectionPromise = Promise.reject(error);
    }

    run.promise = Promise.resolve(collectionPromise)
      .then(snapshot => {
        const index = buildIndex(snapshot);
        const manifest = makeManifest(snapshot);
        const result = {
          snapshot,
          index,
          manifest,
          loadedAt: snapshot.finishedAt ?? now().toISOString(),
        };
        if (activeRun === run) {
          const complete = manifest.status === 'COMPLETE' &&
            index.diagnostics.length === 0;
          publish({
            status: complete ? 'ready' : 'ready-incomplete',
            result,
            error: null,
          });
        }
        return result;
      })
      .catch(error => {
        if (activeRun === run) {
          publish({
            status: error?.name === 'AbortError' ? 'cancelled' : 'failed',
            result: null,
            error: error?.name === 'AbortError' ? null : error,
          });
        }
        throw error;
      })
      .finally(() => {
        if (activeRun === run)
          activeRun = null;
      });

    return run.promise;
  }

  function cancel() {
    activeRun?.controller.abort();
  }

  function reset() {
    const run = activeRun;
    activeRun = null;
    run?.controller.abort();
    publish(initialState());
  }

  function subscribe(listener) {
    listeners.add(listener);
    listener(state);
    return () => listeners.delete(listener);
  }

  return {
    load,
    cancel,
    reset,
    subscribe,
    getState: () => state,
  };
}

export const gpcsRelationshipSession = createGpcsRelationshipSession();
