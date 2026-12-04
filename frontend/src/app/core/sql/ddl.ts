import { quoteIdent, quoteLiteral } from './sql-engine';
import type { ColumnInfo } from './schema';

/**
 * Génération du SQL à partir des formulaires de l'atelier : l'élève voit toujours la commande
 * produite avant de l'exécuter.
 */
export interface ColumnDraft {
  name: string;
  type: string;
  pk: boolean;
  notNull: boolean;
  unique: boolean;
  /** Clé étrangère « table.colonne », ou chaîne vide. */
  references: string;
}

export const COLUMN_TYPES = [
  'INTEGER',
  'VARCHAR(50)',
  'VARCHAR(100)',
  'TEXT',
  'DECIMAL(8,2)',
  'DATE',
  'BOOLEAN',
];

export function emptyColumn(): ColumnDraft {
  return {
    name: '',
    type: 'VARCHAR(50)',
    pk: false,
    notNull: false,
    unique: false,
    references: '',
  };
}

/** `CREATE TABLE` lisible : une colonne par ligne, clé primaire composée en fin de liste. */
export function createTableSql(table: string, columns: ColumnDraft[]): string {
  const cols = columns.filter((c) => c.name.trim());
  const pk = cols.filter((c) => c.pk);
  const width = Math.max(0, ...cols.map((c) => quoteIdent(c.name.trim()).length));
  const lines = cols.map((c) => {
    const parts = [quoteIdent(c.name.trim()).padEnd(width), c.type];
    if (c.pk && pk.length === 1) parts.push('PRIMARY KEY');
    // SQLite accepte NULL dans une clé primaire composée : on l'interdit explicitement.
    else if (c.notNull || c.pk) parts.push('NOT NULL');
    if (c.unique && !(c.pk && pk.length === 1)) parts.push('UNIQUE');
    const ref = parseReference(c.references);
    if (ref) parts.push(`REFERENCES ${quoteIdent(ref.table)}(${quoteIdent(ref.column)})`);
    return '  ' + parts.join(' ');
  });
  if (pk.length > 1) {
    lines.push(`  PRIMARY KEY (${pk.map((c) => quoteIdent(c.name.trim())).join(', ')})`);
  }
  return `CREATE TABLE ${quoteIdent(table.trim() || 'nouvelle_table')} (\n${lines.join(',\n')}\n);`;
}

export function parseReference(ref: string): { table: string; column: string } | null {
  const m = /^([^.]+)\.(.+)$/.exec(ref);
  return m ? { table: m[1], column: m[2] } : null;
}

/** Valeur saisie → littéral SQL : vide = NULL, nombre tel quel pour une colonne numérique. */
export function sqlValue(raw: string, type: string): string {
  const v = raw.trim();
  if (v === '' || v.toUpperCase() === 'NULL') return 'NULL';
  if (/INT|DEC|NUM|REAL|FLOA|DOUB|BOOL/i.test(type) && /^-?\d+(\.\d+)?$/.test(v)) return v;
  return quoteLiteral(raw);
}

/**
 * `INSERT INTO` avec seulement les colonnes remplies : une clé primaire INTEGER laissée vide est
 * numérotée automatiquement par SQLite.
 */
export function insertSql(
  table: string,
  columns: ColumnInfo[],
  values: Record<string, string>,
): string {
  const filled = columns.filter((c) => (values[c.name] ?? '').trim() !== '');
  if (!filled.length) return `INSERT INTO ${quoteIdent(table)} DEFAULT VALUES;`;
  return (
    `INSERT INTO ${quoteIdent(table)} (${filled.map((c) => quoteIdent(c.name)).join(', ')})\n` +
    `VALUES (${filled.map((c) => sqlValue(values[c.name], c.type)).join(', ')});`
  );
}
