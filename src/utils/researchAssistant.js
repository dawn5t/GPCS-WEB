// The state interface is shared by the panel and its public behavior tests.
// No global axios interceptor is used: query POSTs are read-only operations.
export function requestId() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  // getRandomValues remains available on existing HTTP intranet deployments.
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const uploadEndpoint = '/assistant/experiment-uploads';
const uploadStorageKey = 'gpcs.assistant.experiment-upload';
export const uploadUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const activeUploadStatuses = ['processing', 'uncertain', 'awaiting_readback'];
const finishedUploadStatuses = ['blocked', 'reservation_conflict', 'rejected', 'mismatch', 'verified', 'existing'];
const emptyUploadResult = { status: null, experimentId: null, reportUrl: null, canStartNew: false, canResubmit: false };
export const uploadRequestErrors = { 400: 'invalid_file', 403: 'denied', 408: 'transfer_timeout', 411: 'length_required',
  413: 'file_too_large', 415: 'file_type', 422: 'invalid_file' };
const unavailableUpload = { available: false, experimentAvailable: false, draftsAvailable: false, methodAvailable: false,
  partAvailable: false, contextAvailable: false, batchAvailable: false, batchLimits: null, targetLabel: '' };
const emptyUploadState = { ...unavailableUpload, requestId: null, busy: false, error: null, ...emptyUploadResult };

export function hasAssistantObjectEntry(value, type) {
  return value?.available === true && Array.isArray(value.entryTypes) && value.entryTypes.includes(type);
}

function uploadCapability(value) {
  if (value?.available !== true) return unavailableUpload;
  const experimentAvailable = value.experimentAvailable !== false;
  const methodAvailable = hasAssistantObjectEntry(value, 'method');
  const partAvailable = hasAssistantObjectEntry(value, 'part');
  const contextAvailable = hasAssistantObjectEntry(value, 'context');
  const limits = value.batchLimits;
  const batchAvailable = value.batchAvailable === true && [limits?.maxFiles, limits?.maxFileBytes, limits?.maxTotalBytes]
    .every(limit => Number.isSafeInteger(limit) && limit > 0);
  return { available: experimentAvailable || methodAvailable || partAvailable || contextAvailable || batchAvailable,
    experimentAvailable, methodAvailable, partAvailable, contextAvailable,
    batchAvailable, batchLimits: batchAvailable ? { maxFiles: limits.maxFiles, maxFileBytes: limits.maxFileBytes, maxTotalBytes: limits.maxTotalBytes } : null,
    draftsAvailable: experimentAvailable && value.draftsAvailable === true,
    targetLabel: typeof value.targetLabel === 'string' ? value.targetLabel : '' };
}

export async function assistantUploadJson(request, url, body) {
  const json = body && !(body instanceof FormData);
  const response = await request(url, {
    method: body ? 'POST' : 'GET', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    ...(json ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : body ? { body } : {}),
  });
  if (!response.ok) {
    const error = response.status === 422 ? await response.json().catch(() => null) : null;
    throw { status: response.status, detail: error?.detail };
  }
  return response.json();
}

export function normalizeUploadReceipt(receipt, id) {
  if (!uploadUuid.test(id) || receipt?.requestId !== id || ![...activeUploadStatuses, ...finishedUploadStatuses].includes(receipt.status)) {
    throw new Error('Invalid experiment upload receipt');
  }
  const reportUrl = `${uploadEndpoint}/${id}/report`;
  return { requestId: id, status: receipt.status,
    experimentId: Number.isSafeInteger(receipt.experimentId) && receipt.experimentId > 0 ? receipt.experimentId : null,
    reportUrl: receipt.reportUrl === reportUrl ? reportUrl : null };
}

export function createAssistantExperimentUpload({ fetch: request = globalThis.fetch, getStorage = () => globalThis.sessionStorage, onChange = () => {} } = {}) {
  let state = emptyUploadState;
  let generation = 0;
  let confirmedReceiptId;
  const publish = patch => { state = { ...state, ...patch }; onChange(state); };
  const http = (url, body) => assistantUploadJson(request, url, body);
  const deny = () => publish({ ...emptyUploadResult, ...unavailableUpload, error: 'denied' });

  function showReceipt(receipt, id) {
    const result = normalizeUploadReceipt(receipt, id);
    confirmedReceiptId = id;
    publish({ ...result, canStartNew: finishedUploadStatuses.includes(result.status) });
  }

  async function refresh() {
    if (!state.available && state.error === 'denied') return open();
    const id = state.requestId;
    if (!state.experimentAvailable || !id || state.busy) return;
    const token = generation;
    publish({ busy: true, error: null, canResubmit: false });
    try {
      const receipt = await http(`${uploadEndpoint}/${id}`).catch(error => {
        if (error.status !== 404) throw error;
        return undefined;
      });
      if (token !== generation) return;
      if (receipt !== undefined) {
        showReceipt(receipt, id);
        return;
      }
      // The receipt endpoint also returns 404 when the operator is unauthorized.
      const capability = uploadCapability(await http(uploadEndpoint));
      if (token !== generation) return;
      if (!capability.available) { deny(); return; }
      if (!capability.experimentAvailable) { publish({ ...capability, ...emptyUploadResult, requestId: null }); return; }
      const canResubmit = confirmedReceiptId !== id;
      publish({ ...capability, ...emptyUploadResult, canResubmit, error: canResubmit ? 'receipt_missing' : 'status_unavailable' });
    } catch (error) {
      if (token !== generation) return;
      if ([401, 403].includes(error.status)) deny();
      else publish({ error: 'status_unavailable' });
    } finally {
      if (token === generation) publish({ busy: false });
    }
  }

  async function open() {
    if (state.busy) return;
    const token = ++generation;
    publish({ ...unavailableUpload, busy: true });
    try {
      const capability = uploadCapability(await http(uploadEndpoint));
      if (token !== generation || !capability.available) return;
      let id = null;
      if (capability.experimentAvailable) {
        id = state.requestId;
        try { id = getStorage().getItem(uploadStorageKey); } catch { /* Current in-memory receipt remains usable. */ }
      }
      publish({ ...capability, requestId: uploadUuid.test(id) ? id : null, error: null, ...emptyUploadResult });
    } catch {
      // Older deployments may not serve the upload capability endpoint.
    } finally {
      if (token === generation) publish({ busy: false });
    }
    if (token === generation) await refresh();
  }

  async function submit(file) {
    if (!state.experimentAvailable || state.busy || (state.requestId && !state.canResubmit) || !file) return;
    const resubmitting = state.canResubmit;
    const token = generation;
    const id = state.requestId ?? requestId();
    const body = new FormData();
    body.append('file', file);
    try {
      getStorage().setItem(uploadStorageKey, id);
    } catch {
      publish({ error: 'storage_unavailable' });
      return;
    }
    publish({ ...emptyUploadResult, requestId: id, busy: true, status: 'processing', error: null });
    try {
      const receipt = await http(`${uploadEndpoint}/${id}`, body);
      if (token === generation) showReceipt(receipt, id);
    } catch (error) {
      if (token !== generation) return;
      if ([401, 403, 404].includes(error.status)) { deny(); return; }
      const reason = uploadRequestErrors[error.status];
      if (reason && !resubmitting) {
        clearReceipt(reason);
      } else {
        publish({ ...emptyUploadResult, error: reason || (error.status === 409 ? 'request_conflict' : error.status === 401 ? 'denied' : 'submit_unknown') });
      }
    } finally {
      if (token === generation) publish({ busy: false });
    }
  }

  function clearReceipt(error = null) {
    try { getStorage().removeItem(uploadStorageKey); } catch { /* An older saved UUID can only be recovered via GET. */ }
    publish({ ...emptyUploadResult, requestId: null, error });
  }

  return {
    get state() { return state; }, open, refresh, submit,
    close() { ++generation; publish(emptyUploadState); },
    startNew() {
      if (!state.busy && state.canStartNew) clearReceipt();
    },
  };
}

export function createResearchAssistant({ fetch: request = globalThis.fetch, getContext = () => null, getLocale = () => null, onChange = () => {} } = {}) {
  let state = { phase: 'closed', scope: null, conversationId: null, turns: [], error: null, retryable: false, resumable: true,
    canReviseFailed: false, conversations: [], historyLoading: false, historyDeleting: null, historyError: null, historyErrorOperation: null, historyHasMore: false, historyTotal: 0, hasEarlier: false, nextBefore: null };
  let generation = 0;
  let controller;
  let conversationId = null;
  let pending = null;
  let historyController;
  let historyGeneration = 0;
  let identityGeneration = 0;
  let deleteController;
  const publish = patch => { state = { ...state, ...patch }; onChange(state); };
  function clear() { conversationId = null; pending = null; publish({ conversationId: null, turns: [], retryable: false, canReviseFailed: false, resumable: true, hasEarlier: false, nextBefore: null }); }
  function stopHistory() { ++historyGeneration; historyController?.abort(); publish({ historyLoading: false }); }
  function invalidate() { ++identityGeneration; deleteController?.abort(); stopHistory(); clear(); publish({ conversations: [], historyTotal: 0, historyHasMore: false, historyError: null, historyErrorOperation: null, historyDeleting: null }); }
  async function http(path, body, { signal = controller?.signal, method = body ? 'POST' : 'GET', queryId } = {}) {
    const context = getContext();
    const locale = getLocale();
    if (!body && locale) path += (path.includes('?') ? '&' : '?') + 'locale=' + (locale.toLowerCase().startsWith('en') ? 'en' : 'zh');
    const result = await request('/assistant/' + path, {
      method, credentials: 'same-origin', signal,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(context ? { Authorization: 'Context ' + context } : {}),
        ...(queryId ? { 'X-Assistant-Request-ID': queryId } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    let data;
    try { data = await result.json(); } catch { throw { code: 'upstream_invalid', status: result.status, definite: !result.ok && result.status < 500 }; }
    if (!result.ok) {
      const unconfirmedPost = body && result.status >= 500 && data?.requestId !== body.requestId;
      throw { ...data, status: result.status, definite: !unconfirmedPost };
    }
    return data;
  }
  async function refresh(token, queryId) {
    let scope;
    try {
      scope = await http('capabilities', null, { queryId });
    } catch (error) {
      if (error.status >= 500 && error.status < 600) throw { ...error, definite: false };
      throw error;
    }
    if (token !== generation) return false;
    const changed = state.scope && state.scope.scopeKey !== scope.scopeKey;
    const temporarilyUnavailable = !changed && !scope.available && scope.reasonCode === 'gpcs_unavailable';
    if (changed || (!scope.available && !temporarilyUnavailable)) invalidate();
    publish({ scope });
    if (!scope.available) throw { code: scope.reasonCode || 'scope_unresolved', definite: !temporarilyUnavailable };
    if (changed) throw { code: 'scope_changed', definite: true };
    return true;
  }
  function failure(error, token) {
    if (token !== generation) return;
    if ([401, 403].includes(error.status) || error.code === 'scope_changed') {
      invalidate(); publish({ scope: null });
    }
    if (['conversation_expired', 'conversation_limit', 'request_expired'].includes(error.code)) clear();
    const canReviseFailed = error.retryable === true && pending && error.requestId === pending.requestId
      && typeof error.conversationId === 'string' && (!conversationId || error.conversationId === conversationId);
    if (canReviseFailed) {
      conversationId = error.conversationId;
      pending = { ...pending, conversationId, requestId: requestId() };
    } else if (error.definite && !(pending && error.recoverRequest === true && error.requestId === pending.requestId)) pending = null;
    publish({ phase: 'failed', error: error.code || 'network_error', conversationId,
      retryable: !!pending, canReviseFailed: !!canReviseFailed });
  }
  async function open() {
    stopHistory();
    controller?.abort(); controller = new AbortController();
    const token = ++generation;
    publish({ phase: 'loading_scope', error: null });
    try {
      if (await refresh(token)) publish({ phase: pending ? 'failed' : 'ready', error: pending ? 'network_error' : null, retryable: !!pending });
    } catch (error) { failure(error, token); }
  }
  async function send(message, pageObject = null, { selection = null, retry = false, pageCursor = null, locale = getLocale() } = {}) {
    if (state.historyDeleting) return;
    if (['submitting', 'loading_scope', 'loading_history', 'closed'].includes(state.phase)) return;
    if (!state.resumable) { publish({ error: 'conversation_expired' }); return; }
    if (pending && !retry && !state.canReviseFailed) return;
    if (!retry && (!message.trim() || [...message].length > 2000)) { publish({ error: 'invalid_request' }); return; }
    const oldPending = retry ? pending : null;
    const original = (selection || pageCursor) ? state.turns.at(-1)?.answer : null;
    const capturedLocale = original?.answerLanguage ?? (locale ? (locale.toLowerCase().startsWith('en') ? 'en' : 'zh') : null);
    const capturedPage = pageObject ? { type: pageObject.type, id: String(pageObject.id) } : null;
    const capturedSelection = selection ? { candidateId: selection.candidateId } : null;
    stopHistory();
    controller?.abort(); controller = new AbortController();
    const token = ++generation;
    publish({ phase: 'submitting', error: null, canReviseFailed: false });
    try {
      const body = oldPending || {
        requestId: requestId(), scopeKey: state.scope.scopeKey, conversationId,
        message, pageObject: capturedPage, selection: capturedSelection,
        ...(capturedLocale ? { locale: capturedLocale } : {}),
        ...(pageCursor ? { pageCursor } : {}),
      };
      pending = body;
      if (!await refresh(token, body.requestId)) return;
      const result = await http('query', body);
      if (token !== generation) return;
      if (result.scopeKey !== state.scope.scopeKey) throw { code: 'scope_changed', definite: true };
      if (result.requestId !== body.requestId) throw { code: 'upstream_invalid', definite: true };
      conversationId = result.conversationId;
      pending = null;
      publish({ phase: result.status === 'clarification' ? 'choosing' : 'ready', retryable: false, conversationId,
        turns: [...state.turns, { message: body.message, pageObject: body.pageObject, answer: result }] });
    } catch (error) { failure(error, token); }
  }
  function historyFailure(error, operation) {
    if ([401, 403].includes(error.status) || error.code === 'scope_changed') {
      failure(error, generation);
    } else publish({ historyError: error.code || 'network_error', historyErrorOperation: operation });
  }
  async function loadConversations({ more = false } = {}) {
    if (!state.scope?.available || state.historyDeleting || ['closed', 'submitting', 'loading_scope', 'loading_history'].includes(state.phase)) return;
    const token = generation;
    stopHistory(); historyController = new AbortController();
    const historyToken = historyGeneration;
    publish({ historyLoading: true, historyError: null, historyErrorOperation: null });
    try {
      const params = new URLSearchParams({ scopeKey: state.scope.scopeKey, offset: String(more ? state.conversations.length : 0) });
      const result = await http('conversations?' + params, undefined, { signal: historyController.signal });
      if (token !== generation || historyToken !== historyGeneration) return;
      if (result.scopeKey !== state.scope.scopeKey || !Array.isArray(result.items)) throw { code: 'upstream_invalid' };
      publish({ conversations: more ? [...state.conversations, ...result.items] : result.items, historyTotal: result.total, historyHasMore: result.hasMore });
    } catch (error) {
      if (token === generation && historyToken === historyGeneration) historyFailure(error, 'list');
    } finally {
      if (token === generation && historyToken === historyGeneration) publish({ historyLoading: false });
    }
  }
  async function loadConversation(id, { earlier = false } = {}) {
    if (!state.scope?.available || state.historyDeleting) return;
    const previousPhase = state.phase, previousError = state.error;
    stopHistory(); controller?.abort(); controller = new AbortController();
    const token = ++generation;
    publish({ phase: 'loading_history', error: null, historyError: null, historyErrorOperation: null, retryable: false });
    try {
      if (!await refresh(token)) return;
      const params = new URLSearchParams({ scopeKey: state.scope.scopeKey });
      if (earlier && state.nextBefore != null) params.set('before', state.nextBefore);
      const result = await http('conversations/' + encodeURIComponent(id) + '?' + params);
      if (token !== generation) return;
      if (result.scopeKey !== state.scope.scopeKey || result.conversationId !== id || !Array.isArray(result.turns)) throw { code: 'upstream_invalid', definite: true };
      const previous = earlier && conversationId === id ? state.turns : [];
      const seen = new Set(previous.map(turn => turn.answer.requestId));
      const turns = [...result.turns.filter(turn => !seen.has(turn.answer.requestId)), ...previous];
      pending = null;
      conversationId = id;
      publish({ conversationId: id, turns, resumable: result.resumable, hasEarlier: result.hasMore, nextBefore: result.nextBefore,
        phase: result.resumable && turns.at(-1)?.answer.status === 'clarification' ? 'choosing' : 'ready' });
    } catch (error) {
      if (token !== generation) return;
      historyFailure(error, 'detail');
      if (state.phase === 'loading_history') publish({ phase: previousPhase, error: previousError, retryable: !!pending });
    }
  }
  function removeConversation(id) {
    if (conversationId === id) { clear(); publish({ phase: state.phase === 'closed' ? 'closed' : 'ready', error: null }); }
    publish({ conversations: state.conversations.filter(item => item.conversationId !== id), historyTotal: Math.max(0, state.historyTotal - 1) });
  }
  async function deleteConversation(id) {
    if (!state.scope?.available || state.historyDeleting || ['submitting', 'loading_history'].includes(state.phase)) return;
    stopHistory();
    const token = identityGeneration;
    deleteController = new AbortController();
    publish({ historyDeleting: id, historyError: null, historyErrorOperation: null });
    try {
      const params = new URLSearchParams({ scopeKey: state.scope.scopeKey });
      const result = await http('conversations/' + encodeURIComponent(id) + '?' + params, undefined, { method: 'DELETE', signal: deleteController.signal });
      if (token !== identityGeneration) return;
      if (result.conversationId !== id || result.deleted !== true) throw { code: 'upstream_invalid' };
      removeConversation(id);
    } catch (error) {
      if (token !== identityGeneration) return;
      if (error.status === 404 && error.code === 'conversation_not_found') {
        try {
          let offset = 0;
          let expectedTotal;
          const confirmed = [];
          const identities = new Set();
          for (;;) {
            const params = new URLSearchParams({ scopeKey: state.scope.scopeKey, offset: String(offset) });
            const listing = await http('conversations?' + params, undefined, { signal: deleteController.signal });
            if (token !== identityGeneration) return;
            if (listing.scopeKey !== state.scope.scopeKey || !Array.isArray(listing.items)
                || !Number.isSafeInteger(listing.total) || listing.total < 0 || typeof listing.hasMore !== 'boolean') throw { code: 'upstream_invalid' };
            if (expectedTotal !== undefined && expectedTotal !== listing.total) throw { code: 'upstream_invalid' };
            expectedTotal = listing.total;
            for (const item of listing.items) {
              if (typeof item?.conversationId !== 'string' || !item.conversationId || identities.has(item.conversationId)
                  || typeof item.title !== 'string' || typeof item.updatedAt !== 'string' || !Number.isFinite(Date.parse(item.updatedAt))
                  || !Number.isSafeInteger(item.turnCount) || item.turnCount < 1 || typeof item.resumable !== 'boolean') throw { code: 'upstream_invalid' };
              identities.add(item.conversationId);
              confirmed.push(item);
            }
            if (listing.items.some(item => item.conversationId === id)) throw error;
            offset += listing.items.length;
            if (offset > listing.total || listing.hasMore !== (offset < listing.total) || (listing.hasMore && !listing.items.length)) throw { code: 'upstream_invalid' };
            if (!listing.hasMore) {
              removeConversation(id);
              publish({ conversations: confirmed, historyTotal: listing.total, historyHasMore: false });
              break;
            }
          }
        } catch (confirmationError) {
          if (token === identityGeneration) historyFailure(confirmationError, 'delete');
        }
      } else historyFailure(error, 'delete');
    } finally {
      if (token === identityGeneration) publish({ historyDeleting: null });
    }
  }
  return {
    get state() { return state; }, open, send, loadConversations, loadConversation, deleteConversation,
    moreExperiments() {
      if (['search_changed', 'source_changed', 'page_expired'].includes(state.error)) return;
      const turn = state.turns.at(-1);
      const cursor = assistantNextCursor(turn?.answer);
      if (cursor && conversationId && state.resumable) return send(turn.message, null, { pageCursor: cursor });
    },
    newConversation() { ++generation; controller?.abort(); stopHistory(); clear(); publish({ phase: state.scope?.available ? 'ready' : 'closed', error: null, historyError: null, historyErrorOperation: null }); },
    retry: () => pending ? send('', null, { retry: true }) : open(),
    close() { ++generation; controller?.abort(); stopHistory(); publish({ phase: 'closed' }); },
    reset() { ++generation; controller?.abort(); invalidate(); publish({ scope: null, error: null, phase: 'closed' }); },
  };
}

// Stored turns stay independent for permission checks and history pagination.
// The UI combines only consecutive pages of the same server-bound query.
export function assistantDisplayTurns(turns) {
  const display = [];
  for (const turn of turns) {
    const previous = display.at(-1);
    const association = turn.answer.partExperiments;
    const oldAssociation = previous?.answer.partExperiments;
    const samePresentation = previous && JSON.stringify(turn.answer.display?.columns ?? []) === JSON.stringify(previous.answer.display?.columns ?? []) &&
      (turn.answer.display?.format ?? 'default') === (previous.answer.display?.format ?? 'default') &&
      (turn.answer.display?.sourcePlacement ?? 'default') === (previous.answer.display?.sourcePlacement ?? 'default') &&
      JSON.stringify(turn.answer.appliedQuery ?? null) === JSON.stringify(previous.answer.appliedQuery ?? null);
    if (association?.queryId && association.queryId === oldAssociation?.queryId && association.partId === oldAssociation.partId &&
        samePresentation && turn.answer.scopeKey === previous.answer.scopeKey && turn.answer.conversationId === previous.answer.conversationId &&
        (turn.answer.answerLanguage ?? 'zh') === (previous.answer.answerLanguage ?? 'zh') &&
        (turn.answer.responseStyle ?? 'default') === (previous.answer.responseStyle ?? 'default')) {
      const items = new Map(oldAssociation.experiments.map(item => [item.experimentId, item]));
      for (const item of association.experiments) {
        const old = items.get(item.experimentId);
        items.set(item.experimentId, { ...item, relationshipKinds: [...new Set([...(old?.relationshipKinds || []), ...item.relationshipKinds])] });
      }
      const sources = new Map([...previous.answer.sources, ...turn.answer.sources].map(source => [source.sourceId, source]));
      const notices = new Map([...previous.answer.notices, ...turn.answer.notices].map(notice => [notice.code, notice]));
      if (association.coverage?.complete) notices.delete('partial_coverage');
      display[display.length - 1] = { ...turn, pageObject: previous.pageObject, answer: { ...turn.answer,
        display: mergeColumnIssues(previous.answer.display, turn.answer.display, association.experiments),
        sources: [...sources.values()], notices: [...notices.values()],
        partExperiments: { ...association, experiments: [...items.values()], coverage: { ...association.coverage, verified: items.size } },
      } };
      continue;
    }
    const search = turn.answer.experimentSearch;
    const older = previous?.answer.experimentSearch;
    if (!samePresentation || !search?.queryId || search.queryId !== older?.queryId ||
        turn.answer.scopeKey !== previous.answer.scopeKey || turn.answer.conversationId !== previous.answer.conversationId ||
        (turn.answer.answerLanguage ?? 'zh') !== (previous.answer.answerLanguage ?? 'zh') ||
        (turn.answer.responseStyle ?? 'default') !== (previous.answer.responseStyle ?? 'default')) {
      display.push(turn);
      continue;
    }
    const items = new Map(older.items.map(item => [item.experimentId, item]));
    for (const item of search.items) items.set(item.experimentId, item);
    const sources = new Map(previous.answer.sources.map(source => [source.sourceId, source]));
    if (search.methodsRequested) {
      for (const item of search.items) {
        if (item.methodId != null && !turn.answer.sources.some(source => source.sourceId === `method:${item.methodId}`)) sources.delete(`method:${item.methodId}`);
      }
    }
    for (const source of turn.answer.sources) sources.set(source.sourceId, source);
    const notices = new Map([...previous.answer.notices, ...turn.answer.notices].map(notice => [notice.code, notice]));
    let methodsCoverage = search.methodsCoverage;
    if (search.methodsRequested) {
      const requested = new Set([...items.values()].map(item => item.methodId).filter(id => id != null));
      const verified = [...requested].filter(id => sources.get(`method:${id}`)?.entityType === 'method' && sources.get(`method:${id}`).entityId === id).length;
      methodsCoverage = { requested: requested.size, verified, complete: requested.size === verified };
      if (methodsCoverage.complete) notices.delete('method_unavailable');
    }
    display[display.length - 1] = { ...turn, pageObject: previous.pageObject, answer: {
      ...turn.answer, display: mergeColumnIssues(previous.answer.display, turn.answer.display, search.items), status: methodsCoverage?.complete === false ? 'partial' : turn.answer.status,
      sources: [...sources.values()], notices: [...notices.values()], experimentSearch: {
        ...search, methodsCoverage, items: [...items.values()], coverage: { ...search.coverage, verified: items.size },
      },
    } };
  }
  return display;
}

export function assistantSourceRoute(source, context) {
  if (!['part', 'experiment', 'method', 'context'].includes(source.entityType) || !/^[1-9]\d*$/.test(String(source.entityId))) return null;
  return { name: source.entityType, params: { ID: String(source.entityId) }, query: context ? { context } : {} };
}

export function assistantDisplayValue(value, missing = '—') {
  return value === null || value === undefined || value === '' ? missing : typeof value === 'object' ? JSON.stringify(value) : String(value);
}

export function assistantEnvironmentText(environment, { missing, unknown, distribution }) {
  if (environment === null) return unknown;
  if (!Array.isArray(environment)) return assistantDisplayValue(environment, missing);
  if (!environment.length) return missing;
  return environment.map(condition => {
    const value = condition.value === null ? unknown : assistantDisplayValue(condition.value, missing);
    const unit = condition.unit ? ` ${condition.unit}` : '';
    const spread = condition.distribution == null ? '' : ` (${distribution}: ${assistantDisplayValue(condition.distribution, missing)})`;
    return `${condition.name || missing}: ${value}${unit}${spread}`;
  }).join('\n');
}

export function assistantNextCursor(answer) {
  return answer?.partExperiments?.coverage?.nextCursor ?? answer?.experimentSearch?.coverage?.nextCursor ?? answer?.visibleFields?.nextCursor ?? answer?.methodSearch?.nextCursor ?? null;
}

export function shouldSubmitComposerKey(event) {
  if (!event || event.key !== 'Enter') return false;
  if (event.isComposing === true || event.keyCode === 229 || event.which === 229) return false;
  if (event.shiftKey || event.altKey) return false;
  return true;
}

function mergeColumnIssues(previous, current, items) {
  if (!current) return current;
  const updated = new Set(items.map(item => String(item.experimentId)));
  const issues = new Map((previous?.columnIssues || []).filter(issue => !updated.has(issue.entityId)).map(issue => [JSON.stringify([issue.entityType,issue.entityId,issue.recordId,issue.column]), issue]));
  for (const issue of current.columnIssues || []) issues.set(JSON.stringify([issue.entityType,issue.entityId,issue.recordId,issue.column]),issue);
  return { ...current, columnIssues: [...issues.values()] };
}
