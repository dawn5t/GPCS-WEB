import assert from 'node:assert/strict';
import test from 'node:test';

import JSZip from 'jszip';

import {
  buildExportFiles,
  createCsv,
  createExportArchive,
  createFasta,
} from '../src/utils/gpcsExportFiles.js';

function createCompleteSnapshot() {
  return {
    source: windowOriginForTests,
    startedAt: '2026-07-15T00:00:00.000Z',
    finishedAt: '2026-07-15T00:00:01.000Z',
    settings: {
      pageSize: 100,
      concurrency: 4,
      retries: 3,
      requestTimeoutMs: 30000,
    },
    pagination: {
      experimentPagesFetched: 1,
      contextPagesFetched: 1,
    },
    expected: {
      experiments: 1,
      contexts: 1,
    },
    listed: {
      experiments: 1,
      contexts: 1,
    },
    requested: {
      experiments: 1,
      contexts: 1,
      methods: 0,
      parts: 1,
    },
    experiments: [
      {
        ID: 1,
        name: 'Example',
        date: '2026-07-15',
        author: 'Tester',
        methodID: null,
        globalEnvironment: [],
        references: [],
        records: [
          {
            ID: 10,
            sampleID: 5,
            name: 'OD600',
            value: 0.2,
            unit: '',
            contextID: 2,
            partIDs: [3],
            environment: [],
          },
        ],
      },
    ],
    records: [
      {
        experimentID: 1,
        experimentName: 'Example',
        recordID: 10,
        recordIndex: 1,
        sampleID: 5,
        name: 'OD600',
        value: 0.2,
        unit: '',
        contextID: 2,
        contextName: 'Ctx',
        contextType: 'replication',
        contextHost: 'E. coli',
        partIDs: [3],
        environment: [],
      },
    ],
    contexts: [
      {
        ID: 2,
        name: 'Ctx',
        type: 'replication',
        host: 'E. coli',
        unit: {},
        references: [],
      },
    ],
    methods: [],
    parts: [
      {
        ID: 3,
        name: 'Part, 3',
        functionality: 'CDS',
        sequence: 'ATGC',
        insertStart: 0,
        insertStop: 4,
        references: [],
        properties: {},
      },
    ],
    referenced: {
      contextIDs: ['2'],
      methodIDs: [],
      partIDs: ['3'],
      externalReferences: [],
    },
    failures: {
      experimentList: [],
      experiments: [],
      contextList: [],
      contexts: [],
      recordContexts: [],
      methods: [],
      parts: [],
      sequences: [],
    },
    logs: ['Export started'],
  };
}

const windowOriginForTests = 'http://example.test';

test('CSV uses a BOM and escapes commas, quotes, and newlines', () => {
  const csv = createCsv(['name', 'note'], [
    { name: 'Part, 3', note: 'line 1\n"line 2"' },
  ]);

  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /"Part, 3"/);
  assert.match(csv, /"line 1\n""line 2"""/);
});

test('FASTA includes the Part ID and name', () => {
  const fasta = createFasta(createCompleteSnapshot().parts);

  assert.equal(fasta, '>part|3|Part, 3\nATGC\n');
});

test('a complete snapshot produces every required file', () => {
  const { files, manifest } = buildExportFiles(createCompleteSnapshot());

  assert.equal(manifest.status, 'COMPLETE');
  assert.deepEqual([...files.keys()].sort(), [
    'contexts.csv',
    'contexts.json',
    'experiments.csv',
    'experiments.json',
    'export.log',
    'manifest.json',
    'methods.csv',
    'methods.json',
    'parts.csv',
    'parts.json',
    'records.csv',
    'sequences.fasta',
  ]);
  assert.match(files.get('records.csv'), /contextName/);
  assert.match(files.get('methods.csv'), /^\uFEFFID,name,date,author,operations,references/m);
  assert.equal(manifest.counts.records, 1);
  assert.equal(manifest.counts.sequences, 1);
  assert.equal(manifest.limitations.length, 4);
});

test('a failed detail creates an INCOMPLETE ZIP archive', async () => {
  const snapshot = createCompleteSnapshot();
  snapshot.failures.parts.push({
    ID: 1219,
    error: 'HTTP 500 Internal Server Error',
  });

  const result = await createExportArchive(snapshot, {
    outputType: 'uint8array',
    timestamp: '20260715-120000',
  });

  assert.equal(
    result.fileName,
    'GPCS-experiment-export-INCOMPLETE-20260715-120000.zip',
  );
  const zip = await JSZip.loadAsync(result.data);
  const manifest = JSON.parse(await zip.file('manifest.json').async('string'));
  assert.equal(manifest.status, 'INCOMPLETE');
  assert.deepEqual(manifest.failures.parts, snapshot.failures.parts);
});

test('a missing requested Part is INCOMPLETE even without a request error', () => {
  const snapshot = createCompleteSnapshot();
  snapshot.parts = [];

  const { manifest } = buildExportFiles(snapshot);

  assert.equal(manifest.status, 'INCOMPLETE');
  assert.equal(manifest.counts.exportedParts, 0);
});
