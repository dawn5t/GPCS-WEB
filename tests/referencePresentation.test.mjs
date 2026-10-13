import test from 'node:test';
import assert from 'node:assert/strict';
import { safeContentUrl, referencePresentation } from '../src/utils/safeRichText.js';

test('citation links permit only explicit HTTP(S) destinations', () => {
    for (const url of ['https://doi.org/10.1/example', 'http://example.org/paper', ' HTTPS://example.org/a ']) {
        assert.equal(safeContentUrl(url), url.trim());
    }
    for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:run', '//example.org', '/part/1', '#reference-1', 'https:example.org', 'https://', 'https://good.org\\@bad.org', null]) {
        assert.equal(safeContentUrl(url), '', String(url));
    }
});

test('markdown permits document links without allowing active or protocol-relative URLs', () => {
    for (const url of ['#reference-1', '/part/32', '../images/source.png', 'figure.png', '?source=paper']) {
        assert.equal(safeContentUrl(url, { allowRelative: true }), url);
    }
    for (const url of ['javascript:alert(1)', 'data:image/svg+xml,test', '//example.org', '\\example.org', 'mailto:example@example.org']) {
        assert.equal(safeContentUrl(url, { allowRelative: true }), '');
    }
});

test('reference metadata preserves real values and never invents bibliography', () => {
    assert.deepEqual(referencePresentation({ namespace: 'part', ID: 0 }), {
        type: '', title: '', authors: '', year: '', database: '', identifier: 'part: 0', link: '', href: '',
    });
    assert.equal(referencePresentation(null).identifier, '');
    assert.equal(referencePresentation({database: 'LabDatabase'}).database, 'LabDatabase');
    const item = referencePresentation({ title: 'Actual title', authors: ['A. One', 'B. Two'], year: 2024, namespace: 'DOI', ID: '10.1/test', link: 'https://doi.org/10.1/test' });
    assert.equal(item.title, 'Actual title');
    assert.equal(item.authors, 'A. One, B. Two');
    assert.equal(item.year, '2024');
    assert.equal(item.identifier, 'DOI: 10.1/test');
    assert.equal(item.href, item.link);
});

test('unsafe references remain available as plain text', () => {
    const item = referencePresentation({ title: '<script>text</script>', link: 'javascript:alert(1)' });
    assert.equal(item.title, '<script>text</script>');
    assert.equal(item.link, 'javascript:alert(1)');
    assert.equal(item.href, '');
});
