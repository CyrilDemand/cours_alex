import { Component, computed, inject, signal, viewChild } from '@angular/core';
import type { Database } from 'sql.js';
import {
  RunOutcome,
  createDatabase,
  exportDatabase,
  formatCell,
  queryAll,
  quoteIdent,
  runScript,
} from '../../core/sql/sql-engine';
import { DbSchema, TableInfo, mldColumns, readSchema } from '../../core/sql/schema';
import {
  COLUMN_TYPES,
  ColumnDraft,
  createTableSql,
  emptyColumn,
  insertSql,
} from '../../core/sql/ddl';
import { EXAMPLES, ExampleDb } from '../../core/sql/examples';
import { DbDiagram } from '../../shared/db-diagram/db-diagram';
import { SqlResult } from '../../shared/sql-result/sql-result';
import { MarkdownService } from '../../core/markdown.service';
import { DomSanitizer } from '@angular/platform-browser';

const DB_KEY = 'atelier-bdd:base';
const POS_KEY = 'atelier-bdd:positions';
/** Au-delà, on ne sauvegarde plus la base dans le navigateur (localStorage est limité à ~5 Mo). */
const MAX_SAVED_BYTES = 1_500_000;

const START_SQL = `-- Écris tes commandes SQL ici, puis Ctrl+Entrée (ou le bouton Exécuter).
CREATE TABLE client (
  id    INTEGER PRIMARY KEY,
  nom   VARCHAR(50) NOT NULL,
  email VARCHAR(100) UNIQUE
);

INSERT INTO client (nom, email) VALUES ('Léa Martin', 'lea@example.org');
`;

type LeftTab = 'sql' | 'create' | 'insert';

/**
 * Atelier BDD : l'élève crée ses tables (en SQL ou avec un formulaire) et voit en direct le MCD
 * et le schéma relationnel correspondants. Tout s'exécute dans le navigateur (SQLite en wasm).
 */
@Component({
  selector: 'app-atelier-bdd-page',
  imports: [DbDiagram, SqlResult],
  templateUrl: './atelier-bdd.html',
})
export class AtelierBddPage {
  private readonly markdown = inject(MarkdownService);
  private readonly sanitizer = inject(DomSanitizer);
  private db: Database | null = null;
  private readonly diagram = viewChild(DbDiagram);

  protected readonly POS_KEY = POS_KEY;
  protected readonly examples = EXAMPLES;
  protected readonly types = COLUMN_TYPES;
  protected readonly formatCell = formatCell;

  protected readonly ready = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly schema = signal<DbSchema>({ tables: [] });
  protected readonly leftTab = signal<LeftTab>('sql');
  protected readonly rightTab = signal<'mcd' | 'mld'>('mcd');
  protected readonly notice = signal<string | null>(null);

  // --- Éditeur SQL -----------------------------------------------------------
  protected readonly sql = signal(START_SQL);
  protected readonly outcome = signal<RunOutcome | null>(null);
  protected readonly outcomeTitle = signal('Résultat');

  // --- Formulaire « Créer une table » ---------------------------------------
  protected readonly newTable = signal('');
  protected readonly columns = signal<ColumnDraft[]>([
    { ...emptyColumn(), name: 'id', type: 'INTEGER', pk: true },
    { ...emptyColumn(), name: 'nom', notNull: true },
  ]);
  protected readonly createPreview = computed(() =>
    createTableSql(this.newTable(), this.columns()),
  );
  protected readonly createProblem = computed(() => {
    const name = this.newTable().trim();
    if (!name) return 'Donne un nom à la table.';
    if (this.schema().tables.some((t) => t.name.toLowerCase() === name.toLowerCase()))
      return `La table ${name} existe déjà.`;
    const cols = this.columns().filter((c) => c.name.trim());
    if (!cols.length) return 'Ajoute au moins une colonne.';
    const names = cols.map((c) => c.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) return 'Deux colonnes ont le même nom.';
    return null;
  });
  /**
   * Colonnes que l'on peut référencer : clé primaire simple ou colonne UNIQUE. Une colonne isolée
   * d'une clé primaire composée ne convient pas (SQLite refuserait ensuite chaque insertion :
   * « foreign key mismatch »).
   */
  protected readonly referenceable = computed(() =>
    this.schema().tables.flatMap((t) => {
      const simplePk = t.columns.filter((c) => c.pk > 0).length === 1;
      return t.columns
        .filter((c) => (c.pk > 0 && simplePk) || c.unique)
        .map((c) => `${t.name}.${c.name}`);
    }),
  );

  // --- Formulaire « Insérer » ----------------------------------------------
  protected readonly insertTable = signal('');
  protected readonly insertValues = signal<Record<string, string>>({});
  protected readonly insertInfo = computed(
    () =>
      this.schema().tables.find((t) => t.name === this.insertTable()) ??
      this.schema().tables[0] ??
      null,
  );
  protected readonly insertPreview = computed(() => {
    const t = this.insertInfo();
    return t ? insertSql(t.name, t.columns, this.insertValues()) : '';
  });

  protected readonly selectedExample = signal(EXAMPLES[0].id);

  constructor() {
    this.init();
  }

  private async init(): Promise<void> {
    try {
      const saved = localStorage.getItem(DB_KEY);
      this.db = await createDatabase(saved ? fromBase64(saved) : undefined);
      this.refresh();
      this.ready.set(true);
    } catch (e) {
      // Base sauvegardée illisible : on repart d'une base vide.
      try {
        localStorage.removeItem(DB_KEY);
        this.db = await createDatabase();
        this.refresh();
        this.ready.set(true);
      } catch {
        this.loadError.set(`Impossible de charger SQLite dans le navigateur (${e}).`);
      }
    }
  }

  private refresh(): void {
    if (!this.db) return;
    this.schema.set(readSchema(this.db));
  }

  private save(): void {
    if (!this.db) return;
    const data = exportDatabase(this.db);
    if (data.length > MAX_SAVED_BYTES) {
      localStorage.removeItem(DB_KEY);
      this.notice.set(
        'La base est trop grosse pour être sauvegardée dans le navigateur : elle sera perdue au rechargement.',
      );
      return;
    }
    try {
      localStorage.setItem(DB_KEY, toBase64(data));
    } catch {
      this.notice.set('Sauvegarde impossible (stockage du navigateur plein).');
    }
  }

  /** Exécute du SQL, met à jour les diagrammes et sauvegarde la base. */
  protected execute(sql: string, title = 'Résultat'): RunOutcome | null {
    if (!this.db) return null;
    const outcome = runScript(this.db, sql);
    this.outcome.set(outcome);
    this.outcomeTitle.set(title);
    this.refresh();
    if (outcome.results.some((r) => !r.isQuery)) this.save();
    return outcome;
  }

  protected runEditor(): void {
    this.execute(this.sql());
  }

  protected onEditorKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.sql.set((event.target as HTMLTextAreaElement).value);
      this.runEditor();
    } else if (event.key === 'Tab' && !event.shiftKey) {
      const ta = event.target as HTMLTextAreaElement;
      event.preventDefault();
      ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end');
      this.sql.set(ta.value);
    }
  }

  // --- Création de table ------------------------------------------------------
  protected updateColumn(i: number, patch: Partial<ColumnDraft>): void {
    this.columns.update((cols) => cols.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }

  protected addColumn(): void {
    this.columns.update((cols) => [...cols, emptyColumn()]);
  }

  protected removeColumn(i: number): void {
    this.columns.update((cols) => cols.filter((_, j) => j !== i));
  }

  /** Choisir une clé étrangère reprend le type de la colonne référencée. */
  protected setReference(i: number, ref: string): void {
    const [table, column] = ref.split('.');
    const type = this.schema()
      .tables.find((t) => t.name === table)
      ?.columns.find((c) => c.name === column)?.type;
    const col = this.columns()[i];
    const name = col.name.trim() || (table ? `${table}_${column}` : '');
    this.updateColumn(i, { references: ref, name, ...(type ? { type } : {}) });
  }

  protected createTable(): void {
    if (this.createProblem()) return;
    const out = this.execute(this.createPreview(), 'Créer une table');
    if (out && !out.error) {
      const name = this.newTable().trim();
      this.newTable.set('');
      this.columns.set([
        { ...emptyColumn(), name: 'id', type: 'INTEGER', pk: true },
        { ...emptyColumn(), name: 'nom', notNull: true },
      ]);
      this.insertTable.set(name);
    }
  }

  protected copyToEditor(sql: string): void {
    this.sql.set(sql + '\n');
    this.leftTab.set('sql');
  }

  // --- Insertion ----------------------------------------------------------------
  protected selectInsertTable(name: string): void {
    this.insertTable.set(name);
    this.insertValues.set({});
  }

  protected setValue(column: string, value: string): void {
    this.insertValues.update((v) => ({ ...v, [column]: value }));
  }

  protected insertRow(): void {
    const t = this.insertInfo();
    if (!t) return;
    const out = this.execute(this.insertPreview(), `Insérer dans ${t.name}`);
    if (out && !out.error) this.insertValues.set({});
  }

  /** Valeurs existantes de la colonne référencée (aide à remplir une clé étrangère). */
  protected referencedValues(t: TableInfo, column: string): string[] {
    const fk = t.foreignKeys.find((f) => f.columns.length === 1 && f.columns[0] === column);
    if (!fk || !this.db) return [];
    try {
      return queryAll(
        this.db,
        `SELECT DISTINCT ${quoteIdent(fk.refColumns[0])} FROM ${quoteIdent(fk.table)} ORDER BY 1 LIMIT 100`,
      ).map((r) => formatCell(r[0]));
    } catch {
      return [];
    }
  }

  protected fkOf(t: TableInfo, column: string): string | null {
    const fk = t.foreignKeys.find((f) => f.columns.includes(column));
    return fk ? `${fk.table}.${fk.refColumns[fk.columns.indexOf(column)]}` : null;
  }

  // --- Tables -------------------------------------------------------------------
  protected viewTable(t: TableInfo): void {
    this.execute(`SELECT * FROM ${quoteIdent(t.name)} LIMIT 200;`, `Contenu de ${t.name}`);
  }

  protected dropTable(t: TableInfo): void {
    if (!confirm(`Supprimer la table ${t.name} et toutes ses lignes ?`)) return;
    this.execute(`DROP TABLE ${quoteIdent(t.name)};`, `Supprimer ${t.name}`);
  }

  // --- Exemples et réinitialisation ------------------------------------------------
  protected async loadExample(id: string): Promise<void> {
    const ex = EXAMPLES.find((e) => e.id === id);
    if (!ex) return;
    if (
      this.schema().tables.length &&
      !confirm(`Charger l’exemple « ${ex.title} » ? Ta base actuelle sera remplacée.`)
    )
      return;
    try {
      const sql = await exampleSql(ex);
      await this.replaceDatabase();
      this.execute(sql, `Exemple « ${ex.title} »`);
      this.sql.set(sql);
    } catch (e) {
      this.notice.set(`Impossible de charger l’exemple : ${e}`);
    }
  }

  protected async reset(): Promise<void> {
    if (!confirm('Repartir d’une base vide ? Toutes tes tables seront supprimées.')) return;
    await this.replaceDatabase();
    localStorage.removeItem(DB_KEY);
    this.outcome.set(null);
    this.sql.set(START_SQL);
  }

  private async replaceDatabase(): Promise<void> {
    this.db?.close();
    this.db = await createDatabase();
    this.notice.set(null);
    this.diagram()?.resetLayout();
    localStorage.removeItem(`${POS_KEY}:mcd`);
    localStorage.removeItem(`${POS_KEY}:mld`);
    this.refresh();
  }

  protected readonly createHtml = computed(() => this.highlight(this.createPreview()));
  protected readonly insertHtml = computed(() => this.highlight(this.insertPreview()));

  /** `commande (<u>id</u>, date_commande, #client_id)` : HTML échappé, construit ici. */
  protected notation(t: TableInfo): string {
    const cols = mldColumns(t).map((c) => {
      const name = escapeHtml((c.fk ? '#' : '') + c.name);
      return c.pk ? `<span class="pk">${name}</span>` : name;
    });
    return `<strong>${escapeHtml(t.name)}</strong> (${cols.join(', ')})`;
  }

  private highlight(sql: string) {
    // Contenu généré par l'atelier lui-même (pas de HTML de l'utilisateur hors du bloc de code).
    return this.sanitizer.bypassSecurityTrustHtml(
      this.markdown.render('```sql\n' + sql + '\n```').html,
    );
  }
}

async function exampleSql(ex: ExampleDb): Promise<string> {
  if (ex.sql) return ex.sql;
  const res = await fetch(ex.url!);
  if (!res.ok) throw new Error(`${ex.url} : ${res.status}`);
  return res.text();
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!,
  );
}

function toBase64(data: Uint8Array): string {
  let s = '';
  for (let i = 0; i < data.length; i += 0x8000) {
    s += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
