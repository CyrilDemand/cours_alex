/**
 * Interactivité des blocs `:::labo` dans une leçon (HTML produit par MarkdownService).
 * Délégation d'événements depuis la page, comme pour les QCM (core/quiz.ts).
 *
 * Tous les blocs d'une page partagent la même VM : le terminal est déplacé dans le bloc actif
 * (attribut `data-labo-active`). Les @setup d'un bloc sont exécutés une fois par démarrage de la VM
 * (`data-boot` = génération de la VM au moment du setup).
 */
import { LaboEtat, LaboVm } from './labo-vm';

/** Gère un clic dans une leçon. Renvoie true si le clic concernait un bloc :::labo. */
export function handleLaboClick(target: Element, vm: LaboVm): boolean {
  const bouton = target.closest<HTMLButtonElement>(
    'button[data-labo-start], button[data-labo-check], button[data-labo-reset]',
  );
  const bloc = bouton?.closest<HTMLElement>('[data-labo]');
  if (!bouton || !bloc) return false;
  if (bouton.hasAttribute('data-labo-start')) void demarrerBloc(bloc, vm);
  else if (bouton.hasAttribute('data-labo-check')) void verifierBloc(bloc, vm);
  else void reinitialiserBloc(bloc, vm);
  return true;
}

/** Met à jour la barre de progression et l'état du bloc actif (appelée par un effect). */
export function afficherEtatLabo(racine: HTMLElement, etat: LaboEtat, progression: number): void {
  const bloc = racine.querySelector<HTMLElement>('[data-labo][data-labo-active]');
  if (!bloc) return;
  const barre = bloc.querySelector<HTMLElement>('[data-labo-progress]');
  const enCours = etat === 'telechargement' || etat === 'demarrage';
  if (barre) {
    barre.hidden = !enCours;
    barre.querySelector('progress')?.setAttribute('value', String(Math.round(progression * 100)));
  }
  if (etat === 'telechargement')
    statut(bloc, `Téléchargement de la VM… ${Math.round(progression * 100)} %`);
  else if (etat === 'demarrage') statut(bloc, 'Démarrage de Linux…');
  bloc.classList.toggle('is-loading', enCours);
}

/** Quand la VM s'arrête (changement de leçon…), les blocs reviennent à l'état initial. */
export function reinitialiserAffichageLabo(racine: HTMLElement): void {
  for (const bloc of racine.querySelectorAll<HTMLElement>('[data-labo]')) {
    delete bloc.dataset['laboActive'];
    delete bloc.dataset['boot'];
    bloc.classList.remove('is-started', 'is-loading');
    bouton(bloc, 'start').hidden = false;
    bouton(bloc, 'reset').hidden = true;
    bloc.querySelector<HTMLElement>('[data-labo-check]')?.setAttribute('hidden', '');
    bloc.querySelector<HTMLElement>('[data-labo-progress]')?.setAttribute('hidden', '');
    effacerCorrection(bloc);
    statut(bloc, '');
  }
}

// --- Actions ---------------------------------------------------------------------------

async function demarrerBloc(bloc: HTMLElement, vm: LaboVm): Promise<void> {
  activer(bloc);
  const hote = bloc.querySelector<HTMLElement>('[data-labo-host]')!;
  bouton(bloc, 'start').disabled = true;
  try {
    await vm.demarrer(hote);
    await preparer(bloc, vm);
  } catch (e) {
    statut(bloc, `Erreur : ${message(e)}`, true);
  } finally {
    bouton(bloc, 'start').disabled = false;
  }
}

async function verifierBloc(bloc: HTMLElement, vm: LaboVm): Promise<void> {
  const btn = bouton(bloc, 'check');
  btn.disabled = true;
  statut(bloc, 'Vérification en cours…');
  const etapes = [...bloc.querySelectorAll<HTMLElement>('[data-labo-step]')];
  let ok = 0;
  let total = 0;
  try {
    for (const etape of etapes) {
      const check = etape.dataset['check'] ?? '';
      if (!check) continue;
      total++;
      etape.classList.remove('is-ok', 'is-ko');
      etape.classList.add('is-checking');
      const r = await vm.run(check);
      const reussi = r.code === 0;
      if (reussi) ok++;
      etape.classList.remove('is-checking');
      etape.classList.add(reussi ? 'is-ok' : 'is-ko');
      const st = etape.querySelector('.labo-step-status');
      if (st) st.textContent = reussi ? ' (réussie)' : ' (pas encore réussie)';
    }
    const score = bloc.querySelector<HTMLElement>('[data-labo-score]');
    if (score) score.textContent = `${ok} / ${total} étape${total > 1 ? 's' : ''}`;
    bloc.classList.toggle('is-done', ok === total);
    statut(
      bloc,
      ok === total ? 'Bravo, toutes les étapes sont réussies !' : 'Corrige les étapes marquées ✗.',
    );
  } catch (e) {
    statut(bloc, `Erreur pendant la vérification : ${message(e)}`, true);
  } finally {
    for (const e of etapes) e.classList.remove('is-checking');
    btn.disabled = false;
  }
}

async function reinitialiserBloc(bloc: HTMLElement, vm: LaboVm): Promise<void> {
  activer(bloc);
  const btn = bouton(bloc, 'reset');
  btn.disabled = true;
  effacerCorrection(bloc);
  try {
    vm.monter(bloc.querySelector<HTMLElement>('[data-labo-host]')!);
    await vm.reset();
    await preparer(bloc, vm);
  } catch (e) {
    statut(bloc, `Erreur : ${message(e)}`, true);
  } finally {
    btn.disabled = false;
  }
}

/** Exécute les @setup du bloc (une fois par démarrage de la VM) puis affiche les boutons. */
async function preparer(bloc: HTMLElement, vm: LaboVm): Promise<void> {
  const generation = String(vm.generation());
  const setup = bloc.dataset['setup'] ?? '';
  if (setup.trim() && bloc.dataset['boot'] !== generation) {
    statut(bloc, 'Préparation du TP…');
    const r = await vm.run(`set -e\n${setup}\n`);
    if (r.code !== 0) {
      statut(bloc, `La préparation du TP a échoué (code ${r.code}). ${r.sortie}`.trim(), true);
      return;
    }
  }
  bloc.dataset['boot'] = generation;
  bloc.classList.add('is-started');
  bouton(bloc, 'start').hidden = true;
  const check = bloc.querySelector<HTMLButtonElement>('[data-labo-check]');
  if (check) check.hidden = false;
  bouton(bloc, 'reset').hidden = false;
  statut(
    bloc,
    'Le labo est prêt : tu es sur labo. Pour une autre machine, tape machine serveur (ou routeur, distant), puis exit pour revenir.',
  );
}

// --- Utilitaires -----------------------------------------------------------------------

/** Le bloc devient le bloc actif : les autres reviennent à « Démarrer le labo ». */
function activer(bloc: HTMLElement): void {
  const racine = bloc.ownerDocument;
  for (const autre of racine.querySelectorAll<HTMLElement>('[data-labo][data-labo-active]')) {
    if (autre === bloc) continue;
    delete autre.dataset['laboActive'];
    autre.classList.remove('is-started', 'is-loading');
    bouton(autre, 'start').hidden = false;
    bouton(autre, 'reset').hidden = true;
    autre.querySelector<HTMLElement>('[data-labo-check]')?.setAttribute('hidden', '');
    autre.querySelector<HTMLElement>('[data-labo-progress]')?.setAttribute('hidden', '');
    statut(autre, 'Le terminal est ouvert dans un autre TP de la page.');
  }
  bloc.dataset['laboActive'] = '';
}

function effacerCorrection(bloc: HTMLElement): void {
  for (const e of bloc.querySelectorAll<HTMLElement>('[data-labo-step]')) {
    e.classList.remove('is-ok', 'is-ko', 'is-checking');
    const st = e.querySelector('.labo-step-status');
    if (st) st.textContent = '';
  }
  const score = bloc.querySelector<HTMLElement>('[data-labo-score]');
  if (score) score.textContent = '';
  bloc.classList.remove('is-done');
}

function bouton(bloc: HTMLElement, nom: 'start' | 'check' | 'reset'): HTMLButtonElement {
  return bloc.querySelector<HTMLButtonElement>(`[data-labo-${nom}]`)!;
}

function statut(bloc: HTMLElement, texte: string, erreur = false): void {
  const p = bloc.querySelector<HTMLElement>('[data-labo-status]');
  if (!p) return;
  p.textContent = texte;
  p.classList.toggle('is-error', erreur);
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
