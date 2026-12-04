import { describe, expect, it } from 'vitest';
import {
  aliasMap,
  analyzePlan,
  explainStep,
  formatCount,
  indexSuggestions,
  stripLiterals,
} from './plan-guard';

const sizes = { client: 2_500_000, commande: 30_000_000, categorie: 50 };
const step = (detail: string, id = 2, parent = 0) => ({ id, parent, detail });

describe('aliasMap', () => {
  it('associe les alias aux tables', () => {
    const m = aliasMap(
      'SELECT * FROM client c JOIN commande AS co ON co.client_id = c.id',
      Object.keys(sizes),
    );
    expect(m.get('c')).toBe('client');
    expect(m.get('co')).toBe('commande');
    expect(m.get('client')).toBe('client');
  });

  it('ne prend pas un mot-clé pour un alias', () => {
    const m = aliasMap('SELECT * FROM client WHERE id = 1', Object.keys(sizes));
    expect(m.has('where')).toBe(false);
  });

  it('ignore les tables citées dans une chaîne', () => {
    const m = aliasMap("SELECT 'from commande x' FROM client", Object.keys(sizes));
    expect(m.has('x')).toBe(false);
    expect(stripLiterals("a = 'it''s' -- from x")).toBe("a = ''  ");
  });
});

describe('analyzePlan', () => {
  it('annule un SCAN complet d’une grosse table', () => {
    const v = analyzePlan(
      [step('SCAN client')],
      "SELECT * FROM client WHERE ville = 'Lyon'",
      sizes,
    );
    expect(v.ok).toBe(false);
    expect(v.rowsRead).toBe(2_500_000);
    expect(v.seconds).toBeCloseTo(6.25);
    expect(v.scans[0]).toMatchObject({ table: 'client', kind: 'table' });
  });

  it('accepte une recherche par index', () => {
    const v = analyzePlan(
      [step('SEARCH client USING INDEX idx_client_ville (ville=?)')],
      "SELECT * FROM client WHERE ville = 'Lyon'",
      sizes,
    );
    expect(v.ok).toBe(true);
    expect(v.rowsRead).toBe(0);
  });

  it('résout l’alias du plan (SCAN c)', () => {
    const v = analyzePlan(
      [step('SCAN c'), step('SEARCH co USING INDEX idx_commande_client (client_id=?)', 4)],
      'SELECT * FROM client c JOIN commande co ON co.client_id = c.id',
      sizes,
    );
    expect(v.scans).toHaveLength(1);
    expect(v.scans[0].table).toBe('client');
    expect(v.ok).toBe(false);
  });

  it('compte un index couvrant comme 10 fois moins cher', () => {
    const v = analyzePlan(
      [step('SCAN commande USING COVERING INDEX idx_commande_date')],
      'SELECT count(*) FROM commande',
      sizes,
    );
    expect(v.scans[0].kind).toBe('covering');
    expect(v.rowsRead).toBe(3_000_000);
  });

  it('laisse passer un SCAN simple arrêté par LIMIT', () => {
    const v = analyzePlan([step('SCAN client')], 'SELECT * FROM client LIMIT 10', sizes);
    expect(v.limitShortcut).toBe(true);
    expect(v.rowsRead).toBe(10);
    expect(v.ok).toBe(true);
  });

  it('refuse un LIMIT qui a besoin d’un tri complet', () => {
    const v = analyzePlan(
      [step('SCAN commande'), step('USE TEMP B-TREE FOR ORDER BY', 5)],
      'SELECT * FROM commande ORDER BY montant DESC LIMIT 5',
      sizes,
    );
    expect(v.limitShortcut).toBe(false);
    expect(v.ok).toBe(false);
  });

  it('accepte le SCAN d’une petite table', () => {
    expect(analyzePlan([step('SCAN categorie')], 'SELECT * FROM categorie', sizes).ok).toBe(true);
  });
});

describe('explainStep et indexSuggestions', () => {
  it('explique SCAN et SEARCH en français', () => {
    expect(explainStep('SCAN client', sizes)).toContain('TOUTE la table client (2,5 M lignes)');
    expect(explainStep('SEARCH c USING INTEGER PRIMARY KEY (rowid=?)')).toContain('clé primaire');
    expect(explainStep('SEARCH a USING INDEX idx_avis_produit (produit_id=?)')).toContain(
      'idx_avis_produit',
    );
    expect(explainStep('USE TEMP B-TREE FOR ORDER BY')).toContain('Trie');
  });

  it('propose un index sur la colonne filtrée non indexée', () => {
    const client = {
      name: 'client',
      columns: [{ name: 'id' }, { name: 'nom' }, { name: 'ville' }, { name: 'email' }],
      indexes: [{ columns: ['id'] }, { columns: ['email'] }],
    };
    expect(indexSuggestions("SELECT nom FROM client WHERE ville = 'Lyon'", client)).toEqual([
      'CREATE INDEX idx_client_ville ON client (ville);',
    ]);
    expect(indexSuggestions("SELECT nom FROM client WHERE email = 'a'", client)).toEqual([]);
  });

  it('formate les grands nombres', () => {
    expect(formatCount(30_000_000)).toBe('30 M');
    expect(formatCount(2_500_000)).toBe('2,5 M');
    expect(formatCount(20_000)).toBe('20 k');
  });
});
