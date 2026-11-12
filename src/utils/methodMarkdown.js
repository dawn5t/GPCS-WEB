import { Marked } from 'marked';

/** Tokenize math before Markdown can consume TeX escapes; code remains literal. */
export function parseMethodMarkdown(note) {
  const formulas = [], prefix = `GPCSMATH${Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16)).join('')}TOKEN`;
  const renderer = token => {
    const marker = `${prefix}${formulas.length}END`;
    formulas.push({ marker, tex: token.text, display: token.display });
    return token.display ? `<p>${marker}</p>\n` : marker;
  };
  const parser = new Marked({ extensions: [
    { name: 'blockMath', level: 'block', start: src => src.indexOf('$$'),
      tokenizer(src) {
        const match = /^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/.exec(src);
        if (match) return { type: 'blockMath', raw: match[0], text: match[1].trim(), display: true };
      }, renderer },
    { name: 'inlineMath', level: 'inline', start: src => src.indexOf('$'),
      tokenizer(src) {
        const match = /^\$(?![\s$])((?:\\[\s\S]|[^\\$\n])+?)(?<!\s)\$(?!\d)/.exec(src);
        if (match) return { type: 'inlineMath', raw: match[0], text: match[1], display: false };
      }, renderer },
  ] });
  return { html: parser.parse(note, { async: false }), formulas };
}
