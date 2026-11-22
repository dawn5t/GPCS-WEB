import test from 'node:test';
import assert from 'node:assert/strict';
import { assistantFieldActions } from '../src/utils/assistantFields.js';
import { assistantNextCursor } from '../src/utils/researchAssistant.js';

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


test('legacy field pages do not invent a cursor and new pages expose only the server token',()=>{
 assert.equal(assistantNextCursor({visibleFields:{page:1,pageCount:3}}),null);
 assert.equal(assistantNextCursor({methodSearch:{page:1,hasMore:true}}),null);
 assert.equal(assistantNextCursor({visibleFields:{nextCursor:'field-token'}}),'field-token');
 assert.equal(assistantNextCursor({methodSearch:{nextCursor:'method-token'}}),'method-token');
});
