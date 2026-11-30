import { createAssistantGenBankDraft } from './assistantGenBankDraft.js';

const partDraft = {
  type: 'part',
  editableFields: ['name', 'functionality', 'note'],
  fieldsFrom: ({ name, functionality, note }) => ({ name, functionality, note }),
  sourceFrom({ fileName, size, sha256, matchedLabel }) {
    if (matchedLabel !== null && typeof matchedLabel !== 'string') throw new Error('Invalid part label');
    return { fileName, size, sha256, matchedLabel };
  },
};

export function createAssistantPartDraft(options) {
  return createAssistantGenBankDraft(partDraft, options);
}
