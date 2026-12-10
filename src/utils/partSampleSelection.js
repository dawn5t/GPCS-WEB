import { standardConditionLabel } from './partStrength.js'

const VERSION_FIELDS = ['dataset', 'indexVersion', 'ruleVersion']
const GROUP_STATES = new Set(['ready', 'empty', 'records_only', 'incomplete'])

function present(value) {
  return typeof value === 'string' && value.length > 0
}

function hasConditionValue(value) {
  return value !== null && value !== undefined && !(typeof value === 'string' && value.trim() === '')
}

function formatConditionEntry(field, locale) {
  const label = standardConditionLabel(field.name, locale)
  const text = typeof field.value === 'object' ? JSON.stringify(field.value) : String(field.value)
  const unit = present(field.unit) ? ` ${field.unit}` : ''
  return `${label}: ${text}${unit}`
}

export function sampleMediumLabel(group, t) {
  if (group.medium === 'SC-Gal') return t('sampleStatistics.scGal')
  if (group.medium === 'SD-All') return t('sampleStatistics.sdAll')
  if (group.medium === 'SD-All → SC-Gal') return t('sampleStatistics.sdToScGal')
  return group.medium
}

export function sampleConditionLabel(group, t, locale = 'zh') {
  if (group.conditionConflict) return group.condition || t('sampleStatistics.unknownCondition')
  const parts = [sampleMediumLabel(group, t)]
  if (group.condition && !group.conditionInterpreted) parts.unshift(group.condition)
  if (group.cultureHours != null) parts.push(t('sampleStatistics.hours', { hours: group.cultureHours }))
  const primary = parts.filter(Boolean).join(', ') || group.condition
  if (primary) return primary
  const structured = sampleConditionFields(group)
    .filter(field => hasConditionValue(field?.value))
    .slice(0, 3)
    .map(field => formatConditionEntry(field, locale))
  return structured.join(', ') || t('sampleStatistics.unknownCondition')
}

function validID(value) {
  return Number.isSafeInteger(value) && value > 0
}

function validVersion(value) {
  return present(value?.dataset) && present(value?.indexVersion)
    && (value.ruleVersion === null || present(value.ruleVersion))
}

function matchingVersion(left, right) {
  return validVersion(left) && validVersion(right) && VERSION_FIELDS.every(field => left[field] === right[field])
}

function matchingScope(left, right) {
  return left?.partID === right.partID && left?.context === right.context
}

function requireResponse(check) {
  if (!check) throw new Error('Invalid sample statistics response')
}

function sourceChanged() {
  return Object.assign(new Error('Sample statistics source changed'), { code: 'source_changed' })
}

function issueFor(error) {
  const status = error?.response?.status
  const code = error?.response?.data?.detail?.code ?? error?.code
  if (status === 409 || code === 'source_changed') return 'changed'
  if ([401, 403].includes(status) || code === 'sample_statistics_read_denied') return 'denied'
  if (status === 404) return code ? 'unavailable' : 'unsupported'
  if (status === 413 || code === 'sample_statistics_read_budget_exceeded') return 'too-large'
  if (status === 503) return 'busy'
  return 'failed'
}

function invalidatesSelection(issue) {
  return ['changed', 'denied', 'unsupported', 'unavailable'].includes(issue)
}

function validatePage(page, partID) {
  requireResponse(page?.partId === partID && validVersion(page.dataVersion)
    && page.generation === page.dataVersion.indexVersion
    && Array.isArray(page.items) && page.items.every(item => validID(item?.experimentId) && item.relation === 'direct')
    && (page.nextCursor === null || present(page.nextCursor)))
}

function validateResult(result, partID, experimentID) {
  requireResponse(result?.partID === partID && result.experimentID === experimentID
    && validVersion(result.dataVersion) && Array.isArray(result.groups) && Array.isArray(result.issues))
  const ids = new Set()
  for (const group of result.groups) {
    requireResponse(present(group?.id) && !ids.has(group.id) && GROUP_STATES.has(group.status)
      && Array.isArray(group.records) && Array.isArray(group.issues))
    if (group.status === 'ready') {
      requireResponse(validID(group.n) && Number.isFinite(group.mean)
        && (group.n === 1 ? group.sd === null : Number.isFinite(group.sd) && group.sd >= 0))
    }
    ids.add(group.id)
  }
}

function emptyDraft() {
  return {
    experiments: [], version: null, nextCursor: null, partial: false, experimentID: null,
    result: null, groupID: null, pending: null, failure: null, notice: null,
  }
}

function emptyState() {
  return { draft: null, applied: null, downloading: false, defaultPending: false, detailsPending: false, hasExperiments: null, issue: null, retryAction: null }
}

export function createPartSampleSelection({ client, getScope, onChange, save }) {
  let state = emptyState()
  let scope
  let draftRequest
  let downloadRequest
  let defaultRequest
  let observedVersion
  let detailsRequest

  function publish(patch) {
    state = { ...state, ...patch }
    onChange(state)
  }

  function editDraft(patch) {
    publish({ draft: { ...state.draft, ...patch } })
  }

  function basePath() {
    return `/api/part/${scope.partID}`
  }

  function stopDraftRequest() {
    draftRequest?.abort()
    draftRequest = null
  }

  function stopDownload() {
    downloadRequest?.abort()
    downloadRequest = null
  }

  function stopDetails() {
    detailsRequest?.abort()
    detailsRequest = null
  }

  function invalidateApplied(issue) {
    defaultRequest?.abort()
    stopDetails()
    stopDownload()
    publish({ applied: null, manuallyApplied: false, downloading: false, detailsPending: false, defaultPending: false, issue, retryAction: 'default' })
  }

  function clear(keepAvailability = false) {
    defaultRequest?.abort()
    stopDetails()
    stopDraftRequest()
    stopDownload()
    if (!keepAvailability) {
      observedVersion = null
      scope = null
    }
    publish({ ...emptyState(), hasExperiments: keepAvailability ? state.hasExperiments : null })
  }

  function close() {
    stopDraftRequest()
    publish({ draft: null })
  }

  async function read(path, params, signal, timeout = 20000) {
    const { data } = await client.get(path, { params, signal, timeout })
    return data
  }

  async function loadDefault() {
    clear()
    scope = { ...getScope() }
    if (!validID(scope.partID)) return
    const request = new AbortController()
    defaultRequest = request
    const current = () => !request.signal.aborted && matchingScope(scope, getScope())
    publish({ defaultPending: true })
    try {
      const response = await read(`${basePath()}/sample-statistics/default`, {}, request.signal)
      if (!current()) return
      requireResponse(response?.partID === scope.partID && validVersion(response.dataVersion))
      if (observedVersion && !matchingVersion(observedVersion, response.dataVersion)) throw sourceChanged()
      if (typeof response.hasExperiments === 'boolean') publish({ hasExperiments: response.hasExperiments })
      if (response.status === 'incomplete' && response.summary === null) {
        publish({ issue: 'busy', retryAction: 'default' })
        return
      }
      if (response.status === 'empty' && response.summary === null) return
      const summary = response.summary
      requireResponse(response.status === 'ready' && validID(summary?.experimentID)
        && present(summary.group?.id) && summary.group.status === 'ready'
        && Number.isFinite(summary.group.mean) && validID(summary.group.n))
      const { group, ...experiment } = summary
      publish({ applied: { result: { ...experiment, partID: scope.partID, dataVersion: response.dataVersion }, group } })
    } catch (error) {
      if (current()) publish({ issue: issueFor(error), retryAction: 'default' })
    } finally {
      if (current()) publish({ defaultPending: false })
    }
  }

  async function loadDetails() {
    const applied = state.applied
    if (!applied || state.detailsPending) return false
    if (Array.isArray(applied.group.records)) return true
    const { result, group } = applied
    const request = new AbortController()
    detailsRequest = request
    const current = () => !request.signal.aborted && state.applied === applied && matchingScope(scope, getScope())
    publish({ detailsPending: true, issue: null })
    try {
      const full = await read(`${basePath()}/experiments/${result.experimentID}/sample-statistics`,
        { generation: result.dataVersion.indexVersion }, request.signal)
      if (!current()) return false
      validateResult(full, result.partID, result.experimentID)
      const selected = full.groups.find(item => item.id === group.id)
      if (!matchingVersion(full.dataVersion, result.dataVersion) || selected?.status !== 'ready') throw sourceChanged()
      publish({ applied: { result: full, group: selected }, detailsPending: false })
      return true
    } catch (error) {
      if (current()) {
        const issue = issueFor(error)
        if (invalidatesSelection(issue)) invalidateApplied(issue)
        else publish({ issue, retryAction: 'details' })
      }
      return false
    } finally {
      if (detailsRequest === request) publish({ detailsPending: false })
    }
  }

  async function requestDraft(operation, load, accept) {
    if (!state.draft || !matchingScope(scope, getScope())) return false
    stopDraftRequest()
    const request = new AbortController()
    draftRequest = request
    const current = () => request === draftRequest && matchingScope(scope, getScope())
    editDraft({ pending: operation, failure: null })
    try {
      const data = await load(request.signal)
      if (!current()) return false
      accept(data)
      return true
    } catch (error) {
      if (!current()) return false
      const kind = issueFor(error)
      const invalidated = invalidatesSelection(kind)
      if (invalidated) {
        invalidateApplied(kind)
        publish({ draft: { ...emptyDraft(), notice: kind === 'changed' ? kind : null } })
      }
      if (kind === 'changed' && operation !== 'refresh') {
        await loadExperiments('refresh')
      } else {
        editDraft({ failure: { kind, operation: invalidated ? 'list' : operation } })
      }
      return false
    } finally {
      if (current()) {
        draftRequest = null
        if (state.draft) editDraft({ pending: null })
      }
    }
  }

  async function loadExperiments(operation = 'list', autoSelect = true) {
    const cursor = operation === 'more' ? state.draft?.nextCursor : null
    const previous = state.draft?.version
    const partID = scope?.partID
    const loaded = await requestDraft(operation, signal => read(`${basePath()}/sample-statistics/experiments`, {
      pageSize: 20, ...(cursor ? { cursor } : {}),
    }, signal), page => {
      validatePage(page, partID)
      observedVersion = page.dataVersion
      if (previous && !matchingVersion(previous, page.dataVersion)) throw sourceChanged()
      const changed = state.applied && !matchingVersion(state.applied.result.dataVersion, page.dataVersion)
      if (changed) invalidateApplied('changed')
      const experiments = new Map((cursor ? state.draft.experiments : []).map(item => [item.experimentId, item]))
      for (const item of page.items) experiments.set(item.experimentId, item)
      const draft = {
        experiments: [...experiments.values()], version: page.dataVersion, nextCursor: page.nextCursor,
        partial: state.draft.partial || page.partial === true, notice: changed ? 'changed' : state.draft.notice,
      }
      const applied = state.applied
      if (!previous && applied?.result.groups && !changed) {
        draft.experimentID = applied.result.experimentID
        draft.result = applied.result
        draft.groupID = applied.group.id
      }
      if (!previous && applied && !experiments.has(applied.result.experimentID) && !changed) {
        draft.experiments.push({ experimentId: applied.result.experimentID, name: applied.result.experimentName })
      }
      editDraft(draft)
    })
    const draft = state.draft
    if (loaded && autoSelect && operation === 'list' && draft && !draft.result && !draft.experimentID) {
      const onlyExperiment = draft.experiments.length === 1 && !draft.nextCursor && !draft.partial
      const id = state.applied?.result.experimentID ?? (onlyExperiment ? draft.experiments[0].experimentId : null)
      if (id) await selectExperiment(id)
    }
    return loaded
  }

  function open() {
    const currentScope = getScope()
    if (!matchingScope(scope, currentScope)) clear()
    if (!validID(currentScope.partID) || state.draft) return
    scope = { ...currentScope }
    stopDownload()
    publish({ draft: emptyDraft(), downloading: false })
    return loadExperiments()
  }

  function selectExperiment(experimentID) {
    if (!state.draft?.experiments.some(item => item.experimentId === experimentID)) return
    const partID = scope.partID
    const version = state.draft.version
    editDraft({ experimentID, result: null, groupID: null, notice: null })
    return requestDraft('result', signal => read(`${basePath()}/experiments/${experimentID}/sample-statistics`, {
      generation: version.indexVersion,
    }, signal), result => {
      validateResult(result, partID, experimentID)
      if (!matchingVersion(version, result.dataVersion)) throw sourceChanged()
      const active = state.applied?.result.experimentID === experimentID ? state.applied.group.id : null
      const ready = result.groups.filter(group => group.status === 'ready')
      editDraft({ result, groupID: active ?? (ready.length === 1 ? ready[0].id : null) })
    })
  }

  function selectGroup(groupID) {
    if (!state.draft?.result || (groupID !== null && !state.draft.result.groups.some(item => item.id === groupID))) return
    if (state.draft.pending === 'apply') {
      stopDraftRequest()
      editDraft({ pending: null })
    }
    editDraft({ groupID, failure: null })
  }

  async function checkVersion(result, signal) {
    const current = await read(`${basePath()}/sample-statistics/version`, {
      experimentID: result.experimentID,
    }, signal, 5000)
    requireResponse(validVersion(current))
    if (!matchingVersion(current, result.dataVersion)) throw sourceChanged()
  }

  function apply() {
    const { result, groupID, pending } = state.draft ?? {}
    const group = result?.groups.find(item => item.id === groupID)
    if (group?.status !== 'ready' || pending) return false
    return requestDraft('apply', signal => checkVersion(result, signal), () => {
      defaultRequest?.abort()
      stopDetails()
      stopDownload()
      publish({ draft: null, applied: { result, group }, manuallyApplied: true, detailsPending: false, downloading: false, defaultPending: false, issue: null })
    })
  }

  function loadMore() {
    if (state.draft?.nextCursor && !state.draft.pending) return loadExperiments('more')
  }

  function retry() {
    switch (state.draft?.failure?.operation) {
      case 'apply': return apply()
      case 'result': return selectExperiment(state.draft.experimentID)
      case 'more': return loadMore()
      default: return loadExperiments('list', false)
    }
  }

  async function download() {
    const applied = state.applied
    if (!Array.isArray(applied?.group?.records) || applied.group.status !== 'ready' || state.downloading || !matchingScope(scope, getScope())) return
    const { result, group } = applied
    const request = new AbortController()
    downloadRequest = request
    const current = () => request === downloadRequest && applied === state.applied && matchingScope(scope, getScope())
    publish({ downloading: true, issue: null })
    try {
      await checkVersion(result, request.signal)
      if (!current()) return
      const { dataVersion, partID, experimentID, experimentName, methodID, methodFingerprint, issues } = result
      const file = { dataVersion, partID, experimentID, experimentName, methodID, methodFingerprint, group, issues }
      save({ fileName: `gpcs-part-${partID}-experiment-${experimentID}-sample-statistics.json`,
        text: JSON.stringify(file, null, 2) })
    } catch (error) {
      if (!current()) return
      const issue = issueFor(error)
      if (invalidatesSelection(issue)) invalidateApplied(issue)
      else publish({ issue, retryAction: 'download' })
    } finally {
      if (current()) {
        downloadRequest = null
        publish({ downloading: false })
      }
    }
  }

  return { open, close, clear, loadDefault, loadDetails, loadMore, retry, selectExperiment, selectGroup, apply, download }
}
const displayConditions = new Set(['strain', 'medium', 'time', 'temperature', 'temeprature', 'ph', 'inducer'])
const additionConditionPattern = /^addition\s*:\s*.+$/i

export function sampleConditionFields(group) {
  return (group?.conditions ?? []).filter(field => {
    const name = typeof field?.name === 'string' ? field.name : ''
    const lower = name.trim().toLowerCase()
    if (group.medium && lower === 'medium') return false
    if (group.cultureHours != null && lower === 'time') return false
    return displayConditions.has(lower) || additionConditionPattern.test(name.trim())
  })
}

function conditionSignatureForKey(group, key) {
  const matches = (group?.conditions ?? []).filter(item => item?.name === key && hasConditionValue(item?.value))
  if (!matches.length) return '__missing__'
  return JSON.stringify(matches.map(item => [typeof item.value, item.value, item.unit ?? '']))
}

function conditionDisplayForKey(group, key, locale, unavailable) {
  const label = standardConditionLabel(key, locale)
  const matches = (group?.conditions ?? []).filter(item => item?.name === key && hasConditionValue(item?.value))
  if (!matches.length) return `${label}: ${unavailable}`
  const values = matches.map(item => {
    const text = typeof item.value === 'object' ? JSON.stringify(item.value) : String(item.value)
    return present(item.unit) ? `${text} ${item.unit}` : text
  })
  return `${label}: ${values.join('; ')}`
}

export function formatSampleConditionOption(group, allGroups, { t, locale = 'zh', unavailableLabel } = {}) {
  const title = sampleConditionLabel(group, t, locale)
  const peers = (allGroups ?? []).filter(item => sampleConditionLabel(item, t, locale) === title)
  if (peers.length <= 1) return title

  for (const field of ['host', 'contextName']) {
    if (present(group?.[field]) && peers.filter(item => item?.[field] === group[field]).length === 1) {
      return `${title} (${group[field]})`
    }
  }

  const unitOf = item => (typeof item?.sourceUnit === 'string' ? item.sourceUnit : '')
  if (peers.some(item => unitOf(item) !== '') && peers.filter(item => unitOf(item) === unitOf(group)).length === 1) {
    const unitLabel = unitOf(group) || t('sampleStatistics.unrecordedUnit')
    return `${title} (${unitLabel})`
  }

  const scopeOf = item => item?.records?.[0]?.conditions?.find(field => field.name === 'NormalizationScope')?.value
  const scope = scopeOf(group)
  if (typeof scope === 'string' && scope.length <= 48 && peers.filter(item => scopeOf(item) === scope).length === 1) {
    return `${title} (${t('sampleStatistics.normalizationScope')} · ${scope.replaceAll('_', ' ')})`
  }

  if (present(group?.replicateGroup) && peers.filter(item => item?.replicateGroup === group.replicateGroup).length === 1) {
    return `${title} (${t('sampleStatistics.replicateGroup')} · ${group.replicateGroup})`
  }

  const allKeys = []
  const seenKeys = new Set()
  for (const peer of peers) {
    for (const item of peer?.conditions ?? []) {
      if (typeof item?.name === 'string' && item.name && hasConditionValue(item.value) && !seenKeys.has(item.name)) {
        seenKeys.add(item.name)
        allKeys.push(item.name)
      }
    }
  }
  const diffKeys = allKeys.filter(key => new Set(peers.map(peer => conditionSignatureForKey(peer, key))).size > 1)
  if (diffKeys.length > 0) {
    const combinedSignature = item => JSON.stringify(diffKeys.map(key => conditionSignatureForKey(item, key)))
    const currentSignature = combinedSignature(group)
    if (peers.filter(item => combinedSignature(item) === currentSignature).length === 1) {
      const unavailable = unavailableLabel || (String(locale).toLowerCase().startsWith('zh') ? '未提供' : 'Not provided')
      const summary = diffKeys.map(key => conditionDisplayForKey(group, key, locale, unavailable)).join(', ')
      return `${title} (${summary})`
    }
  }

  return `${title} (${t('sampleStatistics.groupNumber', { number: peers.indexOf(group) + 1 })})`
}

export function summarizeSampleIssues(issues) {
  if (!Array.isArray(issues) || !issues.length) return []
  const grouped = new Map()
  for (const issue of issues) {
    const code = typeof issue?.code === 'string' && issue.code.trim() ? issue.code : ''
    if (!code) continue
    let entry = grouped.get(code)
    if (!entry) {
      entry = { code, count: 0, records: [], seen: new Set() }
      grouped.set(code, entry)
    }
    entry.count += 1
    const hasRecordID = (typeof issue.recordID === 'string' && issue.recordID.trim() !== '')
      || (typeof issue.recordID === 'number' && Number.isFinite(issue.recordID))
    if (hasRecordID) {
      const value = String(issue.recordID).trim()
      const key = `id:${value}`
      if (!entry.seen.has(key)) {
        entry.seen.add(key)
        entry.records.push({ kind: 'id', value })
      }
    } else if (Number.isSafeInteger(issue.sourcePosition) && issue.sourcePosition >= 0) {
      const position = issue.sourcePosition + 1
      const key = `pos:${position}`
      if (!entry.seen.has(key)) {
        entry.seen.add(key)
        entry.records.push({ kind: 'position', position })
      }
    }
  }
  return [...grouped.values()].map(({ code, count, records }) => ({ code, count, records }))
}
