import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutFeatureLabels } from '../src/utils/sequenceFeatureLayout.js';

const track = (start, stop) => ({ feature: { label: 'Long feature label' }, segment: { start, stop } });
test('single-base bars retain their exact extent while long names receive separate space', () => {
  const [result] = layoutFeatureLabels([track(5, 6)], { rowStart: 0, baseCount: 20, cellWidth: 11, measureText: () => 160 });
  assert.deepEqual(result.segment, { start: 5, stop: 6 });
  assert.equal(result.anchor, 5.5);
  assert.equal(result.labelSpan, 16);
  assert.ok(result.labelStart <= result.anchor && result.labelStart + result.labelSpan >= result.anchor);
});
test('labels near either edge stay inside the grid and colliding callouts use different lanes', () => {
  const results = layoutFeatureLabels([track(600, 601), track(602, 603), track(619, 620)], {
    rowStart: 600, baseCount: 20, cellWidth: 11, measureText: () => 300,
  });
  assert.deepEqual(results.map(r => r.labelLane), [0, 1, 2]);
  assert.ok(results.every(r => r.labelStart === 0 && r.labelSpan === 20));
  assert.deepEqual(results.map(r => r.segment), [{ start: 600, stop: 601 }, { start: 602, stop: 603 }, { start: 619, stop: 620 }]);
});
test('nonoverlapping labels reuse a lane', () => {
  const results = layoutFeatureLabels([track(0, 6), track(40, 46)], {
    rowStart: 0, baseCount: 60, cellWidth: 12, measureText: () => 24,
  });
  assert.deepEqual(results.map(r => r.labelLane), [0, 0]);
});
