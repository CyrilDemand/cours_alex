/**
 * QCM `:::quiz` : analyse du Markdown (utilisée par MarkdownService) et interactivité dans la
 * page (délégation d'événements depuis la leçon). Le HTML porte tout l'état dans des data-*.
 *
 *   :::quiz Titre
 *   ? Question (Markdown inline)
 *   - [ ] choix faux
 *   - [x] choix juste
 *   > explication (optionnelle, plusieurs lignes possibles)
 *   :::
 */
export interface QuizChoice {
  text: string;
  correct: boolean;
}

export interface QuizQuestion {
  text: string;
  choices: QuizChoice[];
  explanation: string;
  /** Plusieurs bonnes réponses : cases à cocher + bouton Valider. */
  multiple: boolean;
}

export function parseQuiz(body: string): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let current: QuizQuestion | null = null;
  const expl: string[] = [];
  const flush = () => {
    if (current) {
      current.explanation = expl.join('\n').trim();
      current.multiple = current.choices.filter((c) => c.correct).length > 1;
      if (current.choices.length) questions.push(current);
    }
    expl.length = 0;
  };
  for (const line of body.split('\n')) {
    let m: RegExpExecArray | null;
    if ((m = /^\?\s+(.*)$/.exec(line))) {
      flush();
      current = { text: m[1].trim(), choices: [], explanation: '', multiple: false };
    } else if (!current) {
      continue;
    } else if ((m = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(line))) {
      current.choices.push({ text: m[2].trim(), correct: m[1] !== ' ' });
    } else if ((m = /^>\s?(.*)$/.exec(line))) {
      expl.push(m[1]);
    } else if (line.trim()) {
      // Ligne de suite : rattachée à l'explication, au dernier choix ou à la question.
      if (expl.length) expl.push(line);
      else if (current.choices.length) current.choices.at(-1)!.text += ' ' + line.trim();
      else current.text += ' ' + line.trim();
    }
  }
  flush();
  return questions;
}

// --- Interactivité ---------------------------------------------------------------------

/**
 * Gère un clic dans le contenu d'une leçon. Renvoie true si le clic concernait un QCM.
 * Question à une réponse : le clic sur un choix corrige tout de suite.
 * Question à plusieurs réponses : on coche, puis « Valider ».
 */
export function handleQuizClick(target: Element): boolean {
  const reset = target.closest<HTMLElement>('[data-quiz-reset]');
  if (reset) {
    const quiz = reset.closest<HTMLElement>('[data-quiz]');
    if (quiz) resetQuiz(quiz);
    return true;
  }
  const choice = target.closest<HTMLElement>('button[data-quiz-choice]');
  if (choice) {
    const q = choice.closest<HTMLElement>('[data-quiz-q]');
    if (q && !q.classList.contains('quiz-answered')) answer(q, [choice]);
    return true;
  }
  const validate = target.closest<HTMLElement>('[data-quiz-validate]');
  if (validate) {
    const q = validate.closest<HTMLElement>('[data-quiz-q]');
    if (!q || q.classList.contains('quiz-answered')) return true;
    const checked = [...q.querySelectorAll<HTMLInputElement>('input[data-quiz-choice]')].filter(
      (i) => i.checked,
    );
    const feedback = q.querySelector<HTMLElement>('.quiz-feedback');
    if (!checked.length) {
      if (feedback) feedback.textContent = 'Coche au moins une réponse.';
      return true;
    }
    answer(q, checked);
    return true;
  }
  return false;
}

function choicesOf(q: HTMLElement): HTMLElement[] {
  return [...q.querySelectorAll<HTMLElement>('[data-quiz-choice]')];
}

function answer(q: HTMLElement, selected: HTMLElement[]): void {
  let ok = true;
  const multiple = q.dataset['multiple'] === 'true';
  for (const c of choicesOf(q)) {
    const correct = c.dataset['correct'] === 'true';
    const chosen = selected.includes(c);
    if (correct !== chosen) ok = false;
    const item = c.closest('.quiz-choice-item') ?? c;
    if (correct) item.classList.add('is-correct');
    if (chosen && !correct) item.classList.add('is-wrong');
    // Bonne réponse oubliée (question à plusieurs réponses) : signalée à part.
    if (correct && !chosen && multiple) item.classList.add('is-missed');
    if (chosen) item.classList.add('is-chosen');
    c.setAttribute('disabled', '');
  }
  q.classList.add('quiz-answered', ok ? 'quiz-ok' : 'quiz-ko');
  q.dataset['result'] = ok ? 'ok' : 'ko';
  const feedback = q.querySelector<HTMLElement>('.quiz-feedback');
  if (feedback) feedback.textContent = ok ? '✓ Bonne réponse !' : '✕ Ce n’est pas ça.';
  q.querySelector<HTMLElement>('.quiz-expl')?.removeAttribute('hidden');
  q.querySelector<HTMLElement>('[data-quiz-validate]')?.setAttribute('hidden', '');
  const quiz = q.closest<HTMLElement>('[data-quiz]');
  if (quiz) updateScore(quiz);
}

export function updateScore(quiz: HTMLElement): void {
  const qs = [...quiz.querySelectorAll<HTMLElement>('[data-quiz-q]')];
  const answered = qs.filter((q) => q.dataset['result']);
  const good = answered.filter((q) => q.dataset['result'] === 'ok').length;
  const score = quiz.querySelector<HTMLElement>('[data-quiz-score]');
  if (!score) return;
  score.textContent =
    answered.length === qs.length || answered.length === 0
      ? `Score : ${good} / ${qs.length}${good === qs.length ? ' — parfait !' : ''}`
      : `Score : ${good} / ${qs.length} (${answered.length} question${answered.length > 1 ? 's' : ''} répondue${answered.length > 1 ? 's' : ''})`;
}

export function resetQuiz(quiz: HTMLElement): void {
  for (const q of quiz.querySelectorAll<HTMLElement>('[data-quiz-q]')) {
    q.classList.remove('quiz-answered', 'quiz-ok', 'quiz-ko');
    delete q.dataset['result'];
    for (const c of choicesOf(q)) {
      c.removeAttribute('disabled');
      if (c instanceof HTMLInputElement) c.checked = false;
      (c.closest('.quiz-choice-item') ?? c).classList.remove(
        'is-correct',
        'is-wrong',
        'is-chosen',
        'is-missed',
      );
    }
    q.querySelector<HTMLElement>('.quiz-expl')?.setAttribute('hidden', '');
    q.querySelector<HTMLElement>('[data-quiz-validate]')?.removeAttribute('hidden');
    const feedback = q.querySelector<HTMLElement>('.quiz-feedback');
    if (feedback) feedback.textContent = '';
  }
  updateScore(quiz);
  quiz.querySelector<HTMLElement>('button[data-quiz-choice], input[data-quiz-choice]')?.focus();
}
