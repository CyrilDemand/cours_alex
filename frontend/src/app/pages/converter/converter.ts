import { Component, computed, signal } from '@angular/core';

type Base = 2 | 8 | 10 | 16;

interface CharRow {
  char: string;
  codePoint: number;
  bytes: number[];
}

const DIGITS: Record<Base, RegExp> = {
  2: /^[01]+$/,
  8: /^[0-7]+$/,
  10: /^[0-9]+$/,
  16: /^[0-9a-f]+$/i,
};

/** Outil interactif : conversions de bases et décomposition d'un texte en octets UTF-8. */
@Component({
  selector: 'app-converter-page',
  templateUrl: './converter.html',
  styleUrl: './converter.scss',
})
export class ConverterPage {
  protected readonly bases: { base: Base; label: string; prefix: string }[] = [
    { base: 10, label: 'Décimal', prefix: '' },
    { base: 2, label: 'Binaire', prefix: '0b' },
    { base: 8, label: 'Octal', prefix: '0o' },
    { base: 16, label: 'Hexadécimal', prefix: '0x' },
  ];

  // --- Conversion de nombres -------------------------------------------------
  protected readonly value = signal<bigint | null>(42n);
  protected readonly editing = signal<{ base: Base; raw: string } | null>(null);
  protected readonly invalidBase = signal<Base | null>(null);

  protected display(base: Base): string {
    const e = this.editing();
    if (e?.base === base) return e.raw;
    const v = this.value();
    return v === null ? '' : v.toString(base).toUpperCase();
  }

  protected onNumberInput(base: Base, raw: string): void {
    this.editing.set({ base, raw });
    const clean = raw.replace(/[\s_]/g, '').replace(/^0[box]/i, '');
    if (clean === '') {
      this.value.set(null);
      this.invalidBase.set(null);
      return;
    }
    if (!DIGITS[base].test(clean)) {
      this.invalidBase.set(base);
      return;
    }
    this.invalidBase.set(null);
    const prefix = { 2: '0b', 8: '0o', 10: '', 16: '0x' }[base];
    this.value.set(BigInt(prefix + clean));
  }

  protected readonly bitCount = computed(() => {
    const v = this.value();
    return v === null ? 0 : v.toString(2).length;
  });

  /** Représentation binaire groupée par octets (complétée à gauche). */
  protected readonly bitGroups = computed(() => {
    const v = this.value();
    if (v === null) return [];
    const bits = v.toString(2);
    const padded = bits.padStart(Math.ceil(bits.length / 8) * 8, '0');
    return padded.match(/.{8}/g) ?? [];
  });

  // --- Texte → Unicode / UTF-8 ----------------------------------------------
  protected readonly text = signal('Aé€😀');

  protected readonly rows = computed<CharRow[]>(() => {
    const encoder = new TextEncoder();
    return Array.from(this.text()).map((char) => ({
      char,
      codePoint: char.codePointAt(0)!,
      bytes: Array.from(encoder.encode(char)),
    }));
  });

  protected readonly totalBytes = computed(() =>
    this.rows().reduce((sum, r) => sum + r.bytes.length, 0),
  );

  /** Équivalent de `echo -n "…" | xxd`. */
  protected readonly xxdDump = computed(() => {
    const bytes = this.rows().flatMap((r) => r.bytes);
    const lines: string[] = [];
    for (let off = 0; off < bytes.length; off += 16) {
      const chunk = bytes.slice(off, off + 16);
      const hex = chunk
        .map((b) => this.hex(b))
        .join('')
        .replace(/(.{4})/g, '$1 ')
        .padEnd(40, ' ');
      const ascii = chunk
        .map((b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.'))
        .join('');
      lines.push(`${off.toString(16).padStart(8, '0')}: ${hex} ${ascii}`);
    }
    return lines.join('\n');
  });

  protected hex(n: number): string {
    return n.toString(16).padStart(2, '0');
  }

  protected bin(n: number): string {
    return n.toString(2).padStart(8, '0');
  }

  protected codePointLabel(cp: number): string {
    return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
  }

  protected charLabel(c: string): string {
    if (c === ' ') return '␠';
    if (c === '\n') return '␊';
    if (c === '\t') return '␉';
    return c;
  }
}
