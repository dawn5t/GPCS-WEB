import { assistantUploadJson, requestId, uploadEndpoint, uploadRequestErrors, uploadUuid } from './researchAssistant.js';

const endpoint = uploadEndpoint + '/batches';
const storageKey = 'gpcs.assistant.file-batch';
const batchStatuses = ['collecting', 'needs_input', 'ready', 'running', 'complete', 'partial'];
const frozenStatuses = ['running', 'complete', 'partial'];
const itemKinds = ['experiment', 'method', 'part', 'context', 'file'];
export const batchFileTypes = '.csv,.xlsx,.gb,.gbk,.md';
const acceptedFileTypes = new Set(batchFileTypes.split(','));
const empty = { batchId: null, result: null, files: [], issue: null, busy: null, dirty: false, note: '',
  needsNote: false, canEdit: false, everConfirmed: false };

function validFile(file) {
  return file && typeof file.fileId === 'string' && uploadUuid.test(file.fileId) &&
    typeof file.name === 'string' && Number.isSafeInteger(file.size) && file.size >= 0;
}

function noteIntent(value) {
  if (value === null) return false;
  return value === '' ? 'clear' : 'replace';
}

function reportLink(url, prefix) {
  if (typeof url !== 'string' || !url.startsWith(prefix) || !url.endsWith('/report')) return null;
  const id = url.slice(prefix.length, -'/report'.length);
  return uploadUuid.test(id) ? url : null;
}

function normalizeResult(value, batchId) {
  if (value?.batchId !== batchId || !Number.isSafeInteger(value.version) || value.version < 1 ||
      !batchStatuses.includes(value.status) || !Array.isArray(value.files) || !value.files.every(validFile) ||
      !Array.isArray(value.items) || !Array.isArray(value.issues)) throw new Error('Invalid batch result');
  const items = value.items.filter(item => item && itemKinds.includes(item.kind) && typeof item.name === 'string').map(item => {
    const receiptPrefix = item.kind === 'experiment' ? uploadEndpoint + '/' : `${uploadEndpoint}/${item.kind}s/receipts/`;
    return { ...item, objectId: Number.isSafeInteger(item.objectId) && item.objectId > 0 ? item.objectId : null,
      evidence: Array.isArray(item.evidence) ? item.evidence.filter(entry => typeof entry === 'string') : [],
      reportUrl: item.kind === 'file' ? null : reportLink(item.reportUrl, receiptPrefix) };
  });
  const reportUrl = `${endpoint}/${batchId}/report`;
  const preview = Array.isArray(value.preview?.rows) ? { ...value.preview, rows: value.preview.rows.slice(0, 12) } : null;
  return { ...value, items, preview, reportUrl: value.reportUrl === reportUrl ? reportUrl : null,
    reviewUrl: value.status === 'ready' && value.reviewUrl === reportUrl ? reportUrl : null };
}

// Persist only the batch ID and selection metadata. File bodies and notes stay in this window.
export function createAssistantBatch({ fetch: request = globalThis.fetch,
  getStorage = () => globalThis.sessionStorage, onChange = () => {} } = {}) {
  let state = empty;
  let generation = 0;
  let limits;
  let manifest = null;
  let appliedNote = '';
  let editedNote = null;
  let authorized = false;
  const originals = new Map();
  const failures = new Map();

  function publish(patch) {
    state = { ...state, ...patch };
    const received = new Set(state.result?.files.map(file => file.fileId));
    const files = authorized ? manifest?.selection.map(file => {
      const failure = file.rejection ?? failures.get(file.fileId) ?? null;
      const status = received.has(file.fileId) ? 'received' : file.rejection ? 'invalid' : state.transferring === file.fileId ? 'sending' :
        originals.has(file.fileId) ? (failure ? 'failed' : 'pending') : 'reselect';
      return { ...file, status, failure };
    }) : [];
    const editable = !frozenStatuses.includes(state.result?.status) ||
      (state.result.status === 'partial' && state.result.canAmend === true);
    state = { ...state, files: files ?? [], note: authorized ? editedNote ?? appliedNote : '', dirty: manifest?.dirty ?? false,
      needsNote: authorized && [true, 'replace'].includes(manifest?.notePending) && editedNote === null,
      everConfirmed: authorized && manifest?.everConfirmed === true,
      canEdit: Boolean(limits && (!manifest || authorized) && editable) };
    onChange(state);
  }

  function persist(next) {
    try {
      getStorage().setItem(storageKey, JSON.stringify(next));
    } catch {
      publish({ issue: { code: 'storage_unavailable' } });
      return false;
    }
    manifest = next;
    return true;
  }

  function loadManifest() {
    try {
      const saved = JSON.parse(getStorage().getItem(storageKey));
      if (uploadUuid.test(saved?.batchId) && Array.isArray(saved.selection) && saved.selection.every(validFile) &&
          Array.isArray(saved.removedIds) && saved.removedIds.every(id => uploadUuid.test(id))) return saved;
    } catch { /* A window with storage disabled can still show batch availability. */ }
    return null;
  }

  function show(value, token) {
    if (token !== generation) return false;
    const result = normalizeResult(value, manifest.batchId);
    authorized = true;
    if (typeof result.appliedNote === 'string') appliedNote = result.appliedNote;
    if (frozenStatuses.includes(result.status) && !manifest.everConfirmed) {
      const next = { ...manifest, everConfirmed: true };
      // A response with server-side confirmation takes precedence over local storage failure.
      if (!persist(next)) manifest = next;
    }
    for (const file of result.files) {
      originals.delete(file.fileId);
      failures.delete(file.fileId);
    }
    publish({ result });
    return true;
  }

  const http = (suffix = '', body) => assistantUploadJson(request, `${endpoint}/${manifest.batchId}${suffix}`, body);

  function errorCode(error) {
    if ([401, 403].includes(error.status)) return 'denied';
    if (error.status === 404) return 'missing';
    if (error.status === 409) return 'changed';
    return uploadRequestErrors[error.status] ?? 'status_unavailable';
  }

  async function run(action, operation) {
    if (!limits || state.busy) return;
    const token = generation;
    publish({ busy: action, issue: null });
    try {
      await operation(token);
    } catch (error) {
      if (token !== generation) return;
      const code = errorCode(error);
      if (code === 'denied' || code === 'missing') {
        authorized = false;
        originals.clear();
        failures.clear();
        appliedNote = '';
        editedNote = null;
        publish({ result: null });
      } else if (code === 'changed') {
        await read(token).catch(() => {});
      }
      if (token === generation) publish({ issue: { code } });
    } finally {
      if (token === generation) publish({ busy: null, transferring: null });
    }
  }

  async function read(token, createIfMissing = false) {
    const result = await http().catch(error => {
      if (token === generation && createIfMissing && error.status === 404) return http('', {});
      throw error;
    });
    return show(result, token);
  }

  async function open(availableLimits) {
    ++generation;
    limits = availableLimits;
    const saved = loadManifest();
    if (saved?.batchId !== manifest?.batchId) {
      originals.clear();
      failures.clear();
      appliedNote = '';
      editedNote = saved?.notePending === 'clear' ? '' : null;
    }
    manifest = saved;
    authorized = false;
    publish({ ...empty, batchId: manifest?.batchId ?? null });
    if (manifest) await refresh();
  }

  async function refresh() {
    if (!manifest) return;
    await run('refresh', async token => {
      if (!(await read(token, !state.result && authorized && originals.size > 0))) return;
      if (manifest.dirty && state.canEdit) {
        if (!(await removeUnselected(token))) return;
        if (allReceived() && !state.needsNote) await prepareSelection(token);
      }
    });
  }

  function allReceived() {
    return state.files.length > 0 && state.files.every(file => file.status === 'received');
  }

  async function prepareSelection(token) {
    publish({ busy: 'prepare' });
    const body = { version: state.result.version, fileIds: manifest.selection.map(file => file.fileId) };
    if (editedNote !== null) body.note = editedNote;
    else if (typeof state.result.appliedNote !== 'string' && appliedNote) body.note = appliedNote;
    const value = await http('/prepare', body);
    if (show(value, token) && persist({ ...manifest, dirty: false, notePending: false })) {
      // Keep the accepted edit if talking to an older server without appliedNote.
      if (typeof value.appliedNote !== 'string' && editedNote !== null) appliedNote = editedNote;
      editedNote = null;
      publish({});
    }
  }

  async function removeUnselected(token) {
    if (!manifest.removedIds.length) return true;
    for (const id of manifest.removedIds) {
      if (token !== generation || !state.canEdit) return false;
      if (!show(await http(`/files/${id}/remove`, { version: state.result.version }), token)) return false;
    }
    return persist({ ...manifest, removedIds: [], dirty: manifest.selection.length > 0 });
  }

  async function transfer(token, ids) {
    if (!(await removeUnselected(token))) return;
    for (const id of ids) {
      if (token !== generation || !state.canEdit) return;
      const file = originals.get(id);
      if (!file) continue;
      publish({ transferring: id });
      const body = new FormData();
      body.append('file', file);
      try {
        show(await http(`/files/${id}`, body), token);
      } catch (error) {
        if (token !== generation) return;
        if ([401, 403, 404].includes(error.status)) throw error;
        failures.set(id, error.status === 413 ? 'batch_limit' : errorCode(error));
      }
      if (token === generation) publish({ transferring: null });
    }
    if (token === generation && await read(token) && state.canEdit && allReceived() && !state.needsNote) await prepareSelection(token);
  }

  function selections(files, retained) {
    const accounted = new Map(retained.filter(file => !file.rejection).map(file => [file.fileId, file]));
    if (state.everConfirmed) {
      for (const file of state.result.files) accounted.set(file.fileId, file);
    }
    let total = [...accounted.values()].reduce((bytes, file) => bytes + file.size, 0);
    return files.map(({ name, size }) => {
      const file = { fileId: requestId(), name, size };
      const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
      if (!acceptedFileTypes.has(extension)) return { ...file, rejection: 'file_type' };
      if (size === 0) return { ...file, rejection: 'invalid_file' };
      if (size > limits.maxFileBytes) return { ...file, rejection: 'file_too_large' };
      if (accounted.size >= limits.maxFiles) return { ...file, rejection: 'too_many_files' };
      if (total + size > limits.maxTotalBytes) return { ...file, rejection: 'total_too_large' };
      accounted.set(file.fileId, file);
      total += size;
      return file;
    });
  }

  async function changeFiles(files, replacedId, instruction) {
    if (!state.canEdit || state.busy || (!files.length && !replacedId)) return;
    const selected = manifest?.selection ?? [];
    const replaced = selected.find(file => file.fileId === replacedId);
    if (replacedId && !replaced) return;
    const retained = selected.filter(file => file.fileId !== replacedId);
    const additions = selections(files, retained);
    if (replaced && additions[0]?.rejection) {
      publish({ issue: { code: additions[0].rejection, name: additions[0].name } });
      return;
    }
    const batchId = manifest?.batchId ?? requestId();
    const removedIds = manifest?.removedIds ?? [];
    const selection = [...retained, ...additions];
    const retireOriginal = replaced && !replaced.rejection && !state.everConfirmed;
    const nextNote = instruction === undefined || instruction === state.note ? editedNote : instruction;
    const notePending = noteIntent(nextNote) || (state.needsNote ? 'replace' : false);
    if (!persist({ ...manifest, batchId, selection, notePending,
      removedIds: retireOriginal ? [...removedIds, replacedId] : removedIds, dirty: selection.length > 0 || retireOriginal })) return;
    editedNote = nextNote;
    if (replacedId) {
      originals.delete(replacedId);
      failures.delete(replacedId);
    }
    additions.forEach(({ fileId, rejection }, index) => { if (!rejection) originals.set(fileId, files[index]); });
    authorized = true;
    publish({ batchId });
    await run('transfer', async token => {
      if (!state.result && !show(await http('', {}), token)) return;
      await transfer(token, additions.map(file => file.fileId));
    });
  }

  async function retryFile(id, file) {
    const selected = state.files.find(entry => entry.fileId === id);
    if (!state.canEdit || state.busy || !selected || ['received', 'invalid'].includes(selected.status)) return;
    if (file) {
      if (file.name !== selected.name || file.size !== selected.size) {
        publish({ issue: { code: 'original_required', name: selected.name } });
        return;
      }
      originals.set(id, file);
    }
    if (!originals.has(id)) return;
    await run('transfer', async token => {
      if (await read(token, !state.result)) await transfer(token, [id]);
    });
  }

  async function prepare(instruction = state.note) {
    if (!state.canEdit || state.busy || !allReceived()) return;
    const nextNote = instruction === state.note && !state.needsNote ? editedNote : instruction;
    if (!persist({ ...manifest, dirty: true, notePending: noteIntent(nextNote) })) return;
    editedNote = nextNote;
    await run('prepare', async token => {
      if (await read(token) && state.canEdit && await removeUnselected(token) && allReceived()) await prepareSelection(token);
    });
  }

  async function operate(action, allowedStatuses) {
    if (state.busy || state.dirty || (action === 'confirm' && state.issue) || !allowedStatuses.includes(state.result?.status)) return;
    await run(action, async token => {
      try {
        show(await http('/' + action, { version: state.result.version }), token);
      } catch (error) {
        // Confirmation or resume may have reached the server even if the response was lost.
        if (token === generation && errorCode(error) === 'status_unavailable' && await read(token).catch(() => false) &&
            frozenStatuses.includes(state.result.status)) return;
        throw error;
      }
    });
  }

  return {
    get state() { return state; },
    open, refresh, retryFile, prepare,
    addFiles: (files, note) => changeFiles(files, undefined, note),
    replaceFile: (id, file, note) => changeFiles([file], id, note),
    removeFile: (id, note) => changeFiles([], id, note),
    confirm: () => operate('confirm', ['ready']),
    resume: () => operate('resume', ['running', 'partial']),
    close() {
      ++generation;
      limits = null;
      authorized = false;
      onChange(state = { ...empty });
    },
    startNew() {
      if (state.busy || state.result?.status === 'running') return;
      try { getStorage().removeItem(storageKey); } catch { publish({ issue: { code: 'storage_unavailable' } }); return; }
      authorized = false;
      manifest = null;
      appliedNote = '';
      editedNote = null;
      originals.clear();
      failures.clear();
      publish(empty);
    },
  };
}
