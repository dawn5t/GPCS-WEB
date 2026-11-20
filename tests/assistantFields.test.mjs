import test from 'node:test';
import assert from 'node:assert/strict';
import { assistantFieldActions, assistantFieldFollowup } from '../src/utils/assistantFields.js';

test('English continuations preserve the original request and replace their own page marker', () => {
  const turn = { message: 'Show part 17 sequence. Please answer in English, segment 2',
    answer: { answerLanguage: 'en', visibleFields: { page: 2, pageCount: 4 } } };
  assert.equal(assistantFieldFollowup(turn), 'Show part 17 sequence. Please answer in English, segment 3');
  const methods = { message: 'Find methods containing yeast, page 1', answer: { answerLanguage: 'en', methodSearch: { page: 1, hasMore: true } } };
  assert.equal(assistantFieldFollowup(methods), 'Find methods containing yeast, page 2');
});

test('field actions require a matching verified source and never invent a calibration route or download URL', () => {
  const answer = { sources: [{ sourceId: 'part:12', entityType: 'part', entityId: '12', label: 'Part' }],
    visibleFields: { entityType: 'part', entityId: '12', fields: [{ name: 'originals', state: 'present', value: [{ uploadID: 'safe-id', filename: 'source.gb' }] }] } };
  assert.deepEqual(assistantFieldActions(answer), { originals: { partId: 12, files: [{ uploadID: 'safe-id', filename: 'source.gb' }] }, calibrations: [] });
  answer.sources[0].sourceId = 'part:13';
  assert.equal(assistantFieldActions(answer).originals, null);
  const actions = assistantFieldActions({ sources: [{ sourceId: 'calibration:3', entityType: 'calibration', entityId: '3', label: 'C3' }] });
  assert.deepEqual(actions.calibrations, [{ id: 3, label: 'C3' }]);
  assert.ok(!JSON.stringify(actions).includes('/calibration/'));
});

test('field and method followups retain the question and replace only its trailing page marker', () => {
  const turn = { message: '元件1211的序列，第2段', answer: { visibleFields: { page: 2, pageCount: 3 } } };
  assert.equal(assistantFieldFollowup(turn), '元件1211的序列，第3段');
  turn.answer.visibleFields.page = 3;
  assert.equal(assistantFieldFollowup(turn), null);
  const method = { message: '查找步骤包含酵母的方法第1页', answer: { methodSearch: { page: 1, hasMore: true } } };
  assert.equal(assistantFieldFollowup(method), '查找步骤包含酵母的方法，第2页');
  method.answer.methodSearch.hasMore = false;
  assert.equal(assistantFieldFollowup(method), null);
});
