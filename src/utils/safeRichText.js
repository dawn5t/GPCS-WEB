import DOMPurify from 'dompurify';
import { marked } from 'marked';

/** Citation links must be explicit HTTP(S); note links may also be relative. */
export function safeContentUrl(value, { allowRelative = false } = {}) {
    if (typeof value !== 'string') return '';
    const candidate = value.trim();
    if (!candidate || /[\u0000-\u0020\u007f\\]/.test(candidate)) return '';
    const absolute = /^https?:\/\//i.test(candidate);
    if (!absolute && (!allowRelative || /^[a-z][a-z\d+.-]*:/i.test(candidate) || candidate.startsWith('//'))) return '';
    try {
        const parsed = new URL(candidate, 'https://gpcs.invalid/');
        return ['http:', 'https:'].includes(parsed.protocol) ? candidate : '';
    } catch {
        return '';
    }
}

function providedText(value) {
    return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

/** Preserve only supplied bibliographic text; an identifier is not a paper title. */
export function referencePresentation(reference) {
    const source = reference && typeof reference === 'object' ? reference : {};
    const namespace = providedText(source.namespace);
    const identifier = providedText(source.ID);
    const authors = Array.isArray(source.authors)
        ? source.authors.map(providedText).filter(Boolean).join(', ')
        : providedText(source.authors);
    const link = providedText(source.link);
    return {
        type: providedText(source.type),
        title: providedText(source.title),
        authors,
        year: providedText(source.year),
        database: providedText(source.database),
        identifier: [namespace, identifier].filter(Boolean).join(': '),
        link,
        href: safeContentUrl(link),
    };
}

/** Browser-only renderer. Sanitization precedes narrowly scoped DOM formatting. */
export function renderSafeNote(note, { allowImages = true } = {}) {
    if (typeof note !== 'string' || !note.trim()) return '';
    return sanitizeNoteHtml(marked.parse(note, { async: false }), { allowImages });
}

/** Shared sanitization for Markdown parsers; never relax for generated math. */
export function sanitizeNoteHtml(html, { embeddedImages = false, allowImages = true } = {}) {
    const fragment = DOMPurify.sanitize(html, {
        ALLOWED_TAGS: [
            'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
            'strong', 'em', 'b', 'i', 'u', 's', 'del', 'sub', 'sup',
            'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a', ...(allowImages ? ['img'] : []),
            'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
            'figure', 'figcaption', 'span', 'div',
        ],
        ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'colspan', 'rowspan', 'scope', 'start'],
        ALLOW_DATA_ATTR: false,
        ALLOW_ARIA_ATTR: false,
        RETURN_DOM_FRAGMENT: true,
    });
    const document = fragment.ownerDocument;
    const headings = [...fragment.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    const firstLevel = Math.min(...headings.map((heading) => Number(heading.tagName.slice(1))));
    let previousLevel = 2;
    for (const heading of headings) {
        const level = Math.min(6, previousLevel + 1, Number(heading.tagName.slice(1)) + 3 - firstLevel);
        previousLevel = level;
        const replacement = document.createElement(`h${level}`);
        replacement.append(...heading.childNodes);
        heading.replaceWith(replacement);
    }
    for (const anchor of fragment.querySelectorAll('a')) {
        const href = safeContentUrl(anchor.getAttribute('href'), { allowRelative: true });
        if (!href) anchor.removeAttribute('href');
        else {
            anchor.setAttribute('href', href);
            if (/^https?:\/\//i.test(href)) {
                anchor.setAttribute('target', '_blank');
                anchor.setAttribute('rel', 'noopener noreferrer');
            }
        }
    }
    for (const image of fragment.querySelectorAll('img')) {
        const raw = image.getAttribute('src') || '';
        const embedded = embeddedImages && raw.length <= 2_666_700 && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(raw);
        const src = embedded ? raw : safeContentUrl(raw, { allowRelative: true });
        if (!src) {
            image.replaceWith(document.createTextNode(image.getAttribute('alt') || ''));
            continue;
        }
        image.setAttribute('src', src);
        image.setAttribute('loading', 'lazy');
        image.setAttribute('alt', image.getAttribute('alt') || '');
        if (!embedded && !image.closest('a')) {
            const anchor = document.createElement('a');
            anchor.setAttribute('href', src);
            anchor.setAttribute('target', '_blank');
            anchor.setAttribute('rel', 'noopener noreferrer');
            image.replaceWith(anchor);
            anchor.append(image);
        }
    }
    const container = document.createElement('div');
    container.append(fragment);
    return container.innerHTML;
}
