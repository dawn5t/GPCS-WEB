import test from 'node:test'
import assert from 'node:assert/strict'
import {
  conditionCanonicalKey,
  formatStrengthNumber,
  normalizeMeasurements,
  selectStrength,
  standardConditionLabel,
} from '../src/utils/partStrength.js'

const record = (value = 0.1302, extra = {}) => ({
  measure: { name: 'strength', value, unit: 'RPU' },
  environment: [
    { name: 'strain', value: 'E. coli BW25113', unit: '' },
    { name: 'medium', value: 'EZ Rich', unit: '' },
    { name: 'time', value: 2, unit: 'h' },
  ],
  referenceID: 28,
  calibrationID: null,
  ...extra,
})
const part = (...entries) => ({ ID: 32, properties: { strength: entries } })

test('legacy measurements preserve every condition and missing method without fabricating an identity', () => {
  const raw = record()
  raw.environment.push({ name: 'temperature', value: 30, unit: '°C', distribution: null })
  const [measurement] = normalizeMeasurements(part(raw))
  assert.equal(measurement.value, 0.1302)
  assert.equal(measurement.unit, 'RPU')
  assert.equal(measurement.strain, 'E. coli BW25113')
  assert.equal(measurement.medium, 'EZ Rich')
  assert.deepEqual(measurement.conditions, raw.environment)
  assert.equal(measurement.methodID, null)
  assert.equal(measurement.backendID, null)
  assert.equal(measurement.identityScope, 'snapshot')
  assert.equal(measurement.referenceID, 28)
  assert.equal(measurement.raw, raw)
})

test('first valid default and explicit selection both keep numeric zero', () => {
  const measurements = normalizeMeasurements(part(record(0)))
  assert.equal(selectStrength({ measurements }).measurement.value, 0)
  const result = selectStrength({ measurements, selection: { measurementID: measurements[0].id } })
  assert.equal(result.state, 'selected')
  assert.equal(result.measurement.value, 0)
  assert.equal(result.isStandard, false)
})

test('default display does not merge measurements with different references or units', () => {
  const measurements = normalizeMeasurements(part(
    record(0.1302),
    record(0.2, { referenceID: 29 }),
    record(0.3, { measure: { name: 'strength', value: 0.3, unit: 'RRU' } }),
  ))
  assert.equal(new Set(measurements.map((entry) => entry.id)).size, 3)
  assert.equal(selectStrength({ measurements }).measurement, measurements[0])
  const result = selectStrength({ measurements, selection: { measurementID: measurements[2].id } })
  assert.equal(result.measurement.unit, 'RRU')
  assert.equal(result.measurement.referenceID, 28)
})

test('identical measurements from distinct supplied provenance remain distinguishable', () => {
  const first = { dataset: 'Experiment A', accession: 'measurement-10', contributors: ['Lab A'] }
  const second = { dataset: 'Experiment B', accession: 'measurement-20', contributors: ['Lab B'] }
  const measurements = normalizeMeasurements(part(record(0.1302, { provenance: first }), record(0.1302, { provenance: second }), record()))
  assert.deepEqual(measurements[0].provenance, first)
  assert.deepEqual(measurements[1].provenance, second)
  assert.equal(measurements[2].provenance, undefined)
  assert.notEqual(measurements[0].id, measurements[1].id)
  assert.equal(selectStrength({ measurements }).measurement, measurements[0])
  const result = selectStrength({ measurements, selection: { measurementID: measurements[1].id } })
  assert.deepEqual(result.measurement.provenance, second)
  assert.equal(result.measurement.referenceID, 28)
})

test('stale explicit selection cannot fall back to another record or a suggested default', () => {
  const previous = normalizeMeasurements(part(record()))
  const measurements = normalizeMeasurements(part(record(0.42)))
  const result = selectStrength({ measurements, selection: { measurementID: previous[0].id }, profile: { approved: true, measurementID: measurements[0].id } })
  assert.equal(result.state, 'missing')
  assert.equal(result.reason, 'stale-selection')
  assert.equal(result.measurement, null)
})

test('missing and invalid values never become zero or a selectable strength', () => {
  for (const value of [null, undefined, '', 'not numeric', false, [], NaN, Infinity]) {
    const measurements = normalizeMeasurements(part({ ...record(), measure: { value, unit: 'RPU' } }))
    const result = selectStrength({ measurements, selection: { measurementID: measurements[0].id } })
    assert.equal(result.state, 'missing')
    assert.equal(result.reason, 'invalid-value')
    assert.equal(result.measurement, null)
  }
  assert.deepEqual(normalizeMeasurements({}), [])
})

test('duplicate backend IDs cannot silently select one measurement', () => {
  const measurements = normalizeMeasurements(part(record(1, { measurementID: 5 }), record(2, { measurementID: 5, referenceID: 29 })))
  assert.equal(measurements[0].backendID, 5)
  assert.equal(measurements[0].identityScope, 'backend')
  assert.equal(selectStrength({ measurements, selection: { measurementID: measurements[0].id } }).state, 'ambiguous')
})

test('unvalidated profile claims cannot override the first valid default or certify a standard', () => {
  const measurements = normalizeMeasurements(part(record()))
  for (const profile of [null, {}, { default: true }, { approved: true, measurementID: measurements[0].id }]) {
    assert.equal(selectStrength({ measurements, profile }).reason, 'first-valid-default')
    assert.equal(selectStrength({ measurements, profile }).isStandard, false)
    assert.equal(selectStrength({ measurements, profile, selection: { measurementID: measurements[0].id } }).isStandard, false)
  }
  assert.equal(selectStrength({ measurements: [] }).reason, 'no-valid-measurements')
})

test('bulk export checkbox changes do not invalidate the current snapshot selection', () => {
  const source = part(record(), record(2))
  const before = normalizeMeasurements(source)
  source.properties.strength[0].selected = true
  source.properties.strength[1].selected = false
  const after = normalizeMeasurements(source)
  assert.equal(selectStrength({ measurements: after, selection: { measurementID: before[0].id } }).state, 'selected')
  assert.equal(after[0].raw.selected, true)
})

test('BCD8 fixture keeps its five values, units, hosts and times distinct', () => {
  const measurements = normalizeMeasurements(part(
    record(0.1302),
    record(0.0613, { measure: { value: 0.0613, unit: 'RRU' }, environment: [{ name: 'strain', value: 'E. coli MG1655' }, { name: 'medium', value: 'M9(Gly)' }, { name: 'time', value: 5, unit: 'h' }] }),
    record(0.0596, { measure: { value: 0.0596, unit: 'RRU' }, environment: [{ name: 'strain', value: 'K. oxytoca M5a1' }, { name: 'medium', value: 'M9(Gly)' }, { name: 'time', value: 5, unit: 'h' }] }),
    record(0.3234, { measure: { value: 0.3234, unit: 'RRU' }, environment: [{ name: 'strain', value: 'R. tropici CIAT899' }, { name: 'medium', value: 'TY' }, { name: 'time', value: 17, unit: 'h' }] }),
    record(0.0669, { measure: { value: 0.0669, unit: 'RRU' }, environment: [{ name: 'strain', value: 'E. coli DH10B' }, { name: 'medium', value: 'M9(Gly)' }, { name: 'time', value: 5, unit: 'h' }] }),
  ))
  assert.deepEqual(measurements.map(({ value, unit }) => [value, unit]), [[0.1302, 'RPU'], [0.0613, 'RRU'], [0.0596, 'RRU'], [0.3234, 'RRU'], [0.0669, 'RRU']])
  assert.equal(selectStrength({ measurements }).measurement, measurements[0])
  assert.equal(measurements[3].conditions[2].value, 17)
  assert.ok(measurements.every((entry) => entry.methodID === null && entry.referenceID === 28))
})

test('a versioned server display default selects one content identity without certifying a standard', () => {
  const measurements = normalizeMeasurements(part(
    record(0, { measurementID: 'content-v1:zero', measurementIdentityScope: 'content' }),
    record(0.0669, { measurementID: 'content-v1:other', measurementIdentityScope: 'content' }),
  ))
  const displayDefault = { version: 1, status: 'selected', ruleID: 'display-rule', measurementID: 'content-v1:zero' }
  const result = selectStrength({ measurements, displayDefault })
  assert.equal(result.state, 'selected')
  assert.equal(result.reason, 'display-default')
  assert.equal(result.measurement.value, 0)
  assert.equal(result.measurement.identityScope, 'content')
  assert.equal(result.isStandard, false)
  assert.equal(selectStrength({ measurements, displayDefault, selection: { measurementID: measurements[1].id } }).measurement.value, 0.0669)
  assert.equal(selectStrength({ measurements, displayDefault, selection: { measurementID: 'stale' } }).reason, 'stale-selection')
})

test('unknown contracts, missing default targets and duplicate content never choose a first result', () => {
  const source = record(1, { measurementID: 'content-v1:one', measurementIdentityScope: 'content' })
  const measurements = normalizeMeasurements(part(source))
  for (const displayDefault of [
    {}, { version: 2, status: 'selected', measurementID: 'content-v1:one' },
    { version: '1', status: 'selected', measurementID: 'content-v1:one' },
    { version: 1, status: 'invalid', measurementID: 'content-v1:one' },
    { version: 1, status: 'selected', measurementID: 'missing' },
    { version: 1, status: 'selected', measurementID: null },
  ]) assert.notEqual(selectStrength({ measurements, displayDefault }).state, 'selected')
  const displayDefault = { version: 1, status: 'selected', ruleID: 'r', measurementID: 'content-v1:one' }
  assert.equal(selectStrength({ measurements: normalizeMeasurements(part(source, source)), displayDefault }).state, 'ambiguous')
  assert.notEqual(selectStrength({ measurements: normalizeMeasurements(part({ ...source, measurementIdentityScope: undefined })), displayDefault }).state, 'selected')
  assert.equal(selectStrength({ measurements, displayDefault: {version: 1, status: 'ambiguous'} }).reason, 'default-ambiguous')
  assert.equal(selectStrength({ measurements, displayDefault: {version: 1, status: 'missing'} }).reason, 'default-unavailable')
})

test('unconfigured defaults skip invalid values in existing order and restore after a manual choice', () => {
  const measurements = normalizeMeasurements(part(
    record(null), record(false), record('1'), record(NaN), record(Infinity), record(0), record(10),
  ))
  for (const displayDefault of [null, { version: 1, status: 'unconfigured' }]) {
    const automatic = selectStrength({ measurements, displayDefault })
    assert.equal(automatic.reason, 'first-valid-default')
    assert.equal(automatic.measurement, measurements[5])
    assert.equal(automatic.isStandard, false)
    const manual = selectStrength({ measurements, displayDefault, selection: { measurementID: measurements[6].id } })
    assert.equal(manual.measurement.value, 10)
    assert.equal(selectStrength({ measurements, displayDefault, selection: null }).measurement, automatic.measurement)
  }
  assert.equal(selectStrength({ measurements: measurements.slice(0, 5) }).reason, 'no-valid-measurements')
})

test('formatStrengthNumber formats normal, small, large, zero and non-finite values consistently', () => {
  assert.deepEqual(formatStrengthNumber(null), { display: '', raw: '', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(undefined), { display: '', raw: '', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(''), { display: '', raw: '', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(NaN), { display: '', raw: 'NaN', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(Infinity), { display: '', raw: 'Infinity', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(0), { display: '0', raw: '0', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(-0), { display: '0', raw: '0', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(0.013750807411236578), {
    display: '0.014', raw: '0.013750807411236578', rounded: true, showRawTitle: true,
  })
  assert.deepEqual(formatStrengthNumber(8.568450448047711), {
    display: '8.568', raw: '8.568450448047711', rounded: true, showRawTitle: true,
  })
  assert.deepEqual(formatStrengthNumber(1.5), { display: '1.500', raw: '1.5', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(5.509), { display: '5.509', raw: '5.509', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(0.01), { display: '0.010', raw: '0.01', rounded: false, showRawTitle: false })
  assert.deepEqual(formatStrengthNumber(0.009999), { display: '0.0100', raw: '0.009999', rounded: true, showRawTitle: true })
  assert.deepEqual(formatStrengthNumber(0.001234), { display: '0.00123', raw: '0.001234', rounded: true, showRawTitle: true })
  assert.deepEqual(formatStrengthNumber(0.0009999), { display: '1.00e-3', raw: '0.0009999', rounded: true, showRawTitle: true })
  assert.deepEqual(formatStrengthNumber(0.0001375), { display: '1.38e-4', raw: '0.0001375', rounded: true, showRawTitle: true })
  assert.deepEqual(formatStrengthNumber(9999.9999), { display: '10000.000', raw: '9999.9999', rounded: true, showRawTitle: true })
  assert.deepEqual(formatStrengthNumber(10000), { display: '1.00e+4', raw: '10000', rounded: false, showRawTitle: true })
  assert.deepEqual(formatStrengthNumber(-12345), { display: '-1.23e+4', raw: '-12345', rounded: true, showRawTitle: true })
})

test('condition matching is case-insensitive, prefers non-empty values, and never hijacks non-standard labels', () => {
  assert.equal(conditionCanonicalKey(' Strain '), 'strain')
  assert.equal(conditionCanonicalKey(null), '')
  assert.equal(standardConditionLabel('Strain', 'zh'), '菌株')
  assert.equal(standardConditionLabel('Medium', 'zh'), '培养基')
  assert.equal(standardConditionLabel('TIME', 'zh'), '时间')
  assert.equal(standardConditionLabel('Temperature', 'zh'), '温度')
  assert.equal(standardConditionLabel('Temperature', 'en-US'), 'Temperature')
  for (const custom of ['Source', 'Method', 'Empty', 'Host', 'Type', 'Length', 'toString', 'constructor', 'Input:Sensor1', 'Sensor1:CDS', 'TF:LuxR', 'IPTG']) {
    assert.equal(standardConditionLabel(custom, 'zh'), custom)
    assert.equal(standardConditionLabel(custom, 'en'), custom)
  }
  const raw = record(0.0137508, {
    measure: { name: 'strength', value: 0.0137508, unit: 'RRU' },
    environment: [
      { name: 'strain', value: null, unit: '' },
      { name: 'Strain', value: 'MG1655-ALT', unit: '' },
      { name: 'Medium', value: 'M9(gly)', unit: '' },
      { name: 'Time', value: 5, unit: 'h' },
    ],
  })
  const [measurement] = normalizeMeasurements(part(raw))
  assert.equal(measurement.strain, 'MG1655-ALT')
  assert.equal(measurement.medium, 'M9(gly)')
  assert.deepEqual(measurement.conditions, raw.environment)
  assert.equal(measurement.raw, raw)
})

test('standardConditionLabel localizes common lab conditions, typo aliases, Addition:* and Gain(*) cleanly', () => {
  // Base lab conditions & legacy typo alias
  assert.equal(standardConditionLabel('Temeprature', 'zh'), '温度')
  assert.equal(standardConditionLabel('Temeprature', 'en'), 'Temperature')
  assert.equal(standardConditionLabel('Container', 'zh'), '容器')
  assert.equal(standardConditionLabel('Container', 'en'), 'Container')
  assert.equal(standardConditionLabel('TotalVolume', 'zh'), '总体积')
  assert.equal(standardConditionLabel('TotalVolume', 'en'), 'Total volume')
  assert.equal(standardConditionLabel('InoculationRatio', 'zh'), '接种比例')
  assert.equal(standardConditionLabel('InoculationRatio', 'en'), 'Inoculation ratio')
  assert.equal(standardConditionLabel('Shaking', 'zh'), '摇床转速')
  assert.equal(standardConditionLabel('Shaking', 'en'), 'Shaking')
  assert.equal(standardConditionLabel('Arabinose', 'zh'), '阿拉伯糖')
  assert.equal(standardConditionLabel('Arabinose', 'en'), 'Arabinose')
  assert.equal(standardConditionLabel('Inducer', 'zh'), '诱导物')
  assert.equal(standardConditionLabel('Inducer', 'en'), 'Inducer')

  // Addition:* translates known antibiotics/reagents in zh and keeps standard abbreviations intact
  assert.equal(standardConditionLabel('Addition:Gentamicin', 'zh'), '添加物：庆大霉素')
  assert.equal(standardConditionLabel('Addition:Kanamycin', 'zh'), '添加物：卡那霉素')
  assert.equal(standardConditionLabel('Addition:Chloramphenicol', 'zh'), '添加物：氯霉素')
  assert.equal(standardConditionLabel('Addition:TraceMetal', 'zh'), '添加物：微量元素')
  assert.equal(standardConditionLabel('Addition:IPTG', 'zh'), '添加物：IPTG')
  assert.equal(standardConditionLabel('Addition:aTc', 'zh'), '添加物：aTc')
  assert.equal(standardConditionLabel('Addition:pC-HSL', 'zh'), '添加物：pC-HSL')
  assert.equal(standardConditionLabel('Addition:C6-HSL', 'zh'), '添加物：C6-HSL')
  assert.equal(standardConditionLabel('Addition:Gentamicin', 'en'), 'Addition: Gentamicin')
  assert.equal(standardConditionLabel('Addition:IPTG', 'en'), 'Addition: IPTG')
  assert.equal(standardConditionLabel('Addition:', 'zh'), 'Addition:')

  // Gain(*) preserves fluorescent channel codes and translates strength
  assert.equal(standardConditionLabel('Gain(FLUO500/530)', 'zh'), '增益 (FLUO500/530)')
  assert.equal(standardConditionLabel('Gain(strength)', 'zh'), '增益 (强度)')
  assert.equal(standardConditionLabel('Gain(FLUO500/530)', 'en'), 'Gain (FLUO500/530)')
  assert.equal(standardConditionLabel('Gain', 'zh'), '增益')
  assert.equal(standardConditionLabel('Gain()', 'zh'), 'Gain()')
})
