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

export function assessPartRelationshipHealth({
  partID,
  relationships,
  index,
  manifest,
}) {
  const normalizedPartID = normalizeID(partID);
  const failures = relationshipFailures(manifest.failures);
  const failedPartIDs = new Set(
    failures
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
  const hasCoverageWarning = failures.length > 0 ||
    Object.values(resultCoverage).some(incomplete) ||
    experimentListIncomplete ||
    contextListIncomplete;

  return {
    status,
    currentPartFailed,
    affectedEvidenceCount,
    issueCount: failures.length,
    uniqueFailureCount: new Set(
      failures.map(failure => failure.uniqueKey),
    ).size,
    hasCoverageWarning,
    contextCoverageIncomplete:
      incomplete(resultCoverage.contexts) || contextListIncomplete,
    coverage: resultCoverage,
  };
}
