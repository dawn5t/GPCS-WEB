import { activeUploadStatuses, assistantUploadJson, hasAssistantObjectEntry, requestId, uploadEndpoint, uploadUuid } from './researchAssistant.js';

const methodEndpoint = `${uploadEndpoint}/methods`;
const storageKey = 'gpcs.assistant.method-draft';
const preflightStatuses = ['blocked', 'rejected', 'reservation_conflict'];
const receiptStatuses = [...activeUploadStatuses, ...preflightStatuses, 'mismatch', 'verified', 'existing'];
const recheckStatuses = [...activeUploadStatuses, 'mismatch'];
const emptyState = { available: false, draftId: null, draft: null, busy: null, error: null, invalidFields: [], canRetryCreate: false, canConfirm: false, canRecheck: false, canReplace: false };

export function methodDraftNeedsPreflight(draft) {
  return draft?.status === 'needs_review' || preflightStatuses.includes(draft?.receipt?.status);
}

function methodFields(value) {
  return {
    name: value.name,
    author: value.author,
    date: value.date,
    operations: value.operations.map(({ name, description }) => ({ name, description })),
  };
}

function normalizeReceipt(receipt) {
  if (!uploadUuid.test(receipt?.requestId) || !receiptStatuses.includes(receipt?.status)) return null;
  const reportUrl = `${methodEndpoint}/receipts/${receipt.requestId}/report`;
  return {
    requestId: receipt.requestId,
    status: receipt.status,
    objectId: Number.isSafeInteger(receipt.objectId) && receipt.objectId > 0 ? receipt.objectId : null,
    reportUrl: receipt.reportUrl === reportUrl ? reportUrl : null,
  };
}

function normalizeDraft(value, id) {
  const fields = value?.fields;
  if (value?.draftId !== id || !Number.isSafeInteger(value.version) || value.version < 1 ||
      !['ready', 'needs_review', 'confirmed'].includes(value.status) || !Array.isArray(value.issues) ||
      typeof fields?.name !== 'string' || typeof fields.author !== 'string' || typeof fields.date !== 'string' ||
      !Array.isArray(fields.operations) || fields.operations.some(step => typeof step?.name !== 'string' || typeof step.description !== 'string')) {
    throw new Error('Invalid method draft');
  }
  const receipt = normalizeReceipt(value.receipt);
  if (value.receipt != null && !receipt) throw new Error('Invalid method receipt');
  const previousReceipts = Array.isArray(value.previousReceipts) ? value.previousReceipts.map(normalizeReceipt).filter(Boolean) : [];
  return { draftId: id, version: value.version, status: value.status, targetLabel: value.targetLabel,
    fields: methodFields(fields), issues: value.issues, receipt, previousReceipts };
}

export function createAssistantMethodDraft({ fetch: request = globalThis.fetch, getStorage = () => globalThis.sessionStorage, onChange = () => {} } = {}) {
  let state = emptyState;
  let generation = 0;
  const http = (url, body) => assistantUploadJson(request, url, body);

  function publish(patch) {
    state = { ...state, ...patch };
    const { available, draft, busy, error } = state;
    const current = available && !busy && (!error || error === 'version_conflict') && draft;
    state.canConfirm = !!(current && !draft.receipt && ['ready', 'confirmed'].includes(draft.status));
    state.canRecheck = !!(current && (methodDraftNeedsPreflight(draft) || recheckStatuses.includes(draft.receipt?.status)));
    state.canReplace = !!(current && (draft.status !== 'confirmed' || (draft.receipt && !activeUploadStatuses.includes(draft.receipt.status))));
    onChange(state);
  }

  function close() {
    ++generation;
    publish(emptyState);
  }

  async function open(available) {
    close();
    if (!available) return;
    let id;
    try { id = getStorage().getItem(storageKey); } catch { /* Creating an entry will report unavailable storage. */ }
    publish({ available: true, draftId: uploadUuid.test(id) ? id : null });
    await recover();
  }

  async function run(action, body, errorCode, errorAfterRead = null) {
    const id = state.draftId;
    const token = generation;
    const root = `${methodEndpoint}/drafts/${id}`;
    publish({ busy: action, error: null, invalidFields: [], canRetryCreate: false });
    try {
      const url = ['create', 'recover'].includes(action) ? root : `${root}/${action}`;
      const value = await http(url, body);
      if (token === generation) publish({ draft: normalizeDraft(value, id), error: errorAfterRead });
    } catch (error) {
      if (token !== generation) return;
      if ([401, 403].includes(error.status)) { publish({ ...emptyState, error: 'denied' }); return; }
      if ([404, 409].includes(error.status) && action !== 'recover') {
        return run('recover', undefined, 'status_unavailable', 'version_conflict');
      }
      if (error.status === 404) {
        const capability = await http(uploadEndpoint).catch(error => [401, 403, 404].includes(error.status) ? {} : null);
        if (token !== generation) return;
        if (!capability) { publish({ error: 'status_unavailable' }); return; }
        if (!hasAssistantObjectEntry(capability, 'method')) { publish({ ...emptyState, error: 'denied' }); return; }
        publish({ draft: null, error: 'draft_missing', canRetryCreate: true });
        return;
      }
      const correctInput = ['create', 'edit'].includes(action) && error.status === 422;
      const invalidFields = correctInput && Array.isArray(error.detail)
        ? error.detail.map(issue => issue?.loc?.[1]).filter(field => ['name', 'author', 'date', 'operations'].includes(field))
        : [];
      publish({ error: correctInput ? 'invalid_fields' : error.status === 413 ? 'request_too_large' : errorCode,
        invalidFields, canRetryCreate: action === 'create' && [413, 422].includes(error.status) });
    } finally {
      if (token === generation && state.busy === action) publish({ busy: null });
    }
  }

  function create(fields) {
    if (!state.available || state.busy || (state.draftId && !state.canRetryCreate)) return;
    const id = state.draftId ?? requestId();
    try { getStorage().setItem(storageKey, id); } catch {
      publish({ error: 'storage_unavailable' });
      return;
    }
    publish({ draftId: id });
    return run('create', methodFields(fields), 'create_unknown');
  }

  function recover() {
    if (state.available && state.draftId && !state.busy) return run('recover', undefined, 'status_unavailable');
  }

  function canMutate(version) {
    return state.available && !state.busy && state.draft?.version === version &&
      !['confirm_unknown', 'status_unavailable', 'denied'].includes(state.error);
  }

  return {
    get state() { return state; }, open, close, create, recover,
    edit(version, fields) {
      if (canMutate(version) && state.draft.status !== 'confirmed') return run('edit', { version, ...methodFields(fields) }, 'edit_failed');
    },
    confirm(version) {
      if (state.canConfirm && state.draft.version === version) return run('confirm', { version }, 'confirm_unknown');
    },
    recheck(version, { checkVerified = false } = {}) {
      const verified = checkVerified && state.available && !state.busy && !state.error && state.draft?.receipt?.status === 'verified';
      if ((state.canRecheck || verified) && state.draft.version === version) return run('recheck', { version }, 'status_unavailable');
    },
    startNew() {
      if (!state.canReplace) return;
      try { getStorage().removeItem(storageKey); } catch { publish({ error: 'storage_unavailable' }); return; }
      publish({ ...emptyState, available: true });
    },
  };
}
