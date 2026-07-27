import assert from 'node:assert/strict';
import test from 'node:test';

import JSZip from 'jszip';

import {
  buildExportFiles,
  buildManifest,
  createCsv,
  createExportArchive,
  createFasta,
} from '../src/utils/gpcsExportFiles.js';
import {
  buildContextExportSelection,
} from '../src/utils/gpcsContextExportSelection.js';
import {
  buildExperimentExportSelection,
} from '../src/utils/gpcsExperimentExportSelection.js';
import { buildPartExportSelection } from '../src/utils/gpcsPartExportSelection.js';
import { buildGpcsRelationshipIndex } from '../src/utils/gpcsRelationshipIndex.js';
import { createRelationshipSnapshot } from './helpers/gpcsRelationshipFixtures.mjs';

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

test('keeps the full export manifest and file name contract unchanged', async () => {
  const snapshot = createCompleteSnapshot();
  const { manifest } = buildExportFiles(snapshot);
  const archive = await createExportArchive(snapshot, {
    outputType: 'uint8array',
    timestamp: '20260723-120000',
  });

  assert.equal(manifest.schemaVersion, 3);
  assert.equal('scope' in manifest, false);
  assert.equal(
    archive.fileName,
    'GPCS-experiment-export-COMPLETE-20260723-120000.zip',
  );
});

test('adds selection scope and relationship coverage to the manifest', () => {
  const snapshot = createCompleteSnapshot();
  const scope = {
    mode: 'selection',
    rootParts: [3],
    relationMode: 'direct',
    includedTypes: [
      'parts', 'sequences', 'records',
      'experiments', 'contexts', 'methods',
    ],
    counts: {
      parts: 1,
      sequences: 1,
      records: 1,
      experiments: 1,
      contexts: 1,
      methods: 0,
    },
  };
  const relationshipCoverage = buildManifest(createCompleteSnapshot());
  const manifest = buildManifest(snapshot, { scope, relationshipCoverage });

  assert.equal(manifest.schemaVersion, 4);
  assert.equal(manifest.status, 'COMPLETE');
  assert.equal(manifest.scope.dataStatus, 'COMPLETE');
  assert.deepEqual(manifest.scope.rootParts, [3]);
  assert.equal(manifest.relationshipCoverage.status, 'COMPLETE');
});

test('omits relationship coverage for a root-only Part archive', async () => {
  const snapshot = createRelationshipSnapshot();
  const selection = buildPartExportSelection({
    snapshot,
    rootPartIDs: [3],
    rootParts: snapshot.parts.filter(part => part.ID === 3),
    includeRelatedData: false,
  });

  const archive = await createExportArchive(selection.snapshot, {
    scope: selection.scope,
    outputType: 'uint8array',
    timestamp: '20260727-120000',
  });

  assert.equal(archive.manifest.schemaVersion, 4);
  assert.equal(archive.manifest.status, 'COMPLETE');
  assert.equal(archive.manifest.scope.dataStatus, 'COMPLETE');
  assert.equal(archive.manifest.scope.relationMode, 'none');
  assert.deepEqual(
    archive.manifest.scope.includedTypes,
    ['parts', 'sequences'],
  );
  assert.equal('relationshipCoverage' in archive.manifest, false);
  assert.equal(
    archive.fileName,
    'GPCS-part-selection-export-COMPLETE-20260727-120000.zip',
  );
});

test('uses schema 5 for a root-only Context selection archive', async () => {
  const snapshot = createRelationshipSnapshot();
  const selection = buildContextExportSelection({
    snapshot,
    rootContextIDs: [2],
    rootContexts: snapshot.contexts,
    includeRelatedData: false,
  });

  const archive = await createExportArchive(selection.snapshot, {
    scope: selection.scope,
    outputType: 'uint8array',
    timestamp: '20260727-130000',
  });

  assert.equal(archive.manifest.schemaVersion, 5);
  assert.equal(archive.manifest.status, 'COMPLETE');
  assert.equal(archive.manifest.scope.rootType, 'context');
  assert.deepEqual(archive.manifest.scope.rootIDs, [2]);
  assert.deepEqual(archive.manifest.scope.includedTypes, ['contexts']);
  assert.equal('relationshipCoverage' in archive.manifest, false);
  assert.equal(
    archive.fileName,
    'GPCS-context-selection-export-COMPLETE-20260727-130000.zip',
  );
});

test('adds scan coverage to a related Context schema 5 archive', async () => {
  const snapshot = createRelationshipSnapshot();
  const selection = buildContextExportSelection({
    snapshot,
    index: buildGpcsRelationshipIndex(snapshot),
    rootContextIDs: [2],
    rootContexts: snapshot.contexts,
  });
  const archive = await createExportArchive(selection.snapshot, {
    scope: selection.scope,
    relationshipCoverage: buildManifest(snapshot),
    outputType: 'uint8array',
    timestamp: '20260727-140000',
  });

  assert.equal(archive.manifest.schemaVersion, 5);
  assert.equal(archive.manifest.status, 'COMPLETE');
  assert.equal(archive.manifest.scope.relationMode, 'direct');
  assert.deepEqual(archive.manifest.scope.relationEvidence, {
    structuralPartIDs: [3, 5],
    recordPartIDs: [3, 4],
  });
  assert.equal(archive.manifest.relationshipCoverage.status, 'COMPLETE');
  assert.equal(
    archive.fileName,
    'GPCS-context-selection-export-COMPLETE-20260727-140000.zip',
  );
});

test('uses schema 5 without scan coverage for Experiment selections', async () => {
  const snapshot = createRelationshipSnapshot();
  const selection = buildExperimentExportSelection({
    selectionData: {
      rootExperimentIDs: [1],
      experiments: snapshot.experiments,
      contexts: snapshot.contexts,
      methods: snapshot.methods,
      parts: snapshot.parts,
      failures: snapshot.failures,
    },
  });
  const archive = await createExportArchive(selection.snapshot, {
    scope: selection.scope,
    outputType: 'uint8array',
    timestamp: '20260727-150000',
  });

  assert.equal(archive.manifest.schemaVersion, 5);
  assert.equal(archive.manifest.status, 'COMPLETE');
  assert.equal(archive.manifest.scope.rootType, 'experiment');
  assert.deepEqual(archive.manifest.scope.rootIDs, [1]);
  assert.deepEqual(
    archive.manifest.scope.includedTypes,
    [
      'experiments', 'records', 'methods',
      'contexts', 'parts', 'sequences',
    ],
  );
  assert.equal('relationshipCoverage' in archive.manifest, false);
  assert.equal(
    archive.fileName,
    'GPCS-experiment-selection-export-COMPLETE-20260727-150000.zip',
  );
});

test('marks a direct Experiment selection incomplete when a reference fails', () => {
  const snapshot = createRelationshipSnapshot();
  const selection = buildExperimentExportSelection({
    selectionData: {
      rootExperimentIDs: [1],
      experiments: snapshot.experiments,
      contexts: snapshot.contexts,
      methods: snapshot.methods,
      parts: [],
      failures: {
        ...snapshot.failures,
        parts: [{ ID: 3, error: 'HTTP 500' }],
      },
    },
  });
  const manifest = buildManifest(selection.snapshot, {
    scope: selection.scope,
  });

  assert.equal(manifest.schemaVersion, 5);
  assert.equal(manifest.status, 'INCOMPLETE');
  assert.equal(manifest.counts.requestedParts, 1);
  assert.equal(manifest.counts.exportedParts, 0);
  assert.equal('relationshipCoverage' in manifest, false);
});

test('builds a selection manifest from reactive-style proxy values', () => {
  const snapshot = createCompleteSnapshot();
  snapshot.failures = new Proxy(snapshot.failures, {});
  const scope = new Proxy({
    mode: 'selection',
    rootParts: [3],
    relationMode: 'direct',
    includedTypes: [
      'parts', 'sequences', 'records',
      'experiments', 'contexts', 'methods',
    ],
    counts: {
      parts: 1,
      sequences: 1,
      records: 1,
      experiments: 1,
      contexts: 1,
      methods: 0,
    },
  }, {});
  const relationshipCoverage = buildManifest(createCompleteSnapshot());
  relationshipCoverage.counts = new Proxy(
    relationshipCoverage.counts,
    {},
  );

  const manifest = buildManifest(snapshot, {
    scope,
    relationshipCoverage,
  });

  assert.equal(manifest.status, 'COMPLETE');
  assert.deepEqual(manifest.scope.rootParts, [3]);
  assert.equal(manifest.relationshipCoverage.counts.records, 1);
});

test('uses a conservative ZIP status when the full scan is incomplete', async () => {
  const selectedSnapshot = createCompleteSnapshot();
  const fullSnapshot = createCompleteSnapshot();
  fullSnapshot.failures.contexts.push({ ID: 999, error: 'HTTP 500' });
  const scope = {
    mode: 'selection',
    rootParts: [3],
    relationMode: 'direct',
    includedTypes: [
      'parts', 'sequences', 'records',
      'experiments', 'contexts', 'methods',
    ],
    counts: {
      parts: 1,
      sequences: 1,
      records: 1,
      experiments: 1,
      contexts: 1,
      methods: 0,
    },
  };

  const archive = await createExportArchive(selectedSnapshot, {
    scope,
    relationshipCoverage: buildManifest(fullSnapshot),
    outputType: 'uint8array',
    timestamp: '20260723-120000',
  });

  assert.equal(archive.manifest.scope.dataStatus, 'COMPLETE');
  assert.equal(archive.manifest.relationshipCoverage.status, 'INCOMPLETE');
  assert.equal(archive.manifest.status, 'INCOMPLETE');
  assert.equal(
    archive.fileName,
    'GPCS-part-selection-export-INCOMPLETE-20260723-120000.zip',
  );
});

test('selection files keep Experiment JSON and records CSV in one scope', () => {
  const snapshot = createRelationshipSnapshot();
  const index = buildGpcsRelationshipIndex(snapshot);
  const selection = buildPartExportSelection({
    snapshot,
    index,
    rootPartIDs: [3],
    rootParts: snapshot.parts.filter(part => part.ID === 3),
    includeContextExpanded: false,
  });
  const { files, manifest } = buildExportFiles(selection.snapshot, {
    scope: selection.scope,
    relationshipCoverage: buildManifest(snapshot),
  });
  const experiments = JSON.parse(files.get('experiments.json'));
  const parts = JSON.parse(files.get('parts.json'));
  const recordLines = files.get('records.csv')
    .replace(/^\uFEFF/, '')
    .trim()
    .split('\r\n');
  const header = recordLines[0].split(',');
  const recordIDIndex = header.indexOf('recordID');
  const csvRecordIDs = recordLines.slice(1)
    .map(line => Number(line.split(',')[recordIDIndex]));
  const jsonRecordIDs = experiments.flatMap(experiment =>
    experiment.records.map(record => record.ID));

  assert.equal(manifest.counts.records, recordLines.length - 1);
  assert.deepEqual(csvRecordIDs, [10]);
  assert.deepEqual(jsonRecordIDs, csvRecordIDs);
  assert.deepEqual(parts.map(part => part.ID), [3]);
  assert.deepEqual(manifest.scope.counts, selection.counts);
});
