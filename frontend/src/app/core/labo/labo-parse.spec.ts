import { describe, expect, it } from 'vitest';
import { parseLabo, splitStep } from './labo-parse';

describe('parseLabo', () => {
  it('sépare intro, @setup (dans l’ordre) et étapes', () => {
    const b = parseLabo(
      [
        'Intro **en gras**.',
        '',
        'Deuxième paragraphe.',
        '',
        '@setup mkdir -p /home/etudiant/tp',
        '@setup chown etudiant: /home/etudiant/tp',
        '- [ ] Crée `notes.md` | test -f /home/etudiant/tp/notes.md',
        '- [ ] Étape sans vérification',
      ].join('\n'),
    );
    expect(b.intro).toBe('Intro **en gras**.\n\nDeuxième paragraphe.');
    expect(b.setup).toEqual(['mkdir -p /home/etudiant/tp', 'chown etudiant: /home/etudiant/tp']);
    expect(b.steps).toEqual([
      { text: 'Crée `notes.md`', check: 'test -f /home/etudiant/tp/notes.md' },
      { text: 'Étape sans vérification', check: '' },
    ]);
  });

  it('accepte un bloc sans intro ni setup', () => {
    const b = parseLabo('- [ ] A | true');
    expect(b).toEqual({ intro: '', setup: [], steps: [{ text: 'A', check: 'true' }] });
  });
});

describe('splitStep (séparateur « | »)', () => {
  it('coupe à la première occurrence, la commande garde ses pipes', () => {
    expect(splitStep('Compte les lignes | [ "$(wc -l < f | tr -d " ")" = 3 ] | cat')).toEqual({
      text: 'Compte les lignes',
      check: '[ "$(wc -l < f | tr -d " ")" = 3 ] | cat',
    });
  });

  it('ignore les « | » dans le code inline de l’énoncé', () => {
    expect(splitStep('Lance `ls | wc -l` puis note le résultat | test -s /tmp/r')).toEqual({
      text: 'Lance `ls | wc -l` puis note le résultat',
      check: 'test -s /tmp/r',
    });
    expect(splitStep('Tape ``a ` | b`` ici | true')).toEqual({
      text: 'Tape ``a ` | b`` ici',
      check: 'true',
    });
  });

  it('un « | » sans espaces autour n’est pas un séparateur', () => {
    expect(splitStep('a|b')).toEqual({ text: 'a|b', check: '' });
  });

  it('backtick non refermé : première occurrence brute', () => {
    expect(splitStep('Le caractère ` seul | true')).toEqual({
      text: 'Le caractère ` seul',
      check: 'true',
    });
  });
});
