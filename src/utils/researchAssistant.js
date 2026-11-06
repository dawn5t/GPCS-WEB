// The state interface is shared by the panel and its public behavior tests.
// No global axios interceptor is used: query POSTs are read-only operations.
function requestId() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  // getRandomValues remains available on existing HTTP intranet deployments.
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createResearchAssistant({ fetch: request = globalThis.fetch, getContext = () => null, onChange = () => {} } = {}) {
  let state = { phase: 'closed', scope: null, turns: [], error: null, retryable: false };
  let generation = 0;
  let controller;
  let conversationId = null;
  let pending = null;
  const publish = patch => { state = { ...state, ...patch }; onChange(state); };
  function clear() { conversationId = null; pending = null; publish({ turns: [], retryable: false }); }
  async function http(path, body) {
    const context = getContext();
    const result = await request('/assistant/' + path, {
      method: body ? 'POST' : 'GET', credentials: 'same-origin', signal: controller.signal,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(context ? { Authorization: 'Context ' + context } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    let data;
    try { data = await result.json(); } catch { throw { code: 'upstream_invalid', status: result.status, definite: !result.ok }; }
    if (!result.ok) throw { ...data, status: result.status, definite: true };
    return data;
  }
  async function refresh(token) {
    const scope = await http('capabilities');
    if (token !== generation) return false;
    const changed = state.scope && state.scope.scopeKey !== scope.scopeKey;
    if (changed || !scope.available) clear();
    publish({ scope });
    if (!scope.available) throw { code: scope.reasonCode || 'scope_unresolved', definite: true };
    if (changed) throw { code: 'scope_changed', definite: true };
    return true;
  }
  function failure(error, token) {
    if (token !== generation) return;
    if ([401, 403].includes(error.status) || error.code === 'scope_changed') {
      clear(); publish({ scope: null });
    }
    if (['conversation_expired', 'conversation_limit', 'request_expired'].includes(error.code)) clear();
    if (error.definite) pending = null;
    publish({ phase: 'failed', error: error.code || 'network_error', retryable: !!pending });
  }
  async function open() {
    controller?.abort(); controller = new AbortController();
    const token = ++generation;
    publish({ phase: 'loading_scope', error: null });
    try {
      if (await refresh(token)) publish({ phase: pending ? 'failed' : 'ready', error: pending ? 'network_error' : null, retryable: !!pending });
    } catch (error) { failure(error, token); }
  }
  async function send(message, pageObject = null, selection = null, retry = false) {
    if (['submitting', 'loading_scope', 'closed'].includes(state.phase)) return;
    if (pending && !retry) return;
    if (!retry && (!message.trim() || [...message].length > 2000)) { publish({ error: 'invalid_request' }); return; }
    const oldPending = retry ? pending : null;
    controller?.abort(); controller = new AbortController();
    const token = ++generation;
    publish({ phase: 'submitting', error: null });
    try {
      if (!await refresh(token)) return;
      const body = oldPending || {
        requestId: requestId(), scopeKey: state.scope.scopeKey, conversationId,
        message, pageObject: pageObject ? { type: pageObject.type, id: String(pageObject.id) } : null,
        selection: selection ? { candidateId: selection.candidateId } : null,
      };
      pending = body;
      const result = await http('query', body);
      if (token !== generation) return;
      if (result.scopeKey !== state.scope.scopeKey) throw { code: 'scope_changed', definite: true };
      if (result.requestId !== body.requestId) throw { code: 'upstream_invalid', definite: true };
      conversationId = result.conversationId;
      pending = null;
      publish({ phase: result.status === 'clarification' ? 'choosing' : 'ready', retryable: false,
        turns: [...state.turns, { message: body.message, pageObject: body.pageObject, answer: result }].slice(-6) });
    } catch (error) { failure(error, token); }
  }
  return {
    get state() { return state; }, open, send,
    retry: () => pending ? send('', null, null, true) : open(),
    close() { ++generation; controller?.abort(); publish({ phase: 'closed' }); },
    reset() { ++generation; controller?.abort(); clear(); publish({ scope: null, error: null, phase: 'closed' }); },
  };
}

export function assistantSourceRoute(source, context) {
  if (!['part', 'experiment'].includes(source.entityType) || !/^[1-9]\d*$/.test(String(source.entityId))) return null;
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
