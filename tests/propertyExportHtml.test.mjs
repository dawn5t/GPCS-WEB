import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, propertyLink, samePropertySelection } from '../src/utils/propertyExportHtml.js';

test('report values remain text, including zero and hostile HTML', () => {
  assert.equal(escapeHtml(0), '0');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml('<img src=x onerror="run()"> & \'test\''), '&lt;img src=x onerror=&quot;run()&quot;&gt; &amp; &#39;test&#39;');
});

test('report links encode object identifiers and omit absent references', () => {
  assert.equal(propertyLink('https://example.org', 'part', null), '');
  const link = propertyLink('https://example.org', 'part', '"><svg onload=run()>');
  assert.ok(link.includes('/part/%22%3E%3Csvg%20onload%3Drun()%3E'));
  assert.ok(!link.includes('<svg'));
  assert.ok(link.includes('rel="noopener noreferrer"'));
});

test('unrelated renders preserve pending exports while actual selection changes cancel', () => {
  const first = { measure: { value: 1 } }, second = { measure: { value: 2 } };
  const before = [first, second];
  first.selected = true;
  assert.equal(samePropertySelection([first, second], before), true);
  assert.equal(samePropertySelection([first], before), false);
  assert.equal(samePropertySelection([second, first], before), false);
  assert.equal(samePropertySelection([{ ...first }, second], before), false);
});
