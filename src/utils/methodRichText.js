import katex from 'katex';
import { parseMethodMarkdown } from './methodMarkdown.js';
import { sanitizeNoteHtml } from './safeRichText.js';

export function renderMethodText(note) {
  if (typeof note !== 'string' || !note.trim()) return '';
  const { html, formulas } = parseMethodMarkdown(note);
  const container = document.createElement('div');
  container.innerHTML = sanitizeNoteHtml(html, { embeddedImages: true });
  // Only locally generated KaTeX DOM is inserted after user content is sanitized.
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const matching = formulas.filter(formula => node.textContent.includes(formula.marker));
    if (!matching.length) continue;
    let remaining = node.textContent;
    const fragment = document.createDocumentFragment();
    for (const formula of matching) {
      const [before, after] = remaining.split(formula.marker);
      fragment.append(document.createTextNode(before));
      const math = document.createElement('span');
      try {
        if (formula.tex.length > 10000) throw new Error('Formula is too long');
        katex.render(formula.tex, math, { displayMode: formula.display, trust: false,
          strict: 'error', throwOnError: true, maxExpand: 1000, maxSize: 20 });
      } catch {
        math.className = 'method-math-error'; math.setAttribute('role', 'note');
        math.textContent = formula.tex;
        math.title = 'Formula could not be rendered';
      }
      fragment.append(math); remaining = after;
    }
    fragment.append(document.createTextNode(remaining)); node.replaceWith(fragment);
  }
  return container.innerHTML;
}
