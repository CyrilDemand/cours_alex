import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { DbSchema, TableInfo } from '../../core/sql/schema';
import { deriveMcd } from '../../core/sql/mcd';
import {
  FONT,
  MCD_HEADER,
  MCD_ROW,
  MLD_HEADER,
  MLD_ROW,
  buildMcd,
  buildMld,
  fkPath,
  mcdLayout,
  mldLayout,
} from '../../core/sql/diagram';
import { Point, ellipseEdgePoint, rectEdgePoint } from '../../core/sql/layout';

interface Drag {
  id: string;
  pointer: number;
  start: Point;
  origin: Point;
  scale: number;
}

const MARGIN = 16;

/**
 * Diagramme d'une base, dessiné en SVG : MCD (Merise) ou schéma relationnel (MLD).
 * Les boîtes se déplacent à la souris (ou au doigt) ; les positions sont mémorisées si
 * `storageKey` est fourni.
 */
@Component({
  selector: 'app-db-diagram',
  templateUrl: './db-diagram.html',
})
export class DbDiagram {
  readonly schema = input.required<DbSchema>();
  readonly mode = input<'mcd' | 'mld'>('mld');
  /** Texte affiché sous le nom de chaque table (MLD) : nombre de lignes par défaut. */
  readonly subtitle = input<((t: TableInfo) => string) | undefined>(undefined);
  readonly storageKey = input<string | undefined>(undefined);

  protected readonly FONT = FONT;
  protected readonly MLD_HEADER = MLD_HEADER;
  protected readonly MLD_ROW = MLD_ROW;
  protected readonly MCD_HEADER = MCD_HEADER;
  protected readonly MCD_ROW = MCD_ROW;

  /** Positions choisies à la main (prioritaires sur le placement automatique). */
  protected readonly moved = signal<Record<string, Point>>({});
  /** null : ajusté à la largeur disponible ; sinon facteur de zoom. */
  protected readonly zoom = signal<number | null>(null);
  protected readonly dragging = signal<string | null>(null);
  private drag: Drag | null = null;

  protected readonly mld = computed(() => buildMld(this.schema(), this.subtitle()));
  protected readonly mcdModel = computed(() => {
    const mcd = deriveMcd(this.schema());
    return { mcd, ...buildMcd(mcd) };
  });

  /** Largeur disponible (px), suivie avec un ResizeObserver. */
  private readonly available = signal(0);

  /**
   * Placement automatique : en colonnes (gauche → droite) ou en lignes (haut → bas).
   * On garde celui qui s'affiche le plus grand dans la largeur disponible.
   */
  private readonly auto = computed(() => {
    const layout = (vertical: boolean) =>
      this.mode() === 'mld'
        ? mldLayout(this.schema(), this.mld().boxes, vertical)
        : mcdLayout(
            this.mcdModel().mcd,
            [...this.mcdModel().entities, ...this.mcdModel().associations],
            vertical,
          );
    const horizontal = layout(false);
    const W = this.available();
    if (!W) return horizontal;
    const vertical = layout(true);
    const scale = (pos: Map<string, Point>) => Math.min(1, W / this.extent(pos).w);
    return scale(vertical) > scale(horizontal) * 1.1 ? vertical : horizontal;
  });

  private readonly sizes = computed(() => {
    const m = new Map<string, { width: number; height: number }>();
    if (this.mode() === 'mld') for (const b of this.mld().boxes) m.set(b.id, b);
    else
      for (const b of [...this.mcdModel().entities, ...this.mcdModel().associations])
        m.set(b.id, b);
    return m;
  });

  protected readonly pos = computed(() => {
    const moved = this.moved();
    const result = new Map<string, Point>();
    for (const [id, p] of this.auto()) result.set(id, moved[id] ?? p);
    return result;
  });

  protected readonly bounds = computed(() => {
    const b = this.extent(this.pos());
    if (this.mode() !== 'mld') return b;
    // Les flèches de clés étrangères sortent des boîtes (courbes de Bézier) : la courbe reste
    // dans l'enveloppe de ses points de contrôle, on élargit donc jusqu'au plus à droite.
    let w = b.w;
    for (const e of this.mldEdges()) {
      const n = e.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      for (let i = 0; i < n.length; i += 2) w = Math.max(w, Math.ceil(n[i] + MARGIN));
    }
    return { w, h: b.h };
  });

  private extent(pos: Map<string, Point>): { w: number; h: number } {
    let w = 200;
    let h = 80;
    const sizes = this.sizes();
    for (const [id, p] of pos) {
      const s = sizes.get(id);
      if (!s) continue;
      w = Math.max(w, p.x + s.width + MARGIN);
      h = Math.max(h, p.y + s.height + MARGIN);
    }
    return { w: Math.ceil(w), h: Math.ceil(h) };
  }

  protected readonly mldEdges = computed(() => {
    const pos = this.pos();
    const boxes = new Map(this.mld().boxes.map((b) => [b.id, b]));
    return this.mld().edges.flatMap((e) => {
      const a = boxes.get(e.from);
      const b = boxes.get(e.to);
      const pa = pos.get(e.from);
      const pb = pos.get(e.to);
      if (!a || !b || !pa || !pb) return [];
      const from = { ...pa, width: a.width };
      const to = e.from === e.to ? from : { ...pb, width: b.width };
      const rowY = (p: Point, i: number) => p.y + MLD_HEADER + i * MLD_ROW + MLD_ROW / 2;
      return [{ ...e, d: fkPath(from, rowY(pa, e.fromRow), to, rowY(pb, e.toRow)) }];
    });
  });

  protected readonly mcdLines = computed(() => {
    const pos = this.pos();
    const sizes = this.sizes();
    return this.mcdModel().links.flatMap((l) => {
      const pe = pos.get(l.entity);
      const pa = pos.get(l.association);
      const se = sizes.get(l.entity);
      const sa = sizes.get(l.association);
      if (!pe || !pa || !se || !sa) return [];
      const ce = { x: pe.x + se.width / 2, y: pe.y + se.height / 2 };
      const ca = { x: pa.x + sa.width / 2, y: pa.y + sa.height / 2 };
      // Point de contrôle décalé perpendiculairement (liens multiples entre les mêmes boîtes).
      const dx = ca.x - ce.x;
      const dy = ca.y - ce.y;
      const len = Math.hypot(dx, dy) || 1;
      const ctrl = {
        x: (ce.x + ca.x) / 2 - (dy / len) * l.bend,
        y: (ce.y + ca.y) / 2 + (dx / len) * l.bend,
      };
      // Sans courbure, on vise le centre de l'autre boîte (le milieu peut tomber dans une boîte).
      const aim = l.bend ? ctrl : ca;
      const e = rectEdgePoint(ce, se.width / 2, se.height / 2, aim);
      const a = ellipseEdgePoint(ca, sa.width / 2, sa.height / 2, l.bend ? ctrl : ce);
      // Cardinalité : près de l'entité, un peu à côté du trait.
      const ux = (l.bend ? ctrl.x : a.x) - e.x;
      const uy = (l.bend ? ctrl.y : a.y) - e.y;
      const ul = Math.hypot(ux, uy) || 1;
      const side = l.bend < 0 ? -1 : 1;
      const label = {
        x: e.x + (ux / ul) * 22 - (uy / ul) * 11 * side,
        y: e.y + (uy / ul) * 22 + (ux / ul) * 11 * side + 4,
      };
      const d = l.bend
        ? `M ${e.x} ${e.y} Q ${2 * ctrl.x - (e.x + a.x) / 2} ${2 * ctrl.y - (e.y + a.y) / 2} ${a.x} ${a.y}`
        : `M ${e.x} ${e.y} L ${a.x} ${a.y}`;
      return [{ ...l, d, label }];
    });
  });

  protected readonly description = computed(() => {
    const s = this.schema();
    if (this.mode() === 'mld')
      return `Schéma relationnel : ${s.tables.map((t) => t.name).join(', ') || 'aucune table'}.`;
    const m = this.mcdModel();
    return `MCD : entités ${m.entities.map((e) => e.name).join(', ') || 'aucune'} ; associations ${
      m.associations.map((a) => a.name).join(', ') || 'aucune'
    }.`;
  });

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const target = host.querySelector('.dg-scroll') ?? host;
      const observer = new ResizeObserver(([entry]) =>
        // Arrondi à 40 px près : inutile de recalculer pour chaque pixel.
        this.available.set(Math.round(entry.contentRect.width / 40) * 40),
      );
      observer.observe(target);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    // Positions mémorisées : relues quand la clé ou le mode change.
    effect(() => {
      const key = this.fullKey();
      untracked(() => {
        let saved: Record<string, Point> = {};
        if (key) {
          try {
            saved = JSON.parse(localStorage.getItem(key) ?? '{}');
          } catch {
            saved = {};
          }
        }
        this.moved.set(saved);
      });
    });
  }

  private fullKey(): string | undefined {
    const k = this.storageKey();
    return k ? `${k}:${this.mode()}` : undefined;
  }

  protected at(id: string): Point {
    return this.pos().get(id) ?? { x: 0, y: 0 };
  }

  protected setZoom(delta: number): void {
    const z = this.zoom() ?? 1;
    this.zoom.set(Math.min(2, Math.max(0.4, Math.round((z + delta) * 10) / 10)));
  }

  resetLayout(): void {
    this.moved.set({});
    const key = this.fullKey();
    if (key) localStorage.removeItem(key);
  }

  protected onPointerDown(event: PointerEvent, id: string): void {
    if (event.button !== 0) return;
    const svg = (event.currentTarget as SVGElement).ownerSVGElement;
    const scale = svg?.getScreenCTM()?.a || 1;
    this.drag = {
      id,
      pointer: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origin: this.at(id),
      scale,
    };
    this.dragging.set(id);
    svg?.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  protected onPointerMove(event: PointerEvent): void {
    const d = this.drag;
    if (!d || event.pointerId !== d.pointer) return;
    const x = Math.max(4, d.origin.x + (event.clientX - d.start.x) / d.scale);
    const y = Math.max(4, d.origin.y + (event.clientY - d.start.y) / d.scale);
    this.moved.update((m) => ({ ...m, [d.id]: { x: Math.round(x), y: Math.round(y) } }));
  }

  protected onPointerUp(): void {
    if (!this.drag) return;
    this.drag = null;
    this.dragging.set(null);
    const key = this.fullKey();
    if (key) localStorage.setItem(key, JSON.stringify(this.moved()));
  }
}
