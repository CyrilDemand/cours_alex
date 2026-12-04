import { Cell, formatCell } from './sql-engine';

/**
 * Correction automatique de l'entraînement : on compare le résultat de l'élève à celui de la
 * solution exécutée sur la même base. Les noms de colonnes ne comptent pas, seulement les valeurs.
 */
export interface Comparison {
  ok: boolean;
  message: string;
}

/** Clé de comparaison d'une ligne : flottants arrondis pour ignorer le bruit (0.1 + 0.2). */
function rowKey(row: Cell[]): string {
  return JSON.stringify(
    row.map((v) => (typeof v === 'number' ? Number(v.toPrecision(10)) : formatCell(v))),
  );
}

export function compareResults(
  actual: { columns: string[]; rows: Cell[][] },
  expected: { columns: string[]; rows: Cell[][] },
  ordered: boolean,
): Comparison {
  const nc = expected.columns.length;
  if (actual.columns.length !== nc) {
    return {
      ok: false,
      message: `Ta requête renvoie ${plural(actual.columns.length, 'colonne')}, il en faut ${nc}.`,
    };
  }
  if (actual.rows.length !== expected.rows.length) {
    return {
      ok: false,
      message: `Ta requête renvoie ${plural(actual.rows.length, 'ligne')}, il en faut ${expected.rows.length}.`,
    };
  }
  const a = actual.rows.map(rowKey);
  const e = expected.rows.map(rowKey);
  if (a.every((k, i) => k === e[i])) return { ok: true, message: 'Bravo, c’est le bon résultat !' };

  // Même contenu dans un autre ordre ?
  const count = new Map<string, number>();
  for (const k of e) count.set(k, (count.get(k) ?? 0) + 1);
  let firstWrong = -1;
  a.forEach((k, i) => {
    const n = count.get(k) ?? 0;
    if (n > 0) count.set(k, n - 1);
    else if (firstWrong < 0) firstWrong = i;
  });
  if (firstWrong < 0) {
    return ordered
      ? {
          ok: false,
          message: 'Les bonnes lignes, mais pas dans le bon ordre : vérifie ton ORDER BY.',
        }
      : { ok: true, message: 'Bravo, c’est le bon résultat !' };
  }
  const shown = actual.rows[firstWrong].map(formatCell).join(' | ');
  return {
    ok: false,
    message: `Le nombre de lignes est bon, mais pas leur contenu. Par exemple, la ligne ${firstWrong + 1} (${shown}) ne devrait pas être là.`,
  };
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

/** Dernière requête d'une solution : `CREATE INDEX` devient idempotent pour la rejouer sans erreur. */
export function idempotentSolution(solution: string): string {
  return solution.replace(
    /\bCREATE\s+(UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS)/gi,
    'CREATE $1INDEX IF NOT EXISTS ',
  );
}
