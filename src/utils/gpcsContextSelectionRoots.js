import {
  compareGpcsIDs,
  normalizeGpcsID,
} from './gpcsRecordIdentity.js';

function serializableID(value) {
  const number = Number(value);
  return Number.isFinite(number) && String(number) === String(value)
    ? number
    : value;
}

function errorMessage(error) {
  if (error?.response?.status) {
    const suffix = error.response.statusText || error.message || '';
    return `HTTP ${error.response.status}${suffix ? ` ${suffix}` : ''}`;
  }
  return error?.message ?? String(error);
}

function throwIfAborted(signal) {
  if (!signal?.aborted)
    return;
  const error = new Error('Selection cancelled');
  error.name = 'AbortError';
  throw error;
}

function sortedRootIDs(values) {
  return [...new Set(
    (values ?? []).map(normalizeGpcsID).filter(Boolean),
  )].sort(compareGpcsIDs);
}

export async function resolveContextSelectionRoots({
  snapshot,
  rootContextIDs,
  suppliedContexts = [],
  client,
  signal,
  concurrency = 4,
}) {
  throwIfAborted(signal);
  const rootIDs = sortedRootIDs(rootContextIDs);
  const contextsByID = new Map(
    (snapshot?.contexts ?? []).map(context => [
      normalizeGpcsID(context.ID),
      context,
    ]),
  );
  for (const context of suppliedContexts ?? []) {
    const ID = normalizeGpcsID(context?.ID);
    if (ID !== null)
      contextsByID.set(ID, context);
  }

  const missingIDs = rootIDs.filter(ID => !contextsByID.has(ID));
  const failures = [];
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < missingIDs.length) {
      throwIfAborted(signal);
      const index = nextIndex;
      nextIndex += 1;
      const ID = missingIDs[index];
      try {
        if (!client?.get)
          throw new Error('An Axios-compatible client is required');
        const response = await client.get(
          `/api/context/detail/${encodeURIComponent(ID)}`,
          { signal },
        );
        throwIfAborted(signal);
        if (!response?.data)
          throw new Error('Context detail response is empty');
        contextsByID.set(ID, response.data);
      } catch (error) {
        if (error?.name === 'AbortError' || signal?.aborted) {
          throwIfAborted(signal);
          throw error;
        }
        failures.push({
          ID: serializableID(ID),
          error: errorMessage(error),
        });
      }
    }
  }

  const workerCount = Math.min(
    Math.max(1, concurrency),
    Math.max(1, missingIDs.length),
  );
  await Promise.all(
    Array.from({ length: workerCount }, () => worker()),
  );
  throwIfAborted(signal);

  return {
    contexts: rootIDs
      .filter(ID => contextsByID.has(ID))
      .map(ID => contextsByID.get(ID)),
    failures: failures.sort((left, right) =>
      compareGpcsIDs(left.ID, right.ID)),
  };
}
