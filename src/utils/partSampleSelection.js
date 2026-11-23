const VERSION_FIELDS = ['dataset', 'indexVersion', 'ruleVersion']
const GROUP_STATES = new Set(['ready', 'empty', 'records_only', 'incomplete'])

function present(value) {
  return typeof value === 'string' && value.length > 0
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
  return { draft: null, applied: null, downloading: false, issue: null }
}

export function createPartSampleSelection({ client, getScope, onChange, save }) {
  let state = emptyState()
  let scope
  let draftRequest
  let downloadRequest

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

  function invalidateApplied(issue) {
    stopDownload()
    publish({ applied: null, downloading: false, issue })
  }

  function clear() {
    stopDraftRequest()
    stopDownload()
    scope = null
    publish(emptyState())
  }

  function close() {
    stopDraftRequest()
    publish({ draft: null })
  }

  async function read(path, params, signal, timeout = 20000) {
    const { data } = await client.get(path, { params, signal, timeout })
    return data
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

  function loadExperiments(operation = 'list') {
    const cursor = operation === 'more' ? state.draft?.nextCursor : null
    const previous = state.draft?.version
    const partID = scope?.partID
    return requestDraft(operation, signal => read(`${basePath()}/sample-statistics/experiments`, {
      pageSize: 20, ...(cursor ? { cursor } : {}),
    }, signal), page => {
      validatePage(page, partID)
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
      if (!previous && applied && experiments.has(applied.result.experimentID)) {
        draft.experimentID = applied.result.experimentID
        draft.result = applied.result
        draft.groupID = applied.group.id
      }
      editDraft(draft)
    })
  }

  function open() {
    const currentScope = getScope()
    if (!matchingScope(scope, currentScope)) clear()
    if (!validID(currentScope.partID) || state.draft) return
    scope = { ...currentScope }
    stopDownload()
    publish({ draft: emptyDraft(), downloading: false, issue: null })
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
      editDraft({ result })
    })
  }

  function selectGroup(groupID) {
    if (!state.draft?.result?.groups.some(item => item.id === groupID)) return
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
    if (!group || pending) return false
    return requestDraft('apply', signal => checkVersion(result, signal), () => {
      stopDownload()
      publish({ draft: null, applied: { result, group }, downloading: false, issue: null })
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
      default: return loadExperiments()
    }
  }

  async function download() {
    const applied = state.applied
    if (applied?.group.status !== 'ready' || state.downloading || !matchingScope(scope, getScope())) return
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
      else publish({ issue })
    } finally {
      if (current()) {
        downloadRequest = null
        publish({ downloading: false })
      }
    }
  }

  return { open, close, clear, loadMore, retry, selectExperiment, selectGroup, apply, download }
}
const sampleMetadata = new Set(['Condition', 'DataSource', 'Assay', 'Readout', 'Instrument'])

export function sampleConditionFields(group) {
  return (group?.conditions ?? []).filter(field => !sampleMetadata.has(field.name))
}
