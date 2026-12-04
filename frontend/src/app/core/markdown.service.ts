import { Injectable } from '@angular/core';
import { Marked, Tokens, TokenizerAndRendererExtension } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import java from 'highlight.js/lib/languages/java';
import json from 'highlight.js/lib/languages/json';
import plaintext from 'highlight.js/lib/languages/plaintext';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import x86asm from 'highlight.js/lib/languages/x86asm';
import { TocEntry } from './content.models';
import { slugify } from './slugify';

hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('shell', bash);
hljs.registerLanguage('c', c);
hljs.registerLanguage('java', java);
hljs.registerLanguage('json', json);
hljs.registerLanguage('plaintext', plaintext);
hljs.registerLanguage('text', plaintext);
hljs.registerLanguage('python', python);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('asm', x86asm);
hljs.registerLanguage('x86asm', x86asm);

export interface RenderedMarkdown {
  html: string;
  toc: TocEntry[];
}

/** Types de blocs `:::` reconnus (voir docs/CONTENT_GUIDE.md). */
const CALLOUT_TITLES: Record<string, string> = {
  note: 'Note',
  info: 'Info',
  tip: 'Astuce',
  warning: 'Attention',
  danger: 'Danger',
  definition: 'Définition',
  example: 'Exemple',
  exercise: 'Exercice',
};

interface ContainerToken extends Tokens.Generic {
  type: 'container';
  kind: string;
  title?: string;
  titleTokens: Tokens.Generic[];
  tokens: Tokens.Generic[];
}

/** Le sommaire est affiché en texte brut : on retire les entités HTML (`&#39;` → `'`). */
function decodeEntities(s: string): string {
  return s.replace(/&(#\d+|#x[\da-f]+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (e[0] !== '#') return named[e.toLowerCase()];
    return String.fromCodePoint(
      e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1),
    );
  });
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!,
  );
}

/**
 * Blocs conteneurs :
 *   :::note Titre optionnel      → encadré (note, info, tip, warning, danger, definition, example, exercise)
 *   :::details Titre             → accordéon repliable
 *   :::details-open Titre        → accordéon ouvert par défaut
 * Pour imbriquer, utiliser plus de « : » sur le bloc extérieur (::::details … ::::).
 */
const containerExtension: TokenizerAndRendererExtension = {
  name: 'container',
  level: 'block',
  start(src: string) {
    return src.match(/^:{3,}\w/m)?.index;
  },
  tokenizer(src: string) {
    const match = /^(:{3,})([\w-]+)[ \t]*(.*)\n([\s\S]*?)\n\1[ \t]*(?:\n+|$)/.exec(src);
    if (!match) return undefined;
    const token: ContainerToken = {
      type: 'container',
      raw: match[0],
      kind: match[2].toLowerCase(),
      title: match[3].trim() || undefined,
      titleTokens: [],
      tokens: [],
    };
    if (token.title) token.titleTokens = this.lexer.inlineTokens(token.title);
    this.lexer.blockTokens(match[4], token.tokens);
    return token;
  },
  renderer(token) {
    const t = token as ContainerToken;
    const body = this.parser.parse(t.tokens);
    if (t.kind === 'details' || t.kind === 'details-open') {
      const open = t.kind === 'details-open' ? ' open' : '';
      const title = t.title ? this.parser.parseInline(t.titleTokens) : 'Détails';
      return `<details class="accordion"${open}><summary>${title}</summary><div class="accordion-body">${body}</div></details>\n`;
    }
    const kind = CALLOUT_TITLES[t.kind] ? t.kind : 'note';
    const title = escapeHtml(t.title ?? CALLOUT_TITLES[kind]);
    return `<aside class="callout callout-${kind}"><p class="callout-title">${title}</p>${body}</aside>\n`;
  },
};

/** Convertit le Markdown du cours en HTML (+ sommaire des titres h2/h3). */
@Injectable({ providedIn: 'root' })
export class MarkdownService {
  render(markdown: string): RenderedMarkdown {
    const toc: TocEntry[] = [];
    const used = new Map<string, number>();

    const marked = new Marked(
      markedHighlight({
        emptyLangClass: 'hljs',
        langPrefix: 'hljs language-',
        highlight(code, lang) {
          const language = hljs.getLanguage(lang) ? lang : 'plaintext';
          return hljs.highlight(code, { language }).value;
        },
      }),
      {
        gfm: true,
        extensions: [containerExtension],
        renderer: {
          heading({ tokens, depth, text }) {
            const inner = this.parser.parseInline(tokens);
            let id = slugify(text) || 'section';
            const n = used.get(id) ?? 0;
            used.set(id, n + 1);
            if (n > 0) id = `${id}-${n}`;
            if (depth === 2 || depth === 3) {
              toc.push({ id, text: decodeEntities(inner.replace(/<[^>]+>/g, '')), level: depth });
            }
            return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${inner}</h${depth}>\n`;
          },
        },
      },
    );

    const html = (marked.parse(markdown, { async: false }) as string)
      .replaceAll('<table>', '<div class="table-wrap"><table>')
      .replaceAll('</table>', '</table></div>');

    return { html, toc };
  }
}
