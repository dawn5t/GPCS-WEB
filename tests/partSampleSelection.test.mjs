import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  createPartSampleSelection,
  formatSampleConditionOption,
  sampleConditionFields,
  sampleConditionLabel,
  sampleMediumLabel,
  summarizeSampleIssues,
} from '../src/utils/partSampleSelection.js'

const partID = 1404
const experimentID = 541
const candidatesPath = `/api/part/${partID}/sample-statistics/experiments`
const resultPath = `/api/part/${partID}/experiments/${experimentID}/sample-statistics`
const versionPath = `/api/part/${partID}/sample-statistics/version`
const dataVersion = { dataset: 'default-copy', indexVersion: 'index-a', ruleVersion: 'rule-a' }
const group = {
  id: 'a', measurementName: 'RPU', sourceUnit: '', condition: 'SD-ALL_40h',
  contextID: 1955, partIDs: [partID], status: 'ready', mean: 8.568450448047711,
  n: 3, sd: 0.18410991180091255,
  records: [
    { id: '1_1', value: 8.734580550413972, included: true },
    { id: '2_1', value: 8.600263817114737, included: true },
    { id: '3_1', value: 8.370506976614424, included: true },
  ],
  issues: [],
}
const page = {
  partId: partID, generation: dataVersion.indexVersion, dataVersion,
  items: [{ experimentId: experimentID, name: 'FlowQC results', relation: 'direct' }],
  nextCursor: null,
}
const result = {
  partID, experimentID, experimentName: 'FlowQC results', methodID: 40,
  methodFingerprint: 'fingerprint-a', dataVersion, groups: [group], issues: [],
}

function fixture() {
  const saved = []
  let state
  const server = new Map([[candidatesPath, () => page], [resultPath, () => result], [versionPath, () => dataVersion]])
  const scope = { partID, context: null }
  const session = createPartSampleSelection({
    client: { get: async (path, { params, signal }) => ({ data: await server.get(path)(params, signal) }) },
    getScope: () => scope,
    onChange(value) { state = value },
    save(file) { saved.push(file) },
  })
  return { session, saved, server, scope, get state() { return state } }
}

async function choose(session) {
  await session.open()
  await session.selectExperiment(experimentID)
  session.selectGroup(group.id)
}

test('default strength loads as a summary and the full group loads on demand', async () => {
  const run = fixture()
  const { records, issues, ...summaryGroup } = group
  run.server.set(`/api/part/${partID}/sample-statistics/default`, () => ({
    partID, dataVersion, status: 'ready', summary: { experimentID, group: summaryGroup },
  }))
  await run.session.loadDefault()
  assert.equal(run.state.applied.group.mean, group.mean)
  assert.equal(run.state.applied.group.records, undefined)
  await run.session.loadDetails()
  assert.deepEqual(run.state.applied.group.records, records)
})

test('the applied sample group and the saved JSON retain the same records and full precision', async () => {
  const run = fixture()
  run.server.set(resultPath, (params) => {
    assert.equal(params.generation, dataVersion.indexVersion)
    return result
  })
  run.server.set(versionPath, (params) => {
    assert.equal(params.experimentID, experimentID)
    return dataVersion
  })
  await choose(run.session)
  assert.equal(await run.session.apply(), true)
  assert.equal(run.state.applied.group.mean, group.mean)
  await run.session.download()
  assert.equal(run.saved.length, 1)
  const file = JSON.parse(run.saved[0].text)
  assert.deepEqual(file.group, group)
  assert.deepEqual(file.dataVersion, dataVersion)
  assert.equal(file.methodFingerprint, result.methodFingerprint)
  assert.equal(file.experimentID, experimentID)
})

test('a delayed experiment read cannot replace the newly selected experiment', async () => {
  const run = fixture()
  const secondID = 542
  run.server.set(candidatesPath, () => ({
    ...page, items: [...page.items, { experimentId: secondID, name: 'Another experiment', relation: 'direct' }],
  }))
  let release
  run.server.set(resultPath, () => new Promise(resolve => { release = resolve }))
  run.server.set(resultPath.replace('/541/', '/542/'), () => ({ ...result, experimentID: secondID }))
  await run.session.open()
  const earlier = run.session.selectExperiment(experimentID)
  await run.session.selectExperiment(secondID)
  release(result)
  await earlier
  assert.equal(run.state.draft.experimentID, secondID)
  assert.equal(run.state.draft.result.experimentID, secondID)
})

test('canceling the draft leaves the previous same-version group applied', async () => {
  const run = fixture()
  await choose(run.session)
  await run.session.apply()
  await run.session.open()
  run.session.close()
  assert.equal(run.state.draft, null)
  assert.equal(run.state.applied.group.id, group.id)
})

test('a changed version refreshes candidates and clears the applied and draft groups', async () => {
  const run = fixture()
  await choose(run.session)
  await run.session.apply()
  await run.session.open()
  const updated = { ...dataVersion, indexVersion: 'index-b' }
  run.server.set(versionPath, () => updated)
  run.server.set(candidatesPath, () => ({ ...page, generation: updated.indexVersion, dataVersion: updated }))
  assert.equal(await run.session.apply(), false)
  assert.equal(run.state.applied, null)
  assert.equal(run.state.draft.result, null)
  assert.equal(run.state.draft.version.indexVersion, 'index-b')
  assert.equal(run.state.draft.notice, 'changed')
  assert.deepEqual(run.saved, [])
})

test('revocation before download removes the old applied measurements and prevents saving', async () => {
  const run = fixture()
  await choose(run.session)
  await run.session.apply()
  run.server.set(versionPath, () => {
    throw { response: { status: 403, data: { detail: { code: 'sample_statistics_read_denied' } } } }
  })
  await run.session.download()
  assert.equal(run.state.applied, null)
  assert.equal(run.state.issue, 'denied')
  assert.deepEqual(run.saved, [])
})

test('a permission check arriving after the dataset changes cannot save the previous group', async () => {
  const run = fixture()
  await choose(run.session)
  await run.session.apply()
  let release
  run.server.set(versionPath, () => new Promise(resolve => { release = resolve }))
  const pending = run.session.download()
  run.scope.context = 'another-dataset'
  release(dataVersion)
  await pending
  assert.deepEqual(run.saved, [])
})

test('an unverified group can be inspected but does not offer a statistics file', async () => {
  const run = fixture()
  const uncovered = {
    ...group, status: 'incomplete', n: null, mean: null, sd: null,
    issues: [{ code: 'source_row_missing', recordID: '4_1' }],
  }
  run.server.set(resultPath, () => ({ ...result, groups: [uncovered] }))
  await choose(run.session)
  assert.equal(await run.session.apply(), false)
  assert.deepEqual(run.state.draft.result.groups[0], uncovered)
  assert.equal(run.state.applied, null)
  await run.session.download()
  assert.deepEqual(run.saved, [])
})

test('a result read can be retried after a temporary failure', async () => {
  const run = fixture()
  await run.session.open()
  run.server.set(resultPath, () => { throw new Error('network unavailable') })
  await run.session.selectExperiment(experimentID)
  assert.equal(run.state.draft.failure.kind, 'failed')
  assert.equal(run.state.draft.result, null)
  run.server.set(resultPath, () => result)
  assert.equal(await run.session.retry(), true)
  assert.equal(run.state.draft.result, result)
})

test('opening and canceling a draft preserves an incomplete default and its retry action', async () => {
  const run = fixture()
  run.server.set(`/api/part/${partID}/sample-statistics/default`, () => ({
    partID, dataVersion, status: 'incomplete', summary: null,
  }))
  await run.session.loadDefault()
  await run.session.open()
  run.session.close()
  assert.equal(run.state.issue, 'busy')
  assert.equal(run.state.retryAction, 'default')
})

test('a late default cannot replace newer experiment data from the open drawer', async () => {
  const run = fixture()
  let release
  run.server.set(`/api/part/${partID}/sample-statistics/default`, () => new Promise(resolve => { release = resolve }))
  const pending = run.session.loadDefault()
  const latest = { ...dataVersion, indexVersion: 'current' }
  run.server.set(candidatesPath, () => ({ ...page, generation: 'current', dataVersion: latest }))
  run.server.set(resultPath, () => ({ ...result, dataVersion: latest }))
  await run.session.open()
  run.session.close()
  release({partID, dataVersion, status: 'ready', summary: {experimentID, group}})
  await pending
  assert.equal(run.state.applied, null)
  assert.equal(run.state.issue, 'changed')
})

test('a failed version check can retry the same download', async () => {
  const run = fixture()
  await choose(run.session)
  await run.session.apply()
  run.server.set(versionPath, () => { throw { response: {status: 503} } })
  await run.session.download()
  assert.equal(run.state.retryAction, 'download')
  run.server.set(versionPath, () => dataVersion)
  await run.session.download()
  assert.equal(run.saved.length, 1)
  assert.equal(run.state.issue, null)
})

test('an unavailable selected experiment resets the draft and retries from available candidates', async () => {
  const run = fixture()
  await run.session.open()
  run.server.set(resultPath, () => {
    throw { response: { status: 404, data: { detail: { code: 'sample_statistics_scope_unavailable' } } } }
  })
  await run.session.selectExperiment(experimentID)
  assert.equal(run.state.draft.failure.kind, 'unavailable')
  assert.equal(await run.session.retry(), true)
  assert.deepEqual(run.state.draft.experiments, page.items)
})

test('summarizeSampleIssues groups repeated codes, keeps typed record/position identities distinct, and ignores null positions', () => {
  const repeated = Array.from({ length: 16 }, (_, index) => ({
    code: 'source_membership_unverified',
    recordID: null,
    sourcePosition: index,
  }))
  const summary = summarizeSampleIssues([
    ...repeated,
    { code: 'source_membership_unverified', recordID: '1', sourcePosition: 0 },
    { code: 'source_membership_unverified', recordID: '1', sourcePosition: 0 },
    { code: 'rule_not_applicable', recordID: null, sourcePosition: null },
    { code: 'source_row_missing', recordID: '', sourcePosition: -1 },
    { code: 'source_row_missing', recordID: null, sourcePosition: null },
  ])
  assert.equal(summary.length, 3)
  assert.equal(summary[0].code, 'source_membership_unverified')
  assert.equal(summary[0].count, 18)
  assert.equal(summary[0].records.length, 17)
  assert.deepEqual(summary[0].records[0], { kind: 'position', position: 1 })
  assert.deepEqual(summary[0].records[15], { kind: 'position', position: 16 })
  assert.deepEqual(summary[0].records[16], { kind: 'id', value: '1' })
  assert.deepEqual(summary[1], { code: 'rule_not_applicable', count: 1, records: [] })
  assert.deepEqual(summary[2], { code: 'source_row_missing', count: 2, records: [] })
  assert.deepEqual(summarizeSampleIssues(null), [])
})

const zhLocale = JSON.parse(readFileSync(new URL('../src/locales/zh.json', import.meta.url), 'utf8'))
const enLocale = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'))

function translator(localeObj) {
  return (path, params = {}) => {
    const raw = path.split('.').reduce((acc, part) => acc?.[part], localeObj)
    if (typeof raw !== 'string') return path
    return raw.replace(/\{(\w+)\}/g, (_, key) => String(params[key] ?? ''))
  }
}

test('sampleMediumLabel, sampleConditionFields and bilingual sampleConditionLabel handle SD-All -> SC-Gal and generic conditions', () => {
  const tZh = translator(zhLocale)
  const tEn = translator(enLocale)

  assert.equal(sampleMediumLabel({ medium: 'SD-All → SC-Gal' }, tZh), 'SD-All → SC 半乳糖培养基')
  assert.equal(sampleMediumLabel({ medium: 'SD-All → SC-Gal' }, tEn), 'SD-All → SC-Gal')

  const genericGroup = {
    condition: null,
    medium: null,
    cultureHours: null,
    conditions: [
      { name: 'Strain', value: 'MG1655-ALT', unit: '' },
      { name: 'Addition:IPTG', value: 1, unit: 'mmol/L' },
      { name: 'Temeprature', value: 37, unit: '°C' },
      { name: 'Inducer', value: 'aTc', unit: '' },
      { name: 'UnrelatedNote', value: 'hidden', unit: '' },
    ],
  }
  assert.deepEqual(
    sampleConditionFields(genericGroup).map(field => field.name),
    ['Strain', 'Addition:IPTG', 'Temeprature', 'Inducer'],
  )
  // Fallback label summarizes top 3 fields in the active locale (never leaking Chinese into English UI).
  assert.equal(
    sampleConditionLabel(genericGroup, tZh, 'zh'),
    '菌株: MG1655-ALT, 添加物：IPTG: 1 mmol/L, 温度: 37 °C',
  )
  assert.equal(
    sampleConditionLabel(genericGroup, tEn, 'en'),
    'Strain: MG1655-ALT, Addition: IPTG: 1 mmol/L, Temperature: 37 °C',
  )
  assert.equal(sampleConditionLabel({ condition: null, medium: null, cultureHours: null, conditions: [] }, tEn, 'en'), 'Condition not recorded')
})

test('formatSampleConditionOption disambiguates empty sourceUnit, replicateGroup, 2D grids, missing keys, unit diffs and all conditions', () => {
  const tZh = translator(zhLocale)
  const tEn = translator(enLocale)
  const base = { condition: 'M9_5h', medium: 'M9', cultureHours: 5, host: 'E. coli', contextName: 'Ctx1', records: [] }

  // Tier 1: empty sourceUnit vs recorded sourceUnit
  const unitPeers = [
    { ...base, id: 'u1', sourceUnit: 'RRU', conditions: [] },
    { ...base, id: 'u2', sourceUnit: '', conditions: [] },
  ]
  assert.equal(formatSampleConditionOption(unitPeers[0], unitPeers, { t: tZh, locale: 'zh' }), 'M9_5h, M9, 5 小时 (RRU)')
  assert.equal(formatSampleConditionOption(unitPeers[1], unitPeers, { t: tZh, locale: 'zh' }), 'M9_5h, M9, 5 小时 (未登记单位)')
  assert.equal(formatSampleConditionOption(unitPeers[1], unitPeers, { t: tEn, locale: 'en' }), 'M9_5h, M9, 5 h (Unit not recorded)')

  // Tier 3: replicateGroup
  const repPeers = [
    { ...base, id: 'r1', sourceUnit: 'RRU', replicateGroup: 'batch-A', conditions: [] },
    { ...base, id: 'r2', sourceUnit: 'RRU', replicateGroup: 'batch-B', conditions: [] },
  ]
  assert.equal(formatSampleConditionOption(repPeers[0], repPeers, { t: tZh, locale: 'zh' }), 'M9_5h, M9, 5 小时 (生物学重复组 · batch-A)')

  // Tier 4a: 2D grid (Addition:IPTG x Temperature) + missing-key asymmetry + same value different units
  const gridPeers = [
    {
      ...base, id: 'g1', sourceUnit: 'RRU', replicateGroup: null,
      conditions: [{ name: 'Addition:IPTG', value: 1, unit: 'mmol/L' }, { name: 'Temperature', value: 30, unit: '°C' }],
    },
    {
      ...base, id: 'g2', sourceUnit: 'RRU', replicateGroup: null,
      conditions: [{ name: 'Addition:IPTG', value: 1, unit: 'umol/L' }, { name: 'Temperature', value: 30, unit: '°C' }],
    },
    {
      ...base, id: 'g3', sourceUnit: 'RRU', replicateGroup: null,
      conditions: [{ name: 'Temperature', value: 37, unit: '°C' }],
    },
  ]
  assert.equal(
    formatSampleConditionOption(gridPeers[0], gridPeers, { t: tEn, locale: 'en', unavailableLabel: 'Not provided' }),
    'M9_5h, M9, 5 h (Addition: IPTG: 1 mmol/L, Temperature: 30 °C)',
  )
  assert.equal(
    formatSampleConditionOption(gridPeers[1], gridPeers, { t: tEn, locale: 'en', unavailableLabel: 'Not provided' }),
    'M9_5h, M9, 5 h (Addition: IPTG: 1 umol/L, Temperature: 30 °C)',
  )
  assert.equal(
    formatSampleConditionOption(gridPeers[2], gridPeers, { t: tEn, locale: 'en', unavailableLabel: 'Not provided' }),
    'M9_5h, M9, 5 h (Addition: IPTG: Not provided, Temperature: 37 °C)',
  )

  // Tier 4b: non-display condition (ReferenceConstruct / raw Condition whitespace variant) still disambiguates
  const rawPeers = [
    {
      id: 'c1', condition: 'SC-Gly/Glu 1%_16h', conditionInterpreted: true, medium: 'SC-Gly/Glu 1%', cultureHours: 16,
      host: 'Yeast', contextName: 'Ctx1', sourceUnit: '', replicateGroup: null, records: [],
      conditions: [{ name: 'Condition', value: 'SC-Gly/Glu 1%_16h', unit: '' }, { name: 'ReferenceConstruct', value: 'J23101', unit: '' }],
    },
    {
      id: 'c2', condition: 'SC-Gly/Glu1%_16h', conditionInterpreted: true, medium: 'SC-Gly/Glu 1%', cultureHours: 16,
      host: 'Yeast', contextName: 'Ctx1', sourceUnit: '', replicateGroup: null, records: [],
      conditions: [{ name: 'Condition', value: 'SC-Gly/Glu1%_16h', unit: '' }, { name: 'ReferenceConstruct', value: 'J23119', unit: '' }],
    },
  ]
  assert.match(formatSampleConditionOption(rawPeers[0], rawPeers, { t: tEn, locale: 'en' }), /ReferenceConstruct: J23101/)
  assert.match(formatSampleConditionOption(rawPeers[1], rawPeers, { t: tEn, locale: 'en' }), /ReferenceConstruct: J23119/)

  // Tier 5: fallback to group number when completely identical
  const identicalPeers = [
    { ...base, id: 'i1', sourceUnit: 'RRU', replicateGroup: null, conditions: [] },
    { ...base, id: 'i2', sourceUnit: 'RRU', replicateGroup: null, conditions: [] },
  ]
  assert.equal(formatSampleConditionOption(identicalPeers[1], identicalPeers, { t: tZh, locale: 'zh' }), 'M9_5h, M9, 5 小时 (第 2 组)')
})

test('zh and en locales define all new sampleStatistics reason codes and labels', () => {
  const requiredReasons = [
    'qc_excluded',
    'technical_replicates_unsupported',
    'contract_version_unsupported',
    'record_shape_invalid',
    'source_global_conditions_unverified',
  ]
  for (const locale of [zhLocale, enLocale]) {
    assert.ok(locale.sampleStatistics.sdToScGal)
    assert.ok(locale.sampleStatistics.unrecordedUnit)
    for (const code of requiredReasons) {
      assert.equal(typeof locale.sampleStatistics.reasons[code], 'string', `missing reason ${code}`)
      assert.ok(locale.sampleStatistics.reasons[code].trim().length > 0, `empty reason ${code}`)
    }
  }
})

