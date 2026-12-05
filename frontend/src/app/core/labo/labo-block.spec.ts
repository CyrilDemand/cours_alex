import { describe, expect, it, vi } from 'vitest';
import { MarkdownService } from '../markdown.service';
import { handleLaboClick, reinitialiserAffichageLabo } from './labo-block';
import type { LaboVm } from './labo-vm';
import type { AgentResult } from './labo-protocol';

/** Fausse VM : `run` répond selon une table script → code. */
function fausseVm(codes: (script: string) => number) {
  let gen = 1;
  const run = vi.fn(async (script: string): Promise<AgentResult> => ({
    code: codes(script),
    sortie: 'sortie',
  }));
  const vm = {
    demarrer: vi.fn(async () => undefined),
    monter: vi.fn(),
    reset: vi.fn(async () => {
      gen++;
    }),
    run,
    generation: () => gen,
  };
  return { vm: vm as unknown as LaboVm, run };
}

function rendre(md: string): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = new MarkdownService().render(md).html;
  document.body.replaceChildren(div);
  return div;
}

const attendre = () => new Promise((r) => setTimeout(r, 0));

const TP = [
  ':::labo TP : test',
  '@setup touch /tmp/a',
  '- [ ] Étape un | test -f /un',
  '- [ ] Étape deux | test -f /deux',
  '- [ ] Étape sans vérification',
  ':::',
].join('\n');

describe('bloc :::labo (interactivité)', () => {
  it('démarre, exécute le @setup une seule fois puis affiche « Vérifier »', async () => {
    const racine = rendre(TP);
    const { vm, run } = fausseVm(() => 0);
    const start = racine.querySelector<HTMLButtonElement>('[data-labo-start]')!;
    expect(handleLaboClick(start, vm)).toBe(true);
    await attendre();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toContain('touch /tmp/a');
    expect(racine.querySelector('[data-labo-check]')!.hasAttribute('hidden')).toBe(false);
    expect(start.hidden).toBe(true);
    expect(racine.querySelector('[data-labo]')!.classList.contains('is-started')).toBe(true);
  });

  it('compte seulement les étapes vérifiables et marque ok / ko', async () => {
    const racine = rendre(TP);
    const { vm } = fausseVm((s) => (s.includes('/deux') ? 1 : 0));
    handleLaboClick(racine.querySelector('[data-labo-start]')!, vm);
    await attendre();
    handleLaboClick(racine.querySelector('[data-labo-check]')!, vm);
    await attendre();
    const etapes = [...racine.querySelectorAll('[data-labo-step]')];
    expect(racine.querySelector('[data-labo-score]')!.textContent).toBe('1 / 2 étapes');
    expect(etapes[0].classList.contains('is-ok')).toBe(true);
    expect(etapes[1].classList.contains('is-ko')).toBe(true);
    expect(racine.querySelector('[data-labo]')!.classList.contains('is-done')).toBe(false);
  });

  it('toutes les étapes réussies : is-done et message de bravo', async () => {
    const racine = rendre(TP);
    const { vm } = fausseVm(() => 0);
    handleLaboClick(racine.querySelector('[data-labo-start]')!, vm);
    await attendre();
    handleLaboClick(racine.querySelector('[data-labo-check]')!, vm);
    await attendre();
    expect(racine.querySelector('[data-labo-score]')!.textContent).toBe('2 / 2 étapes');
    expect(racine.querySelector('[data-labo]')!.classList.contains('is-done')).toBe(true);
    expect(racine.querySelector('[data-labo-status]')!.textContent).toContain('Bravo');
  });

  it('un @setup qui échoue affiche une erreur et ne montre pas « Vérifier »', async () => {
    const racine = rendre(TP);
    const { vm } = fausseVm((s) => (s.includes('touch') ? 1 : 0));
    handleLaboClick(racine.querySelector('[data-labo-start]')!, vm);
    await attendre();
    const statut = racine.querySelector('[data-labo-status]')!;
    expect(statut.textContent).toContain('a échoué');
    expect(statut.classList.contains('is-error')).toBe(true);
    expect(racine.querySelector('[data-labo-check]')!.hasAttribute('hidden')).toBe(true);
  });

  it('réinitialiser l’affichage remet le bouton « Démarrer »', async () => {
    const racine = rendre(TP);
    const { vm } = fausseVm(() => 0);
    handleLaboClick(racine.querySelector('[data-labo-start]')!, vm);
    await attendre();
    reinitialiserAffichageLabo(racine);
    expect(racine.querySelector<HTMLButtonElement>('[data-labo-start]')!.hidden).toBe(false);
    expect(racine.querySelector('[data-labo-check]')!.hasAttribute('hidden')).toBe(true);
  });

  it('ignore les clics hors d’un bloc :::labo', () => {
    const racine = rendre('Du texte.');
    const { vm } = fausseVm(() => 0);
    expect(handleLaboClick(racine.querySelector('p')!, vm)).toBe(false);
  });
});
