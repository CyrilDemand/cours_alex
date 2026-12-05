/**
 * Montage des blocs `:::kafka` dans une leçon (HTML produit par MarkdownService) : le composant
 * KafkaSimulator est créé dans chaque [data-kafka-host], et les étapes sont revérifiées après
 * chaque action (pas de bouton « Vérifier »). Chargé à la demande par la page leçon.
 */
import { ApplicationRef, EnvironmentInjector, createComponent } from '@angular/core';
import { KafkaConfig, KafkaSim } from './kafka-sim';
import { KafkaSimulator } from './kafka-simulator';

/** Monte les simulateurs de la page. Renvoie la fonction qui les détruit. */
export function monterBlocsKafka(
  racine: HTMLElement,
  appRef: ApplicationRef,
  injector: EnvironmentInjector,
): () => void {
  const destructions: (() => void)[] = [];
  for (const bloc of racine.querySelectorAll<HTMLElement>('[data-kafka]')) {
    const hote = bloc.querySelector<HTMLElement>('[data-kafka-host]');
    if (!hote) continue;
    const config = lireConfig(bloc);
    const el = document.createElement('app-kafka-simulator');
    hote.replaceChildren(el);
    const ref = createComponent(KafkaSimulator, { environmentInjector: injector, hostElement: el });
    ref.setInput('config', config);
    appRef.attachView(ref.hostView);
    ref.changeDetectorRef.detectChanges();
    const abonnement = ref.instance.changement.subscribe((sim) => verifierEtapes(bloc, sim));
    verifierEtapes(bloc, new KafkaSim(config));
    destructions.push(() => {
      abonnement.unsubscribe();
      ref.destroy();
    });
  }
  return () => destructions.forEach((d) => d());
}

/** Coche les étapes réussies et met à jour le score (« 2 / 4 étapes »). */
export function verifierEtapes(bloc: HTMLElement, sim: KafkaSim): void {
  let ok = 0;
  let total = 0;
  for (const etape of bloc.querySelectorAll<HTMLElement>('[data-kafka-step]')) {
    const check = etape.dataset['check'] ?? '';
    if (!check) continue;
    total++;
    const reussie = sim.verifier(check);
    if (reussie) ok++;
    etape.classList.toggle('is-ok', reussie);
    const st = etape.querySelector('.labo-step-status');
    if (st) st.textContent = reussie ? ' (réussie)' : '';
  }
  const score = bloc.querySelector<HTMLElement>('[data-kafka-score]');
  if (score) score.textContent = `${ok} / ${total} étape${total > 1 ? 's' : ''}`;
  bloc.classList.toggle('is-done', total > 0 && ok === total);
}

function lireConfig(bloc: HTMLElement): Partial<KafkaConfig> {
  try {
    return JSON.parse(bloc.dataset['config'] ?? '{}') as Partial<KafkaConfig>;
  } catch {
    return {};
  }
}
