import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { KafkaConfig, KafkaGroupe, KafkaSim, MAX_CONSUMERS, nomConsumer } from './kafka-sim';

let compteur = 0;
const NB_COULEURS = 8;

/**
 * Simulateur Kafka visuel (producteur, partitions, consumer groups, brokers, journal).
 * Réutilisé par la page /outils/simulateur-kafka et par le bloc `:::kafka` (core/kafka/kafka-block.ts).
 * Tout se passe dans le navigateur.
 */
@Component({
  selector: 'app-kafka-simulator',
  templateUrl: './kafka-simulator.html',
})
export class KafkaSimulator {
  readonly config = input<Partial<KafkaConfig>>({});
  /** Émis après chaque action (pour vérifier les étapes d'un bloc :::kafka). */
  readonly changement = output<KafkaSim>();

  protected readonly uid = `ksim-${++compteur}`;
  protected readonly nomConsumer = nomConsumer;
  protected readonly maxConsumers = MAX_CONSUMERS;

  private readonly sim = linkedSignal(() => new KafkaSim(this.config()));
  private readonly version = signal(0);
  /** Nouvel objet à chaque action : le template se met à jour (le moteur est mutable). */
  protected readonly vue = computed(() => ({ s: this.sim(), v: this.version() }));

  protected readonly cle = signal('');
  protected readonly valeur = signal('');
  protected readonly nouveauGroupe = signal('');

  /** Liste des groupes rattachés à chaque partition : « facturation : C1 ». */
  protected readonly lecteurs = computed(() => {
    const { s } = this.vue();
    return s.partitions.map((p) =>
      s.groupes.map((g) => ({
        groupe: g.nom,
        consumer: g.consumers.find((c) => c.partitions.includes(p.index)),
        commit: g.commits[p.index],
      })),
    );
  });

  protected couleur(cle: string | null): string {
    if (cle === null) return 'var(--kafka-sans-cle)';
    const i = this.sim().cles.indexOf(cle);
    return `var(--kafka-k${(i < 0 ? 0 : i) % NB_COULEURS})`;
  }

  protected lag(g: KafkaGroupe, p: number): number {
    return this.sim().lag(g, p);
  }

  protected envoyer(event?: Event): void {
    event?.preventDefault();
    this.agir((s) => s.produire(this.cle(), this.valeur().trim()));
    this.valeur.set('');
  }

  protected ajouterGroupe(event: Event): void {
    event.preventDefault();
    const nom = this.nouveauGroupe().trim().replace(/\s+/g, '-');
    if (!nom) return;
    this.agir((s) => s.ajouterGroupe(nom));
    this.nouveauGroupe.set('');
  }

  protected ajouterConsumer(g: string): void {
    this.agir((s) => s.ajouterConsumer(g));
  }

  protected retirerConsumer(g: string, num?: number): void {
    this.agir((s) => s.retirerConsumer(g, num));
  }

  protected lire(g: string, tout: boolean): void {
    this.agir((s) => (tout ? s.toutLire(g) : s.lire(g)));
  }

  protected basculerBroker(id: number, actif: boolean): void {
    this.agir((s) => (actif ? s.arreterBroker(id) : s.relancerBroker(id)));
  }

  protected reinitialiser(): void {
    this.sim.set(new KafkaSim(this.config()));
    this.cle.set('');
    this.valeur.set('');
    this.version.update((n) => n + 1);
    this.changement.emit(this.sim());
  }

  private agir(action: (s: KafkaSim) => unknown): void {
    action(this.sim());
    this.version.update((n) => n + 1);
    this.changement.emit(this.sim());
  }
}
