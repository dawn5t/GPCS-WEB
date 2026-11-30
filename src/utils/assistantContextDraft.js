import { createAssistantGenBankDraft } from './assistantGenBankDraft.js';

const contextDraft = {
  type: 'context',
  editableFields: ['name', 'host', 'contextType'],
  fieldsFrom: ({ name, host, contextType }) => ({ name, host, contextType }),
  sourceFrom: ({ fileName, size, sha256 }) => ({ fileName, size, sha256 }),
};

export function createAssistantContextDraft(options) {
  return createAssistantGenBankDraft(contextDraft, options);
}
