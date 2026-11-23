const UTF8_BOM = '\uFEFF';

const LIMITATIONS = [
  'This package contains parsed API data and is not an archive of the original uploaded files.',
  'This package does not guarantee that complete plasmid sequences can be reconstructed.',
  'External LabDatabase references are retained but are not fetched by the frontend exporter.',
  'Data that is absent from the public API is never inferred or fabricated by the frontend exporter.',
];

function normalizeCell(value) {
  if (value === null || value === undefined)
    return '';
  if (typeof value === 'object')
    return JSON.stringify(value);
  return String(value);
}

function escapeCsvCell(value) {
  const text = normalizeCell(value);
  if (/[",\r\n]/.test(text))
    return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function sequenceText(part) {
  if (typeof part?.sequence !== 'string')
    return '';
  return part.sequence.replace(/\s+/g, '');
}

function wrapFastaSequence(sequence, width = 80) {
  const lines = [];
  for (let index = 0; index < sequence.length; index += width)
    lines.push(sequence.slice(index, index + width));
  return lines.join('\n');
}

function safeFastaName(value) {
  return String(value ?? '').replace(/[\r\n|]+/g, ' ').trim();
}

function jsonText(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function cloneExportValue(value) {
  if (Array.isArray(value))
    return value.map(cloneExportValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [
        key,
        cloneExportValue(nestedValue),
      ]),
    );
  }
  return value;
}

function allFailureListsEmpty(failures) {
  return Object.values(failures).every(items => Array.isArray(items) && items.length === 0);
}

function failureCounts(failures) {
  return Object.fromEntries(
    Object.entries(failures ?? {}).map(([name, items]) => [
      name,
      Array.isArray(items) ? items.length : 0,
    ]),
  );
}

function relationshipCoverageSummary(manifest) {
  if (!manifest) {
    return {
      status: 'INCOMPLETE',
      counts: {},
      failureCounts: {},
    };
  }
  return {
    status: manifest.status,
    counts: cloneExportValue(manifest.counts),
    failureCounts: failureCounts(manifest.failures),
  };
}

function selectionSchemaVersion(scope) {
  return scope?.rootType ? 5 : 4;
}

function requiresRelationshipCoverage(scope) {
  if (scope?.relationMode === 'none')
    return false;
  return scope?.rootType !== 'experiment';
}

function selectionFilePrefix(scope) {
  if (!scope?.rootType || scope.rootType === 'part')
    return 'GPCS-part-selection-export';
  return `GPCS-${scope.rootType}-selection-export`;
}

function requestedCount(snapshot, name, fallback) {
  const value = snapshot.requested?.[name];
  return Number.isInteger(value) ? value : fallback;
}

function listedCount(snapshot, name, fallback) {
  const value = snapshot.listed?.[name];
  return Number.isInteger(value) ? value : fallback;
}

function expectedCount(snapshot, name) {
  const value = snapshot.expected?.[name];
  return Number.isInteger(value) ? value : null;
}

function formatTimestamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
}

export function createCsv(headers, rows) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map(row => headers.map(header => escapeCsvCell(row[header])).join(',')),
  ];
  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}

export function createFasta(parts) {
  const records = [];
  for (const part of parts) {
    const sequence = sequenceText(part);
    if (!sequence)
      continue;
    records.push(`>part|${part.ID}|${safeFastaName(part.name)}`);
    records.push(wrapFastaSequence(sequence));
  }
  return records.length > 0 ? `${records.join('\n')}\n` : '';
}

export function buildManifest(snapshot, {
  scope = null,
  relationshipCoverage = null,
} = {}) {
  const failures = cloneExportValue(snapshot.failures);
  const missingSequences = snapshot.parts
    .filter(part => !sequenceText(part))
    .map(part => ({ ID: part.ID, error: 'Part sequence is empty' }));
  const knownSequenceFailureIDs = new Set(
    failures.sequences.map(failure => String(failure.ID)),
  );
  for (const failure of missingSequences) {
    if (!knownSequenceFailureIDs.has(String(failure.ID)))
      failures.sequences.push(failure);
  }

  const expectedExperiments = expectedCount(snapshot, 'experiments');
  const expectedContexts = expectedCount(snapshot, 'contexts');
  const listedExperiments = listedCount(snapshot, 'experiments', snapshot.experiments.length);
  const listedContexts = listedCount(snapshot, 'contexts', snapshot.contexts.length);
  const requestedExperiments = requestedCount(snapshot, 'experiments', listedExperiments);
  const requestedContexts = requestedCount(snapshot, 'contexts', listedContexts);
  const requestedMethods = requestedCount(snapshot, 'methods', snapshot.referenced.methodIDs.length);
  const requestedParts = requestedCount(snapshot, 'parts', snapshot.referenced.partIDs.length);
  const sequenceCount = snapshot.parts.filter(part => sequenceText(part)).length;

  const complete =
    expectedExperiments !== null &&
    expectedExperiments === listedExperiments &&
    requestedExperiments === snapshot.experiments.length &&
    expectedContexts !== null &&
    expectedContexts === listedContexts &&
    requestedContexts === snapshot.contexts.length &&
    requestedMethods === snapshot.methods.length &&
    requestedParts === snapshot.parts.length &&
    sequenceCount === snapshot.parts.length &&
    allFailureListsEmpty(failures);

  const manifest = {
    schemaVersion: 3,
    status: complete ? 'COMPLETE' : 'INCOMPLETE',
    source: snapshot.source,
    startedAt: snapshot.startedAt,
    finishedAt: snapshot.finishedAt,
    settings: snapshot.settings,
    pagination: snapshot.pagination,
    counts: {
      expectedExperiments,
      listedExperiments,
      requestedExperiments,
      exportedExperiments: snapshot.experiments.length,
      records: snapshot.records.length,
      expectedContexts,
      listedContexts,
      requestedContexts,
      exportedContexts: snapshot.contexts.length,
      referencedContextIDs: snapshot.referenced.contextIDs.length,
      requestedMethods,
      exportedMethods: snapshot.methods.length,
      requestedParts,
      exportedParts: snapshot.parts.length,
      sequences: sequenceCount,
      externalReferences: snapshot.referenced.externalReferences.length,
    },
    failures,
    limitations: [...LIMITATIONS],
  };

  if (!scope)
    return manifest;

  const dataStatus = manifest.status;
  const selectionScope = {
    ...cloneExportValue(scope),
    dataStatus,
  };
  const schemaVersion = selectionSchemaVersion(scope);
  if (!requiresRelationshipCoverage(scope)) {
    return {
      ...manifest,
      schemaVersion,
      status: dataStatus,
      scope: selectionScope,
    };
  }

  const coverage = relationshipCoverageSummary(relationshipCoverage);
  return {
    ...manifest,
    schemaVersion,
    status: dataStatus === 'COMPLETE' && coverage.status === 'COMPLETE'
      ? 'COMPLETE'
      : 'INCOMPLETE',
    scope: selectionScope,
    relationshipCoverage: coverage,
  };
}

export function buildExportFiles(snapshot, {
  scope = null,
  relationshipCoverage = null,
  preparedManifest = null,
} = {}) {
  const manifest = preparedManifest ?? buildManifest(snapshot, { scope, relationshipCoverage });
  const experimentRows = snapshot.experiments.map(experiment => ({
    ID: experiment.ID,
    name: experiment.name,
    date: experiment.date,
    author: experiment.author,
    methodID: experiment.methodID,
    recordCount: Array.isArray(experiment.records) ? experiment.records.length : 0,
    globalEnvironment: experiment.globalEnvironment ?? [],
    references: experiment.references ?? [],
  }));
  const contextRows = snapshot.contexts.map(context => ({
    ID: context.ID,
    name: context.name,
    type: context.type,
    host: context.host,
    unit: context.unit ?? null,
    references: context.references ?? [],
  }));
  const methodRows = snapshot.methods.map(method => ({
    ID: method.ID,
    name: method.name,
    date: method.date,
    author: method.author,
    operations: method.operations ?? [],
    references: method.references ?? [],
  }));
  const partRows = snapshot.parts.map(part => ({
    ID: part.ID,
    name: part.name,
    functionality: part.functionality,
    sequenceLength: sequenceText(part).length,
    insertStart: part.insertStart,
    insertStop: part.insertStop,
    references: part.references ?? [],
    properties: part.properties ?? {},
  }));

  const files = new Map([
    ['experiments.csv', createCsv(
      ['ID', 'name', 'date', 'author', 'methodID', 'recordCount', 'globalEnvironment', 'references'],
      experimentRows,
    )],
    ['records.csv', createCsv(
      [
        'experimentID', 'experimentName', 'recordID', 'recordIndex', 'sampleID',
        'name', 'value', 'unit', 'contextID', 'contextName', 'contextType',
        'contextHost', 'partIDs', 'environment',
      ],
      snapshot.records,
    )],
    ['contexts.csv', createCsv(['ID', 'name', 'type', 'host', 'unit', 'references'], contextRows)],
    ['methods.csv', createCsv(['ID', 'name', 'date', 'author', 'operations', 'references'], methodRows)],
    ['parts.csv', createCsv(
      ['ID', 'name', 'functionality', 'sequenceLength', 'insertStart', 'insertStop', 'references', 'properties'],
      partRows,
    )],
    ['sequences.fasta', createFasta(snapshot.parts)],
    ['experiments.json', jsonText(snapshot.experiments)],
    ['contexts.json', jsonText(snapshot.contexts)],
    ['methods.json', jsonText(snapshot.methods)],
    ['parts.json', jsonText(snapshot.parts)],
    ['manifest.json', jsonText(manifest)],
    ['export.log', snapshot.logs.length > 0 ? `${snapshot.logs.join('\n')}\n` : ''],
  ]);

  return { files, manifest };
}

export async function createExportArchive(snapshot, {
  scope = null,
  relationshipCoverage = null,
  preparedManifest = null,
  outputType = 'blob',
  timestamp = formatTimestamp(),
  onProgress = () => {},
} = {}) {
  const { files, manifest } = buildExportFiles(snapshot, {
    scope,
    relationshipCoverage,
    preparedManifest,
  });
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const [name, content] of files)
    zip.file(name, content);

  const data = await zip.generateAsync(
    {
      type: outputType,
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    metadata => onProgress(metadata.percent),
  );
  const prefix = scope?.mode === 'selection'
    ? selectionFilePrefix(scope)
    : 'GPCS-experiment-export';
  return {
    data,
    fileName: `${prefix}-${manifest.status}-${timestamp}.zip`,
    manifest,
  };
}
