import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildCatalogQuery,
  combineCatalogFilter,
  normalizeCatalogQuery,
  parseCatalogSearch,
} from '../src/utils/catalogRouteState.js';

test('date sorting and repeated facets survive route round trips without encoding search as an expression', () => {
  const state = normalizeCatalogQuery({searchField: 'name', searchText: 'A,B=1', dateFrom: '2025-01-01',
    dateTo: '2026-01-01', sortBy: 'date', sortOrder: 'desc', hosts: ['Yeast', 'E. coli'], types: ['translation'], page: 2});
  const query = buildCatalogQuery(state);
  assert.equal(query.searchText, 'A,B=1');
  assert.deepEqual(query.hosts, ['Yeast', 'E. coli']);
  assert.equal(query.dateFrom, '2025-01-01');
  assert.deepEqual(normalizeCatalogQuery(query), state);
});

test('empty and null routes have exactly the five catalog defaults', () => {
  const defaults = { filter: '', propertyFilter: '', type: '', page: 1, pageSize: 20 };
  assert.deepEqual(normalizeCatalogQuery(), defaults);
  assert.deepEqual(normalizeCatalogQuery(null), defaults);
  assert.deepEqual(normalizeCatalogQuery({ unrelated: 'ignored' }), defaults);
  assert.deepEqual(buildCatalogQuery(defaults), {});
});

test('route arrays use only their first value and trim outer whitespace', () => {
  assert.deepEqual(normalizeCatalogQuery({
    filter: [' name#启动子 #宿主=E.coli ', 'ID=ignored'],
    propertyFilter: [' strength>=2,host#E.coli ', 'ignored'],
    type: [' RBS ', 'CDS'], page: [' 3 ', '9'], pageSize: [' 50 ', '20'],
  }), {
    filter: 'name#启动子 #宿主=E.coli', propertyFilter: 'strength>=2,host#E.coli',
    type: 'RBS', page: 3, pageSize: 50,
  });
  assert.deepEqual(normalizeCatalogQuery({ filter: [], type: [null, 'CDS'], page: [] }),
    normalizeCatalogQuery());
});

test('page rejects nonpositive, fractional, unsafe, and nonnumeric values', () => {
  for (const page of ['0', '-2', '1.5', 'NaN', 'Infinity', 'garbage',
    '9007199254740992', '1e100', null, {}, true]) {
    assert.equal(normalizeCatalogQuery({ page }).page, 1, String(page));
  }
  assert.equal(normalizeCatalogQuery({ page: '9007199254740991' }).page,
    Number.MAX_SAFE_INTEGER);
  assert.equal(normalizeCatalogQuery({ page: 4 }).page, 4);
});

test('page size is restricted to 20 or 50 and type to the four supported values', () => {
  for (const pageSize of ['10', '100', '20.5', '', null]) {
    assert.equal(normalizeCatalogQuery({ pageSize }).pageSize, 20);
  }
  assert.equal(normalizeCatalogQuery({ pageSize: '20' }).pageSize, 20);
  assert.equal(normalizeCatalogQuery({ pageSize: 50 }).pageSize, 50);
  for (const type of ['Promoter', 'RBS', 'CDS', 'Terminator']) {
    assert.equal(normalizeCatalogQuery({ type }).type, type);
  }
  for (const type of ['promoter', 'Other', 'All', 'CDS,RBS']) {
    assert.equal(normalizeCatalogQuery({ type }).type, '');
  }
});

test('legacy compound filters and property filters survive canonical serialization', () => {
  const filter = 'name#启动子,ID>=42,functionality#Promoter,sequence@ATGC';
  const propertyFilter = 'host#E.coli,strength>=1.25';
  assert.deepEqual(buildCatalogQuery({ filter, propertyFilter, page: 2, pageSize: 50 }), {
    filter, propertyFilter, page: '2', pageSize: '50',
  });
  assert.equal(normalizeCatalogQuery({ filter }).filter, filter);
});

test('q is a name-search fallback and never replaces an existing legacy filter', () => {
  assert.equal(normalizeCatalogQuery({ q: [' 启动子#host=E.coli ', 'ignored'] }).filter,
    'name#启动子#host=E.coli');
  assert.equal(normalizeCatalogQuery({ filter: ' ', q: ' pTac ' }).filter, 'name#pTac');
  assert.equal(normalizeCatalogQuery({ filter: 'ID=42', q: 'pTac' }).filter, 'ID=42');
  assert.deepEqual(buildCatalogQuery({ q: ' pTac ' }), { filter: 'name#pTac' });
});

test('canonical routes round-trip without adding defaults or retaining unrelated keys', () => {
  const state = normalizeCatalogQuery({
    filter: ' name#Pλ ', propertyFilter: 'host#E.coli', type: 'CDS',
    page: '003', pageSize: '50', unrelated: 'discard',
  });
  const query = buildCatalogQuery(state);
  assert.deepEqual(query, {
    filter: 'name#Pλ', propertyFilter: 'host#E.coli', type: 'CDS', page: '3', pageSize: '50',
  });
  assert.deepEqual(normalizeCatalogQuery(query), state);
  assert.deepEqual(buildCatalogQuery(normalizeCatalogQuery(query)), query);
});

test('independent history entries restore their own defaults on back and forward', () => {
  const first = Object.freeze({ filter: 'ID=12', page: '3', pageSize: '50' });
  const second = Object.freeze({ type: 'Promoter' });
  const snapshot = normalizeCatalogQuery(first);
  assert.deepEqual(normalizeCatalogQuery(second), {
    filter: '', propertyFilter: '', type: 'Promoter', page: 1, pageSize: 20,
  });
  assert.deepEqual(normalizeCatalogQuery(first), snapshot);
  snapshot.filter = 'mutated local controls';
  assert.equal(normalizeCatalogQuery(first).filter, 'ID=12');
  assert.deepEqual(normalizeCatalogQuery(second), normalizeCatalogQuery(buildCatalogQuery(second)));
});

test('type filtering appends one criterion without discarding legacy criteria', () => {
  assert.equal(combineCatalogFilter({ type: 'RBS' }), 'functionality#RBS');
  assert.equal(combineCatalogFilter({ filter: 'ID=12' }), 'ID=12');
  assert.equal(combineCatalogFilter({ filter: 'ID=12', type: 'Other' }), 'ID=12');
  assert.equal(combineCatalogFilter({ filter: 'name#Pλ,sequence@ATGC', type: 'Promoter' }),
    'name#Pλ,sequence@ATGC,functionality#Promoter');
  assert.equal(combineCatalogFilter(), '');
});

test('simple search parser preserves punctuation and Unicode in supported values', () => {
  const cases = [
    ['ID=BBa=1#host', { field: 'ID', value: 'BBa=1#host' }],
    ['name#启动子#host=E.coli (K-12)', { field: 'name', value: '启动子#host=E.coli (K-12)' }],
    ['functionality#Promoter', { field: 'functionality', value: 'Promoter' }],
    ['sequence#ATGC', { field: 'sequence', value: 'ATGC' }],
  ];
  for (const [filter, expected] of cases) assert.deepEqual(parseCatalogSearch(filter), expected);
});

test('complex or unsupported filters are never projected into lossy search controls', () => {
  for (const filter of ['', null, 'name#', 'ID#12', 'name=pTac', 'host#E.coli',
    'ID>=12', 'name#pTac,functionality#Promoter', 'name#one,two', 'sequence@ATGC']) {
    assert.equal(parseCatalogSearch(filter), null, String(filter));
  }
});
