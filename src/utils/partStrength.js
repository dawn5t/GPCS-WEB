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

const STANDARD_CONDITION_LABELS_ZH = new Map([
  ['strain', '菌株'],
  ['medium', '培养基'],
  ['time', '时间'],
  ['temperature', '温度'],
  // Display-only alias for legacy imported typo; canonical key semantics remain unchanged.
  ['temeprature', '温度'],
  ['container', '容器'],
  ['totalvolume', '总体积'],
  ['inoculationratio', '接种比例'],
  ['shaking', '摇床转速'],
  ['gain', '增益'],
  ['arabinose', '阿拉伯糖'],
  ['inducer', '诱导物'],
])

const STANDARD_CONDITION_LABELS_EN = new Map([
  ['strain', 'Strain'],
  ['medium', 'Medium'],
  ['time', 'Time'],
  ['temperature', 'Temperature'],
  ['temeprature', 'Temperature'],
  ['container', 'Container'],
  ['totalvolume', 'Total volume'],
  ['inoculationratio', 'Inoculation ratio'],
  ['shaking', 'Shaking'],
  ['gain', 'Gain'],
  ['arabinose', 'Arabinose'],
  ['inducer', 'Inducer'],
])

// Common full-name antibiotics/reagents translated in Chinese; standard abbreviations (IPTG, aTc, HSL) stay verbatim.
const COMMON_ADDITIVE_LABELS_ZH = new Map([
  ['kanamycin', '卡那霉素'],
  ['gentamicin', '庆大霉素'],
  ['chloramphenicol', '氯霉素'],
  ['ampicillin', '氨苄青霉素'],
  ['spectinomycin', '壮观霉素'],
  ['tetracycline', '四环素'],
  ['tracemetal', '微量元素'],
  ['arabinose', '阿拉伯糖'],
  ['xylose', '木糖'],
  ['glucose', '葡萄糖'],
  ['galactose', '半乳糖'],
  ['glycerol', '甘油'],
])

const ADDITION_KEY_PATTERN = /^addition\s*:\s*(.+)$/i
const GAIN_CHANNEL_PATTERN = /^gain\s*\(\s*([^)]+?)\s*\)$/i

export function conditionCanonicalKey(name) {
  return typeof name === 'string' ? name.trim().toLowerCase() : ''
}

export function standardConditionLabel(name, locale = 'zh', fallback = '') {
  const isZh = String(locale).toLowerCase().startsWith('zh')
  const key = conditionCanonicalKey(name)
  const map = isZh ? STANDARD_CONDITION_LABELS_ZH : STANDARD_CONDITION_LABELS_EN
  if (key && map.has(key)) return map.get(key)
  if (typeof name === 'string') {
    const trimmed = name.trim()
    if (trimmed !== '') {
      const additionMatch = ADDITION_KEY_PATTERN.exec(trimmed)
      if (additionMatch) {
        const substance = additionMatch[1].trim()
        if (substance) {
          if (isZh) {
            const localized = COMMON_ADDITIVE_LABELS_ZH.get(substance.toLowerCase()) || substance
            return `添加物：${localized}`
          }
          return `Addition: ${substance}`
        }
      }
      const gainMatch = GAIN_CHANNEL_PATTERN.exec(trimmed)
      if (gainMatch) {
        const channel = gainMatch[1].trim()
        if (channel) {
          if (isZh) {
            const localizedChannel = channel.toLowerCase() === 'strength' ? '强度' : channel
            return `增益 (${localizedChannel})`
          }
          return `Gain (${channel})`
        }
      }
      return name
    }
  }
  return fallback
}

function findConditionValue(conditions, targetKey) {
  let firstMatch
  let hasMatch = false
  for (const entry of conditions) {
    if (conditionCanonicalKey(entry?.name) !== targetKey) continue
    const val = entry?.value
    if (val !== null && val !== undefined && val !== '') return val
    if (!hasMatch) {
      firstMatch = val ?? null
      hasMatch = true
    }
  }
  return hasMatch ? firstMatch : null
}

export function formatStrengthNumber(value) {
  if (value === null || value === undefined || value === '') {
    return { display: '', raw: '', rounded: false, showRawTitle: false }
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { display: '', raw: String(value), rounded: false, showRawTitle: false }
  }
  if (value === 0) {
    return { display: '0', raw: '0', rounded: false, showRawTitle: false }
  }
  const abs = Math.abs(value)
  let display
  if (abs >= 0.01 && abs < 10000) {
    display = value.toFixed(3)
  } else if (abs >= 0.001 && abs < 0.01) {
    display = value.toPrecision(3)
  } else {
    display = value.toExponential(2)
  }
  const raw = String(value)
  const rounded = Number(display) !== value
  const showRawTitle = rounded || /[eE]/.test(display)
  return { display, raw, rounded, showRawTitle }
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
      strain: findConditionValue(conditions, 'strain'),
      medium: findConditionValue(conditions, 'medium'),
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
