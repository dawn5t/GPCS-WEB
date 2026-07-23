export function normalizeGpcsID(value) {
  if (value === null || value === undefined || value === '')
    return null;
  return String(value);
}

export function compareGpcsIDs(left, right) {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber))
    return leftNumber - rightNumber;
  return String(left).localeCompare(String(right));
}

export function createGpcsRecordKey(record, {
  experimentID = record?.experimentID,
  recordIndex = record?.recordIndex,
} = {}) {
  const normalizedExperimentID =
    normalizeGpcsID(experimentID) ?? 'missing-experiment';
  const recordID = normalizeGpcsID(record?.recordID ?? record?.ID);
  return `${normalizedExperimentID}:${
    recordID ?? `index-${recordIndex ?? 0}`
  }`;
}
