import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import type { Database } from 'sql.js';
import { MarkdownService } from '../../core/markdown.service';
import {
  RunOutcome,
  StatementResult,
  MAX_DISPLAY_ROWS,
  createDatabase,
  explainPlan,
  runScript,
} from '../../core/sql/sql-engine';
import { DbSchema, TableInfo, readSchema } from '../../core/sql/schema';
import {
  GuardVerdict,
  PlanStep,
  ROWS_PER_SECOND,
  TIMEOUT_SECONDS,
  aliasMap,
  analyzePlan,
  explainStep,
  formatCount,
  indexSuggestions,
} from '../../core/sql/plan-guard';
import { Comparison, compareResults, idempotentSolution } from '../../core/sql/compare';
import { DbDiagram } from '../../shared/db-diagram/db-diagram';
import { SqlResult } from '../../shared/sql-result/sql-result';
import { TrainingData, TrainingExercise, TrainingLevel } from './training.models';

const SOLVED_KEY = 'entrainement-sql:reussis';
const DRAFTS_KEY = 'entrainement-sql:brouillons';
const LEVEL_KEY = 'entrainement-sql:niveau';
const FREE_SQL = '-- Mode libre : écris la requête de ton choix.\nSELECT * FROM client LIMIT 10;\n';

/** Requête refusée par le garde-fou du niveau 3. */
interface Blocked {
  sql: string;
  verdict: GuardVerdict;
  table: string;
  rows: number;
  indexes: string[];
  suggestions: string[];
}

interface PlanView {
  sql: string;
  steps: { depth: number; detail: string; explanation: string; slow: boolean }[];
  verdict: GuardVerdict | null;
}

/**
 * Entraînement SQL : 3 niveaux de bases (petite boutique, PME, marketplace), des exercices
 * corrigés automatiquement en comparant le résultat de l'élève à celui de la solution.
 * Au niveau 3, un garde-fou annule les requêtes qui liraient des millions de lignes.
 */
@Component({
  selector: 'app-entrainement-sql-page',
  imports: [DbDiagram, SqlResult],
  templateUrl: './entrainement-sql.html',
})
export class EntrainementSqlPage {
  private readonly markdown = inject(MarkdownService);
  private readonly sanitizer = inject(DomSanitizer);
  private db: Database | null = null;
  private loadToken = 0;

  protected readonly data = httpResource<TrainingData>(() => '/sql/entrainement.json');
  protected readonly levels = computed(() =>
    this.data.hasValue() ? this.data.value().levels : [],
  );
  protected readonly levelId = signal(Number(localStorage.getItem(LEVEL_KEY)) || 1);
  protected readonly level = computed(
    () => this.levels().find((l) => l.id === this.levelId()) ?? this.levels()[0] ?? null,
  );

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly schema = signal<DbSchema>({ tables: [] });

  protected readonly selectedId = signal<string | null>(null);
  protected readonly exercise = computed(
    () => this.level()?.exercises.find((e) => e.id === this.selectedId()) ?? null,
  );
  protected readonly solved = signal<Set<string>>(readSet(SOLVED_KEY));
  private readonly drafts = signal<Record<string, string>>(readJson(DRAFTS_KEY, {}));

  protected readonly sql = signal(FREE_SQL);
  protected readonly outcome = signal<RunOutcome | null>(null);
  protected readonly displayResults = signal<StatementResult[]>([]);
  protected readonly blocked = signal<Blocked | null>(null);
  protected readonly infos = signal<string[]>([]);
  protected readonly plan = signal<PlanView | null>(null);
  protected readonly check = signal<Comparison | null>(null);
  protected readonly resultTab = signal<'result' | 'plan'>('result');
  protected readonly showHint = signal(false);
  /** Incrémenté à chaque refus pour rejouer l'animation. */
  protected readonly blockedRun = signal(0);

  protected readonly TIMEOUT_SECONDS = TIMEOUT_SECONDS;
  protected readonly formatCount = formatCount;

  protected readonly simulated = computed(() => this.level()?.simulatedRows ?? null);

  protected readonly subtitle = computed(() => {
    const sim = this.simulated();
    return (t: TableInfo) => {
      const n = sim?.[t.name];
      if (n !== undefined) return `≈ ${formatCount(n)} lignes`;
      return `${t.rowCount.toLocaleString('fr-FR')} ligne${t.rowCount > 1 ? 's' : ''}`;
    };
  });

  protected readonly levelHtml = computed(() => this.md(this.level()?.description ?? ''));
  protected readonly statementHtml = computed(() => this.md(this.exercise()?.statement ?? ''));
  protected readonly hintHtml = computed(() => this.md(this.exercise()?.hint ?? ''));
  protected readonly solutionHtml = computed(() => {
    const s = this.exercise()?.solution;
    return s ? this.md('```sql\n' + s.trim() + '\n```') : '';
  });

  protected readonly progress = computed(() => {
    const ex = this.level()?.exercises ?? [];
    return { done: ex.filter((e) => this.solved().has(e.id)).length, total: ex.length };
  });

  constructor() {
    effect(() => {
      const level = this.level();
      if (level) untracked(() => this.loadLevel(level));
    });
  }

  // --- Chargement ---------------------------------------------------------------
  protected selectLevel(id: number): void {
    if (id === this.levelId()) return;
    localStorage.setItem(LEVEL_KEY, String(id));
    this.levelId.set(id);
  }

  private async loadLevel(level: TrainingLevel): Promise<void> {
    const token = ++this.loadToken;
    this.loading.set(true);
    this.loadError.set(null);
    this.clearOutput();
    this.selectExercise(level.exercises[0]?.id ?? null);
    try {
      const res = await fetch(level.script);
      if (!res.ok) throw new Error(`${level.script} : erreur ${res.status}`);
      const script = await res.text();
      const db = await createDatabase();
      db.run(script);
      // Niveau 3 : pas d'index automatique, sinon SQLite contournerait le problème à notre place.
      if (level.simulatedRows) db.run('PRAGMA automatic_index = OFF');
      if (token !== this.loadToken) {
        db.close();
        return;
      }
      this.db?.close();
      this.db = db;
      this.schema.set(readSchema(db));
    } catch (e) {
      if (token === this.loadToken) this.loadError.set(`Impossible de charger la base : ${e}`);
    } finally {
      if (token === this.loadToken) this.loading.set(false);
    }
  }

  protected resetDatabase(): void {
    const level = this.level();
    if (!level) return;
    if (
      !confirm('Recharger la base d’origine ? Tes modifications (index, lignes…) seront perdues.')
    )
      return;
    const keep = this.selectedId();
    this.loadLevel(level).then(() => this.selectExercise(keep));
  }

  // --- Exercices ------------------------------------------------------------------
  protected selectExercise(id: string | null): void {
    this.selectedId.set(id);
    this.showHint.set(false);
    this.clearOutput();
    const key = this.draftKey(id);
    this.sql.set(this.drafts()[key] ?? (id ? '' : FREE_SQL));
  }

  private draftKey(id: string | null): string {
    return id ?? `libre-${this.levelId()}`;
  }

  protected onInput(value: string): void {
    this.sql.set(value);
    const key = this.draftKey(this.selectedId());
    this.drafts.update((d) => ({ ...d, [key]: value }));
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(this.drafts()));
  }

  protected onEditorKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.onInput((event.target as HTMLTextAreaElement).value);
      this.run(false);
    } else if (event.key === 'Tab' && !event.shiftKey) {
      const ta = event.target as HTMLTextAreaElement;
      event.preventDefault();
      ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end');
      this.onInput(ta.value);
    }
  }

  private clearOutput(): void {
    this.outcome.set(null);
    this.displayResults.set([]);
    this.blocked.set(null);
    this.infos.set([]);
    this.plan.set(null);
    this.check.set(null);
  }

  // --- Exécution ------------------------------------------------------------------
  /** Taille de chaque table : volume simulé au niveau 3, sinon nombre réel de lignes. */
  private sizes(): Record<string, number> {
    const sizes: Record<string, number> = {};
    for (const t of this.schema().tables) sizes[t.name] = t.rowCount;
    return { ...sizes, ...(this.simulated() ?? {}) };
  }

  protected run(verify: boolean): void {
    const db = this.db;
    if (!db || this.loading()) return;
    this.clearOutput();
    const sql = this.sql();
    if (!sql.trim()) return;

    const sizes = this.sizes();
    const state: { verdict: GuardVerdict | null; blocked: Blocked | null } = {
      verdict: null,
      blocked: null,
    };
    const guard = this.simulated()
      ? (stmt: string) => {
          if (/^\s*create\s+(unique\s+)?index/i.test(stmt)) return null;
          const steps = explainPlan(db, stmt);
          if (!steps.length) return null;
          const verdict = analyzePlan(steps, stmt, sizes);
          state.verdict = verdict;
          if (verdict.ok) return null;
          state.blocked = this.describeBlock(stmt, verdict);
          return `Requête annulée : délai dépassé (plus de ${TIMEOUT_SECONDS} s).`;
        }
      : undefined;

    const outcome = runScript(db, sql, guard, Infinity);
    this.outcome.set(outcome);
    this.displayResults.set(
      outcome.results.map((r) => ({ ...r, rows: r.rows.slice(0, MAX_DISPLAY_ROWS) })),
    );
    this.schema.set(readSchema(db));

    // Messages pédagogiques sur les index créés.
    const infos: string[] = [];
    for (const r of outcome.results) {
      const m =
        /^\s*create\s+(?:unique\s+)?index\s+(?:if\s+not\s+exists\s+)?\S+\s+on\s+"?(\w+)/i.exec(
          r.sql,
        );
      if (!m) continue;
      const n = sizes[m[1]] ?? 0;
      infos.push(
        this.simulated()
          ? `Index créé sur ${m[1]}. En vrai, sur ${formatCount(n)} lignes, sa construction prendrait plusieurs minutes (et ralentirait les écritures pendant ce temps). Ici, la base d’entraînement est petite : c’est immédiat.`
          : `Index créé sur ${m[1]}.`,
      );
    }
    this.infos.set(infos);

    const blocked = state.blocked;
    if (blocked) {
      this.blocked.set(blocked);
      this.blockedRun.update((n) => n + 1);
    }

    // Plan d'exécution : la requête refusée, sinon la dernière requête qui renvoie des lignes.
    const target =
      blocked?.sql ??
      [...outcome.results].reverse().find((r) => r.isQuery && !/^\s*(pragma|explain)/i.test(r.sql))
        ?.sql;
    if (target) this.plan.set(this.buildPlan(db, target, state.verdict, sizes));

    if (verify) this.verify(db, outcome, !!blocked);
  }

  private describeBlock(sql: string, verdict: GuardVerdict): Blocked {
    const worst = [...verdict.scans].sort((a, b) => b.rows - a.rows)[0];
    const info = this.schema().tables.find((t) => t.name === worst?.table);
    const indexes =
      info?.indexes.map(
        (i) =>
          `${i.origin === 'pk' ? 'clé primaire' : i.origin === 'u' ? 'UNIQUE' : i.name} (${i.columns.join(', ')})`,
      ) ?? [];
    return {
      sql,
      verdict,
      table: worst?.table ?? '?',
      rows: worst?.rows ?? 0,
      indexes,
      suggestions: info ? indexSuggestions(sql, info) : [],
    };
  }

  private buildPlan(
    db: Database,
    sql: string,
    verdict: GuardVerdict | null,
    sizes: Record<string, number>,
  ): PlanView {
    const steps = explainPlan(db, sql);
    // Les plans affichent les alias (« SCAN c ») : on donne la taille de la vraie table.
    const named: Record<string, number> = { ...sizes };
    for (const [alias, table] of aliasMap(sql, Object.keys(sizes))) named[alias] = sizes[table];
    const depth = new Map<number, number>();
    const big = (this.simulated() ? 1 : 0) * ROWS_PER_SECOND * TIMEOUT_SECONDS;
    return {
      sql,
      verdict: verdict ?? (this.simulated() ? analyzePlan(steps, sql, sizes) : null),
      steps: steps.map((s) => {
        const d = (depth.get(s.parent) ?? -1) + 1;
        depth.set(s.id, d);
        const scanned = /^SCAN (\S+)/.exec(s.detail)?.[1];
        return {
          depth: d,
          detail: s.detail,
          explanation: explainStep(s.detail, named),
          slow: !!big && !!scanned && (named[scanned] ?? 0) > big,
        };
      }),
    };
  }

  private verify(db: Database, outcome: RunOutcome, blocked: boolean): void {
    const ex = this.exercise();
    if (!ex) return;
    if (blocked) {
      this.check.set({ ok: false, message: 'Ta requête a été annulée : rends-la plus rapide.' });
      return;
    }
    if (outcome.error) {
      this.check.set({
        ok: false,
        message: 'Ta requête provoque une erreur : corrige-la d’abord.',
      });
      return;
    }
    const mine = [...outcome.results].reverse().find((r) => r.isQuery);
    if (!mine) {
      this.check.set({ ok: false, message: 'Ta réponse doit se terminer par une requête SELECT.' });
      return;
    }
    const expected = solutionResult(db, ex);
    if (!expected) {
      this.check.set({
        ok: false,
        message:
          'Impossible d’exécuter la solution sur ta base (as-tu supprimé ou modifié une table ?).',
      });
      return;
    }
    const cmp = compareResults(mine, expected, !!ex.ordered);
    this.check.set(cmp);
    if (cmp.ok && !this.solved().has(ex.id)) {
      const next = new Set(this.solved()).add(ex.id);
      this.solved.set(next);
      localStorage.setItem(SOLVED_KEY, JSON.stringify([...next]));
    }
  }

  protected nextExercise(): void {
    const list = this.level()?.exercises ?? [];
    const i = list.findIndex((e) => e.id === this.selectedId());
    const next = list.slice(i + 1).find((e) => !this.solved().has(e.id)) ?? list[i + 1];
    if (next) this.selectExercise(next.id);
  }

  protected resetProgress(): void {
    const level = this.level();
    if (!level || !confirm('Effacer ta progression sur ce niveau ?')) return;
    const next = new Set(
      [...this.solved()].filter((id) => !level.exercises.some((e) => e.id === id)),
    );
    this.solved.set(next);
    localStorage.setItem(SOLVED_KEY, JSON.stringify([...next]));
  }

  protected duration(seconds: number): string {
    if (seconds < 0.1) return 'moins de 0,1 s';
    const v = seconds < 10 ? seconds.toFixed(1) : Math.round(seconds).toString();
    return `≈ ${v.replace('.', ',')} s`;
  }

  private md(source: string): SafeHtml {
    // Énoncés écrits dans le dépôt (public/sql/entrainement.json) : contenu de confiance.
    return this.sanitizer.bypassSecurityTrustHtml(source ? this.markdown.render(source).html : '');
  }
}

/** Résultat attendu : la solution est rejouée dans un point de sauvegarde, puis annulée. */
function solutionResult(db: Database, ex: TrainingExercise): StatementResult | null {
  db.run('SAVEPOINT correction');
  try {
    const out = runScript(db, idempotentSolution(ex.solution), undefined, Infinity);
    if (out.error) return null;
    return [...out.results].reverse().find((r) => r.isQuery) ?? null;
  } finally {
    db.run('ROLLBACK TO correction');
    db.run('RELEASE correction');
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T;
  } catch {
    return fallback;
  }
}

function readSet(key: string): Set<string> {
  const v = readJson<unknown>(key, []);
  return new Set(Array.isArray(v) ? v.map(String) : []);
}
