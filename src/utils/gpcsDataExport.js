function createAbortError() {
  const error = new Error('Export cancelled');
  error.name = 'AbortError';
  return error;
}

function throwIfAborted(signal) {
  if (signal?.aborted)
    throw createAbortError();
}

function stringID(value) {
  if (value === null || value === undefined || value === '')
    return null;
  return String(value);
}

function compareIDs(left, right) {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber))
    return leftNumber - rightNumber;
  return String(left).localeCompare(String(right));
}

function sortedIDs(values) {
  return [...new Set(values.map(stringID).filter(Boolean))].sort(compareIDs);
}

function errorMessage(error) {
  if (error?.response?.status) {
    const statusText = error.response.statusText || error.message || '';
    return `HTTP ${error.response.status}${statusText ? ` ${statusText}` : ''}`;
  }
  return error?.message || String(error);
}

function isRetryable(error) {
  const status = error?.response?.status;
  if (!status)
    return true;
  return status === 408 || status === 429 || status >= 500;
}

function delay(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    throwIfAborted(signal);
    const timeoutID = setTimeout(resolve, milliseconds);
    signal?.addEventListener('abort', () => {
      clearTimeout(timeoutID);
      reject(createAbortError());
    }, { once: true });
  });
}

async function requestJson(client, url, {
  params,
  retries,
  requestTimeoutMs,
  signal,
  log,
}) {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    throwIfAborted(signal);
    try {
      const response = await client.get(url, {
        params,
        signal,
        timeout: requestTimeoutMs,
      });
      return response.data;
    } catch (error) {
      if (signal?.aborted || error?.code === 'ERR_CANCELED' || error?.name === 'AbortError')
        throw createAbortError();
      if (attempt >= retries || !isRetryable(error))
        throw error;
      log(`Retry ${attempt + 1}/${retries} for ${url}: ${errorMessage(error)}`);
      await delay(Math.min(250 * (attempt + 1), 1000), signal);
    }
  }
  throw new Error(`Request loop ended unexpectedly for ${url}`);
}

async function mapConcurrent(values, concurrency, mapper, signal) {
  const results = new Array(values.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      throwIfAborted(signal);
      const index = nextIndex;
      nextIndex += 1;
      if (index >= values.length)
        return;
      results[index] = await mapper(values[index], index);
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), Math.max(1, values.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

async function collectList({
  client,
  entityName,
  url,
  pageSize,
  retries,
  requestTimeoutMs,
  signal,
  log,
  onPage,
}) {
  const itemsByID = new Map();
  let expectedCount = null;
  let pagesFetched = 0;

  for (let pageIndex = 1; ; pageIndex += 1) {
    const response = await requestJson(client, url, {
      params: { pageIndex, pageSize },
      retries,
      requestTimeoutMs,
      signal,
      log,
    });
    pagesFetched += 1;
    const items = Array.isArray(response?.items) ? response.items : [];
    const pageExpectedCount = Number(response?.pagination?.itemCount);
    if (!Number.isInteger(pageExpectedCount) || pageExpectedCount < 0)
      throw new Error(`${entityName} list did not provide a valid pagination.itemCount`);
    if (expectedCount === null)
      expectedCount = pageExpectedCount;
    else if (expectedCount !== pageExpectedCount)
      throw new Error(`${entityName} list itemCount changed from ${expectedCount} to ${pageExpectedCount}`);

    const previousSize = itemsByID.size;
    for (const item of items) {
      const ID = stringID(item?.ID);
      if (ID)
        itemsByID.set(ID, item);
    }
    onPage?.({ pageIndex, collected: itemsByID.size, expectedCount });

    if (itemsByID.size >= expectedCount)
      break;
    if (items.length === 0)
      throw new Error(`${entityName} list ended at ${itemsByID.size}/${expectedCount} items`);
    if (itemsByID.size === previousSize)
      throw new Error(`${entityName} page ${pageIndex} added no unique IDs`);
  }

  if (itemsByID.size !== expectedCount) {
    throw new Error(
      `${entityName} list count changed during export: collected ${itemsByID.size}, expected ${expectedCount}`,
    );
  }

  return {
    items: [...itemsByID.values()].sort((left, right) => compareIDs(left.ID, right.ID)),
    expectedCount,
    pagesFetched,
  };
}

function walkUnit(unit, visitor) {
  if (!unit || typeof unit !== 'object')
    return;
  visitor(unit);
  if (Array.isArray(unit.subunits)) {
    for (const subunit of unit.subunits)
      walkUnit(subunit, visitor);
  }
}

function explicitInternalPartReference(reference) {
  if (!reference || typeof reference !== 'object')
    return false;
  return String(reference.namespace ?? '').toLowerCase() === 'part' &&
    String(reference.type ?? '').toLowerCase() === 'internal' &&
    stringID(reference.ID) !== null;
}

function externalLabDatabaseReference(reference) {
  if (!reference || typeof reference !== 'object')
    return false;
  const database = String(reference.database ?? '').toLowerCase();
  const link = String(reference.link ?? '').toLowerCase();
  return database === 'labdatabase' || link.includes('/labdatabase/');
}

export function collectInternalPartIDs(contexts) {
  const IDs = [];
  for (const context of contexts) {
    walkUnit(context?.unit, unit => {
      for (const reference of unit.references ?? []) {
        if (explicitInternalPartReference(reference))
          IDs.push(reference.ID);
      }
    });
  }
  return sortedIDs(IDs);
}

export function collectExternalReferences(contexts) {
  const references = new Map();
  for (const context of contexts) {
    const inspect = reference => {
      if (!externalLabDatabaseReference(reference))
        return;
      const key = [context.ID, reference.database, reference.namespace, reference.ID, reference.link].join('|');
      references.set(key, { contextID: context.ID, ...reference });
    };
    for (const reference of context.references ?? [])
      inspect(reference);
    walkUnit(context.unit, unit => {
      for (const reference of unit.references ?? [])
        inspect(reference);
    });
  }
  return [...references.values()];
}

function collectRecordContextIDs(experiments) {
  return sortedIDs(experiments.flatMap(experiment =>
    (experiment.records ?? []).map(record => record.contextID)));
}

function collectRecordPartIDs(experiments) {
  return sortedIDs(experiments.flatMap(experiment =>
    (experiment.records ?? []).flatMap(record => record.partIDs ?? [])));
}

function collectMethodIDs(experiments) {
  return sortedIDs(experiments.map(experiment => experiment.methodID));
}

export function flattenRecords(experiments, contextsByID, suppliedPositions = null) {
  const records = [];
  for (const experiment of experiments) {
    for (const [index, record] of (experiment.records ?? []).entries()) {
      const context = record.contextID === null || record.contextID === undefined
        ? null
        : contextsByID.get(String(record.contextID));
      records.push({
        experimentID: experiment.ID,
        experimentName: experiment.name,
        recordID: record.ID,
        recordIndex: suppliedPositions?.get(experiment.ID)?.[index] ?? index + 1,
        sampleID: record.sampleID,
        name: record.name,
        value: record.value,
        unit: record.unit,
        contextID: record.contextID,
        contextName: context?.name ?? '',
        contextType: context?.type ?? '',
        contextHost: context?.host ?? '',
        partIDs: record.partIDs ?? [],
        environment: record.environment ?? [],
      });
    }
  }
  return records;
}

function emptyFailures() {
  return {
    experimentList: [],
    experiments: [],
    contextList: [],
    contexts: [],
    recordContexts: [],
    methods: [],
    parts: [],
    sequences: [],
  };
}

async function loadDetails({
  IDs,
  entityName,
  urlForID,
  failureList,
  client,
  concurrency,
  retries,
  requestTimeoutMs,
  signal,
  log,
  onProgress,
  counts,
}) {
  let completed = 0;
  const results = await mapConcurrent(IDs, concurrency, async ID => {
    try {
      const value = await requestJson(client, urlForID(ID), {
        retries,
        requestTimeoutMs,
        signal,
        log,
      });
      return value;
    } catch (error) {
      if (error.name === 'AbortError')
        throw error;
      const failure = { ID: Number.isNaN(Number(ID)) ? ID : Number(ID), error: errorMessage(error) };
      failureList.push(failure);
      log(`${entityName} ${ID} failed: ${failure.error}`);
      return null;
    } finally {
      completed += 1;
      onProgress({
        stage: entityName.toLowerCase(),
        completed,
        total: IDs.length,
        counts: { ...counts },
        message: `Loaded ${completed}/${IDs.length} ${entityName} details`,
      });
    }
  }, signal);
  return results.filter(Boolean).sort((left, right) => compareIDs(left.ID, right.ID));
}

export async function collectGpcsExport({
  client,
  pageSize = 100,
  concurrency = 4,
  retries = 3,
  requestTimeoutMs = 30000,
  signal,
  onProgress = () => {},
  now = () => new Date(),
  source = globalThis.location?.origin ?? '',
}) {
  if (!client?.get)
    throw new Error('An Axios-compatible client is required');
  throwIfAborted(signal);

  const startedAt = now().toISOString();
  const logs = [];
  const failures = emptyFailures();
  const counts = {
    experiments: 0,
    records: 0,
    contexts: 0,
    methods: 0,
    parts: 0,
  };
  const log = message => logs.push(`[${now().toISOString()}] ${message}`);
  log('Export started');

  onProgress({ stage: 'experiment-list', completed: 0, total: 0, counts: { ...counts }, message: 'Loading Experiment list' });
  let experimentList;
  try {
    experimentList = await collectList({
      client,
      entityName: 'Experiment',
      url: '/api/experiment/view',
      pageSize,
      retries,
      requestTimeoutMs,
      signal,
      log,
      onPage: page => onProgress({
        stage: 'experiment-list',
        completed: page.collected,
        total: page.expectedCount,
        counts: { ...counts },
        message: `Collected ${page.collected}/${page.expectedCount} Experiments`,
      }),
    });
  } catch (error) {
    if (error.name === 'AbortError')
      throw error;
    failures.experimentList.push({ error: errorMessage(error) });
    throw error;
  }

  const experimentIDs = sortedIDs(experimentList.items.map(item => item.ID));
  const experiments = await loadDetails({
    IDs: experimentIDs,
    entityName: 'Experiment',
    urlForID: ID => `/api/experiment/detail/${encodeURIComponent(ID)}`,
    failureList: failures.experiments,
    client,
    concurrency,
    retries,
    requestTimeoutMs,
    signal,
    log,
    onProgress,
    counts,
  });
  counts.experiments = experiments.length;
  counts.records = experiments.reduce((total, experiment) => total + (experiment.records?.length ?? 0), 0);

  let contextList = { items: [], expectedCount: null, pagesFetched: 0 };
  try {
    contextList = await collectList({
      client,
      entityName: 'Context',
      url: '/api/context/view',
      pageSize,
      retries,
      requestTimeoutMs,
      signal,
      log,
      onPage: page => onProgress({
        stage: 'context-list',
        completed: page.collected,
        total: page.expectedCount,
        counts: { ...counts },
        message: `Collected ${page.collected}/${page.expectedCount} Contexts`,
      }),
    });
  } catch (error) {
    if (error.name === 'AbortError')
      throw error;
    failures.contextList.push({ error: errorMessage(error) });
    log(`Context list failed: ${errorMessage(error)}`);
  }

  const recordContextIDs = collectRecordContextIDs(experiments);
  const listedContextIDs = sortedIDs(contextList.items.map(item => item.ID));
  const contextIDs = sortedIDs([...listedContextIDs, ...recordContextIDs]);
  const contexts = await loadDetails({
    IDs: contextIDs,
    entityName: 'Context',
    urlForID: ID => `/api/context/detail/${encodeURIComponent(ID)}`,
    failureList: failures.contexts,
    client,
    concurrency,
    retries,
    requestTimeoutMs,
    signal,
    log,
    onProgress,
    counts,
  });
  counts.contexts = contexts.length;
  const contextsByID = new Map(contexts.map(context => [String(context.ID), context]));
  for (const ID of recordContextIDs) {
    if (!contextsByID.has(ID)) {
      failures.recordContexts.push({
        ID: Number.isNaN(Number(ID)) ? ID : Number(ID),
        error: 'Referenced Context was not exported',
      });
    }
  }

  const methodIDs = collectMethodIDs(experiments);
  const methods = await loadDetails({
    IDs: methodIDs,
    entityName: 'Method',
    urlForID: ID => `/api/method/detail/${encodeURIComponent(ID)}`,
    failureList: failures.methods,
    client,
    concurrency,
    retries,
    requestTimeoutMs,
    signal,
    log,
    onProgress,
    counts,
  });
  counts.methods = methods.length;

  const partIDs = sortedIDs([
    ...collectRecordPartIDs(experiments),
    ...collectInternalPartIDs(contexts),
  ]);
  const parts = await loadDetails({
    IDs: partIDs,
    entityName: 'Part',
    urlForID: ID => `/api/part/detail/${encodeURIComponent(ID)}`,
    failureList: failures.parts,
    client,
    concurrency,
    retries,
    requestTimeoutMs,
    signal,
    log,
    onProgress,
    counts,
  });
  counts.parts = parts.length;
  for (const part of parts) {
    if (typeof part.sequence !== 'string' || !part.sequence.replace(/\s+/g, '')) {
      failures.sequences.push({
        ID: part.ID,
        error: 'Part sequence is empty',
      });
    }
  }

  const records = flattenRecords(experiments, contextsByID);
  const externalReferences = collectExternalReferences(contexts);
  const finishedAt = now().toISOString();
  log('Export data collection finished');

  return {
    source,
    startedAt,
    finishedAt,
    settings: { pageSize, concurrency, retries, requestTimeoutMs },
    pagination: {
      experimentPagesFetched: experimentList.pagesFetched,
      contextPagesFetched: contextList.pagesFetched,
    },
    expected: {
      experiments: experimentList.expectedCount,
      contexts: contextList.expectedCount,
    },
    listed: {
      experiments: experimentList.items.length,
      contexts: contextList.items.length,
    },
    requested: {
      experiments: experimentIDs.length,
      contexts: contextIDs.length,
      methods: methodIDs.length,
      parts: partIDs.length,
    },
    experiments,
    records,
    contexts,
    methods,
    parts,
    referenced: {
      contextIDs: recordContextIDs,
      methodIDs,
      partIDs,
      externalReferences,
    },
    failures,
    logs,
  };
}
