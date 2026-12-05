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
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import ini from 'highlight.js/lib/languages/ini';
import nginx from 'highlight.js/lib/languages/nginx';
import ruby from 'highlight.js/lib/languages/ruby';
import yaml from 'highlight.js/lib/languages/yaml';
import { TocEntry } from './content.models';
import { slugify } from './slugify';
import { parseQuiz } from './quiz';
import { parseLabo } from './labo/labo-parse';
import { parseKafka } from './kafka/kafka-parse';
import { KafkaConfig } from './kafka/kafka-sim';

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
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('ini', ini);
hljs.registerLanguage('toml', ini);
hljs.registerLanguage('nginx', nginx);
hljs.registerLanguage('ruby', ruby);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('yml', yaml);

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
  quiz?: QuizTokens[];
  labo?: LaboTokens;
  kafka?: KafkaTokens;
}

interface KafkaTokens {
  intro: Tokens.Generic[];
  config: KafkaConfig;
  steps: { tokens: Tokens.Generic[]; check: string }[];
}

interface LaboTokens {
  intro: Tokens.Generic[];
  setup: string[];
  steps: { tokens: Tokens.Generic[]; check: string }[];
}

interface QuizTokens {
  question: Tokens.Generic[];
  choices: { tokens: Tokens.Generic[]; correct: boolean }[];
  explanation: Tokens.Generic[];
  multiple: boolean;
  /** La question annonce déjà « plusieurs réponses » : pas besoin du badge. */
  announced: boolean;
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

let quizCount = 0;

/** HTML d'un QCM : l'état et les bonnes réponses sont dans des data-* (voir core/quiz.ts). */
function renderQuiz(
  title: string,
  questions: QuizTokens[],
  inline: (t: Tokens.Generic[]) => string,
  block: (t: Tokens.Generic[]) => string,
): string {
  const id = `quiz-${++quizCount}`;
  const items = questions.map((q, i) => {
    const qid = `${id}-q${i + 1}`;
    const choices = q.choices
      .map((c, j) => {
        const label = inline(c.tokens);
        const data = `data-quiz-choice="${j}" data-correct="${c.correct}"`;
        return q.multiple
          ? `<li class="quiz-choice-item"><label class="quiz-choice"><input type="checkbox" ${data} /><span class="quiz-mark" aria-hidden="true"></span><span class="quiz-label">${label}</span></label></li>`
          : `<li class="quiz-choice-item"><button type="button" class="quiz-choice" ${data}><span class="quiz-mark" aria-hidden="true"></span><span class="quiz-label">${label}</span></button></li>`;
      })
      .join('');
    const badge =
      q.multiple && !q.announced ? ' <span class="quiz-badge">plusieurs réponses</span>' : '';
    const validate = q.multiple
      ? '<button type="button" class="quiz-validate" data-quiz-validate>Valider</button>'
      : '';
    const expl = q.explanation.length
      ? `<div class="quiz-expl" hidden>${block(q.explanation)}</div>`
      : '';
    return (
      `<li class="quiz-q" data-quiz-q data-multiple="${q.multiple}" role="group" aria-labelledby="${qid}">` +
      `<p class="quiz-question" id="${qid}">${inline(q.question)}${badge}</p>` +
      `<ul class="quiz-choices">${choices}</ul>${validate}` +
      `<p class="quiz-feedback" aria-live="polite"></p>${expl}</li>`
    );
  });
  return (
    `<section class="quiz" data-quiz aria-label="${escapeHtml(decodeEntities(title.replace(/<[^>]+>/g, '')))}">` +
    `<p class="quiz-title">${title}</p><ol class="quiz-list">${items.join('')}</ol>` +
    `<div class="quiz-footer"><span class="quiz-score" data-quiz-score>Score : 0 / ${questions.length}</span>` +
    `<button type="button" class="quiz-reset" data-quiz-reset>Recommencer</button></div></section>\n`
  );
}

let laboCount = 0;

/**
 * HTML d'un TP `:::labo` : setup et vérifications dans des data-*, l'interactivité (VM, terminal,
 * correction) est dans core/labo/labo-block.ts.
 */
function renderLabo(
  title: string,
  labo: LaboTokens,
  inline: (t: Tokens.Generic[]) => string,
  block: (t: Tokens.Generic[]) => string,
): string {
  const id = `labo-${++laboCount}`;
  const label = escapeHtml(decodeEntities(title.replace(/<[^>]+>/g, '')));
  const verifiables = labo.steps.filter((s) => s.check).length;
  const steps = labo.steps
    .map(
      (s) =>
        `<li class="labo-step" data-labo-step data-check="${escapeHtml(s.check)}">` +
        `<span class="labo-mark" aria-hidden="true"></span>` +
        `<span class="labo-step-text">${inline(s.tokens)}</span>` +
        `<span class="labo-step-status sr-only"></span></li>`,
    )
    .join('');
  return (
    `<section class="labo" id="${id}" data-labo data-setup="${escapeHtml(labo.setup.join('\n'))}" aria-label="${label}">` +
    `<p class="labo-title"><span class="labo-badge">Labo Linux</span> <span class="labo-title-text">${title}</span></p>` +
    (labo.intro.length ? `<div class="labo-intro">${block(labo.intro)}</div>` : '') +
    (steps ? `<ol class="labo-steps">${steps}</ol>` : '') +
    `<div class="labo-progress" data-labo-progress hidden><progress max="100" value="0" aria-label="Démarrage de la VM"></progress></div>` +
    `<div class="labo-host" data-labo-host></div>` +
    `<div class="labo-actions">` +
    `<button type="button" class="labo-btn labo-btn-primary" data-labo-start>Démarrer le labo</button>` +
    (verifiables
      ? `<button type="button" class="labo-btn labo-btn-primary" data-labo-check hidden>Vérifier mes réponses</button>`
      : '') +
    `<button type="button" class="labo-btn" data-labo-reset hidden>Réinitialiser</button>` +
    `<span class="labo-score" data-labo-score data-total="${verifiables}"></span></div>` +
    `<p class="labo-status" data-labo-status role="status" aria-live="polite"></p></section>\n`
  );
}

let kafkaCount = 0;

/**
 * HTML d'un bloc `:::kafka` : configuration et vérifications dans des data-*. Le simulateur
 * (composant Angular) est monté dans [data-kafka-host] par core/kafka/kafka-block.ts.
 */
function renderKafka(
  title: string,
  kafka: KafkaTokens,
  inline: (t: Tokens.Generic[]) => string,
  block: (t: Tokens.Generic[]) => string,
): string {
  const id = `kafka-${++kafkaCount}`;
  const label = escapeHtml(decodeEntities(title.replace(/<[^>]+>/g, '')));
  const total = kafka.steps.filter((s) => s.check).length;
  const steps = kafka.steps
    .map(
      (s) =>
        `<li class="labo-step" data-kafka-step data-check="${escapeHtml(s.check)}">` +
        `<span class="labo-mark" aria-hidden="true"></span>` +
        `<span class="labo-step-text">${inline(s.tokens)}</span>` +
        `<span class="labo-step-status sr-only"></span></li>`,
    )
    .join('');
  return (
    `<section class="labo kafka" id="${id}" data-kafka data-config="${escapeHtml(JSON.stringify(kafka.config))}" aria-label="${label}">` +
    `<p class="labo-title"><span class="labo-badge">Simulateur Kafka</span> <span class="labo-title-text">${title}</span></p>` +
    (kafka.intro.length ? `<div class="labo-intro">${block(kafka.intro)}</div>` : '') +
    (steps ? `<ol class="labo-steps">${steps}</ol>` : '') +
    (total
      ? `<div class="kafka-actions"><span class="labo-score" data-kafka-score role="status" aria-live="polite">0 / ${total} étape${total > 1 ? 's' : ''}</span></div>`
      : '') +
    `<div class="kafka-host" data-kafka-host><p class="muted">Chargement du simulateur…</p></div></section>\n`
  );
}

/**
 * Blocs conteneurs :
 *   :::note Titre optionnel      → encadré (note, info, tip, warning, danger, definition, example, exercise)
 *   :::details Titre             → accordéon repliable
 *   :::details-open Titre        → accordéon ouvert par défaut
 *   :::quiz Titre                → QCM interactif (syntaxe dans core/quiz.ts)
 *   :::labo Titre                → TP sur la VM Linux (syntaxe dans core/labo/labo-parse.ts)
 *   :::kafka Titre               → simulateur Kafka + étapes (syntaxe dans core/kafka/kafka-parse.ts)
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
    if (token.kind === 'quiz') {
      token.quiz = parseQuiz(match[4]).map((q) => ({
        question: this.lexer.inlineTokens(q.text),
        choices: q.choices.map((c) => ({
          tokens: this.lexer.inlineTokens(c.text),
          correct: c.correct,
        })),
        explanation: q.explanation ? this.lexer.blockTokens(q.explanation, []) : [],
        multiple: q.multiple,
        announced: /plusieurs\s+r[ée]ponses/i.test(q.text),
      }));
      return token;
    }
    if (token.kind === 'labo') {
      const labo = parseLabo(match[4]);
      token.labo = {
        intro: labo.intro ? this.lexer.blockTokens(labo.intro, []) : [],
        setup: labo.setup,
        steps: labo.steps.map((st) => ({
          tokens: this.lexer.inlineTokens(st.text),
          check: st.check,
        })),
      };
      return token;
    }
    if (token.kind === 'kafka') {
      const kafka = parseKafka(match[4]);
      token.kafka = {
        intro: kafka.intro ? this.lexer.blockTokens(kafka.intro, []) : [],
        config: kafka.config,
        steps: kafka.steps.map((st) => ({
          tokens: this.lexer.inlineTokens(st.text),
          check: st.check,
        })),
      };
      return token;
    }
    this.lexer.blockTokens(match[4], token.tokens);
    return token;
  },
  renderer(token) {
    const t = token as ContainerToken;
    if (t.quiz) {
      const title = t.title ? this.parser.parseInline(t.titleTokens) : 'QCM';
      return renderQuiz(
        title,
        t.quiz,
        (x) => this.parser.parseInline(x),
        (x) => this.parser.parse(x),
      );
    }
    if (t.labo) {
      const title = t.title ? this.parser.parseInline(t.titleTokens) : 'Travaux pratiques';
      return renderLabo(
        title,
        t.labo,
        (x) => this.parser.parseInline(x),
        (x) => this.parser.parse(x),
      );
    }
    if (t.kafka) {
      const title = t.title ? this.parser.parseInline(t.titleTokens) : 'Simulateur';
      return renderKafka(
        title,
        t.kafka,
        (x) => this.parser.parseInline(x),
        (x) => this.parser.parse(x),
      );
    }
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
