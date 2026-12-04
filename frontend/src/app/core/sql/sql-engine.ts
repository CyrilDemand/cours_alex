import type { Database, SqlJsStatic, SqlValue } from 'sql.js';
import type { PlanStep } from './plan-guard';

/**
 * SQLite compilé en WebAssembly (sql.js) : toutes les requêtes s'exécutent dans le navigateur.
 * Rien n'est envoyé au serveur, chaque visiteur a sa propre base en mémoire.
 */
let loader: Promise<SqlJsStatic> | null = null;

type InitSqlJs = (config: { locateFile: (file: string) => string }) => Promise<SqlJsStatic>;

/**
 * Charge sql.js à la demande : le script est copié tel quel dans `sqljs/` (voir angular.json)
 * et ajouté à la page seulement quand un outil SQL est ouvert. Il n'alourdit donc pas le bundle.
 */
export function loadSqlJs(): Promise<SqlJsStatic> {
  loader ??= new Promise<InitSqlJs>((resolve, reject) => {
    const w = window as unknown as { initSqlJs?: InitSqlJs };
    if (w.initSqlJs) return resolve(w.initSqlJs);
    const script = document.createElement('script');
    script.src = '/sqljs/sql-wasm.js';
    script.onload = () =>
      w.initSqlJs ? resolve(w.initSqlJs) : reject(new Error('sql.js introuvable'));
    script.onerror = () => reject(new Error('impossible de télécharger /sqljs/sql-wasm.js'));
    document.head.appendChild(script);
  })
    .then((init) => init({ locateFile: (file) => `/sqljs/${file}` }))
    .catch((e) => {
      loader = null; // on pourra réessayer
      throw e;
    });
  return loader;
}

/** Crée une base vide (ou à partir d'un fichier SQLite exporté) avec les clés étrangères actives. */
export async function createDatabase(data?: Uint8Array): Promise<Database> {
  const SQL = await loadSqlJs();
  const db = new SQL.Database(data);
  db.run('PRAGMA foreign_keys = ON');
  return db;
}

export type Cell = SqlValue;

export interface StatementResult {
  sql: string;
  columns: string[];
  rows: Cell[][];
  /** Nombre total de lignes renvoyées (peut dépasser `rows.length`, qui est plafonné). */
  rowCount: number;
  /** Lignes insérées / modifiées / supprimées (instructions d'écriture). */
  changes: number;
  /** true pour SELECT, PRAGMA, EXPLAIN… (l'instruction renvoie des colonnes). */
  isQuery: boolean;
}

export interface RunOutcome {
  results: StatementResult[];
  error?: { message: string; sql?: string };
}

export const MAX_DISPLAY_ROWS = 500;

/**
 * Exécute un script (une ou plusieurs instructions séparées par `;`).
 * `beforeEach` peut refuser une instruction (garde-fou du niveau 3) en renvoyant un message.
 */
export function runScript(
  db: Database,
  script: string,
  beforeEach?: (sql: string) => string | null,
  maxRows = MAX_DISPLAY_ROWS,
): RunOutcome {
  const results: StatementResult[] = [];
  let current: string | undefined;
  try {
    for (const stmt of db.iterateStatements(script)) {
      current = stripLeadingComments(stmt.getSQL());
      const refusal = beforeEach?.(current);
      if (refusal) {
        stmt.free();
        return { results, error: { message: refusal, sql: current } };
      }
      const columns = stmt.getColumnNames();
      const rows: Cell[][] = [];
      let rowCount = 0;
      while (stmt.step()) {
        if (rows.length < maxRows) rows.push(stmt.get());
        rowCount++;
      }
      stmt.free();
      const isQuery = columns.length > 0;
      results.push({
        sql: current,
        columns,
        rows,
        rowCount,
        changes: isQuery ? 0 : db.getRowsModified(),
        isQuery,
      });
    }
  } catch (e) {
    return {
      results,
      error: { message: translateError(String((e as Error).message ?? e)), sql: current },
    };
  }
  return { results };
}

/**
 * Sauvegarde la base dans un tableau d'octets (fichier SQLite).
 * sql.js ferme puis rouvre la base pendant l'export : on réactive les clés étrangères.
 */
export function exportDatabase(db: Database): Uint8Array {
  const data = db.export();
  db.run('PRAGMA foreign_keys = ON');
  return data;
}

/** Plan d'exécution d'une instruction (EXPLAIN QUERY PLAN), ou [] si SQLite ne peut pas le donner. */
export function explainPlan(db: Database, sql: string): PlanStep[] {
  try {
    return queryAll(db, `EXPLAIN QUERY PLAN ${sql}`).map((r) => ({
      id: Number(r[0]),
      parent: Number(r[1]),
      detail: String(r[3]),
    }));
  } catch {
    return [];
  }
}

/** Retire les commentaires (ligne `--` ou bloc) placés avant une instruction. */
export function stripLeadingComments(sql: string): string {
  return sql.replace(/^(?:\s+|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*/, '').trim();
}

/** Exécute une requête et renvoie toutes ses lignes (usage interne : introspection, correction). */
export function queryAll(db: Database, sql: string, params: SqlValue[] = []): Cell[][] {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: Cell[][] = [];
    while (stmt.step()) rows.push(stmt.get());
    return rows;
  } finally {
    stmt.free();
  }
}

/** Ajoute une explication en français aux messages d'erreur SQLite les plus courants. */
export function translateError(message: string): string {
  const rules: [RegExp, string][] = [
    [/no such table: (\S+)/, 'la table $1 n’existe pas'],
    [/no such column: (\S+)/, 'la colonne $1 n’existe pas'],
    [/near "(.*?)": syntax error/, 'erreur de syntaxe près de « $1 »'],
    [/incomplete input/, 'la requête est incomplète (parenthèse ou guillemet non fermé ?)'],
    [/UNIQUE constraint failed: (\S+)/, 'valeur déjà présente dans $1, qui doit être unique'],
    [/NOT NULL constraint failed: (\S+)/, '$1 ne peut pas être vide (NOT NULL)'],
    [
      /FOREIGN KEY constraint failed/,
      'clé étrangère invalide : la ligne référencée n’existe pas, ou d’autres lignes pointent encore vers celle-ci',
    ],
    [/CHECK constraint failed: (.*)/, 'la contrainte CHECK « $1 » n’est pas respectée'],
    [/table (\S+) already exists/, 'la table $1 existe déjà'],
    [
      /ambiguous column name: (\S+)/,
      'la colonne $1 existe dans plusieurs tables : préfixe-la (ex. client.$1)',
    ],
    [/misuse of aggregate/, 'fonction d’agrégat mal utilisée (dans un WHERE ? utilise HAVING)'],
  ];
  for (const [re, fr] of rules) {
    const m = re.exec(message);
    if (m) return `${message} — ${m[0].replace(re, fr)}`;
  }
  return message;
}

/** Affichage d'une valeur : NULL explicite, flottants sans bruit (59.970000001 → 59.97). */
export function formatCell(v: Cell): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number')
    return Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(12)));
  if (v instanceof Uint8Array) return `<BLOB ${v.length} octets>`;
  return String(v);
}

export function quoteIdent(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `"${name.replace(/"/g, '""')}"`;
}

export function quoteLiteral(v: string): string {
  return `'${v.replace(/'/g, "''")}'`;
}
