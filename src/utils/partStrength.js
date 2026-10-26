// A local snapshot key is deliberately not a persistent backend measurement ID.
function snapshotKey(part, entries) {
  // The legacy export table mutates `selected` on entries. It is UI state, not
  // measurement identity, and must not invalidate an applied condition choice.
  const sourceEntries = entries.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry
    const { selected: _selected, ...source } = entry
    return source
  })
  const text = JSON.stringify([part?.ID ?? part?.id ?? null, sourceEntries])
  let hash = 2166136261
  let second = 5381
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
    second = Math.imul(second, 33) ^ text.charCodeAt(index)
  }
  return `${(hash >>> 0).toString(36)}-${(second >>> 0).toString(36)}-${text.length}`
}

function identity(value) {
  return (typeof value === 'string' && value.trim() !== '')
    || (typeof value === 'number' && Number.isFinite(value))
    ? value : null
}

/** Normalize legacy strength records without discarding their original export data. */
export function normalizeMeasurements(part) {
  const entries = part?.properties?.strength
  if (!Array.isArray(entries)) return []
  const snapshot = snapshotKey(part, entries)
  return entries.map((raw, index) => {
    const conditions = Array.isArray(raw?.environment) ? raw.environment.slice() : []
    const backendID = identity(raw?.measurementID) ?? identity(raw?.ID) ?? identity(raw?.id)
    const value = raw?.measure?.value
    return {
      id: backendID === null ? `snapshot:${snapshot}:${index}` : `measurement:${typeof backendID}:${backendID}`,
      backendID,
      identityScope: backendID === null ? 'snapshot' : raw?.measurementIdentityScope === 'content' ? 'content' : 'backend',
      value,
      valid: raw?.displayEligible !== false && typeof value === 'number' && Number.isFinite(value),
      unit: raw?.measure?.unit ?? '',
      conditions,
      strain: conditions.find((entry) => entry?.name === 'strain')?.value ?? null,
      medium: conditions.find((entry) => entry?.name === 'medium')?.value ?? null,
      methodID: identity(raw?.methodID),
      referenceID: identity(raw?.referenceID),
      calibrationID: identity(raw?.calibrationID),
      provenance: raw?.provenance,
      raw,
    }
  })
}

/** Explicit choices and configured defaults take precedence. Otherwise show
 * the first valid measurement in the existing order, without certifying it. */
export function selectStrength({ measurements = [], selection = null, displayDefault = null, profile: _profile } = {}) {
  const records = Array.isArray(measurements) ? measurements : []
  const matches = selection ? records.filter((measurement) => measurement.id === selection.measurementID) : []
  if (matches.length > 1) return { state: 'ambiguous', measurement: null, isStandard: false, reason: 'duplicate-id' }
  const match = matches[0]
  if (match?.valid) return { state: 'selected', measurement: match, isStandard: false, reason: 'explicit-selection' }
  if (match) return { state: 'missing', measurement: null, isStandard: false, reason: 'invalid-value' }
  if (selection && !match) return { state: 'missing', measurement: null, isStandard: false, reason: 'stale-selection' }
  if (displayDefault != null && displayDefault.version !== 1) {
    return { state: 'missing', measurement: null, isStandard: false, reason: 'default-unavailable' }
  }
  if (!selection && displayDefault?.version === 1) {
    if (displayDefault.status === 'selected') {
      const defaults = typeof displayDefault.measurementID === 'string'
        ? records.filter(record => record.identityScope === 'content' && record.backendID === displayDefault.measurementID) : []
      if (defaults.length > 1) return { state: 'ambiguous', measurement: null, isStandard: false, reason: 'default-ambiguous' }
      if (defaults.length === 1 && defaults[0].valid) return { state: 'selected', measurement: defaults[0], isStandard: false, reason: 'display-default' }
      return { state: 'missing', measurement: null, isStandard: false, reason: 'default-unavailable' }
    }
    if (displayDefault.status === 'ambiguous') return { state: 'ambiguous', measurement: null, isStandard: false, reason: 'default-ambiguous' }
    if (['missing', 'invalid'].includes(displayDefault.status)) return { state: 'missing', measurement: null, isStandard: false, reason: 'default-unavailable' }
  }
  const firstValid = records.find(measurement => measurement.valid)
  if (firstValid) return { state: 'selected', measurement: firstValid, isStandard: false, reason: 'first-valid-default' }
  return { state: 'missing', measurement: null, isStandard: false, reason: 'no-valid-measurements' }
}
