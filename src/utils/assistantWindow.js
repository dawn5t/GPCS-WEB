const MARGIN = 8;
const MIN_WIDTH = 360;
const MIN_HEIGHT = 320;
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export function fitAssistantWindow(rect, viewport) {
  const availableWidth = Math.max(1, viewport.width - 2 * MARGIN);
  const availableHeight = Math.max(1, viewport.height - 2 * MARGIN);
  const width = clamp(rect.width, Math.min(MIN_WIDTH, availableWidth), availableWidth);
  const height = clamp(rect.height, Math.min(MIN_HEIGHT, availableHeight), availableHeight);
  return { x: clamp(rect.x, MARGIN, Math.max(MARGIN, viewport.width - width - MARGIN)), y: clamp(rect.y, MARGIN, Math.max(MARGIN, viewport.height - height - MARGIN)), width, height };
}

export function initialAssistantWindow(viewport) {
  const width = Math.min(460, viewport.width - 48);
  const height = Math.min(760, viewport.height - 112);
  return fitAssistantWindow({ x: viewport.width - width - 24, y: viewport.height - height - 24, width, height }, viewport);
}

export function moveAssistantWindow(rect, dx, dy, viewport) {
  return fitAssistantWindow({ ...rect, x: rect.x + dx, y: rect.y + dy }, viewport);
}

export function resizeAssistantWindow(rect, edge, dx, dy, viewport) {
  const fitted = fitAssistantWindow(rect, viewport);
  const minWidth = Math.min(MIN_WIDTH, viewport.width - 2 * MARGIN);
  const minHeight = Math.min(MIN_HEIGHT, viewport.height - 2 * MARGIN);
  let { x, y, width, height } = fitted;
  const right = x + width, bottom = y + height;
  if (edge.includes('w')) { x = clamp(x + dx, MARGIN, right - minWidth); width = right - x; }
  if (edge.includes('e')) width = clamp(width + dx, minWidth, viewport.width - MARGIN - x);
  if (edge.includes('n')) { y = clamp(y + dy, MARGIN, bottom - minHeight); height = bottom - y; }
  if (edge.includes('s')) height = clamp(height + dy, minHeight, viewport.height - MARGIN - y);
  return { x, y, width, height };
}
