import { DbSchema, TableInfo } from './schema';
import { Mcd } from './mcd';
import { LayoutNode, Point, layeredLayout, textWidth } from './layout';

/**
 * Géométrie des deux diagrammes (indépendante d'Angular, donc testable) :
 * - MLD / schéma relationnel : une boîte par table, une ligne par colonne ;
 * - MCD : entités (rectangles) et associations (ellipses).
 */
export const FONT = 13;
export const MLD_HEADER = 32;
export const MLD_ROW = 22;
export const MCD_HEADER = 30;
export const MCD_ROW = 20;
const BADGES = 50;

export interface MldRow {
  name: string;
  type: string;
  pk: boolean;
  fk: boolean;
  indexed: boolean;
}

export interface MldBox {
  id: string;
  title: string;
  subtitle: string;
  rows: MldRow[];
  width: number;
  height: number;
}

export interface MldEdge {
  id: string;
  from: string;
  fromRow: number;
  to: string;
  toRow: number;
  label: string;
}

export function buildMld(
  schema: DbSchema,
  subtitle: (t: TableInfo) => string = (t) => `${t.rowCount} ligne${t.rowCount > 1 ? 's' : ''}`,
): { boxes: MldBox[]; edges: MldEdge[] } {
  const boxes = schema.tables.map((t): MldBox => {
    const fkCols = new Set(t.foreignKeys.flatMap((f) => f.columns));
    const indexed = new Set(t.indexes.filter((i) => i.origin !== 'pk').map((i) => i.columns[0]));
    const rows = t.columns.map((c) => ({
      name: c.name,
      type: c.type,
      pk: c.pk > 0,
      fk: fkCols.has(c.name),
      indexed: indexed.has(c.name),
    }));
    const sub = subtitle(t);
    const nameW = Math.max(0, ...rows.map((r) => textWidth(r.name, FONT)));
    const typeW = Math.max(0, ...rows.map((r) => textWidth(r.type, FONT - 2)));
    const headerW = textWidth(t.name, FONT + 1) + textWidth(sub, FONT - 2) + 40;
    const width = Math.ceil(Math.max(160, headerW, BADGES + nameW + 18 + typeW + 12));
    return {
      id: t.name,
      title: t.name,
      subtitle: sub,
      rows,
      width,
      height: MLD_HEADER + Math.max(1, rows.length) * MLD_ROW + 6,
    };
  });
  const edges: MldEdge[] = [];
  for (const t of schema.tables) {
    const target = (name: string) => schema.tables.find((x) => x.name === name);
    for (const fk of t.foreignKeys) {
      const ref = target(fk.table);
      if (!ref) continue;
      const fromRow = t.columns.findIndex((c) => c.name === fk.columns[0]);
      const toRow = Math.max(
        0,
        ref.columns.findIndex((c) => c.name === fk.refColumns[0]),
      );
      edges.push({
        id: `${t.name}.${fk.columns.join(',')}`,
        from: t.name,
        fromRow,
        to: ref.name,
        toRow,
        label: `${fk.columns.join(', ')} → ${ref.name}.${fk.refColumns.join(', ')}`,
      });
    }
  }
  return { boxes, edges };
}

export function mldLayout(
  schema: DbSchema,
  boxes: { id: string; width: number; height: number }[],
  vertical = false,
): Map<string, Point> {
  const nodes: LayoutNode[] = boxes.map((b) => {
    const t = schema.tables.find((x) => x.name === b.id)!;
    const refs = t.foreignKeys.map((f) => f.table).filter((n) => n !== t.name);
    const referencedBy = schema.tables
      .filter((x) => x.name !== t.name && x.foreignKeys.some((f) => f.table === t.name))
      .map((x) => x.name);
    return { ...b, neighbors: [...refs, ...referencedBy], after: refs };
  });
  return layeredLayout(
    nodes,
    vertical ? { hgap: 50, vgap: 24, margin: 16, vertical } : { hgap: 60, vgap: 24, margin: 16 },
  );
}

export interface McdEntityBox {
  id: string;
  kind: 'entity';
  name: string;
  attributes: { name: string; identifier: boolean }[];
  width: number;
  height: number;
}

export interface McdAssocBox {
  id: string;
  kind: 'association';
  name: string;
  attributes: string[];
  width: number;
  height: number;
}

export interface McdLinkLine {
  id: string;
  entity: string;
  association: string;
  cardinality: string;
  /** Décalage de courbure (deux liens entre les mêmes boîtes : association réflexive). */
  bend: number;
}

export function buildMcd(mcd: Mcd): {
  entities: McdEntityBox[];
  associations: McdAssocBox[];
  links: McdLinkLine[];
} {
  const entities = mcd.entities.map((e): McdEntityBox => {
    const w = Math.max(
      textWidth(e.name, FONT + 1),
      ...e.attributes.map((a) => textWidth(a.name, FONT)),
    );
    return {
      id: `e:${e.name}`,
      kind: 'entity',
      name: e.name,
      attributes: e.attributes,
      width: Math.ceil(Math.max(120, w + 28)),
      height: MCD_HEADER + Math.max(1, e.attributes.length) * MCD_ROW + 8,
    };
  });
  const associations = mcd.associations.map((a): McdAssocBox => {
    const w = Math.max(textWidth(a.name, FONT), ...a.attributes.map((x) => textWidth(x, FONT - 1)));
    return {
      id: `a:${a.id}`,
      kind: 'association',
      name: a.name,
      attributes: a.attributes,
      width: Math.ceil(Math.max(100, w + 40)),
      height: 46 + a.attributes.length * 18,
    };
  });
  const links: McdLinkLine[] = [];
  for (const a of mcd.associations) {
    const seen = new Map<string, number>();
    for (const l of a.links) seen.set(l.entity, (seen.get(l.entity) ?? 0) + 1);
    const used = new Map<string, number>();
    a.links.forEach((l, i) => {
      const total = seen.get(l.entity)!;
      const k = used.get(l.entity) ?? 0;
      used.set(l.entity, k + 1);
      links.push({
        id: `${a.id}#${i}`,
        entity: `e:${l.entity}`,
        association: `a:${a.id}`,
        cardinality: l.cardinality,
        bend: total > 1 ? (k - (total - 1) / 2) * 70 : 0,
      });
    });
  }
  return { entities, associations, links };
}

export function mcdLayout(
  mcd: Mcd,
  boxes: { id: string; width: number; height: number }[],
  vertical = false,
): Map<string, Point> {
  const neighbors = new Map<string, string[]>();
  const after = new Map<string, string[]>();
  const add = (m: Map<string, string[]>, k: string, v: string) =>
    m.set(k, [...(m.get(k) ?? []), v]);
  for (const a of mcd.associations) {
    const id = `a:${a.id}`;
    for (const l of a.links) {
      add(neighbors, id, `e:${l.entity}`);
      add(neighbors, `e:${l.entity}`, id);
    }
    if (a.fromTable) {
      // Association n,n : à droite de toutes ses entités.
      for (const l of a.links) add(after, id, `e:${l.entity}`);
    } else {
      // Clé étrangère : entité référencée → association → entité qui porte la clé.
      const [carrier, referenced] = a.links;
      add(after, id, `e:${referenced.entity}`);
      if (carrier.entity !== referenced.entity) add(after, `e:${carrier.entity}`, id);
    }
  }
  const nodes: LayoutNode[] = boxes.map((b) => ({
    ...b,
    neighbors: neighbors.get(b.id) ?? [],
    after: after.get(b.id) ?? [],
  }));
  return layeredLayout(nodes, { hgap: vertical ? 44 : 48, vgap: 28, margin: 16, vertical });
}

/** Chemin SVG d'une flèche de clé étrangère : du bord de la colonne FK au bord de la colonne PK. */
export function fkPath(
  from: { x: number; y: number; width: number },
  fromY: number,
  to: { x: number; y: number; width: number },
  toY: number,
): string {
  const self = from === to;
  const fromRight = from.x + from.width;
  const toRight = to.x + to.width;
  let sx: number, tx: number, sd: number, td: number;
  if (self) {
    [sx, tx, sd, td] = [fromRight, toRight, 1, 1];
  } else if (toRight + 20 < from.x) {
    [sx, tx, sd, td] = [from.x, toRight, -1, 1];
  } else if (fromRight + 20 < to.x) {
    [sx, tx, sd, td] = [fromRight, to.x, 1, -1];
  } else {
    // Boîtes l'une au-dessus de l'autre : on sort et on rentre par la droite.
    [sx, tx, sd, td] = [fromRight, toRight, 1, 1];
  }
  const bend = self ? 36 : Math.max(36, Math.abs(tx - sx) / 2.5);
  const end = tx + td * 8; // laisse la place à la pointe de flèche
  return `M ${sx} ${fromY} C ${sx + sd * bend} ${fromY} ${end + td * bend} ${toY} ${end} ${toY}`;
}
