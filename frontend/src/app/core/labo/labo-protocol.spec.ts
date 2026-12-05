import { describe, expect, it } from 'vitest';
import { fromBase64Utf8, parseDone, runCommand, toBase64Utf8 } from './labo-protocol';

describe('protocole de l’agent des TP', () => {
  it('encode le script en base64 des octets UTF-8', () => {
    // printf 'echo é' | base64  →  ZWNobyDDqQ==
    expect(toBase64Utf8('echo é')).toBe('ZWNobyDDqQ==');
    expect(runCommand(7, 'echo é')).toBe('RUN 7 ZWNobyDDqQ==\n');
    expect(fromBase64Utf8(toBase64Utf8('€ ✓ 😀\nfin'))).toBe('€ ✓ 😀\nfin');
  });

  it('encode un long script sans dépasser la pile', () => {
    const long = 'é'.repeat(100_000);
    expect(fromBase64Utf8(toBase64Utf8(long))).toBe(long);
  });

  it('analyse une réponse DONE', () => {
    // printf 'début' | base64  →  ZMOpYnV0
    expect(parseDone('DONE 12 1 ZMOpYnV0')).toEqual({ id: 12, code: 1, sortie: 'début' });
    expect(parseDone('DONE 3 0 \r')).toEqual({ id: 3, code: 0, sortie: '' });
    expect(parseDone('DONE 3 0')).toEqual({ id: 3, code: 0, sortie: '' });
    expect(parseDone('READY')).toBeNull();
    expect(parseDone('DONE x 0 AA==')).toBeNull();
  });
});
