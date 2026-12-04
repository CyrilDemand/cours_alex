import { describe, expect, it } from 'vitest';
import { deriveMcd, isJoinTable } from './mcd';
import { boutique, col, table } from './test-schema';

describe('deriveMcd', () => {
  const mcd = deriveMcd(boutique());

  it('fait une entité par table, sauf la table de liaison', () => {
    expect(mcd.entities.map((e) => e.name)).toEqual(['client', 'categorie', 'produit', 'commande']);
  });

  it('retire les clés étrangères des attributs et garde l’identifiant', () => {
    const commande = mcd.entities.find((e) => e.name === 'commande')!;
    expect(commande.attributes).toEqual([
      { name: 'id', identifier: true },
      { name: 'date_commande', identifier: false },
    ]);
  });

  it('transforme une clé étrangère NOT NULL en association 1,1 — 0,n', () => {
    const a = mcd.associations.find((x) => x.id === 'fk:commande:client_id')!;
    expect(a.name).toBe('commande_client');
    expect(a.links).toEqual([
      { entity: 'commande', cardinality: '1,1' },
      { entity: 'client', cardinality: '0,n' },
    ]);
    expect(a.fromTable).toBe(false);
  });

  it('transforme une table de liaison en association n,n avec ses attributs', () => {
    const a = mcd.associations.find((x) => x.fromTable)!;
    expect(a.name).toBe('ligne_commande');
    expect(a.attributes).toEqual(['quantite']);
    expect(a.links).toEqual([
      { entity: 'commande', cardinality: '0,n' },
      { entity: 'produit', cardinality: '0,n' },
    ]);
  });

  it('donne 0,1 pour une clé étrangère facultative et 0,1 en face si elle est UNIQUE', () => {
    const schema = {
      tables: [
        table('personne', [col('id', { pk: 1 })]),
        table(
          'passeport',
          [col('id', { pk: 1 }), col('titulaire_id', { unique: true })],
          [{ columns: ['titulaire_id'], table: 'personne', refColumns: ['id'] }],
          [{ name: 'u1', columns: ['titulaire_id'], unique: true, origin: 'u' }],
        ),
      ],
    };
    const a = deriveMcd(schema).associations[0];
    expect(a.name).toBe('titulaire');
    expect(a.links.map((l) => l.cardinality)).toEqual(['0,1', '0,1']);
  });

  it('reconnaît une table de liaison seulement si sa clé primaire est faite de clés étrangères', () => {
    const t = boutique().tables;
    expect(isJoinTable(t[4])).toBe(true);
    expect(isJoinTable(t[3])).toBe(false);
  });

  it('gère une association réflexive (employé → manager)', () => {
    const schema = {
      tables: [
        table(
          'employe',
          [col('id', { pk: 1 }), col('manager_id')],
          [{ columns: ['manager_id'], table: 'employe', refColumns: ['id'] }],
        ),
      ],
    };
    const a = deriveMcd(schema).associations[0];
    expect(a.name).toBe('manager');
    expect(a.links).toEqual([
      { entity: 'employe', cardinality: '0,1' },
      { entity: 'employe', cardinality: '0,n' },
    ]);
  });
});
