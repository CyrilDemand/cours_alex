import { describe, expect, it } from 'vitest';
import { computeLayers, ellipseEdgePoint, layeredLayout, rectEdgePoint } from './layout';
import { buildMcd, buildMld, mldLayout } from './diagram';
import { deriveMcd } from './mcd';
import { boutique } from './test-schema';

const node = (id: string, after: string[] = [], neighbors: string[] = after) => ({
  id,
  width: 100,
  height: 50,
  after,
  neighbors,
});

describe('layeredLayout', () => {
  it('place une table à droite des tables qu’elle référence', () => {
    const nodes = [node('commande', ['client']), node('client'), node('ligne', ['commande'])];
    const layers = computeLayers(nodes);
    expect(layers.get('client')).toBe(0);
    expect(layers.get('commande')).toBe(1);
    expect(layers.get('ligne')).toBe(2);
    const pos = layeredLayout(nodes, { hgap: 40, vgap: 20, margin: 10 });
    expect(pos.get('client')).toEqual({ x: 10, y: 10 });
    expect(pos.get('commande')!.x).toBe(150);
    expect(pos.get('ligne')!.x).toBe(290);
  });

  it('ne boucle pas sur un cycle', () => {
    const nodes = [node('a', ['b']), node('b', ['a']), node('c', ['c'])];
    const pos = layeredLayout(nodes, { hgap: 40, vgap: 20, margin: 0 });
    expect(pos.size).toBe(3);
  });

  it('empile les nœuds d’une même couche sans chevauchement', () => {
    const pos = layeredLayout([node('a'), node('b'), node('c')], { hgap: 40, vgap: 20, margin: 0 });
    const ys = [...pos.values()].map((p) => p.y).sort((x, y) => x - y);
    expect(ys).toEqual([0, 70, 140]);
  });

  it('calcule les points de bord', () => {
    expect(rectEdgePoint({ x: 0, y: 0 }, 50, 20, { x: 100, y: 0 })).toEqual({ x: 50, y: 0 });
    expect(rectEdgePoint({ x: 0, y: 0 }, 50, 20, { x: 0, y: -100 })).toEqual({ x: 0, y: -20 });
    const p = ellipseEdgePoint({ x: 0, y: 0 }, 60, 30, { x: 0, y: 90 });
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(30);
  });
});

describe('diagrammes', () => {
  it('construit une boîte par table et une flèche par clé étrangère', () => {
    const { boxes, edges } = buildMld(boutique());
    expect(boxes).toHaveLength(5);
    expect(edges.map((e) => `${e.from}→${e.to}`)).toEqual([
      'produit→categorie',
      'commande→client',
      'ligne_commande→commande',
      'ligne_commande→produit',
    ]);
    const lc = boxes.find((b) => b.id === 'ligne_commande')!;
    expect(lc.rows[0]).toMatchObject({ pk: true, fk: true });
  });

  it('place les tables référencées à gauche, sans chevauchement', () => {
    const schema = boutique();
    const { boxes } = buildMld(schema);
    const pos = mldLayout(schema, boxes);
    expect(pos.get('client')!.x).toBeLessThan(pos.get('commande')!.x);
    expect(pos.get('commande')!.x).toBeLessThan(pos.get('ligne_commande')!.x);
    for (const a of boxes)
      for (const b of boxes) {
        if (a === b) continue;
        const pa = pos.get(a.id)!;
        const pb = pos.get(b.id)!;
        const overlap =
          pa.x < pb.x + b.width &&
          pb.x < pa.x + a.width &&
          pa.y < pb.y + b.height &&
          pb.y < pa.y + a.height;
        expect(overlap, `${a.id} / ${b.id}`).toBe(false);
      }
  });

  it('dessine deux liens courbés pour une association réflexive', () => {
    const mcd = deriveMcd({
      tables: [
        {
          name: 'employe',
          columns: [
            {
              name: 'id',
              type: 'INTEGER',
              notNull: true,
              pk: 1,
              unique: false,
              defaultValue: null,
            },
            {
              name: 'manager_id',
              type: 'INTEGER',
              notNull: false,
              pk: 0,
              unique: false,
              defaultValue: null,
            },
          ],
          foreignKeys: [{ columns: ['manager_id'], table: 'employe', refColumns: ['id'] }],
          indexes: [],
          rowCount: 0,
        },
      ],
    });
    const { links } = buildMcd(mcd);
    expect(links).toHaveLength(2);
    expect(links[0].bend).toBe(-links[1].bend);
    expect(links[0].bend).not.toBe(0);
  });
});

describe('layeredLayout vertical', () => {
  it('place les couches de haut en bas', () => {
    const nodes = [
      { id: 'client', width: 120, height: 60, after: [], neighbors: ['commande'] },
      { id: 'commande', width: 100, height: 40, after: ['client'], neighbors: ['client'] },
    ];
    const pos = layeredLayout(nodes, { hgap: 30, vgap: 20, margin: 10, vertical: true });
    expect(pos.get('client')).toEqual({ x: 10, y: 10 });
    // Couche suivante : sous la première (hauteur 60 + écart 30), centrée en largeur.
    expect(pos.get('commande')).toEqual({ x: 20, y: 100 });
  });
});
