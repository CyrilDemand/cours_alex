import { describe, expect, it } from 'vitest';
import { compareResults, idempotentSolution } from './compare';
import { createTableSql, emptyColumn, insertSql, sqlValue } from './ddl';
import { col } from './test-schema';

const res = (columns: string[], rows: (string | number | null)[][]) => ({ columns, rows });

describe('compareResults', () => {
  const expected = res(
    ['nom', 'total'],
    [
      ['Martin', 10],
      ['Durand', 0.3],
    ],
  );

  it('accepte les mêmes valeurs, même avec d’autres noms de colonnes', () => {
    expect(
      compareResults(
        res(
          ['a', 'b'],
          [
            ['Martin', 10],
            ['Durand', 0.1 + 0.2],
          ],
        ),
        expected,
        true,
      ).ok,
    ).toBe(true);
  });

  it('ignore l’ordre sauf si l’énoncé l’impose', () => {
    const swapped = res(
      ['nom', 'total'],
      [
        ['Durand', 0.3],
        ['Martin', 10],
      ],
    );
    expect(compareResults(swapped, expected, false).ok).toBe(true);
    const r = compareResults(swapped, expected, true);
    expect(r.ok).toBe(false);
    expect(r.message).toContain('ordre');
  });

  it('signale un mauvais nombre de colonnes ou de lignes', () => {
    expect(
      compareResults(res(['nom'], [['Martin'], ['Durand']]), expected, false).message,
    ).toContain('1 colonne,');
    expect(compareResults(res(['n', 't'], [['Martin', 10]]), expected, false).message).toContain(
      '1 ligne,',
    );
  });

  it('montre une ligne en trop', () => {
    const r = compareResults(
      res(
        ['n', 't'],
        [
          ['Martin', 10],
          ['Petit', 2],
        ],
      ),
      expected,
      false,
    );
    expect(r.ok).toBe(false);
    expect(r.message).toContain('Petit | 2');
  });

  it('compte les doublons', () => {
    const exp = res(['v'], [[1], [1], [2]]);
    expect(compareResults(res(['v'], [[1], [2], [2]]), exp, false).ok).toBe(false);
  });

  it('rend les CREATE INDEX de la solution rejouables', () => {
    expect(idempotentSolution('CREATE INDEX i ON t (a); SELECT 1;')).toBe(
      'CREATE INDEX IF NOT EXISTS i ON t (a); SELECT 1;',
    );
    expect(idempotentSolution('create unique index if not exists i on t(a)')).toBe(
      'create unique index if not exists i on t(a)',
    );
  });
});

describe('génération SQL des formulaires', () => {
  it('écrit un CREATE TABLE avec contraintes et clé étrangère', () => {
    const sql = createTableSql('commande', [
      { ...emptyColumn(), name: 'id', type: 'INTEGER', pk: true },
      { ...emptyColumn(), name: 'date_commande', type: 'DATE', notNull: true },
      {
        ...emptyColumn(),
        name: 'client_id',
        type: 'INTEGER',
        notNull: true,
        references: 'client.id',
      },
      { ...emptyColumn(), name: '' },
    ]);
    expect(sql).toBe(
      'CREATE TABLE commande (\n' +
        '  id            INTEGER PRIMARY KEY,\n' +
        '  date_commande DATE NOT NULL,\n' +
        '  client_id     INTEGER NOT NULL REFERENCES client(id)\n' +
        ');',
    );
  });

  it('écrit une clé primaire composée en fin de table', () => {
    const sql = createTableSql('ligne', [
      { ...emptyColumn(), name: 'a', type: 'INTEGER', pk: true },
      { ...emptyColumn(), name: 'b', type: 'INTEGER', pk: true, unique: true },
    ]);
    expect(sql).toContain('a INTEGER NOT NULL');
    expect(sql).toContain('b INTEGER NOT NULL UNIQUE');
    expect(sql).toContain('PRIMARY KEY (a, b)');
  });

  it('écrit un INSERT avec les seules colonnes remplies et échappe les apostrophes', () => {
    const cols = [col('id', { pk: 1 }), col('nom', { type: 'VARCHAR(50)' }), col('age')];
    expect(insertSql('client', cols, { nom: "D'Artagnan", age: '20' })).toBe(
      "INSERT INTO client (nom, age)\nVALUES ('D''Artagnan', 20);",
    );
    expect(insertSql('client', cols, {})).toBe('INSERT INTO client DEFAULT VALUES;');
    expect(sqlValue('NULL', 'TEXT')).toBe('NULL');
    expect(sqlValue('007', 'VARCHAR(10)')).toBe("'007'");
  });
});

describe('stripLeadingComments', () => {
  it('retire les commentaires avant l’instruction', async () => {
    const { stripLeadingComments } = await import('./sql-engine');
    expect(stripLeadingComments('-- a\n/* b */\n  CREATE TABLE t (x)')).toBe('CREATE TABLE t (x)');
    expect(stripLeadingComments("SELECT '--' -- fin")).toBe("SELECT '--' -- fin");
  });
});
