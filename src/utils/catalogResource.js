import axios from 'axios';
import { reactive } from 'vue';

export function catalogParameters(entity, query) {
  const dated = entity === 'method' || entity === 'experiment';
  const params = { pageIndex: query.page, pageSize: query.pageSize,
    sortBy: query.sortBy || (dated ? 'date' : 'ID'), sortOrder: query.sortOrder || (dated ? 'desc' : 'asc') };
  for (const key of ['filter', 'searchField', 'searchText', 'dateFrom', 'dateTo', 'propertyFilter', 'environmentFilter', 'hosts', 'types']) {
    if (query[key]?.length) params[key] = query[key];
  }
  if (entity === 'part' && query.type) params.partType = query.type;
  return params;
}

/** One page request, with cancellation, stale-response protection and a bounded session cache. */
export function createCatalogResource(entity, { client = axios } = {}) {
  const state = reactive({ items: [], total: null, loading: false, error: null });
  const cache = new Map();
  let controller, generation = 0;
  function cancel() { generation++; controller?.abort(); controller = null; state.loading = false; }
  function invalidate() { cancel(); cache.clear(); state.items = []; state.total = null; state.error = null; }
  async function load(query, { refresh = false } = {}) {
    cancel();
    const run = generation;
    const params = catalogParameters(entity, query), key = JSON.stringify(params);
    const cached = cache.get(key);
    state.error = null;
    if (!refresh && cached && Date.now() - cached.at < 60000) {
      state.items = cached.items; state.total = cached.total; return;
    }
    const request = new AbortController(); controller = request;
    state.items = []; state.total = null; state.loading = true;
    try {
      const { data } = await client.get(`/api/${entity}/view`, {
        params, paramsSerializer: { indexes: null }, signal: request.signal, timeout: 15000,
      });
      if (run !== generation || request.signal.aborted) return;
      const total = data.pagination?.itemCount;
      if (!Array.isArray(data.items) || !Number.isSafeInteger(total) || total < 0)
        throw new Error('Invalid catalog response');
      state.items = data.items; state.total = total;
      cache.set(key, { items: data.items, total, at: Date.now() });
      if (cache.size > 8) cache.delete(cache.keys().next().value);
    } catch (error) {
      if (run !== generation || request.signal.aborted) return;
      state.error = error;
    } finally {
      if (run === generation) { state.loading = false; controller = null; }
    }
  }
  return { state, load, cancel, invalidate };
}
