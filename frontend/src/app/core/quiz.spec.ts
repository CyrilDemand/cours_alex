import { describe, expect, it } from 'vitest';
import { MarkdownService } from './markdown.service';
import { handleQuizClick, parseQuiz } from './quiz';

const SOURCE = `:::quiz Testez-vous
? Que garantit une **clé primaire** ?
- [ ] Que la colonne est indexée en texte
- [x] Que chaque ligne est identifiée de façon unique
- [ ] Que la table ne contient pas de NULL
> La clé primaire identifie chaque ligne.
> Elle n'est jamais NULL.

? Lesquelles modifient les données ? (plusieurs réponses)
- [x] \`INSERT\`
- [X] \`UPDATE\`
- [ ] \`SELECT\`
> INSERT ajoute, UPDATE modifie, SELECT lit.

? Sans explication
- [x] Oui
- [ ] Non
:::`;

describe('parseQuiz', () => {
  it('lit questions, choix et explications', () => {
    const body = SOURCE.split('\n').slice(1, -1).join('\n');
    const qs = parseQuiz(body);
    expect(qs).toHaveLength(3);
    expect(qs[0].text).toBe('Que garantit une **clé primaire** ?');
    expect(qs[0].choices.map((c) => c.correct)).toEqual([false, true, false]);
    expect(qs[0].explanation).toBe(
      "La clé primaire identifie chaque ligne.\nElle n'est jamais NULL.",
    );
    expect(qs[0].multiple).toBe(false);
    expect(qs[1].multiple).toBe(true);
    expect(qs[2].explanation).toBe('');
  });

  it('ignore une question sans choix', () => {
    expect(parseQuiz('? Vide\n\n? Pleine\n- [x] a')).toHaveLength(1);
  });
});

describe('rendu :::quiz', () => {
  const { html, toc } = new MarkdownService().render('## Avant\n\n' + SOURCE);

  it('produit le bloc avec titre, score et Markdown inline', () => {
    expect(html).toContain('<section class="quiz" data-quiz aria-label="Testez-vous">');
    expect(html).toContain('<p class="quiz-title">Testez-vous</p>');
    expect(html).toContain('<strong>clé primaire</strong>');
    expect(html).toContain('<code>INSERT</code>');
    expect(html).toContain('Score : 0 / 3');
    expect(toc.map((t) => t.text)).toEqual(['Avant']);
  });

  it('boutons pour une seule réponse, cases à cocher + Valider pour plusieurs', () => {
    expect(html.match(/<button type="button" class="quiz-choice"/g)).toHaveLength(5);
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(html.match(/data-quiz-validate/g)).toHaveLength(1);
    // La question annonce déjà « plusieurs réponses » : pas de badge en double.
    expect(html).not.toContain('quiz-badge');
  });

  it('cache l’explication jusqu’à la réponse', () => {
    expect(html).toContain(
      '<div class="quiz-expl" hidden><p>La clé primaire identifie chaque ligne.',
    );
  });

  it('titre par défaut « QCM » et badge si la question ne le dit pas', () => {
    const r = new MarkdownService().render(':::quiz\n? Q\n- [x] a\n- [x] b\n:::');
    expect(r.html).toContain('<p class="quiz-title">QCM</p>');
    expect(r.html).toContain('<span class="quiz-badge">plusieurs réponses</span>');
  });
});

describe('interactivité', () => {
  const mount = () => {
    const div = document.createElement('div');
    div.innerHTML = new MarkdownService().render(SOURCE).html;
    return div;
  };
  const score = (d: HTMLElement) => d.querySelector('[data-quiz-score]')!.textContent;

  it('corrige une question à une réponse au clic', () => {
    const d = mount();
    const q = d.querySelectorAll<HTMLElement>('[data-quiz-q]')[0];
    const wrong = q.querySelectorAll<HTMLElement>('button[data-quiz-choice]')[0];
    expect(handleQuizClick(wrong.querySelector('.quiz-label')!)).toBe(true);
    expect(q.classList).toContain('quiz-ko');
    expect(wrong.parentElement!.classList).toContain('is-wrong');
    expect(q.querySelectorAll('.is-correct')).toHaveLength(1);
    expect(q.querySelectorAll('.is-missed')).toHaveLength(0); // une seule réponse : pas « oubliée »
    expect(q.querySelector('.quiz-expl')!.hasAttribute('hidden')).toBe(false);
    expect(score(d)).toBe('Score : 0 / 3 (1 question répondue)');
    // Une question répondue ne change plus.
    handleQuizClick(q.querySelectorAll<HTMLElement>('button[data-quiz-choice]')[1]);
    expect(q.classList).toContain('quiz-ko');
  });

  it('valide une question à plusieurs réponses', () => {
    const d = mount();
    const q = d.querySelectorAll<HTMLElement>('[data-quiz-q]')[1];
    const boxes = q.querySelectorAll<HTMLInputElement>('input[data-quiz-choice]');
    const validate = q.querySelector<HTMLElement>('[data-quiz-validate]')!;
    handleQuizClick(validate);
    expect(q.querySelector('.quiz-feedback')!.textContent).toBe('Coche au moins une réponse.');
    boxes[0].checked = true;
    boxes[1].checked = true;
    handleQuizClick(validate);
    expect(q.classList).toContain('quiz-ok');
    expect(validate.hasAttribute('hidden')).toBe(true);
    expect(score(d)).toBe('Score : 1 / 3 (1 question répondue)');
  });

  it('une réponse incomplète est fausse, puis Recommencer remet tout à zéro', () => {
    const d = mount();
    const qs = d.querySelectorAll<HTMLElement>('[data-quiz-q]');
    const good = qs[0].querySelectorAll<HTMLElement>('button[data-quiz-choice]')[1];
    handleQuizClick(good);
    expect(good.parentElement!.className).toBe('quiz-choice-item is-correct is-chosen');
    expect(qs[0].classList).toContain('quiz-ok');
    qs[1].querySelector<HTMLInputElement>('input[data-quiz-choice]')!.checked = true;
    handleQuizClick(qs[1].querySelector<HTMLElement>('[data-quiz-validate]')!);
    handleQuizClick(qs[2].querySelector<HTMLElement>('button[data-quiz-choice]')!);
    expect(qs[1].classList).toContain('quiz-ko');
    expect(qs[1].querySelectorAll('.is-missed')).toHaveLength(1);
    expect(score(d)).toBe('Score : 2 / 3');
    handleQuizClick(d.querySelector<HTMLElement>('[data-quiz-reset]')!);
    expect(d.querySelectorAll('.quiz-answered, .is-correct, .is-wrong')).toHaveLength(0);
    expect(d.querySelectorAll('input:checked')).toHaveLength(0);
    expect(score(d)).toBe('Score : 0 / 3');
  });

  it('ignore les clics hors QCM', () => {
    expect(handleQuizClick(document.createElement('p'))).toBe(false);
  });
});
