/**
 * Garde-fou du niveau 3 de l'entraînement : les tables y ont un volume SIMULÉ (des millions de
 * lignes). Avant d'exécuter une requête, on lit son plan d'exécution (EXPLAIN QUERY PLAN) :
 * - `SEARCH t USING INDEX …`  → la base saute directement aux bonnes lignes : rapide ;
 * - `SCAN t`                  → la base lit toute la table, ligne par ligne : lent si elle est grosse.
 * On estime le nombre de lignes lues, on en déduit une durée, et au-delà du délai maximum la
 * requête est « annulée » comme le ferait un vrai serveur (statement timeout).
 */
export interface PlanStep {
  id: number;
  parent: number;
  detail: string;
}

export interface ScanInfo {
  /** Nom affiché dans le plan (table ou alias). */
  name: string;
  table: string;
  rows: number;
  /** table : lecture de toute la table ; index : lecture de tout un index ; covering : index couvrant. */
  kind: 'table' | 'index' | 'covering';
  index?: string;
}

export interface GuardVerdict {
  ok: boolean;
  /** Lignes lues estimées (volume simulé). */
  rowsRead: number;
  seconds: number;
  scans: ScanInfo[];
  /** La requête est autorisée grâce à son LIMIT (la base s'arrête dès qu'elle a assez de lignes). */
  limitShortcut: boolean;
}

/** Lignes lues par seconde lors d'un parcours complet (ordre de grandeur, disque + CPU). */
export const ROWS_PER_SECOND = 400_000;
/** Délai maximum d'une requête, comme un `statement_timeout` de PostgreSQL. */
export const TIMEOUT_SECONDS = 5;

const NOT_ALIAS = new Set([
  'where', 'join', 'inner', 'left', 'right', 'full', 'outer', 'cross', 'natural', 'on', 'using',
  'group', 'order', 'limit', 'having', 'window', 'union', 'except', 'intersect', 'set', 'values',
  'select', 'as', 'offset',
]);

/** Supprime commentaires et chaînes pour analyser la requête sans faux positifs. */
export function stripLiterals(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''")
    .toLowerCase();
}

/** Associe les alias (`FROM commande c`) aux noms de tables connus. */
export function aliasMap(sql: string, tables: string[]): Map<string, string> {
  const known = new Map(tables.map((t) => [t.toLowerCase(), t]));
  const map = new Map<string, string>();
  const s = stripLiterals(sql).replace(/"/g, '');
  const re = /(?:\bfrom|\bjoin|\bupdate|\binto|,)\s+([a-z_]\w*)(?:\s+(?:as\s+)?([a-z_]\w*))?/g;
  for (const m of s.matchAll(re)) {
    const table = known.get(m[1]);
    if (!table) continue;
    map.set(m[1], table);
    if (m[2] && !NOT_ALIAS.has(m[2])) map.set(m[2], table);
  }
  return map;
}

export function analyzePlan(
  plan: PlanStep[],
  sql: string,
  sizes: Record<string, number>,
): GuardVerdict {
  const aliases = aliasMap(sql, Object.keys(sizes));
  const scans: ScanInfo[] = [];
  for (const step of plan) {
    const m = /^SCAN (\S+)(?: AS \S+)?(?: USING (COVERING )?INDEX (\S+))?/.exec(step.detail);
    if (!m || m[1] === 'CONSTANT') continue;
    const table = aliases.get(m[1].toLowerCase()) ?? (sizes[m[1]] !== undefined ? m[1] : undefined);
    if (!table) continue; // sous-requête, CTE… : petite
    scans.push({
      name: m[1],
      table,
      rows: sizes[table] ?? 0,
      kind: m[3] ? (m[2] ? 'covering' : 'index') : 'table',
      index: m[3],
    });
  }

  // Un parcours qui s'arrête vite : un seul SCAN, un LIMIT, pas de WHERE, de tri ni de regroupement.
  const s = stripLiterals(sql);
  const limit = /\blimit\s+(\d+)/.exec(s);
  const limitShortcut =
    !!limit &&
    scans.length === 1 &&
    plan.length === 1 &&
    !/\bwhere\b|\bgroup\s+by\b|\bjoin\b|\b(count|sum|avg|min|max)\s*\(/.test(s);

  // Lire un index couvrant coûte moins cher que lire la table (environ 10 fois moins de données).
  const rowsRead = limitShortcut
    ? Number(limit![1])
    : scans.reduce((sum, x) => sum + (x.kind === 'covering' ? x.rows / 10 : x.rows), 0);
  const seconds = rowsRead / ROWS_PER_SECOND;
  return { ok: seconds <= TIMEOUT_SECONDS, rowsRead, seconds, scans, limitShortcut };
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`;
  if (n >= 10_000) return `${Math.round(n / 1000).toLocaleString('fr-FR')} k`;
  return n.toLocaleString('fr-FR');
}
