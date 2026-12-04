/** Placement automatique des boîtes d'un diagramme en colonnes (« couches »). */
export interface LayoutNode {
  id: string;
  width: number;
  height: number;
  /** Ids des nœuds liés (pour ordonner les boîtes et limiter les croisements). */
  neighbors: string[];
  /** Ids des nœuds qui doivent être à gauche de celui-ci (ex. tables référencées). */
  after: string[];
}

export interface Point {
  x: number;
  y: number;
}

export function computeLayers(nodes: LayoutNode[]): Map<string, number> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const layer = new Map<string, number>();
  const visiting = new Set<string>();
  const visit = (id: string): number => {
    if (layer.has(id)) return layer.get(id)!;
    if (visiting.has(id)) return 0; // cycle : on coupe
    visiting.add(id);
    const n = byId.get(id);
    let l = 0;
    for (const p of n?.after ?? []) if (p !== id && byId.has(p)) l = Math.max(l, visit(p) + 1);
    visiting.delete(id);
    layer.set(id, l);
    return l;
  };
  nodes.forEach((n) => visit(n.id));
  return layer;
}

/**
 * Positionne les nœuds (coin haut-gauche) : une colonne par couche, ordonnées par barycentre.
 * `hgap` sépare les couches, `vgap` les nœuds d'une même couche.
 * `vertical` : une ligne par couche (de haut en bas), pour les zones étroites.
 */
export function layeredLayout(
  nodes: LayoutNode[],
  opts: { hgap: number; vgap: number; margin: number; vertical?: boolean },
  layers = computeLayers(nodes),
): Map<string, Point> {
  if (opts.vertical) {
    // On calcule la mise en page horizontale de la figure transposée, puis on échange x et y.
    const turned = nodes.map((n) => ({ ...n, width: n.height, height: n.width }));
    const pos = layeredLayout(turned, { ...opts, vertical: false }, layers);
    return new Map([...pos].map(([id, p]) => [id, { x: p.y, y: p.x }]));
  }
  const columns: LayoutNode[][] = [];
  for (const n of nodes) (columns[layers.get(n.id) ?? 0] ??= []).push(n);
  const filled = columns.filter(Boolean);

  // Ordre vertical : barycentre des voisins déjà placés (une passe suffit pour de petits schémas).
  const rank = new Map<string, number>();
  filled.forEach((col, ci) => {
    if (ci > 0) {
      const bary = (n: LayoutNode) => {
        const r = n.neighbors.map((x) => rank.get(x)).filter((x): x is number => x !== undefined);
        return r.length ? r.reduce((a, b) => a + b, 0) / r.length : Number.MAX_SAFE_INTEGER;
      };
      col.sort((a, b) => bary(a) - bary(b));
    }
    col.forEach((n, i) => rank.set(n.id, i));
  });

  const heights = filled.map(
    (col) => col.reduce((s, n) => s + n.height, 0) + opts.vgap * (col.length - 1),
  );
  const maxH = Math.max(0, ...heights);
  const pos = new Map<string, Point>();
  let x = opts.margin;
  filled.forEach((col, ci) => {
    let y = opts.margin + (maxH - heights[ci]) / 2;
    for (const n of col) {
      pos.set(n.id, { x, y });
      y += n.height + opts.vgap;
    }
    x += Math.max(...col.map((n) => n.width)) + opts.hgap;
  });
  return pos;
}

/** Point du bord d'un rectangle (centre c, demi-tailles hw/hh) dans la direction de `to`. */
export function rectEdgePoint(c: Point, hw: number, hh: number, to: Point): Point {
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const s = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  return { x: c.x + dx * s, y: c.y + dy * s };
}

/** Largeur approximative d'un texte en police monospace. */
export function textWidth(text: string, fontSize: number): number {
  return [...text].length * fontSize * 0.62;
}

/** Point du bord d'une ellipse (centre c, rayons rx/ry) dans la direction de `to`. */
export function ellipseEdgePoint(c: Point, rx: number, ry: number, to: Point): Point {
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const t = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
  return { x: c.x + dx * t, y: c.y + dy * t };
}
