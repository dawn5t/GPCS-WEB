import { collectInternalPartIDs } from './gpcsDataExport.js';

function normalizeID(value) {
  if (value === null || value === undefined || value === '')
    return null;
  return String(value);
}

function compareIDs(left, right) {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber))
    return leftNumber - rightNumber;
  return String(left).localeCompare(String(right));
}

function addUnique(map, key, value, valueKey) {
  if (key === null)
    return;
  const values = map.get(key) ?? [];
  if (!values.some(item => valueKey(item) === valueKey(value)))
    values.push(value);
  map.set(key, values);
}

function recordKey(record) {
  const experimentID = normalizeID(record.experimentID) ?? 'missing-experiment';
  const recordID = normalizeID(record.recordID);
  return `${experimentID}:${recordID ?? `index-${record.recordIndex ?? 0}`}`;
}

function sortEvidence(values) {
  return [...values].sort((left, right) => {
    const experimentOrder = compareIDs(left.experimentID, right.experimentID);
    if (experimentOrder !== 0)
      return experimentOrder;
    return compareIDs(
      left.record.recordID ?? left.record.recordIndex,
      right.record.recordID ?? right.record.recordIndex,
    );
  });
}

function sortDiagnostics(diagnostics) {
  return diagnostics.sort((left, right) =>
    left.type.localeCompare(right.type) ||
    compareIDs(left.ID, right.ID) ||
    String(left.recordKey ?? left.contextID ?? '').localeCompare(
      String(right.recordKey ?? right.contextID ?? ''),
    ));
}

export function buildGpcsRelationshipIndex(snapshot) {
  const experimentsByID = new Map(
    (snapshot.experiments ?? []).map(item => [normalizeID(item.ID), item]),
  );
  const contextsByID = new Map(
    (snapshot.contexts ?? []).map(item => [normalizeID(item.ID), item]),
  );
  const methodsByID = new Map(
    (snapshot.methods ?? []).map(item => [normalizeID(item.ID), item]),
  );
  const partsByID = new Map(
    (snapshot.parts ?? []).map(item => [normalizeID(item.ID), item]),
  );
  const partToDirectRecords = new Map();
  const partToStructuralContexts = new Map();
  const contextToRecords = new Map();
  const experimentToRecords = new Map();
  const experimentToMethod = new Map();
  const recordToParts = new Map();
  const recordToContext = new Map();
  const evidenceByKey = new Map();
  const diagnostics = [];

  for (const experiment of snapshot.experiments ?? []) {
    experimentToMethod.set(
      normalizeID(experiment.ID),
      normalizeID(experiment.methodID),
    );
  }

  for (const record of snapshot.records ?? []) {
    const key = recordKey(record);
    const experimentID = normalizeID(record.experimentID);
    const contextID = normalizeID(record.contextID);
    const experiment = experimentsByID.get(experimentID) ?? null;
    const methodID = normalizeID(experiment?.methodID);
    const context = contextsByID.get(contextID) ?? null;
    const method = methodsByID.get(methodID) ?? null;
    const missing = [];

    if (!experiment) {
      missing.push('experiment');
      diagnostics.push({
        type: 'missing-experiment',
        recordKey: key,
        ID: experimentID,
      });
    }
    if (contextID !== null && !context) {
      missing.push('context');
      diagnostics.push({
        type: 'missing-context',
        recordKey: key,
        ID: contextID,
      });
    }
    if (methodID !== null && !method) {
      missing.push('method');
      diagnostics.push({
        type: 'missing-method',
        recordKey: key,
        ID: methodID,
      });
    }

    const evidence = {
      key,
      record,
      experiment,
      context,
      method,
      experimentID,
      contextID,
      methodID,
      missing,
    };
    evidenceByKey.set(key, evidence);
    addUnique(experimentToRecords, experimentID, evidence, item => item.key);
    addUnique(contextToRecords, contextID, evidence, item => item.key);

    const partIDs = [
      ...new Set((record.partIDs ?? []).map(normalizeID).filter(Boolean)),
    ];
    recordToParts.set(key, partIDs);
    recordToContext.set(key, contextID);
    for (const partID of partIDs) {
      addUnique(partToDirectRecords, partID, evidence, item => item.key);
      if (!partsByID.has(partID)) {
        diagnostics.push({
          type: 'missing-part',
          recordKey: key,
          ID: partID,
        });
      }
    }
  }

  for (const context of snapshot.contexts ?? []) {
    const contextID = normalizeID(context.ID);
    for (const value of collectInternalPartIDs([context])) {
      const partID = normalizeID(value);
      addUnique(
        partToStructuralContexts,
        partID,
        context,
        item => normalizeID(item.ID),
      );
      if (!partsByID.has(partID)) {
        diagnostics.push({
          type: 'missing-part',
          contextID,
          ID: partID,
        });
      }
    }
  }

  return {
    experimentsByID,
    contextsByID,
    methodsByID,
    partsByID,
    partToDirectRecords,
    partToStructuralContexts,
    contextToRecords,
    experimentToRecords,
    experimentToMethod,
    recordToParts,
    recordToContext,
    evidenceByKey,
    diagnostics: sortDiagnostics(diagnostics),
    externalReferences: [...(snapshot.referenced?.externalReferences ?? [])],
  };
}

export function selectPartRelationships(index, partIDValue) {
  const partID = normalizeID(partIDValue);
  const directRecords = sortEvidence(index.partToDirectRecords.get(partID) ?? []);
  const directKeys = new Set(directRecords.map(item => item.key));
  const directExperimentIDs = new Set(
    directRecords.map(item => item.experimentID),
  );
  const structuralContexts = [
    ...(index.partToStructuralContexts.get(partID) ?? []),
  ].sort((left, right) => compareIDs(left.ID, right.ID));
  const expandedByKey = new Map();

  for (const context of structuralContexts) {
    const records = index.contextToRecords.get(normalizeID(context.ID)) ?? [];
    for (const evidence of records) {
      if (!directKeys.has(evidence.key) &&
          !directExperimentIDs.has(evidence.experimentID)) {
        expandedByKey.set(evidence.key, evidence);
      }
    }
  }

  return {
    partID,
    directRecords,
    structuralContexts,
    contextExpandedRecords: sortEvidence([...expandedByKey.values()]),
  };
}
