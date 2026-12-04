/**
 * Protocole de l'agent des TP (2e port série de la VM, voir vm/rootfs/usr/local/sbin/tp-agent).
 *
 *   page → VM : RUN <id> <script en base64>\n
 *   VM → page : DONE <id> <code de sortie> <sortie en base64>\n
 *   VM → page : READY\n            (l'agent vient de démarrer)
 *
 * Le base64 encode les octets UTF-8 du texte (btoa seul ne sait pas encoder « é »).
 */

export interface AgentResult {
  code: number;
  sortie: string;
}

export interface DoneMessage extends AgentResult {
  id: number;
}

/** Texte → octets UTF-8 → base64. */
export function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

/** base64 → octets → texte UTF-8 (octets invalides remplacés par U+FFFD). */
export function fromBase64Utf8(b64: string): string {
  if (!b64) return '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Ligne à envoyer à l'agent pour exécuter `script` en root. */
export function runCommand(id: number, script: string): string {
  return `RUN ${id} ${toBase64Utf8(script)}\n`;
}

/** Analyse une ligne `DONE <id> <code> <base64>` (sans le saut de ligne). `null` si autre chose. */
export function parseDone(line: string): DoneMessage | null {
  const m = /^DONE (\d+) (\d+)(?: (\S*))?\s*$/.exec(line.replace(/\r$/, ''));
  if (!m) return null;
  try {
    return { id: +m[1], code: +m[2], sortie: fromBase64Utf8(m[3] ?? '') };
  } catch {
    return { id: +m[1], code: +m[2], sortie: '' };
  }
}
