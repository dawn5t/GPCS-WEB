import {
  compareGpcsIDs,
  createGpcsRecordKey,
  normalizeGpcsID,
} from './gpcsRecordIdentity.js';
import { selectPartRelationships } from './gpcsRelationshipIndex.js';

const INCLUDED_TYPES = Object.freeze([
  'parts',
  'sequences',
  'records',
  'experiments',
  'contexts',
  'methods',
]);

const ROOT_ONLY_INCLUDED_TYPES = Object.freeze([
  'parts',
  'sequences',
]);

const COUNT_NAMES = Object.freeze([
  'parts',
  'sequences',
  'records',
  'experiments',
  'contexts',
  'methods',
]);

function sortedUniqueIDs(values) {
  return [...new Set(values.map(normalizeGpcsID).filter(Boolean))]
    .sort(compareGpcsIDs);
}

function serializableID(value) {
  const number = Number(value);
  return Number.isFinite(number) && String(number) === String(value)
    ? number
    : value;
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

function filterFailures(snapshot, selectedIDs) {
  const failures = emptyFailures();
  const mappings = {
    experiments: selectedIDs.experiments,
    contexts: selectedIDs.contexts,
    recordContexts: selectedIDs.contexts,
    methods: selectedIDs.methods,
    parts: selectedIDs.parts,
    sequences: selectedIDs.parts,
  };
  for (const [name, IDs] of Object.entries(mappings)) {
    failures[name] = (snapshot.failures?.[name] ?? [])
      .filter(item =>
        item.ID !== undefined &&
        IDs.has(normalizeGpcsID(item.ID)));
  }
  return failures;
}

function countSequences(parts) {
  return parts.filter(part =>
    typeof part.sequence === 'string' &&
    part.sequence.replace(/\s+/g, '').length > 0
  ).length;
}

export function diffPartExportCounts(baseCounts = {}, expandedCounts = {}) {
  return Object.fromEntries(
    COUNT_NAMES.map(name => [
      name,
      Math.max(0, (expandedCounts[name] ?? 0) - (baseCounts[name] ?? 0)),
    ]),
  );
}

export function updatePartSelection(currentIDs, partID, selected) {
  const normalizedID = normalizeGpcsID(partID);
  const values = [...new Set(
    (currentIDs ?? []).map(normalizeGpcsID).filter(Boolean),
  )];
  if (normalizedID === null)
    return values;
  if (selected)
    return values.includes(normalizedID) ? values : [...values, normalizedID];
  return values.filter(value => value !== normalizedID);
}

export function buildPartExportSelection({
  snapshot,
  index,
  rootPartIDs,
  rootParts,
  includeRelatedData = true,
  includeContextExpanded = false,
}) {
  const normalizedRootIDs = sortedUniqueIDs(rootPartIDs ?? []);
  if (normalizedRootIDs.length === 0)
    throw new Error('At least one root Part is required');

  const rootPartsByID = new Map(
    (rootParts ?? []).map(part => [normalizeGpcsID(part.ID), part]),
  );
  const missingRootIDs = normalizedRootIDs.filter(ID => !rootPartsByID.has(ID));
  if (missingRootIDs.length > 0)
    throw new Error(`Missing root Part details: ${missingRootIDs.join(', ')}`);
  const relationMode = !includeRelatedData
    ? 'none'
    : includeContextExpanded
      ? 'context-expanded'
      : 'direct';

  const selectedRecordKeys = new Set();
  const selectedContextIDs = new Set();

  if (includeRelatedData) {
    for (const rootPartID of normalizedRootIDs) {
      const relationships = selectPartRelationships(index, rootPartID);
      for (const evidence of relationships.directRecords)
        selectedRecordKeys.add(evidence.key);
      for (const context of relationships.structuralContexts)
        selectedContextIDs.add(normalizeGpcsID(context.ID));
      if (includeContextExpanded) {
        for (const evidence of relationships.contextExpandedRecords)
          selectedRecordKeys.add(evidence.key);
      }
    }
  }

  const records = (snapshot.records ?? []).filter(record =>
    selectedRecordKeys.has(createGpcsRecordKey(record)));
  const selectedExperimentIDs = new Set(
    records.map(record => normalizeGpcsID(record.experimentID)).filter(Boolean),
  );
  for (const record of records) {
    const contextID = normalizeGpcsID(record.contextID);
    if (contextID !== null)
      selectedContextIDs.add(contextID);
  }

  const experiments = (snapshot.experiments ?? [])
    .filter(experiment =>
      selectedExperimentIDs.has(normalizeGpcsID(experiment.ID)))
    .map(experiment => ({
      ...experiment,
      records: (experiment.records ?? []).filter((record, index) =>
        selectedRecordKeys.has(createGpcsRecordKey(record, {
          experimentID: experiment.ID,
          recordIndex: index + 1,
        }))),
    }));
  const selectedMethodIDs = new Set(
    experiments
      .map(experiment => normalizeGpcsID(experiment.methodID))
      .filter(Boolean),
  );

  const contexts = (snapshot.contexts ?? [])
    .filter(context => selectedContextIDs.has(normalizeGpcsID(context.ID)));
  const methods = (snapshot.methods ?? [])
    .filter(method => selectedMethodIDs.has(normalizeGpcsID(method.ID)));
  const parts = normalizedRootIDs.map(ID => rootPartsByID.get(ID));
  const selectedPartIDs = new Set(normalizedRootIDs);
  const selectedIDs = {
    experiments: selectedExperimentIDs,
    contexts: selectedContextIDs,
    methods: selectedMethodIDs,
    parts: selectedPartIDs,
  };
  const externalReferences = (snapshot.referenced?.externalReferences ?? [])
    .filter(reference =>
      selectedContextIDs.has(normalizeGpcsID(reference.contextID)));

  const selectedSnapshot = {
    ...snapshot,
    expected: {
      experiments: selectedExperimentIDs.size,
      contexts: selectedContextIDs.size,
    },
    listed: {
      experiments: selectedExperimentIDs.size,
      contexts: selectedContextIDs.size,
    },
    requested: {
      experiments: selectedExperimentIDs.size,
      contexts: selectedContextIDs.size,
      methods: selectedMethodIDs.size,
      parts: selectedPartIDs.size,
    },
    experiments,
    records,
    contexts,
    methods,
    parts,
    referenced: {
      contextIDs: sortedUniqueIDs(
        records.map(record => record.contextID).filter(value => value != null),
      ),
      methodIDs: sortedUniqueIDs(methods.map(method => method.ID)),
      partIDs: [...normalizedRootIDs],
      externalReferences,
    },
    failures: filterFailures(snapshot, selectedIDs),
    logs: [
      ...(snapshot.logs ?? []),
      `Selection roots: ${normalizedRootIDs.join(', ')}`,
      `Selection relation mode: ${relationMode}`,
    ],
  };
  const counts = {
    parts: parts.length,
    sequences: countSequences(parts),
    records: records.length,
    experiments: experiments.length,
    contexts: contexts.length,
    methods: methods.length,
  };
  const scope = {
    mode: 'selection',
    rootParts: normalizedRootIDs.map(serializableID),
    relationMode,
    includedTypes: [
      ...(includeRelatedData ? INCLUDED_TYPES : ROOT_ONLY_INCLUDED_TYPES),
    ],
    counts: { ...counts },
  };

  return {
    snapshot: selectedSnapshot,
    scope,
    counts,
    selectedRecordKeys: [...selectedRecordKeys].sort(),
  };
}
