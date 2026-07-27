import { collectInternalPartIDs } from './gpcsDataExport.js';
import {
  compareGpcsIDs,
  createGpcsRecordKey,
  normalizeGpcsID,
} from './gpcsRecordIdentity.js';
import {
  selectContextRelationships,
} from './gpcsRelationshipIndex.js';

const INCLUDED_TYPES = Object.freeze([
  'contexts',
  'parts',
  'sequences',
  'records',
  'experiments',
  'methods',
]);

const ROOT_ONLY_INCLUDED_TYPES = Object.freeze([
  'contexts',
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

export function updateContextSelection(currentIDs, contextID, selected) {
  const normalizedID = normalizeGpcsID(contextID);
  const values = [...new Set(
    (currentIDs ?? []).map(normalizeGpcsID).filter(Boolean),
  )];
  if (normalizedID === null)
    return values;
  if (selected)
    return values.includes(normalizedID) ? values : [...values, normalizedID];
  return values.filter(value => value !== normalizedID);
}

export function buildContextExportSelection({
  snapshot,
  index,
  rootContextIDs,
  rootContexts,
  includeRelatedData = true,
}) {
  const normalizedRootIDs = sortedUniqueIDs(rootContextIDs ?? []);
  if (normalizedRootIDs.length === 0)
    throw new Error('At least one root Context is required');

  const rootContextsByID = new Map(
    (rootContexts ?? []).map(context => [
      normalizeGpcsID(context.ID),
      context,
    ]),
  );
  const missingRootIDs = normalizedRootIDs.filter(
    ID => !rootContextsByID.has(ID),
  );
  if (missingRootIDs.length > 0) {
    throw new Error(
      `Missing root Context details: ${missingRootIDs.join(', ')}`,
    );
  }

  const relationMode = includeRelatedData ? 'direct' : 'none';
  const selectedRecordKeys = new Set();
  const structuralPartIDs = new Set();
  const recordPartIDs = new Set();

  if (includeRelatedData) {
    for (const rootContextID of normalizedRootIDs) {
      const rootContext = rootContextsByID.get(rootContextID);
      for (const partID of collectInternalPartIDs([rootContext]))
        structuralPartIDs.add(normalizeGpcsID(partID));

      const relationships = selectContextRelationships(index, rootContextID);
      for (const evidence of relationships.records)
        selectedRecordKeys.add(evidence.key);
      for (const link of relationships.recordParts)
        recordPartIDs.add(link.partID);
    }
  }

  const records = (snapshot.records ?? []).filter(record =>
    selectedRecordKeys.has(createGpcsRecordKey(record)));
  const selectedExperimentIDs = new Set(
    records.map(record => normalizeGpcsID(record.experimentID)).filter(Boolean),
  );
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
  const methods = (snapshot.methods ?? [])
    .filter(method => selectedMethodIDs.has(normalizeGpcsID(method.ID)));
  const selectedPartIDs = new Set([
    ...structuralPartIDs,
    ...recordPartIDs,
  ]);
  const parts = (snapshot.parts ?? [])
    .filter(part => selectedPartIDs.has(normalizeGpcsID(part.ID)))
    .sort((left, right) => compareGpcsIDs(left.ID, right.ID));
  const contexts = normalizedRootIDs.map(ID => rootContextsByID.get(ID));
  const selectedContextIDs = new Set(normalizedRootIDs);
  const selectedIDs = {
    experiments: selectedExperimentIDs,
    contexts: selectedContextIDs,
    methods: selectedMethodIDs,
    parts: selectedPartIDs,
  };
  const externalReferences = (snapshot.referenced?.externalReferences ?? [])
    .filter(reference =>
      selectedContextIDs.has(normalizeGpcsID(reference.contextID)));
  const relationEvidence = {
    structuralPartIDs: sortedUniqueIDs([...structuralPartIDs])
      .map(serializableID),
    recordPartIDs: sortedUniqueIDs([...recordPartIDs])
      .map(serializableID),
  };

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
      contextIDs: [...normalizedRootIDs],
      methodIDs: sortedUniqueIDs(methods.map(method => method.ID)),
      partIDs: sortedUniqueIDs([...selectedPartIDs]),
      externalReferences,
    },
    failures: filterFailures(snapshot, selectedIDs),
    logs: [
      ...(snapshot.logs ?? []),
      `Context selection roots: ${normalizedRootIDs.join(', ')}`,
      `Context selection relation mode: ${relationMode}`,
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
    rootType: 'context',
    rootIDs: normalizedRootIDs.map(serializableID),
    relationMode,
    includedTypes: [
      ...(includeRelatedData ? INCLUDED_TYPES : ROOT_ONLY_INCLUDED_TYPES),
    ],
    relationEvidence,
    counts: { ...counts },
  };

  return {
    snapshot: selectedSnapshot,
    scope,
    counts,
    selectedRecordKeys: [...selectedRecordKeys].sort(),
  };
}
