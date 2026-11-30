import { uploadEndpoint, uploadUuid } from './researchAssistant.js';

const kinds = ['method', 'part', 'context'];
const storageKey = 'gpcs.assistant.experiment-link';
const positiveId = value => Number.isSafeInteger(value) && value > 0;
const validReference = value => kinds.includes(value?.kind) && (value.kind === 'method' ? value.alias === null : typeof value.alias === 'string' && value.alias.length > 0);

export function normalizeExperimentReferences({ missingReferences, linkedReferences }) {
  const missing = Array.isArray(missingReferences) ? missingReferences : [];
  const linked = Array.isArray(linkedReferences) ? linkedReferences : [];
  return {
    missingReferences: missing.filter(item => validReference(item) && Array.isArray(item.locations)).map(({ kind, alias, locations }) => ({
      kind, alias, locations: locations.filter(location => typeof location === 'string'),
    })),
    linkedReferences: linked.filter(item => validReference(item) && positiveId(item.objectId) &&
      typeof item.objectName === 'string' && uploadUuid.test(item.requestId)).map(({ kind, alias, objectId, objectName, requestId, reportUrl }) => ({
      kind, alias, objectId, objectName, requestId,
      reportUrl: reportUrl === `${uploadEndpoint}/${kind}s/receipts/${requestId}/report` ? reportUrl : null,
    })),
  };
}

function hasMissingReference(draft, item, enabledKinds) {
  return draft?.status === 'needs_review' && validReference(item) && enabledKinds.includes(item.kind) &&
    draft.missingReferences?.some(reference => reference.kind === item.kind && reference.alias === item.alias);
}

export function matchesExperimentLinkRequest(draft, request) {
  return draft?.version === request?.version && uploadUuid.test(request?.objectDraftId) && hasMissingReference(draft, request, kinds);
}

function stillCurrent(draft, pending, enabledKinds) {
  return draft?.draftId === pending?.draftId && draft?.version === pending?.version && hasMissingReference(draft, pending, enabledKinds);
}

export function buildExperimentLinkRequest(draft, pending, objectKind, objectDraft, enabledKinds) {
  if (!stillCurrent(draft, pending, enabledKinds) || pending.kind !== objectKind || objectDraft?.status !== 'confirmed' ||
      objectDraft.receipt?.status !== 'verified' || !positiveId(objectDraft.receipt.objectId) ||
      !uploadUuid.test(objectDraft.draftId) || !uploadUuid.test(objectDraft.receipt.requestId)) return null;
  const { version, kind, alias } = pending;
  return { version, kind, alias, objectDraftId: objectDraft.draftId };
}

export function experimentLinkOutcome(draft, pending, receipt, error) {
  if (draft?.draftId === pending.draftId && draft.version > pending.version && receipt &&
      draft.linkedReferences?.some(link => link.kind === pending.kind && link.alias === pending.alias &&
        link.objectId === receipt.objectId && link.requestId === receipt.requestId)) return 'linked';
  if (error === 'version_conflict' || (draft && !stillCurrent(draft, pending, kinds))) return 'stale';
  return 'pending';
}

export function createExperimentLinkSelection({ getStorage = () => globalThis.sessionStorage } = {}) {
  function read() {
    try {
      const pending = JSON.parse(getStorage().getItem(storageKey));
      return validReference(pending) && uploadUuid.test(pending.draftId) && positiveId(pending.version) ? pending : null;
    } catch { return null; }
  }
  function clear() {
    try { getStorage().removeItem(storageKey); } catch { /* The experiment version still guards a stale stored link. */ }
  }

  return {
    begin(draft, reference, enabledKinds) {
      if (!hasMissingReference(draft, reference, enabledKinds) || !uploadUuid.test(draft.draftId) || !positiveId(draft.version)) return null;
      const pending = { draftId: draft.draftId, version: draft.version, kind: reference.kind, alias: reference.alias };
      try { getStorage().setItem(storageKey, JSON.stringify(pending)); } catch { /* The current tab can still use the selection in memory. */ }
      return pending;
    },
    restore(draft, enabledKinds, pending = read()) {
      if (stillCurrent(draft, pending, enabledKinds)) {
        const { draftId, version, kind, alias } = pending;
        return { draftId, version, kind, alias };
      }
      if (pending) clear();
      return null;
    },
    clear, read,
  };
}
