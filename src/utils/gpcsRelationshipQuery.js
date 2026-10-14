const GROUP_COUNTS = Object.freeze({
  part: { 'direct-records': 'directRecords', 'structural-contexts': 'structuralContexts', 'context-records': 'contextRecords' },
  context: { records: 'records', 'structural-parts': 'structuralParts' },
});

function cancelled() {
  const error = new Error('Relationship request was cancelled or invalidated');
  error.name = 'AbortError';
  return error;
}

function validateResponse(data, request) {
  const fail = () => {
    const error = new Error('The server returned an invalid relationship page');
    error.code = 'INVALID_RELATIONSHIP_RESPONSE';
    throw error;
  };
  const countKeys = GROUP_COUNTS[request.entityType];
  if (!data || data.entityType !== request.entityType || data.entityID !== request.ID ||
      data.kind !== request.kind || typeof data.indexVersion !== 'string' || !data.indexVersion ||
      typeof data.partial !== 'boolean' || !Array.isArray(data.items) || !data.counts)
    fail();
  for (const key of Object.values(countKeys)) {
    if (!Number.isSafeInteger(data.counts[key]) || data.counts[key] < 0) fail();
  }
  const page = data.pagination;
  if (!page || page.page !== request.page || page.pageSize !== request.pageSize ||
      !Number.isSafeInteger(page.total) || page.total < 0 ||
      page.total !== data.counts[countKeys[request.kind]] ||
      page.hasMore !== (page.page * page.pageSize < page.total))
    fail();
  const remaining = Math.max(0, page.total - (page.page - 1) * page.pageSize);
  if (data.items.length !== Math.min(page.pageSize, remaining)) fail();
  const keys = new Set();
  for (const item of data.items) {
    if (!item || typeof item !== 'object' || !Array.isArray(item.missing) ||
        item.missing.some(entry => typeof entry !== 'string') ||
        (item.missingPartIDs !== undefined && !Array.isArray(item.missingPartIDs))) fail();
    const key = request.kind === 'structural-contexts' ? item.contextID
      : request.kind === 'structural-parts' ? item.partID : item.key;
    if ((typeof key !== 'string' && typeof key !== 'number') || String(key) === '' ||
        keys.has(String(key))) fail();
    keys.add(String(key));
    if (!request.kind.startsWith('structural-') &&
        (item.experimentID === null || item.experimentID === undefined ||
         !Array.isArray(item.partIDs))) fail();
  }
  return data;
}

/** One query instance belongs to one mounted consumer. No shared or auth-global cache.
 * Cache use requires an explicit dataset identity; callers must recreate the instance
 * when that identity or the authenticated session changes. Without identity, every
 * load contacts the server so inferred origins cannot accidentally identify a dataset.
 */
export function createRelationshipQuery({ client, datasetIdentity } = {}) {
  if (typeof client?.get !== 'function') throw new TypeError('An HTTP client is required');
  const cacheEnabled = typeof datasetIdentity === 'string' && datasetIdentity.trim() !== '';
  const entities = new Map();
  const stateFor = key => {
    if (!entities.has(key)) entities.set(key, {
      epoch: 0, version: null, sequence: 0, appliedSequence: 0, pages: new Map(),
    });
    return entities.get(key);
  };
  return {
    async load({ entityType, ID, kind, page = 1, pageSize = 3, signal } = {}) {
      if (!Object.hasOwn(GROUP_COUNTS, entityType) ||
          !Object.hasOwn(GROUP_COUNTS[entityType], kind) ||
          !['string', 'number'].includes(typeof ID) || String(ID).trim() === '' ||
          !Number.isSafeInteger(page) || page < 1 ||
          !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50)
        throw new TypeError('Invalid relationship query');
      if (signal?.aborted) throw cancelled();
      const normalizedID = String(ID);
      const state = stateFor(JSON.stringify([entityType, normalizedID]));
      const epoch = state.epoch;
      const key = JSON.stringify([datasetIdentity, kind, page, pageSize]);
      if (cacheEnabled && state.pages.has(key))
        return { ...structuredClone(state.pages.get(key)), versionChanged: false };
      const sequence = ++state.sequence;
      const result = await client.get(`/api/${entityType}/${encodeURIComponent(normalizedID)}/relationships`, {
        params: { kind, page, pageSize }, signal,
      });
      if (signal?.aborted || state.epoch !== epoch || sequence < state.appliedSequence) throw cancelled();
      const data = validateResponse(result.data, { entityType, ID: normalizedID, kind, page, pageSize });
      const versionChanged = state.version !== null && state.version !== data.indexVersion;
      if (versionChanged) {
        state.pages.clear();
        // Any concurrent response started before this version was observed is stale.
        state.epoch += 1;
      }
      state.version = data.indexVersion;
      state.appliedSequence = sequence;
      if (cacheEnabled) state.pages.set(key, structuredClone(data));
      return { ...data, versionChanged };
    },
    invalidate({ entityType, ID } = {}) {
      const states = entityType !== undefined && ID !== undefined
        ? [stateFor(JSON.stringify([entityType, String(ID)]))] : [...entities.values()];
      for (const state of states) {
        state.epoch += 1;
        state.version = null;
        state.pages.clear();
      }
    },
  };
}
