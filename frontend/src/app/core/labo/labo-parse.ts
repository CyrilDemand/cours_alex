/**
 * Bloc `:::labo` (TP sur la VM Linux) : analyse du Markdown, utilisée par MarkdownService.
 *
 *   :::labo TP : titre facultatif
 *   Texte d'intro en Markdown (facultatif).
 *
 *   @setup commande exécutée en root au démarrage du TP (0 à n lignes, dans l'ordre)
 *   - [ ] Énoncé de l'étape | commande de vérification (code 0 = étape réussie)
 *   :::
 *
 * Séparateur énoncé / vérification : la PREMIÈRE occurrence de « | » entourée d'espaces qui
 * n'est pas dans du code inline `…` de l'énoncé. La commande peut donc contenir des pipes.
 */
export interface LaboStep {
  /** Énoncé (Markdown inline). */
  text: string;
  /** Commande shell de vérification ; vide si l'étape n'est pas vérifiable. */
  check: string;
}

export interface LaboBlock {
  /** Texte d'introduction (Markdown bloc). */
  intro: string;
  /** Lignes @setup, dans l'ordre. */
  setup: string[];
  steps: LaboStep[];
}

/** Coupe une ligne d'étape en énoncé / vérification (voir la règle plus haut). */
export function splitStep(line: string): LaboStep {
  let i = 0;
  let fence = 0; // longueur de la suite de ` qui a ouvert le code inline en cours (0 = hors code)
  while (i < line.length) {
    if (line[i] === '`') {
      let n = 0;
      while (line[i + n] === '`') n++;
      if (fence === 0) fence = n;
      else if (fence === n) fence = 0;
      i += n;
      continue;
    }
    if (fence === 0 && line.startsWith(' | ', i)) {
      return { text: line.slice(0, i).trim(), check: line.slice(i + 3).trim() };
    }
    i++;
  }
  // Backtick non refermé : on se rabat sur la première occurrence brute.
  if (fence !== 0) {
    const j = line.indexOf(' | ');
    if (j >= 0) return { text: line.slice(0, j).trim(), check: line.slice(j + 3).trim() };
  }
  return { text: line.trim(), check: '' };
}

export function parseLabo(body: string): LaboBlock {
  const intro: string[] = [];
  const setup: string[] = [];
  const steps: LaboStep[] = [];
  for (const line of body.split('\n')) {
    let m: RegExpExecArray | null;
    if ((m = /^@setup(?:\s+(.*))?$/.exec(line.trim()))) {
      if (m[1]?.trim()) setup.push(m[1].trim());
    } else if ((m = /^\s*[-*]\s+\[[ xX]\]\s+(.*)$/.exec(line))) {
      steps.push(splitStep(m[1]));
    } else {
      intro.push(line);
    }
  }
  return { intro: intro.join('\n').trim(), setup, steps };
}
