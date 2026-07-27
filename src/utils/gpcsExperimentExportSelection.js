import {
  compareGpcsIDs,
  normalizeGpcsID,
} from './gpcsRecordIdentity.js';

const RELATED_INCLUDED_TYPES = Object.freeze([
  'experiments',
  'records',
  'methods',
  'contexts',
  'parts',
  'sequences',
]);

const ROOT_ONLY_INCLUDED_TYPES = Object.freeze([
  'experiments',
  'records',
]);

function sortedUniqueIDs(values) {
  return [...new Set(
    (values ?? []).map(normalizeGpcsID).filter(Boolean),
  )].sort(compareGpcsIDs);
}

function serializableID(value) {
  const number = Number(value);
  return Number.isFinite(number) && String(number) === String(value)
    ? number
    : value;
}

function countSequences(parts) {
  return parts.filter(part =>
    typeof part.sequence === 'string' &&
    part.sequence.replace(/\s+/g, '').length > 0
  ).length;
}

function filterByIDs(items, IDs) {
  const requested = new Set(IDs);
  return (items ?? [])
    .filter(item => requested.has(normalizeGpcsID(item?.ID)))
    .sort((left, right) => compareGpcsIDs(left.ID, right.ID));
}

function flattenRecords(experiments, contexts) {
  const contextsByID = new Map(
    contexts.map(context => [normalizeGpcsID(context.ID), context]),
  );
  return experiments.flatMap(experiment =>
    (experiment.records ?? []).map((record, index) => {
      const context = contextsByID.get(normalizeGpcsID(record.contextID));
      return {
        experimentID: experiment.ID,
        experimentName: experiment.name,
        recordID: record.ID,
        recordIndex: index + 1,
        sampleID: record.sampleID,
        name: record.name,
        value: record.value,
        unit: record.unit,
        contextID: record.contextID,
        contextName: context?.name ?? '',
        contextType: context?.type ?? '',
        contextHost: context?.host ?? '',
        partIDs: record.partIDs ?? [],
        environment: record.environment ?? [],
      };
    }));
}

function walkUnit(unit, callback) {
  if (!unit || typeof unit !== 'object')
    return;
  callback(unit);
  for (const child of unit.subunits ?? [])
    walkUnit(child, callback);
}

function collectExternalReferences(contexts) {
  const references = new Map();
  for (const context of contexts) {
    const inspect = reference => {
      if (reference?.type !== 'database')
        return;
      const key = [
        context.ID,
        reference.database,
        reference.namespace,
        reference.ID,
        reference.link,
      ].join('|');
      references.set(key, { contextID: context.ID, ...reference });
    };
    for (const reference of context.references ?? [])
      inspect(reference);
    walkUnit(context.unit, unit => {
      for (const reference of unit.references ?? [])
        inspect(reference);
    });
  }
  return [...references.values()];
}

export function updateExperimentSelection(currentIDs, experimentID, selected) {
  const normalizedID = normalizeGpcsID(experimentID);
  const values = [...new Set(
    (currentIDs ?? []).map(normalizeGpcsID).filter(Boolean),
  )];
  if (normalizedID === null)
    return values;
  if (selected)
    return values.includes(normalizedID) ? values : [...values, normalizedID];
  return values.filter(value => value !== normalizedID);
}

export function buildExperimentExportSelection({
  selectionData,
  includeRelatedData = true,
  source = '',
  startedAt = new Date().toISOString(),
  finishedAt = new Date().toISOString(),
}) {
  const rootIDs = sortedUniqueIDs(selectionData?.rootExperimentIDs);
  if (rootIDs.length === 0)
    throw new Error('At least one root Experiment is required');

  const experiments = filterByIDs(selectionData?.experiments, rootIDs);
  const exportedRootIDs = new Set(
    experiments.map(experiment => normalizeGpcsID(experiment.ID)),
  );
  const missingRootIDs = rootIDs.filter(ID => !exportedRootIDs.has(ID));
  if (missingRootIDs.length > 0) {
    throw new Error(
      `Missing root Experiment details: ${missingRootIDs.join(', ')}`,
    );
  }

  const contextIDs = includeRelatedData
    ? sortedUniqueIDs(experiments.flatMap(experiment =>
        (experiment.records ?? []).map(record => record.contextID)))
    : [];
  const methodIDs = includeRelatedData
    ? sortedUniqueIDs(experiments.map(experiment => experiment.methodID))
    : [];
  const partIDs = includeRelatedData
    ? sortedUniqueIDs(experiments.flatMap(experiment =>
        (experiment.records ?? []).flatMap(record => record.partIDs ?? [])))
    : [];
  const contexts = includeRelatedData
    ? filterByIDs(selectionData?.contexts, contextIDs)
    : [];
  const methods = includeRelatedData
    ? filterByIDs(selectionData?.methods, methodIDs)
    : [];
  const parts = includeRelatedData
    ? filterByIDs(selectionData?.parts, partIDs)
    : [];
  const records = flattenRecords(experiments, contexts);
  const failures = {
    experimentList: [],
    experiments: [],
    contextList: [],
    contexts: [],
    recordContexts: [],
    methods: [],
    parts: [],
    sequences: [],
    ...(selectionData?.failures ?? {}),
  };
  const counts = {
    parts: parts.length,
    sequences: countSequences(parts),
    records: records.length,
    experiments: experiments.length,
    contexts: contexts.length,
    methods: methods.length,
  };
  const relationMode = includeRelatedData ? 'direct' : 'none';
  const scope = {
    mode: 'selection',
    rootType: 'experiment',
    rootIDs: rootIDs.map(serializableID),
    relationMode,
    includedTypes: [
      ...(includeRelatedData
        ? RELATED_INCLUDED_TYPES
        : ROOT_ONLY_INCLUDED_TYPES),
    ],
    relationEvidence: {
      contextIDs: contextIDs.map(serializableID),
      partIDs: partIDs.map(serializableID),
      methodIDs: methodIDs.map(serializableID),
    },
    counts: { ...counts },
  };
  const snapshot = {
    source,
    startedAt,
    finishedAt,
    settings: {
      mode: 'experiment-selection',
      relationMode,
    },
    pagination: {
      experimentPagesFetched: 0,
      contextPagesFetched: 0,
    },
    expected: {
      experiments: rootIDs.length,
      contexts: contextIDs.length,
    },
    listed: {
      experiments: rootIDs.length,
      contexts: contextIDs.length,
    },
    requested: {
      experiments: rootIDs.length,
      contexts: contextIDs.length,
      methods: methodIDs.length,
      parts: partIDs.length,
    },
    experiments,
    records,
    contexts,
    methods,
    parts,
    referenced: {
      contextIDs,
      methodIDs,
      partIDs,
      externalReferences: collectExternalReferences(contexts),
    },
    failures,
    logs: [
      `Experiment selection roots: ${rootIDs.join(', ')}`,
      `Experiment selection relation mode: ${relationMode}`,
    ],
  };

  return {
    snapshot,
    scope,
    counts,
  };
}
