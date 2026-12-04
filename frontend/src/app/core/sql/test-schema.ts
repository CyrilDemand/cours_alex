import { ColumnInfo, DbSchema, ForeignKey, IndexInfo, TableInfo } from './schema';

/** Petit constructeur de schémas pour les tests (sans passer par SQLite). */
export function col(name: string, opts: Partial<ColumnInfo> = {}): ColumnInfo {
  return {
    name,
    type: 'INTEGER',
    notNull: false,
    pk: 0,
    unique: false,
    defaultValue: null,
    ...opts,
  };
}

export function table(
  name: string,
  columns: ColumnInfo[],
  foreignKeys: ForeignKey[] = [],
  indexes: IndexInfo[] = [],
): TableInfo {
  return { name, columns, foreignKeys, indexes, rowCount: 0 };
}

/** La petite boutique (niveau 1) : client, categorie, produit, commande, ligne_commande. */
export function boutique(): DbSchema {
  return {
    tables: [
      table('client', [
        col('id', { pk: 1, notNull: true }),
        col('nom', { type: 'VARCHAR(50)', notNull: true }),
      ]),
      table('categorie', [col('id', { pk: 1, notNull: true }), col('nom')]),
      table(
        'produit',
        [col('id', { pk: 1, notNull: true }), col('nom'), col('categorie_id', { notNull: true })],
        [{ columns: ['categorie_id'], table: 'categorie', refColumns: ['id'] }],
      ),
      table(
        'commande',
        [
          col('id', { pk: 1, notNull: true }),
          col('date_commande'),
          col('client_id', { notNull: true }),
        ],
        [{ columns: ['client_id'], table: 'client', refColumns: ['id'] }],
      ),
      table(
        'ligne_commande',
        [
          col('commande_id', { pk: 1, notNull: true }),
          col('produit_id', { pk: 2, notNull: true }),
          col('quantite', { notNull: true }),
        ],
        [
          { columns: ['commande_id'], table: 'commande', refColumns: ['id'] },
          { columns: ['produit_id'], table: 'produit', refColumns: ['id'] },
        ],
      ),
    ],
  };
}
