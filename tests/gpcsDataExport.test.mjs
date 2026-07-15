import assert from 'node:assert/strict';
import test from 'node:test';

import {
  collectGpcsExport,
  collectInternalPartIDs,
} from '../src/utils/gpcsDataExport.js';

function httpError(status, message = `HTTP ${status}`) {
  const error = new Error(message);
  error.response = { status, statusText: message, data: null };
  return error;
}

function createFakeClient(handler) {
  const calls = [];
  return {
    calls,
    async get(url, config = {}) {
      calls.push({ url, config });
      return handler(url, config, calls.length);
    },
  };
}

function basicExperiment() {
  return {
    ID: 1,
    name: 'Experiment 1',
    methodID: 4,
    records: [
      {
        ID: 10,
        sampleID: 100,
        name: 'OD600',
        value: 0.3,
        unit: '',
        contextID: 2,
        partIDs: [3],
        environment: [],
      },
    ],
  };
}

function basicContext() {
  return {
    ID: 2,
    name: 'Context 2',
    type: 'replication',
    host: 'E. coli',
    unit: {
      name: 'root',
      subunits: [
        {
          name: 'nested',
          subunits: [],
          references: [
            {
              type: 'internal',
              ID: '5',
              namespace: 'part',
              database: '',
              link: 'http://example.test/part/5',
            },
          ],
        },
      ],
      references: [],
    },
    references: [
      {
        type: 'database',
        ID: '8039',
        namespace: 'plasmid',
        database: 'LabDatabase',
        link: 'http://10.30.76.2:8080/LabDatabase/plasmid/8039',
      },
    ],
  };
}

function successfulHandler(url, config) {
  if (url === '/api/experiment/view') {
    return {
      data: {
        items: [{ ID: 1, name: 'Experiment 1' }],
        pagination: { itemCount: 1 },
      },
    };
  }
  if (url === '/api/experiment/detail/1')
    return { data: basicExperiment() };
  if (url === '/api/context/view') {
    return {
      data: {
        items: [{ ID: 2, name: 'Context 2' }],
        pagination: { itemCount: 1 },
      },
    };
  }
  if (url === '/api/context/detail/2')
    return { data: basicContext() };
  if (url === '/api/method/detail/4') {
    return {
      data: { ID: 4, name: 'Method 4', operations: [], references: [] },
    };
  }
  if (url === '/api/part/detail/3' || url === '/api/part/detail/5') {
    const ID = Number(url.split('/').at(-1));
    return {
      data: { ID, name: `Part ${ID}`, functionality: 'CDS', sequence: 'ATGC' },
    };
  }
  throw new Error(`Unexpected request: ${url} ${JSON.stringify(config.params ?? {})}`);
}

test('collectInternalPartIDs reads only explicit nested internal Part references', () => {
  const context = basicContext();
  context.unit.references.push({
    type: 'web',
    ID: '999',
    namespace: '',
    link: 'http://example.test/unrelated/999',
  });

  assert.deepEqual(collectInternalPartIDs([context]), ['5']);
});

test('collects multiple pages and deduplicates Experiment IDs', async () => {
  const client = createFakeClient((url, config) => {
    if (url === '/api/experiment/view') {
      if (config.params.pageIndex === 1) {
        return {
          data: {
            items: [{ ID: 1, name: 'Experiment 1' }],
            pagination: { itemCount: 2 },
          },
        };
      }
      return {
        data: {
          items: [
            { ID: 1, name: 'Experiment 1' },
            { ID: 2, name: 'Experiment 2' },
          ],
          pagination: { itemCount: 2 },
        },
      };
    }
    if (url.startsWith('/api/experiment/detail/')) {
      const ID = Number(url.split('/').at(-1));
      return { data: { ID, name: `Experiment ${ID}`, records: [] } };
    }
    if (url === '/api/context/view')
      return { data: { items: [], pagination: { itemCount: 0 } } };
    throw new Error(`Unexpected request: ${url}`);
  });

  const snapshot = await collectGpcsExport({
    client,
    pageSize: 1,
    retries: 0,
  });

  assert.deepEqual(snapshot.experiments.map(item => item.ID), [1, 2]);
  assert.equal(snapshot.pagination.experimentPagesFetched, 2);
  assert.equal(snapshot.listed.experiments, 2);
});

test('loads the union of record and nested Context Parts and unique Methods', async () => {
  const client = createFakeClient(successfulHandler);

  const snapshot = await collectGpcsExport({ client, retries: 0 });

  assert.deepEqual(snapshot.referenced.partIDs, ['3', '5']);
  assert.deepEqual(snapshot.referenced.methodIDs, ['4']);
  assert.deepEqual(snapshot.parts.map(item => String(item.ID)), ['3', '5']);
  assert.equal(snapshot.methods.length, 1);
  assert.equal(snapshot.records[0].contextName, 'Context 2');
  assert.equal(snapshot.requested.parts, 2);
  assert.equal(snapshot.requested.methods, 1);
  assert.equal(
    client.calls.filter(call => call.url === '/api/method/detail/4').length,
    1,
  );
});

test('retains external plasmid references without requesting external URLs', async () => {
  const client = createFakeClient(successfulHandler);

  const snapshot = await collectGpcsExport({ client, retries: 0 });

  assert.equal(snapshot.referenced.externalReferences.length, 1);
  assert.equal(
    snapshot.referenced.externalReferences[0].link,
    'http://10.30.76.2:8080/LabDatabase/plasmid/8039',
  );
  assert.equal(
    client.calls.some(call => call.url.startsWith('http://10.30.76.2')),
    false,
  );
});

test('records Context and Part failures while retaining other data', async () => {
  const client = createFakeClient((url, config) => {
    if (url === '/api/context/detail/2')
      throw httpError(500, 'Internal Server Error');
    if (url === '/api/part/detail/3')
      throw httpError(500, 'Internal Server Error');
    return successfulHandler(url, config);
  });

  const snapshot = await collectGpcsExport({ client, retries: 0 });

  assert.equal(snapshot.failures.contexts.length, 1);
  assert.equal(snapshot.failures.recordContexts.length, 1);
  assert.equal(snapshot.failures.parts.length, 1);
  assert.equal(snapshot.experiments.length, 1);
  assert.equal(snapshot.contexts.length, 0);
  assert.equal(snapshot.parts.length, 0);
});

test('rejects when the Experiment list cannot be acquired', async () => {
  const client = createFakeClient(url => {
    if (url === '/api/experiment/view')
      throw httpError(500, 'Experiment list unavailable');
    throw new Error(`Unexpected request: ${url}`);
  });

  await assert.rejects(
    collectGpcsExport({ client, retries: 0 }),
    /Experiment list unavailable/,
  );
});

test('rejects with AbortError when cancelled before collection', async () => {
  const controller = new AbortController();
  controller.abort();
  const client = createFakeClient(successfulHandler);

  await assert.rejects(
    collectGpcsExport({ client, signal: controller.signal }),
    error => error.name === 'AbortError',
  );
  assert.equal(client.calls.length, 0);
});
