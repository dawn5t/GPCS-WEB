import test from 'node:test'
import assert from 'node:assert/strict'
import { createPartSampleSelection, summarizeSampleIssues } from '../src/utils/partSampleSelection.js'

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
