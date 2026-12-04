import { Component, input } from '@angular/core';
import { StatementResult, formatCell } from '../../core/sql/sql-engine';

/** Résultat d'un script SQL : un tableau par requête, un message par instruction d'écriture. */
@Component({
  selector: 'app-sql-result',
  templateUrl: './sql-result.html',
})
export class SqlResult {
  readonly results = input.required<StatementResult[]>();
  /** N'afficher que le dernier résultat qui renvoie des lignes (et les messages qui le suivent). */
  readonly onlyLast = input(false);

  protected readonly formatCell = formatCell;

  protected visible(): StatementResult[] {
    const r = this.results();
    if (!this.onlyLast()) return r;
    let last = r.length - 1;
    while (last >= 0 && !r[last].isQuery) last--;
    return last < 0 ? r : r.slice(last);
  }

  /** Beaucoup d'instructions d'écriture (un script d'exemple) : on les résume en une ligne. */
  protected summary(): string | null {
    const writes = this.visible().filter((r) => !r.isQuery);
    if (writes.length <= 3) return null;
    const count = (re: RegExp) => writes.filter((r) => re.test(r.sql)).length;
    const tables = count(/^CREATE\s+TABLE/i);
    const indexes = count(/^CREATE\s+(UNIQUE\s+)?INDEX/i);
    const inserted = writes
      .filter((r) => /^INSERT/i.test(r.sql))
      .reduce((s, r) => s + r.changes, 0);
    const parts = [`${writes.length} instructions exécutées`];
    if (tables) parts.push(`${tables} table${tables > 1 ? 's' : ''} créée${tables > 1 ? 's' : ''}`);
    if (indexes) parts.push(`${indexes} index créé${indexes > 1 ? 's' : ''}`);
    if (inserted)
      parts.push(`${inserted} ligne${inserted > 1 ? 's' : ''} insérée${inserted > 1 ? 's' : ''}`);
    return parts.join(', ') + '.';
  }

  protected message(r: StatementResult): string {
    const verb = /^\s*(\w+)/.exec(r.sql)?.[1]?.toUpperCase() ?? '';
    const n = r.changes;
    const lines = `${n} ligne${n > 1 ? 's' : ''}`;
    switch (verb) {
      case 'INSERT':
        return `${lines} insérée${n > 1 ? 's' : ''}.`;
      case 'UPDATE':
        return `${lines} modifiée${n > 1 ? 's' : ''}.`;
      case 'DELETE':
        return `${lines} supprimée${n > 1 ? 's' : ''}.`;
      case 'CREATE':
        return /INDEX/i.test(r.sql)
          ? 'Index créé.'
          : /VIEW/i.test(r.sql)
            ? 'Vue créée.'
            : 'Table créée.';
      case 'DROP':
        return 'Supprimé.';
      case 'ALTER':
        return 'Table modifiée.';
      default:
        return 'Instruction exécutée.';
    }
  }

  protected short(sql: string): string {
    const one = sql.replace(/\s+/g, ' ');
    return one.length > 70 ? one.slice(0, 67) + '…' : one;
  }
}
