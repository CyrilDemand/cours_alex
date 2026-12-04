import { DbSchema, TableInfo } from './schema';

/**
 * MCD (modèle conceptuel de données, méthode Merise) déduit des tables :
 * - une table « normale » devient une entité ;
 * - une clé étrangère devient une association binaire (1,1 ou 0,1 côté table qui la porte, 0,n en face) ;
 * - une table dont la clé primaire est composée uniquement de clés étrangères (table de liaison)
 *   redevient une association n,n, avec ses autres colonnes comme attributs.
 */
export interface McdAttribute {
  name: string;
  identifier: boolean;
}

export interface McdEntity {
  name: string;
  attributes: McdAttribute[];
}

export interface McdLink {
  entity: string;
  cardinality: string;
}

export interface McdAssociation {
  /** Identifiant unique (sert de clé pour le dessin). */
  id: string;
  name: string;
  attributes: string[];
  links: McdLink[];
  /** true si l'association vient d'une table de liaison (n,n). */
  fromTable: boolean;
}

export interface Mcd {
  entities: McdEntity[];
  associations: McdAssociation[];
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function isJoinTable(t: TableInfo): boolean {
  const pk = t.columns.filter((c) => c.pk > 0).map((c) => c.name);
  if (pk.length < 2) return false;
  const inPk = t.foreignKeys.filter((fk) => fk.columns.every((c) => pk.includes(c)));
  if (inPk.length < 2) return false;
  const covered = new Set(inPk.flatMap((fk) => fk.columns));
  return pk.every((c) => covered.has(c));
}

/** `client_id` → `client`, `id_auteur` → `auteur`. */
function stem(column: string): string {
  return column.replace(/^id_/i, '').replace(/_id$/i, '').replace(/^fk_/i, '');
}

export function deriveMcd(schema: DbSchema): Mcd {
  const joinTables = schema.tables.filter(isJoinTable);
  const entityTables = schema.tables.filter((t) => !joinTables.includes(t));
  const entities: McdEntity[] = [];
  const associations: McdAssociation[] = [];

  for (const t of entityTables) {
    const fkCols = new Set(t.foreignKeys.flatMap((f) => f.columns));
    entities.push({
      name: t.name,
      attributes: t.columns
        .filter((c) => c.pk > 0 || !fkCols.has(c.name))
        .map((c) => ({ name: c.name, identifier: c.pk > 0 })),
    });

    for (const fk of t.foreignKeys) {
      if (!schema.tables.some((x) => same(x.name, fk.table))) continue;
      const cols = fk.columns.map((n) => t.columns.find((c) => c.name === n));
      const mandatory = cols.every((c) => c?.notNull);
      const pkCols = t.columns.filter((c) => c.pk > 0).map((c) => c.name);
      const unique =
        t.indexes.some(
          (i) =>
            i.unique &&
            i.columns.length === fk.columns.length &&
            i.columns.every((c) => fk.columns.includes(c)),
        ) ||
        (pkCols.length === fk.columns.length && pkCols.every((c) => fk.columns.includes(c)));
      const s = fk.columns.length === 1 ? stem(fk.columns[0]) : '';
      const name = s && !same(s, fk.table) ? s : `${t.name}_${fk.table}`;
      associations.push({
        id: `fk:${t.name}:${fk.columns.join(',')}`,
        name,
        attributes: [],
        links: [
          { entity: t.name, cardinality: mandatory ? '1,1' : '0,1' },
          { entity: fk.table, cardinality: unique ? '0,1' : '0,n' },
        ],
        fromTable: false,
      });
    }
  }

  for (const t of joinTables) {
    const pk = t.columns.filter((c) => c.pk > 0).map((c) => c.name);
    const fkCols = new Set(t.foreignKeys.flatMap((f) => f.columns));
    const links = t.foreignKeys
      .filter((fk) => fk.columns.every((c) => pk.includes(c)))
      .map((fk) => ({ entity: fk.table, cardinality: '0,n' }));
    associations.push({
      id: `table:${t.name}`,
      name: t.name,
      attributes: t.columns.filter((c) => !fkCols.has(c.name)).map((c) => c.name),
      links,
      fromTable: true,
    });
  }

  return { entities, associations };
}
