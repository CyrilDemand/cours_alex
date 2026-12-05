/**
 * Moteur du simulateur Kafka (pur TypeScript, sans DOM). Utilisé par la page
 * /outils/simulateur-kafka et par le bloc Markdown `:::kafka`.
 *
 * Modèle volontairement simple mais fidèle sur les points du cours :
 * - un topic, découpé en partitions ; chaque partition est un journal (offsets 0, 1, 2…) ;
 * - avec clé : partition = toPositive(murmur2(utf8(clé))) % partitions (DefaultPartitioner Java) ;
 *   sans clé : round-robin simple sur les partitions disponibles ;
 * - consumer groups : stratégie « range », consumers en trop inactifs, offset commité par partition ;
 * - brokers : réplicas, leader et ISR par partition, réélection quand un broker s'arrête.
 */
import { partitionPourCle } from './murmur2';

export interface KafkaConfig {
  topic: string;
  partitions: number;
  brokers: number;
  groupes: { nom: string; consumers: number }[];
}

export const CONFIG_DEFAUT: KafkaConfig = {
  topic: 'commandes',
  partitions: 3,
  brokers: 1,
  groupes: [],
};

export interface KafkaMessage {
  offset: number;
  cle: string | null;
  valeur: string;
}

export interface KafkaPartition {
  index: number;
  messages: KafkaMessage[];
  /** Brokers qui ont une copie (le premier est le leader « préféré »). */
  replicas: number[];
  /** Réplicas synchronisés (In-Sync Replicas). */
  isr: number[];
  /** Broker leader, ou null si la partition est hors ligne. */
  leader: number | null;
}

export interface KafkaConsumer {
  /** Numéro dans le groupe : C1, C2… */
  num: number;
  partitions: number[];
}

export interface KafkaGroupe {
  nom: string;
  consumers: KafkaConsumer[];
  /** Offset commité par partition = prochain offset à lire. */
  commits: number[];
  rebalances: number;
  prochainNum: number;
}

export interface KafkaBroker {
  id: number;
  actif: boolean;
}

export type TypeEvenement = 'produit' | 'lecture' | 'groupe' | 'broker' | 'erreur';

export interface KafkaEvenement {
  id: number;
  type: TypeEvenement;
  texte: string;
}

export const MAX_PARTITIONS = 8;
export const MAX_BROKERS = 5;
export const MAX_CONSUMERS = 8;
const MAX_JOURNAL = 60;

export const nomConsumer = (c: KafkaConsumer) => `C${c.num}`;

const pluriel = (n: number, mot: string) => (n > 1 ? `${mot}s` : mot);
const listePartitions = (ps: number[]) =>
  `${ps.length > 1 ? 'les partitions' : 'la partition'} ${ps.join(', ')}`;

export class KafkaSim {
  readonly topic: string;
  readonly partitions: KafkaPartition[] = [];
  readonly brokers: KafkaBroker[] = [];
  readonly groupes: KafkaGroupe[] = [];
  readonly journal: KafkaEvenement[] = [];
  leadersChanges = 0;
  private roundRobin = 0;
  private evtSeq = 0;
  /** Ordre d'apparition des clés (pour leur couleur). */
  readonly cles: string[] = [];

  constructor(config: Partial<KafkaConfig> = {}) {
    const c = { ...CONFIG_DEFAUT, ...config };
    this.topic = c.topic;
    const nbB = borne(c.brokers, 1, MAX_BROKERS);
    const nbP = borne(c.partitions, 1, MAX_PARTITIONS);
    const rf = Math.min(3, nbB);
    for (let b = 1; b <= nbB; b++) this.brokers.push({ id: b, actif: true });
    for (let p = 0; p < nbP; p++) {
      const replicas = Array.from({ length: rf }, (_, j) => ((p + j) % nbB) + 1);
      this.partitions.push({
        index: p,
        messages: [],
        replicas,
        isr: [...replicas],
        leader: replicas[0],
      });
    }
    for (const g of c.groupes) {
      const groupe = this.creerGroupe(g.nom);
      if (!groupe) continue;
      for (let i = 0; i < borne(g.consumers, 0, MAX_CONSUMERS); i++)
        groupe.consumers.push({ num: groupe.prochainNum++, partitions: [] });
      this.assigner(groupe);
    }
  }

  get facteurReplication(): number {
    return this.partitions[0]?.replicas.length ?? 1;
  }

  // --- Production --------------------------------------------------------------------

  /** Envoie un message. Renvoie la partition choisie, ou null si impossible. */
  produire(cle: string | null, valeur: string): number | null {
    const k = cle?.trim() ? cle.trim() : null;
    let p: number;
    if (k !== null) {
      p = partitionPourCle(k, this.partitions.length);
    } else {
      const dispo = this.partitions.filter((x) => x.leader !== null);
      if (!dispo.length) {
        this.log('erreur', 'Envoi impossible : aucune partition n’a de leader (brokers arrêtés).');
        return null;
      }
      p = dispo[this.roundRobin++ % dispo.length].index;
    }
    const part = this.partitions[p];
    if (part.leader === null) {
      this.log('erreur', `Envoi impossible : la partition ${p} n’a plus de leader (hors ligne).`);
      return null;
    }
    const msg: KafkaMessage = {
      offset: part.messages.length,
      cle: k,
      valeur: valeur || `m${this.nbMessages + 1}`,
    };
    part.messages.push(msg);
    if (k !== null && !this.cles.includes(k)) this.cles.push(k);
    const via = k === null ? 'sans clé → round-robin' : `clé « ${k} » → hash`;
    this.log(
      'produit',
      `« ${msg.valeur} » (${via}) écrit dans la partition ${p} à l’offset ${msg.offset}.`,
    );
    return p;
  }

  get nbMessages(): number {
    return this.partitions.reduce((s, p) => s + p.messages.length, 0);
  }

  // --- Consumer groups ---------------------------------------------------------------

  groupe(nom: string): KafkaGroupe | undefined {
    return this.groupes.find((g) => g.nom === nom);
  }

  ajouterGroupe(nom: string): KafkaGroupe | null {
    const g = this.creerGroupe(nom);
    if (g) this.log('groupe', `Groupe « ${g.nom} » créé : il lira le topic depuis l’offset 0.`);
    return g;
  }

  ajouterConsumer(nom: string): KafkaConsumer | null {
    const g = this.groupe(nom);
    if (!g || g.consumers.length >= MAX_CONSUMERS) return null;
    const c = { num: g.prochainNum++, partitions: [] };
    g.consumers.push(c);
    this.log('groupe', `${g.nom} : ${nomConsumer(c)} rejoint le groupe.`);
    this.reequilibrer(g);
    return c;
  }

  /** Retire un consumer (le dernier arrivé par défaut). */
  retirerConsumer(nom: string, num?: number): boolean {
    const g = this.groupe(nom);
    if (!g || !g.consumers.length) return false;
    const i =
      num === undefined ? g.consumers.length - 1 : g.consumers.findIndex((c) => c.num === num);
    if (i < 0) return false;
    const [c] = g.consumers.splice(i, 1);
    this.log('groupe', `${g.nom} : ${nomConsumer(c)} quitte le groupe.`);
    this.reequilibrer(g);
    return true;
  }

  lag(g: KafkaGroupe, p: number): number {
    return this.partitions[p].messages.length - g.commits[p];
  }

  lagTotal(g: KafkaGroupe): number {
    return this.partitions.reduce((s, p) => s + this.lag(g, p.index), 0);
  }

  lus(g: KafkaGroupe): number {
    return g.commits.reduce((s, c) => s + c, 0);
  }

  /** Chaque consumer actif lit (et commite) un message. Renvoie le nombre de messages lus. */
  lire(nom: string): number {
    const g = this.groupe(nom);
    if (!g) return 0;
    let n = 0;
    for (const c of g.consumers) {
      const p = c.partitions.find((x) => this.lag(g, x) > 0 && this.partitions[x].leader !== null);
      if (p === undefined) continue;
      const msg = this.partitions[p].messages[g.commits[p]++];
      n++;
      this.log(
        'lecture',
        `${g.nom} : ${nomConsumer(c)} lit « ${msg.valeur} » (partition ${p}, offset ${msg.offset}) et commite l’offset ${msg.offset + 1}.`,
      );
    }
    if (!n) this.log('lecture', this.raisonRienALire(g));
    return n;
  }

  /** Les consumers du groupe lisent tout ce qui est disponible. */
  toutLire(nom: string): number {
    const g = this.groupe(nom);
    if (!g) return 0;
    let n = 0;
    for (const c of g.consumers) {
      for (const p of c.partitions) {
        if (this.partitions[p].leader === null) continue;
        const k = this.lag(g, p);
        if (!k) continue;
        g.commits[p] += k;
        n += k;
        this.log(
          'lecture',
          `${g.nom} : ${nomConsumer(c)} lit ${k} ${pluriel(k, 'message')} de la partition ${p} et commite l’offset ${g.commits[p]}.`,
        );
      }
    }
    if (!n) this.log('lecture', this.raisonRienALire(g));
    return n;
  }

  // --- Brokers -----------------------------------------------------------------------

  arreterBroker(id: number): void {
    const b = this.brokers.find((x) => x.id === id);
    if (!b || !b.actif) return;
    b.actif = false;
    this.log('broker', `Broker ${id} arrêté.`);
    for (const p of this.partitions) {
      p.isr = p.isr.filter((x) => x !== id);
      if (p.leader !== id) continue;
      const nouveau = p.replicas.find((r) => p.isr.includes(r)) ?? null;
      p.leader = nouveau;
      if (nouveau !== null) {
        this.leadersChanges++;
        this.log(
          'broker',
          `Partition ${p.index} : le broker ${nouveau} (dans l’ISR) devient leader.`,
        );
      } else {
        this.log('erreur', `Partition ${p.index} hors ligne : plus aucun réplica synchronisé.`);
      }
    }
  }

  relancerBroker(id: number): void {
    const b = this.brokers.find((x) => x.id === id);
    if (!b || b.actif) return;
    b.actif = true;
    this.log('broker', `Broker ${id} relancé : il rattrape son retard et revient dans l’ISR.`);
    for (const p of this.partitions) {
      if (!p.replicas.includes(id)) continue;
      p.isr = p.replicas.filter((r) => p.isr.includes(r) || r === id);
      if (p.leader === null) {
        p.leader = id;
        this.leadersChanges++;
        this.log(
          'broker',
          `Partition ${p.index} de nouveau en ligne : le broker ${id} devient leader.`,
        );
      }
    }
  }

  get brokersActifs(): number {
    return this.brokers.filter((b) => b.actif).length;
  }

  // --- Mesures (vérifications des étapes) ---------------------------------------------

  mesurer(mesure: string, arg: string): number | null {
    const g = this.groupe(arg);
    switch (mesure) {
      case 'messages':
        return this.nbMessages;
      case 'partition':
        return this.partitions[Number(arg)]?.messages.length ?? 0;
      case 'cle':
        return this.messagesDeCle(arg).length;
      case 'cle-partitions':
        return this.partitions.filter((p) => p.messages.some((m) => m.cle === arg)).length;
      case 'groupes':
        return this.groupes.length;
      case 'consumers':
        return g?.consumers.length ?? 0;
      case 'inactifs':
        return g?.consumers.filter((c) => !c.partitions.length).length ?? 0;
      case 'lus':
        return g ? this.lus(g) : 0;
      case 'lag':
        return g ? this.lagTotal(g) : 0;
      case 'rebalances':
        return g?.rebalances ?? 0;
      case 'brokers-actifs':
        return this.brokersActifs;
      case 'leaders-changes':
        return this.leadersChanges;
      default:
        return null;
    }
  }

  /** Évalue une vérification `<mesure> [arg] <op> <entier>`. Vérification invalide → false. */
  verifier(check: string): boolean {
    const v = analyserVerification(check);
    if (!v) return false;
    const x = this.mesurer(v.mesure, v.arg);
    if (x === null) return false;
    switch (v.op) {
      case '==':
        return x === v.valeur;
      case '>=':
        return x >= v.valeur;
      case '<=':
        return x <= v.valeur;
      case '>':
        return x > v.valeur;
      default:
        return x < v.valeur;
    }
  }

  // --- Interne -----------------------------------------------------------------------

  private messagesDeCle(cle: string): KafkaMessage[] {
    return this.partitions.flatMap((p) => p.messages.filter((m) => m.cle === cle));
  }

  private creerGroupe(nom: string): KafkaGroupe | null {
    const n = nom.trim();
    if (!n || this.groupe(n)) return null;
    const g: KafkaGroupe = {
      nom: n,
      consumers: [],
      commits: this.partitions.map(() => 0),
      rebalances: 0,
      prochainNum: 1,
    };
    this.groupes.push(g);
    return g;
  }

  /** Stratégie range : partitions consécutives, les premiers consumers en reçoivent une de plus. */
  private assigner(g: KafkaGroupe): void {
    const nbP = this.partitions.length;
    const n = g.consumers.length;
    const base = n ? Math.floor(nbP / n) : 0;
    const extra = n ? nbP % n : 0;
    let p = 0;
    g.consumers.forEach((c, i) => {
      const k = base + (i < extra ? 1 : 0);
      c.partitions = Array.from({ length: k }, (_, j) => p + j);
      p += k;
    });
  }

  private reequilibrer(g: KafkaGroupe): void {
    const avant = new Map(g.consumers.map((c) => [c.num, c.partitions]));
    this.assigner(g);
    g.rebalances++;
    const details = g.consumers.map((c) => {
      const nom = nomConsumer(c);
      if (!c.partitions.length) return `${nom} est inactif (plus de consumers que de partitions)`;
      const nouvelles = c.partitions.filter((p) => !avant.get(c.num)?.includes(p));
      if (nouvelles.length === c.partitions.length)
        return `${nom} reçoit ${listePartitions(c.partitions)}`;
      if (nouvelles.length)
        return `${nom} garde ${listePartitions(c.partitions.filter((p) => !nouvelles.includes(p)))} et reçoit ${listePartitions(nouvelles)}`;
      return `${nom} garde ${listePartitions(c.partitions)}`;
    });
    this.log(
      'groupe',
      `${g.nom} — rééquilibrage : ${details.length ? details.join(' ; ') : 'plus aucun consumer, personne ne lit'}.`,
    );
  }

  private raisonRienALire(g: KafkaGroupe): string {
    if (!g.consumers.length) return `${g.nom} : aucun consumer dans le groupe, personne ne lit.`;
    return `${g.nom} : rien de nouveau à lire (lag ${this.lagTotal(g)}).`;
  }

  private log(type: TypeEvenement, texte: string): void {
    this.journal.unshift({ id: ++this.evtSeq, type, texte });
    if (this.journal.length > MAX_JOURNAL) this.journal.pop();
  }
}

export interface Verification {
  mesure: string;
  arg: string;
  op: '==' | '>=' | '<=' | '>' | '<';
  valeur: number;
}

/** `cle client-1 >= 3` → { mesure: 'cle', arg: 'client-1', op: '>=', valeur: 3 }. */
export function analyserVerification(check: string): Verification | null {
  const m = /^\s*([a-z-]+)(?:\s+(.+?))?\s*(==|>=|<=|>|<)\s*(-?\d+)\s*$/.exec(check);
  if (!m) return null;
  return {
    mesure: m[1],
    arg: (m[2] ?? '').replace(/^`|`$/g, ''),
    op: m[3] as Verification['op'],
    valeur: Number(m[4]),
  };
}

function borne(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(Number.isFinite(n) ? n : min)));
}
