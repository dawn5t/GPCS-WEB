import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMethodMarkdown } from '../src/utils/methodMarkdown.js';

test('method math keeps TeX intact alongside Markdown tables and code', () => {
  const result = parseMethodMarkdown('中文 $x_i^2 + \\nu$\n\n$$\\frac{1}{2}$$\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n`$code$`\n\n```tex\n$literal$\n```');
  assert.deepEqual(result.formulas.map(x => [x.tex, x.display]), [['x_i^2 + \\nu', false], ['\\frac{1}{2}', true]]);
  assert.match(result.html, /<table>/);
  assert.match(result.html, /<code>\$code\$<\/code>/);
  assert.match(result.html, /\$literal\$/);
});

test('currency, escaped dollar signs and incomplete delimiters remain text', () => {
  const result = parseMethodMarkdown('Costs $5 and $10. Escaped \\$x\\$. Unclosed $x_i.');
  assert.equal(result.formulas.length, 0);
});
