import { activeUploadStatuses, assistantUploadJson, normalizeUploadReceipt, requestId, uploadEndpoint, uploadRequestErrors, uploadUuid } from './researchAssistant.js';
import { matchesExperimentLinkRequest, normalizeExperimentReferences } from './assistantExperimentLinks.js';

const draftsEndpoint = `${uploadEndpoint}/drafts`;
const storageKey = 'gpcs.assistant.experiment-draft';
const emptyState = { available: false, draftId: null, draft: null, busy: null, error: null, invalidFields: [], canRetryCreate: false, canConfirm: false, canReplace: false };
const currentDraftErrors = ['version_conflict', 'link_missing', 'link_unverified', 'link_unavailable', 'link_check'];

function normalizeDraft(value, id) {
  if (value?.draftId !== id || !Number.isSafeInteger(value.version) || value.version < 1 ||
      !['ready', 'needs_review', 'confirmed'].includes(value.status) || !value.fields ||
      !Array.isArray(value.issues) || !Array.isArray(value.changes) ||
      (value.requestId != null && !uploadUuid.test(value.requestId))) {
    throw new Error('Invalid experiment draft');
  }
  const receipt = value.receipt == null ? null : normalizeUploadReceipt(value.receipt, value.requestId);
  const previousReceipts = (value.previousReceipts ?? []).map(previous => normalizeUploadReceipt(previous, previous?.requestId));
  return { ...value, receipt, previousReceipts, ...normalizeExperimentReferences(value) };
}

export function createAssistantExperimentDraft({ fetch: request = globalThis.fetch, getStorage = () => globalThis.sessionStorage, onChange = () => {} } = {}) {
  let state = emptyState;
  let generation = 0;
  const http = (url, body) => assistantUploadJson(request, url, body);

  function publish(patch) {
    state = { ...state, ...patch };
    const { available, draft, busy, error } = state;
    const trusted = available && !busy && (!error || currentDraftErrors.includes(error));
    state.canConfirm = !!(trusted && draft && (draft.status === 'ready' ||
      (draft.status === 'confirmed' && draft.requestId && !draft.receipt)));
    state.canReplace = !!(trusted && draft && (!draft.requestId ||
      (draft.receipt && !activeUploadStatuses.includes(draft.receipt.status))));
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
    try { id = getStorage().getItem(storageKey); } catch { /* Saving a new draft will report the storage error. */ }
    publish({ available: true, draftId: uploadUuid.test(id) ? id : null });
    await recover();
  }

  async function readDraft(url, id, token, errorAfterRead = null) {
    let value;
    try {
      value = await http(url);
    } catch (error) {
      if (token !== generation) return;
      if (error.status !== 404) throw error;
      // A missing record and a denied operator have the same private URL response.
      const capability = await http(uploadEndpoint);
      if (token !== generation) return;
      if (capability?.available !== true || capability.draftsAvailable !== true) {
        publish({ ...emptyState, error: 'denied' });
      } else {
        publish({ draft: null, error: 'draft_missing', canRetryCreate: true });
      }
      return;
    }
    if (token === generation) publish({ draft: normalizeDraft(value, id), error: errorAfterRead });
  }

  async function run(action, body, errorCode, { errorAfterRead = null } = {}) {
    const id = state.draftId;
    const token = generation;
    const url = `${draftsEndpoint}/${id}`;
    publish({ busy: action, error: null, invalidFields: [], canRetryCreate: false });
    try {
      if (action === 'recover') {
        await readDraft(url, id, token, errorAfterRead);
      } else {
        const value = await http(action === 'create' ? url : `${url}/${action}`, body);
        if (token === generation) {
          const draft = normalizeDraft(value, id);
          publish({ draft });
          return draft;
        }
      }
    } catch (error) {
      if (token !== generation) return;
      if ([401, 403].includes(error.status)) { publish({ ...emptyState, error: 'denied' }); return; }
      if ((error.status === 409 || error.status === 404) && action !== 'recover') {
        const errorAfterRead = action === 'link' && error.status === 404 ? 'link_missing' : 'version_conflict';
        return run('recover', null, 'status_unavailable', { errorAfterRead });
      }
      if (action === 'link') {
        if (error.status === 422) publish({ error: 'link_unverified' });
        else if (error.status === 503) publish({ error: 'link_unavailable' });
        else await run('recover', null, 'status_unavailable', { errorAfterRead: 'link_check' });
        return;
      }
      const fileError = action === 'create' && uploadRequestErrors[error.status];
      const invalidFields = action === 'edit' && Array.isArray(error.detail)
        ? error.detail.map(issue => issue?.loc?.at(-1)).filter(field => ['author', 'date', 'methodId'].includes(field))
        : [];
      publish({ error: fileError || errorCode, canRetryCreate: Boolean(fileError), invalidFields });
    } finally {
      if (token === generation && state.busy === action) publish({ busy: null });
    }
  }

  function create(file) {
    if (!state.available || state.busy || !file || (state.draftId && !state.canRetryCreate)) return;
    const id = state.draftId ?? requestId();
    const body = new FormData();
    body.append('file', file);
    try { getStorage().setItem(storageKey, id); } catch {
      publish({ error: 'storage_unavailable' });
      return;
    }
    publish({ draftId: id });
    return run('create', body, 'create_unknown');
  }

  function recover() {
    if (state.available && state.draftId && !state.busy) return run('recover', null, 'status_unavailable');
  }

  function canMutate(version) {
    return state.available && !state.busy && state.draft?.version === version &&
      (!state.error || currentDraftErrors.includes(state.error) || state.error === 'edit_failed' || state.error === 'suggest_failed');
  }

  function link(selection) {
    if (canMutate(selection?.version) && matchesExperimentLinkRequest(state.draft, selection)) {
      const { version, kind, alias, objectDraftId } = selection;
      return run('link', { version, kind, alias, objectDraftId }, 'link_check');
    }
  }

  return {
    get state() { return state; }, open, close, create, recover, link,
    startNew() {
      if (!state.canReplace) return;
      try { getStorage().removeItem(storageKey); } catch { publish({ error: 'storage_unavailable' }); return; }
      publish({ ...emptyState, available: true });
    },
    edit(version, fields) {
      if (canMutate(version) && state.draft.status !== 'confirmed') return run('edit', { version, ...fields }, 'edit_failed');
    },
    suggest(version, instruction) {
      if (canMutate(version) && state.draft.status !== 'confirmed' && instruction.trim()) {
        return run('suggest', { version, instruction: instruction.trim() }, 'suggest_failed');
      }
    },
    confirm(version) {
      if (state.canConfirm && state.draft.version === version) return run('confirm', { version }, 'confirm_unknown');
    },
    recheck(version) {
      if (canMutate(version)) return run('recheck', { version }, 'status_unavailable');
    },
  };
}
