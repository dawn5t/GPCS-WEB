// Property content is data, including when the exported report is opened offline.
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function propertyLink(origin, kind, id) {
  if (id === null || id === undefined || id === '') return '';
  return `<a href="${escapeHtml(origin)}/${kind}/${encodeURIComponent(String(id))}" target="_blank" rel="noopener noreferrer">${escapeHtml(id)}</a>`;
}

// Rendered arrays may be new while the ordered measurement selection is unchanged.
export function samePropertySelection(next = [], previous = []) {
  return next.length === previous.length && next.every((record, index) => record === previous[index]);
}
