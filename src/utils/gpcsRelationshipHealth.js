const RELATION_FAILURE_GROUPS = Object.freeze({
  experimentList: 'experiment-list',
  experiments: 'experiment',
  contextList: 'context-list',
  contexts: 'context',
  recordContexts: 'context',
  methods: 'method',
  parts: 'part',
});

function normalizeID(value) {
  if (value === null || value === undefined || value === '')
    return null;
  return String(value);
}

function coverage(loaded, requested) {
  return {
    loaded: Number(loaded ?? 0),
    requested: Number(requested ?? 0),
  };
}

function relationshipFailures(failures = {}) {
  const entries = [];
  for (const [group, entityType] of Object.entries(RELATION_FAILURE_GROUPS)) {
    for (const [index, failure] of (failures[group] ?? []).entries()) {
      const ID = normalizeID(failure?.ID);
      entries.push({
        group,
        entityType,
        ID,
        uniqueKey: ID === null
          ? `${group}:issue-${index}`
          : `${entityType}:${ID}`,
      });
    }
  }
  return entries;
}

function incomplete(counts) {
  return counts.loaded < counts.requested;
}

function assessRelationshipCoverage(manifest) {
  const failures = relationshipFailures(manifest.failures);
  const counts = manifest.counts;
  const resultCoverage = {
    experiments: coverage(
      counts.exportedExperiments,
      counts.requestedExperiments,
    ),
    contexts: coverage(
      counts.exportedContexts,
      counts.requestedContexts,
    ),
    methods: coverage(
      counts.exportedMethods,
      counts.requestedMethods,
    ),
    parts: coverage(
      counts.exportedParts,
      counts.requestedParts,
    ),
  };
  const experimentListIncomplete =
    counts.expectedExperiments !== null &&
    counts.expectedExperiments !== counts.listedExperiments;
  const contextListIncomplete =
    counts.expectedContexts !== null &&
    counts.expectedContexts !== counts.listedContexts;

  return {
    failures,
    issueCount: failures.length,
    uniqueFailureCount: new Set(
      failures.map(failure => failure.uniqueKey),
    ).size,
    hasCoverageWarning: failures.length > 0 ||
      Object.values(resultCoverage).some(incomplete) ||
      experimentListIncomplete ||
      contextListIncomplete,
    contextCoverageIncomplete:
      incomplete(resultCoverage.contexts) || contextListIncomplete,
    coverage: resultCoverage,
  };
}

export function assessPartRelationshipHealth({
  partID,
  relationships,
  index,
  manifest,
}) {
  const normalizedPartID = normalizeID(partID);
  const coverageHealth = assessRelationshipCoverage(manifest);
  const failedPartIDs = new Set(
    coverageHealth.failures
      .filter(failure => failure.entityType === 'part')
      .map(failure => failure.ID)
      .filter(Boolean),
  );
  const currentPartFailed = failedPartIDs.has(normalizedPartID) ||
    index.diagnostics.some(diagnostic =>
      diagnostic.type === 'missing-part' &&
      normalizeID(diagnostic.ID) === normalizedPartID);

  const evidence = [
    ...(relationships.directRecords ?? []),
    ...(relationships.contextExpandedRecords ?? []),
  ];
  const affectedEvidenceCount = evidence.filter(item =>
    Array.isArray(item.missing) && item.missing.length > 0).length;
  const relationshipCount =
    (relationships.directRecords?.length ?? 0) +
    (relationships.structuralContexts?.length ?? 0) +
    (relationships.contextExpandedRecords?.length ?? 0);

  let status = 'empty';
  if (currentPartFailed || affectedEvidenceCount > 0)
    status = 'affected';
  else if (relationshipCount > 0)
    status = 'available';

  return {
    status,
    currentPartFailed,
    affectedEvidenceCount,
    issueCount: coverageHealth.issueCount,
    uniqueFailureCount: coverageHealth.uniqueFailureCount,
    hasCoverageWarning: coverageHealth.hasCoverageWarning,
    contextCoverageIncomplete: coverageHealth.contextCoverageIncomplete,
    coverage: coverageHealth.coverage,
  };
}

export function assessContextRelationshipHealth({
  contextID,
  relationships,
  index,
  manifest,
}) {
  const normalizedContextID = normalizeID(contextID);
  const coverageHealth = assessRelationshipCoverage(manifest);
  const failedContextIDs = new Set(
    coverageHealth.failures
      .filter(failure => failure.entityType === 'context')
      .map(failure => failure.ID)
      .filter(Boolean),
  );
  const currentContextFailed =
    relationships.context === null ||
    failedContextIDs.has(normalizedContextID) ||
    index.diagnostics.some(diagnostic =>
      diagnostic.type === 'missing-context' &&
      normalizeID(diagnostic.ID) === normalizedContextID);
  const affectedEvidenceCount = (relationships.records ?? []).filter(item =>
    Array.isArray(item.missing) && item.missing.length > 0).length;
  const affectedStructuralPartCount =
    (relationships.structuralParts ?? []).filter(item => !item.part).length;
  const affectedRecordPartCount =
    (relationships.recordParts ?? []).filter(item => !item.part).length;
  const affectedRelationshipCount =
    affectedEvidenceCount +
    affectedStructuralPartCount +
    affectedRecordPartCount;
  const relationshipCount =
    (relationships.records?.length ?? 0) +
    (relationships.structuralParts?.length ?? 0) +
    (relationships.recordParts?.length ?? 0);

  let status = 'empty';
  if (currentContextFailed || affectedRelationshipCount > 0)
    status = 'affected';
  else if (relationshipCount > 0)
    status = 'available';

  return {
    status,
    currentContextFailed,
    affectedEvidenceCount,
    affectedStructuralPartCount,
    affectedRecordPartCount,
    affectedRelationshipCount,
    issueCount: coverageHealth.issueCount,
    uniqueFailureCount: coverageHealth.uniqueFailureCount,
    hasCoverageWarning: coverageHealth.hasCoverageWarning,
    contextCoverageIncomplete: coverageHealth.contextCoverageIncomplete,
    coverage: coverageHealth.coverage,
  };
}
