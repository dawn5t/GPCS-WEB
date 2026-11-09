import test from 'node:test';
import assert from 'node:assert/strict';
import { initialAssistantWindow, moveAssistantWindow } from '../src/utils/assistantWindow.js';

test('default desktop window and dragging stay inside the viewport', () => {
  const viewport = { width: 1440, height: 1000 };
  const initial = initialAssistantWindow(viewport);
  assert.deepEqual(initial, { x: 956, y: 216, width: 460, height: 760 });
  assert.deepEqual(moveAssistantWindow(initial, -2000, -2000, viewport), { x: 8, y: 8, width: 460, height: 760 });
  assert.deepEqual(moveAssistantWindow(initial, 2000, 2000, viewport), { x: 972, y: 232, width: 460, height: 760 });
});

test('all edges and corners resize toward the pointer without shifting the opposite edges', async () => {
  const { resizeAssistantWindow } = await import('../src/utils/assistantWindow.js');
  const rect = { x: 300, y: 200, width: 500, height: 400 };
  const expected = {
    n: [300, 220, 500, 380], s: [300, 200, 500, 420], e: [300, 200, 510, 400], w: [310, 200, 490, 400],
    ne: [300, 220, 510, 380], nw: [310, 220, 490, 380], se: [300, 200, 510, 420], sw: [310, 200, 490, 420],
  };
  for (const [edge, [x, y, width, height]] of Object.entries(expected)) {
    assert.deepEqual(resizeAssistantWindow(rect, edge, 10, 20, { width: 1440, height: 1000 }), { x, y, width, height });
  }
  assert.deepEqual(resizeAssistantWindow(rect, 'nw', 1000, 1000, { width: 1440, height: 1000 }), { x: 440, y: 280, width: 360, height: 320 });
});

test('shrinking the viewport keeps the title and controls reachable', async () => {
  const { fitAssistantWindow } = await import('../src/utils/assistantWindow.js');
  assert.deepEqual(fitAssistantWindow({ x: 956, y: 216, width: 460, height: 760 }, { width: 400, height: 500 }), { x: 8, y: 8, width: 384, height: 484 });
});
