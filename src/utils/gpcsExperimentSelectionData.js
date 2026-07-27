import {
  compareGpcsIDs,
  normalizeGpcsID,
} from './gpcsRecordIdentity.js';

function sortedUniqueIDs(values) {
  return [...new Set(
    (values ?? []).map(normalizeGpcsID).filter(Boolean),
  )].sort(compareGpcsIDs);
}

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

function detailMap(snapshotItems, suppliedItems, {
  requireRecords = false,
} = {}) {
  const result = new Map();
  for (const item of snapshotItems ?? []) {
    const ID = normalizeGpcsID(item?.ID);
    if (ID !== null && (!requireRecords || Array.isArray(item.records)))
      result.set(ID, item);
  }
  for (const item of suppliedItems ?? []) {
    const ID = normalizeGpcsID(item?.ID);
    if (ID !== null && (!requireRecords || Array.isArray(item.records)))
      result.set(ID, item);
  }
  return result;
}

async function resolveDetails({
  IDs,
  itemsByID,
  entityName,
  urlPrefix,
  client,
  signal,
  concurrency,
  onProgress,
}) {
  const missingIDs = IDs.filter(ID => !itemsByID.has(ID));
  const failures = [];
  let nextIndex = 0;
  let completed = IDs.length - missingIDs.length;

  onProgress({
    stage: entityName.toLowerCase(),
    completed,
    total: IDs.length,
  });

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
          `${urlPrefix}/${encodeURIComponent(ID)}`,
          { signal },
        );
        throwIfAborted(signal);
        if (!response?.data)
          throw new Error(`${entityName} detail response is empty`);
        itemsByID.set(ID, response.data);
      } catch (error) {
        if (
          error?.name === 'AbortError' ||
          error?.code === 'ERR_CANCELED' ||
          signal?.aborted
        ) {
          throwIfAborted(signal);
          throw error;
        }
        failures.push({
          ID: serializableID(ID),
          error: errorMessage(error),
        });
      } finally {
        completed += 1;
        onProgress({
          stage: entityName.toLowerCase(),
          completed,
          total: IDs.length,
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
    items: IDs
      .filter(ID => itemsByID.has(ID))
      .map(ID => itemsByID.get(ID)),
    failures: failures.sort((left, right) =>
      compareGpcsIDs(left.ID, right.ID)),
  };
}

export async function resolveExperimentSelectionData({
  snapshot,
  rootExperimentIDs,
  suppliedExperiments = [],
  suppliedContexts = [],
  suppliedMethods = [],
  suppliedParts = [],
  includeRelatedData = true,
  client,
  signal,
  concurrency = 4,
  onProgress = () => {},
}) {
  throwIfAborted(signal);
  const rootIDs = sortedUniqueIDs(rootExperimentIDs);
  const experimentResult = await resolveDetails({
    IDs: rootIDs,
    itemsByID: detailMap(
      snapshot?.experiments,
      suppliedExperiments,
      { requireRecords: true },
    ),
    entityName: 'Experiment',
    urlPrefix: '/api/experiment/detail',
    client,
    signal,
    concurrency,
    onProgress,
  });

  const contextIDs = includeRelatedData
    ? sortedUniqueIDs(experimentResult.items.flatMap(experiment =>
        (experiment.records ?? []).map(record => record.contextID)))
    : [];
  const methodIDs = includeRelatedData
    ? sortedUniqueIDs(experimentResult.items.map(experiment =>
        experiment.methodID))
    : [];
  const partIDs = includeRelatedData
    ? sortedUniqueIDs(experimentResult.items.flatMap(experiment =>
        (experiment.records ?? []).flatMap(record => record.partIDs ?? [])))
    : [];

  const emptyResult = { items: [], failures: [] };
  const [contextResult, methodResult, partResult] = includeRelatedData
    ? await Promise.all([
        resolveDetails({
          IDs: contextIDs,
          itemsByID: detailMap(snapshot?.contexts, suppliedContexts),
          entityName: 'Context',
          urlPrefix: '/api/context/detail',
          client,
          signal,
          concurrency,
          onProgress,
        }),
        resolveDetails({
          IDs: methodIDs,
          itemsByID: detailMap(snapshot?.methods, suppliedMethods),
          entityName: 'Method',
          urlPrefix: '/api/method/detail',
          client,
          signal,
          concurrency,
          onProgress,
        }),
        resolveDetails({
          IDs: partIDs,
          itemsByID: detailMap(snapshot?.parts, suppliedParts),
          entityName: 'Part',
          urlPrefix: '/api/part/detail',
          client,
          signal,
          concurrency,
          onProgress,
        }),
      ])
    : [emptyResult, emptyResult, emptyResult];

  throwIfAborted(signal);
  return {
    rootExperimentIDs: rootIDs,
    experiments: experimentResult.items,
    contexts: contextResult.items,
    methods: methodResult.items,
    parts: partResult.items,
    referenced: {
      contextIDs,
      methodIDs,
      partIDs,
    },
    failures: {
      experimentList: [],
      experiments: experimentResult.failures,
      contextList: [],
      contexts: contextResult.failures,
      recordContexts: [],
      methods: methodResult.failures,
      parts: partResult.failures,
      sequences: [],
    },
  };
}
