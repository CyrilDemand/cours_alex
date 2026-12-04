import type { Database } from 'sql.js';
import { queryAll } from './sql-engine';

export interface ColumnInfo {
  name: string;
  type: string;
  notNull: boolean;
  /** Position dans la clé primaire (1, 2…) ou 0 si la colonne n'en fait pas partie. */
  pk: number;
  unique: boolean;
  defaultValue: string | null;
}

export interface ForeignKey {
  columns: string[];
  table: string;
  refColumns: string[];
}

export interface IndexInfo {
  name: string;
  columns: string[];
  unique: boolean;
  /** pk : clé primaire, u : contrainte UNIQUE, c : CREATE INDEX. */
  origin: 'pk' | 'u' | 'c';
}

export interface TableInfo {
  name: string;
  columns: ColumnInfo[];
  foreignKeys: ForeignKey[];
  indexes: IndexInfo[];
  rowCount: number;
}

export interface DbSchema {
  tables: TableInfo[];
}

/** Lit la structure de la base : tables, colonnes, clés, index (via les PRAGMA de SQLite). */
export function readSchema(db: Database): DbSchema {
  const names = queryAll(
    db,
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
  ).map((r) => String(r[0]));

  const tables = names.map((name): TableInfo => {
    const cols = queryAll(
      db,
      'SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info(?)',
      [name],
    );
    const pkCols = cols.filter((c) => Number(c[4]) > 0).sort((a, b) => Number(a[4]) - Number(b[4]));

    const fkRows = queryAll(
      db,
      'SELECT id, seq, "table", "from", "to" FROM pragma_foreign_key_list(?)',
      [name],
    );
    const fkById = new Map<number, ForeignKey>();
    for (const [id, , table, from, to] of fkRows) {
      const fk = fkById.get(Number(id)) ?? { columns: [], table: String(table), refColumns: [] };
      fk.columns.push(String(from));
      fk.refColumns.push(to === null ? '' : String(to));
      fkById.set(Number(id), fk);
    }
    const foreignKeys = [...fkById.values()].reverse();

    const indexes: IndexInfo[] = [];
    // INTEGER PRIMARY KEY n'apparaît pas dans index_list (c'est le rowid) : on l'ajoute.
    const hasPkIndex =
      queryAll(db, "SELECT 1 FROM pragma_index_list(?) WHERE origin = 'pk'", [name]).length > 0;
    if (pkCols.length && !hasPkIndex) {
      indexes.push({
        name: 'PRIMARY KEY',
        columns: pkCols.map((c) => String(c[0])),
        unique: true,
        origin: 'pk',
      });
    }
    for (const [idxName, unique, origin] of queryAll(
      db,
      'SELECT name, "unique", origin FROM pragma_index_list(?) ORDER BY seq DESC',
      [name],
    )) {
      const columns = queryAll(db, 'SELECT name FROM pragma_index_info(?) ORDER BY seqno', [
        String(idxName),
      ]).map((r) => String(r[0]));
      const o = origin === 'pk' || origin === 'u' ? origin : 'c';
      indexes.push({
        name: o === 'pk' ? 'PRIMARY KEY' : String(idxName),
        columns,
        unique: Number(unique) === 1,
        origin: o,
      });
    }

    const uniqueSingles = new Set(
      indexes.filter((i) => i.unique && i.columns.length === 1).map((i) => i.columns[0]),
    );

    const rowCount = Number(
      queryAll(db, `SELECT count(*) FROM "${name.replace(/"/g, '""')}"`)[0][0],
    );

    return {
      name,
      columns: cols.map((c) => ({
        name: String(c[0]),
        type: String(c[1] ?? ''),
        notNull: Number(c[2]) === 1 || Number(c[4]) > 0,
        pk: Number(c[4]),
        unique: uniqueSingles.has(String(c[0])),
        defaultValue: c[3] === null ? null : String(c[3]),
      })),
      foreignKeys,
      indexes,
      rowCount,
    };
  });

  // Une clé étrangère sans colonne cible (« REFERENCES client ») pointe sur la clé primaire.
  for (const t of tables) {
    for (const fk of t.foreignKeys) {
      const target = tables.find((x) => x.name.toLowerCase() === fk.table.toLowerCase());
      if (!target) continue;
      fk.table = target.name;
      const pk = target.columns.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk);
      fk.refColumns = fk.refColumns.map((r, i) => r || pk[i]?.name || 'rowid');
    }
  }

  return { tables };
}

/** Notation textuelle du schéma relationnel : `commande (id, date, #client_id)`. */
export interface MldColumn {
  name: string;
  pk: boolean;
  fk: boolean;
}

export function mldColumns(t: TableInfo): MldColumn[] {
  const fkCols = new Set(t.foreignKeys.flatMap((f) => f.columns));
  return t.columns.map((c) => ({ name: c.name, pk: c.pk > 0, fk: fkCols.has(c.name) }));
}
