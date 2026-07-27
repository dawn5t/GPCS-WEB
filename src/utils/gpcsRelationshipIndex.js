import { collectInternalPartIDs } from './gpcsDataExport.js';
import {
  compareGpcsIDs,
  createGpcsRecordKey,
  normalizeGpcsID,
} from './gpcsRecordIdentity.js';

function addUnique(map, key, value, valueKey) {
  if (key === null)
    return;
  const values = map.get(key) ?? [];
  if (!values.some(item => valueKey(item) === valueKey(value)))
    values.push(value);
  map.set(key, values);
}

function sortEvidence(values) {
  return [...values].sort((left, right) => {
    const experimentOrder = compareGpcsIDs(left.experimentID, right.experimentID);
    if (experimentOrder !== 0)
      return experimentOrder;
    return compareGpcsIDs(
      left.record.recordID ?? left.record.recordIndex,
      right.record.recordID ?? right.record.recordIndex,
    );
  });
}

function sortEntityLinks(values, IDKey) {
  return [...values].sort((left, right) =>
    compareGpcsIDs(left[IDKey], right[IDKey]));
}

function collectEvidenceLinks(evidenceValues, {
  IDKey,
  entityKey,
}) {
  const linksByID = new Map();

  for (const evidence of evidenceValues) {
    const ID = evidence[IDKey];
    if (ID === null)
      continue;
    const current = linksByID.get(ID) ?? {
      [IDKey]: ID,
      [entityKey]: evidence[entityKey] ?? null,
      recordKeys: [],
    };
    if (!current.recordKeys.includes(evidence.key))
      current.recordKeys.push(evidence.key);
    linksByID.set(ID, current);
  }

  return sortEntityLinks(linksByID.values(), IDKey);
}

function collectRecordPartLinks(index, evidenceValues) {
  const linksByID = new Map();

  for (const evidence of evidenceValues) {
    for (const partID of index.recordToParts.get(evidence.key) ?? []) {
      const current = linksByID.get(partID) ?? {
        partID,
        part: index.partsByID.get(partID) ?? null,
        recordKeys: [],
      };
      if (!current.recordKeys.includes(evidence.key))
        current.recordKeys.push(evidence.key);
      linksByID.set(partID, current);
    }
  }

  return sortEntityLinks(linksByID.values(), 'partID');
}

function sortDiagnostics(diagnostics) {
  return diagnostics.sort((left, right) =>
    left.type.localeCompare(right.type) ||
    compareGpcsIDs(left.ID, right.ID) ||
    String(left.recordKey ?? left.contextID ?? '').localeCompare(
      String(right.recordKey ?? right.contextID ?? ''),
    ));
}

export function buildGpcsRelationshipIndex(snapshot) {
  const experimentsByID = new Map(
    (snapshot.experiments ?? []).map(item => [normalizeGpcsID(item.ID), item]),
  );
  const contextsByID = new Map(
    (snapshot.contexts ?? []).map(item => [normalizeGpcsID(item.ID), item]),
  );
  const methodsByID = new Map(
    (snapshot.methods ?? []).map(item => [normalizeGpcsID(item.ID), item]),
  );
  const partsByID = new Map(
    (snapshot.parts ?? []).map(item => [normalizeGpcsID(item.ID), item]),
  );
  const partToDirectRecords = new Map();
  const partToStructuralContexts = new Map();
  const contextToStructuralParts = new Map();
  const contextToRecords = new Map();
  const experimentToRecords = new Map();
  const experimentToMethod = new Map();
  const recordToParts = new Map();
  const recordToContext = new Map();
  const evidenceByKey = new Map();
  const diagnostics = [];

  for (const experiment of snapshot.experiments ?? []) {
    experimentToMethod.set(
      normalizeGpcsID(experiment.ID),
      normalizeGpcsID(experiment.methodID),
    );
  }

  for (const record of snapshot.records ?? []) {
    const key = createGpcsRecordKey(record);
    const experimentID = normalizeGpcsID(record.experimentID);
    const contextID = normalizeGpcsID(record.contextID);
    const experiment = experimentsByID.get(experimentID) ?? null;
    const methodID = normalizeGpcsID(experiment?.methodID);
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
      ...new Set((record.partIDs ?? []).map(normalizeGpcsID).filter(Boolean)),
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
    const contextID = normalizeGpcsID(context.ID);
    for (const value of collectInternalPartIDs([context])) {
      const partID = normalizeGpcsID(value);
      const part = partsByID.get(partID) ?? null;
      addUnique(
        partToStructuralContexts,
        partID,
        context,
        item => normalizeGpcsID(item.ID),
      );
      addUnique(
        contextToStructuralParts,
        contextID,
        {
          contextID,
          context,
          partID,
          part,
        },
        item => item.partID,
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
    contextToStructuralParts,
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

export function selectContextRelationships(index, contextIDValue) {
  const contextID = normalizeGpcsID(contextIDValue);
  const records = sortEvidence(index.contextToRecords.get(contextID) ?? []);

  return {
    contextID,
    context: index.contextsByID.get(contextID) ?? null,
    structuralParts: sortEntityLinks(
      index.contextToStructuralParts.get(contextID) ?? [],
      'partID',
    ),
    records,
    experiments: collectEvidenceLinks(records, {
      IDKey: 'experimentID',
      entityKey: 'experiment',
    }),
    methods: collectEvidenceLinks(records, {
      IDKey: 'methodID',
      entityKey: 'method',
    }),
    recordParts: collectRecordPartLinks(index, records),
  };
}

export function selectExperimentRelationships(index, experimentIDValue) {
  const experimentID = normalizeGpcsID(experimentIDValue);
  const records = sortEvidence(
    index.experimentToRecords.get(experimentID) ?? [],
  );
  const methodID = index.experimentToMethod.get(experimentID) ?? null;

  return {
    experimentID,
    experiment: index.experimentsByID.get(experimentID) ?? null,
    records,
    methodID,
    method: index.methodsByID.get(methodID) ?? null,
    contexts: collectEvidenceLinks(records, {
      IDKey: 'contextID',
      entityKey: 'context',
    }),
    parts: collectRecordPartLinks(index, records),
  };
}

export function selectPartRelationships(index, partIDValue) {
  const partID = normalizeGpcsID(partIDValue);
  const directRecords = sortEvidence(index.partToDirectRecords.get(partID) ?? []);
  const directKeys = new Set(directRecords.map(item => item.key));
  const directExperimentIDs = new Set(
    directRecords.map(item => item.experimentID),
  );
  const structuralContexts = [
    ...(index.partToStructuralContexts.get(partID) ?? []),
  ].sort((left, right) => compareGpcsIDs(left.ID, right.ID));
  const expandedByKey = new Map();

  for (const context of structuralContexts) {
    const records = index.contextToRecords.get(normalizeGpcsID(context.ID)) ?? [];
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
