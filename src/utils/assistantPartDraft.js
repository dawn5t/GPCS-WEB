import { activeUploadStatuses, assistantUploadJson, hasAssistantObjectEntry, requestId, uploadEndpoint, uploadRequestErrors, uploadUuid } from './researchAssistant.js';

const partEndpoint = `${uploadEndpoint}/parts`;
const storageKey = 'gpcs.assistant.part-draft';
const editableFields = ['name', 'functionality', 'note'];
const preflightStatuses = ['blocked', 'rejected', 'reservation_conflict'];
const recheckStatuses = [...activeUploadStatuses, 'mismatch'];
const receiptStatuses = [...preflightStatuses, ...recheckStatuses, 'verified', 'existing'];
const emptyState = { available: false, draftId: null, draft: null, busy: null, error: null, invalidFields: [], canRetryCreate: false, canConfirm: false, canRecheck: false, canReplace: false };

export function partDraftNeedsPreflight(draft) {
  return draft?.status === 'needs_review' || preflightStatuses.includes(draft?.receipt?.status);
}

function partFields({ name, functionality, note }) { return { name, functionality, note }; }

function normalizeReceipt(receipt) {
  if (!uploadUuid.test(receipt?.requestId) || !receiptStatuses.includes(receipt?.status)) return null;
  const reportUrl = `${partEndpoint}/receipts/${receipt.requestId}/report`;
  return { requestId: receipt.requestId, status: receipt.status,
    objectId: Number.isSafeInteger(receipt.objectId) && receipt.objectId > 0 ? receipt.objectId : null,
    reportUrl: receipt.reportUrl === reportUrl ? reportUrl : null };
}

function normalizeDraft(value, id) {
  const source = value?.source;
  if (value?.draftId !== id || !Number.isSafeInteger(value.version) || value.version < 1 ||
      !['ready', 'needs_review', 'confirmed'].includes(value.status) || !Array.isArray(value.issues) ||
      editableFields.some(field => typeof value.fields?.[field] !== 'string') || typeof source?.fileName !== 'string' ||
      !Number.isSafeInteger(source.size) || source.size < 0 || !/^[\da-f]{64}$/.test(source.sha256) ||
      (source.matchedLabel !== null && typeof source.matchedLabel !== 'string')) {
    throw new Error('Invalid part draft');
  }
  const receipt = normalizeReceipt(value.receipt);
  if (value.receipt != null && !receipt) throw new Error('Invalid part receipt');
  const previousReceipts = Array.isArray(value.previousReceipts) ? value.previousReceipts.map(normalizeReceipt).filter(Boolean) : [];
  return { draftId: id, version: value.version, status: value.status, targetLabel: value.targetLabel,
    fields: partFields(value.fields), issues: value.issues, receipt, previousReceipts,
    source: { fileName: source.fileName, size: source.size, sha256: source.sha256, matchedLabel: source.matchedLabel } };
}

export function createAssistantPartDraft({ fetch: request = globalThis.fetch, getStorage = () => globalThis.sessionStorage, onChange = () => {} } = {}) {
  let state = emptyState;
  let generation = 0;
  const http = (url, body) => assistantUploadJson(request, url, body);

  function publish(patch) {
    state = { ...state, ...patch };
    const { available, draft, busy, error } = state;
    const current = available && !busy && (!error || error === 'version_conflict') && draft;
    state.canConfirm = !!(current && !draft.receipt && ['ready', 'confirmed'].includes(draft.status));
    state.canRecheck = !!(current && (partDraftNeedsPreflight(draft) || recheckStatuses.includes(draft.receipt?.status)));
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
    try { id = getStorage().getItem(storageKey); } catch { /* The create action reports storage failure. */ }
    publish({ available: true, draftId: uploadUuid.test(id) ? id : null });
    await recover();
  }

  async function run(action, body, errorCode, errorAfterRead = null) {
    const id = state.draftId;
    const token = generation;
    const root = `${partEndpoint}/drafts/${id}`;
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
        // A draft may be absent or invisible to the current operator.
        const capability = await http(uploadEndpoint).catch(error => [401, 403, 404].includes(error.status) ? {} : null);
        if (token !== generation) return;
        if (!capability) { publish({ error: 'status_unavailable' }); return; }
        if (!hasAssistantObjectEntry(capability, 'part')) { publish({ ...emptyState, error: 'denied' }); return; }
        publish({ draft: null, error: 'draft_missing', canRetryCreate: true });
        return;
      }
      const invalidInput = ['create', 'edit'].includes(action) && error.status === 422;
      const invalidFields = invalidInput && Array.isArray(error.detail)
        ? error.detail.map(issue => issue?.loc?.at(-1)).filter(field => editableFields.includes(field))
        : [];
      const fileError = action === 'create' && uploadRequestErrors[error.status];
      publish({ error: invalidInput ? 'invalid_fields' : fileError || errorCode,
        invalidFields, canRetryCreate: Boolean(fileError) });
    } finally {
      if (token === generation && state.busy === action) publish({ busy: null });
    }
  }

  function create(file, fields) {
    if (!state.available || state.busy || !file || (state.draftId && !state.canRetryCreate)) return;
    const id = state.draftId ?? requestId();
    const body = new FormData();
    body.append('file', file);
    body.append('data', JSON.stringify(partFields(fields)));
    try { getStorage().setItem(storageKey, id); } catch {
      publish({ error: 'storage_unavailable' });
      return;
    }
    publish({ draftId: id });
    return run('create', body, 'create_unknown');
  }

  function recover() {
    if (state.available && state.draftId && !state.busy) return run('recover', undefined, 'status_unavailable');
  }

  function editable(version) {
    return state.available && !state.busy && state.draft?.version === version && state.draft.status !== 'confirmed' &&
      !['confirm_unknown', 'status_unavailable', 'denied'].includes(state.error);
  }

  return {
    get state() { return state; }, open, close, create, recover,
    edit(version, fields) {
      if (editable(version)) return run('edit', { version, ...partFields(fields) }, 'edit_failed');
    },
    confirm(version) {
      if (state.canConfirm && state.draft.version === version) return run('confirm', { version }, 'confirm_unknown');
    },
    recheck(version) {
      if (state.canRecheck && state.draft.version === version) return run('recheck', { version }, 'status_unavailable');
    },
    startNew() {
      if (!state.canReplace) return;
      try { getStorage().removeItem(storageKey); } catch { publish({ error: 'storage_unavailable' }); return; }
      publish({ ...emptyState, available: true });
    },
  };
}
