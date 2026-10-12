const CATALOG_TYPES = new Set(['Promoter', 'RBS', 'CDS', 'Terminator']);

function queryText(value) {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' || typeof first === 'number'
    ? String(first).trim()
    : '';
}

/** Keep legacy filter grammar opaque: only the route's outer whitespace changes. */
export function normalizeCatalogQuery(query = {}) {
  const source = query || {};
  const filter = queryText(source.filter);
  const q = queryText(source.q);
  const type = queryText(source.type);
  const page = Number(queryText(source.page));
  const pageSize = Number(queryText(source.pageSize));
  return {
    filter: filter || (q ? 'name#' + q : ''),
    propertyFilter: queryText(source.propertyFilter),
    type: CATALOG_TYPES.has(type) ? type : '',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    pageSize: pageSize === 50 ? 50 : 20,
  };
}

/** Omit defaults so equivalent catalog states have one canonical route query. */
export function buildCatalogQuery(state = {}) {
  const normalized = normalizeCatalogQuery(state);
  const query = {};
  for (const field of ['filter', 'propertyFilter', 'type']) {
    if (normalized[field]) query[field] = normalized[field];
  }
  if (normalized.page > 1) query.page = String(normalized.page);
  if (normalized.pageSize === 50) query.pageSize = '50';
  return query;
}

export function combineCatalogFilter(state = {}) {
  const { filter, type } = normalizeCatalogQuery(state);
  if (!type) return filter;
  return [filter, 'functionality#' + type].filter(Boolean).join(',');
}

/** Return null when the simple search controls cannot faithfully show a filter. */
export function parseCatalogSearch(filter) {
  const text = queryText(filter);
  if (!text || text.includes(',')) return null;
  const match = text.match(/^(ID=|name#|functionality#|sequence#)([\s\S]+)$/);
  if (!match) return null;
  return { field: match[1].slice(0, -1), value: match[2] };
}
