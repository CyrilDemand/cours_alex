import { describe, expect, it } from 'vitest';
import { murmur2, partitionPourCle, toPositive } from './murmur2';
import { KafkaSim, analyserVerification } from './kafka-sim';

const octets = (s: string) => new TextEncoder().encode(s);

describe('murmur2 (identique à org.apache.kafka.common.utils.Utils.murmur2)', () => {
  // Vecteurs de UtilsTest.testMurmur2 (Kafka), revérifiés avec le code Java d'origine.
  it.each([
    ['21', -973932308],
    ['foobar', -790332482],
    ['a-little-bit-long-string', -985981536],
    ['a-little-bit-longer-string', -1486304829],
    ['lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8', -58897971],
    ['abc', 479470107],
    ['', 275646681],
  ])('murmur2(%j) = %i', (s, h) => {
    expect(murmur2(octets(s))).toBe(h);
  });

  it('toPositive met le bit de signe à 0', () => {
    expect(toPositive(-973932308)).toBe(-973932308 & 0x7fffffff);
    expect(toPositive(479470107)).toBe(479470107);
  });

  it('donne les mêmes partitions que le client Java (3 partitions)', () => {
    // Calculé avec Utils.murmur2 en Java : client-1 → 0, client-2 → 1, client-3 → 2.
    expect(['client-1', 'client-2', 'client-3'].map((k) => partitionPourCle(k, 3))).toEqual([
      0, 1, 2,
    ]);
  });
});

describe('KafkaSim', () => {
  it('écrit les messages d’une même clé dans la même partition, offsets 0, 1, 2', () => {
    const s = new KafkaSim({ partitions: 3 });
    for (let i = 0; i < 3; i++) expect(s.produire('client-2', `c${i}`)).toBe(1);
    expect(s.partitions[1].messages.map((m) => m.offset)).toEqual([0, 1, 2]);
    expect(s.mesurer('cle-partitions', 'client-2')).toBe(1);
    expect(s.mesurer('cle', 'client-2')).toBe(3);
    expect(s.mesurer('partition', '1')).toBe(3);
  });

  it('répartit en round-robin sans clé', () => {
    const s = new KafkaSim({ partitions: 3 });
    expect([1, 2, 3, 4].map(() => s.produire(null, 'x'))).toEqual([0, 1, 2, 0]);
    expect(s.mesurer('messages', '')).toBe(4);
  });

  it('rééquilibre en range et rend les consumers en trop inactifs', () => {
    const s = new KafkaSim({ partitions: 3, groupes: [{ nom: 'g', consumers: 0 }] });
    s.ajouterConsumer('g');
    s.ajouterConsumer('g');
    const g = s.groupe('g')!;
    expect(g.consumers.map((c) => c.partitions)).toEqual([[0, 1], [2]]);
    expect(s.journal[0].texte).toContain('C2 reçoit la partition 2');
    s.ajouterConsumer('g');
    s.ajouterConsumer('g');
    expect(g.consumers.map((c) => c.partitions)).toEqual([[0], [1], [2], []]);
    expect(s.mesurer('inactifs', 'g')).toBe(1);
    expect(s.mesurer('rebalances', 'g')).toBe(4);
    s.retirerConsumer('g', 1);
    expect(g.consumers.map((c) => [c.num, c.partitions])).toEqual([
      [2, [0]],
      [3, [1]],
      [4, [2]],
    ]);
  });

  it('les groupes initiaux ne comptent pas de rééquilibrage', () => {
    const s = new KafkaSim({ groupes: [{ nom: 'g', consumers: 2 }] });
    expect(s.mesurer('consumers', 'g')).toBe(2);
    expect(s.mesurer('rebalances', 'g')).toBe(0);
  });

  it('calcule lus / lag par groupe, indépendamment', () => {
    const s = new KafkaSim({
      partitions: 2,
      groupes: [
        { nom: 'a', consumers: 1 },
        { nom: 'b', consumers: 2 },
      ],
    });
    for (let i = 0; i < 4; i++) s.produire(null, `m${i}`);
    expect(s.mesurer('lag', 'a')).toBe(4);
    expect(s.lire('a')).toBe(1); // un seul consumer → un message
    expect(s.lire('b')).toBe(2); // deux consumers → deux messages
    expect(s.mesurer('lus', 'a')).toBe(1);
    expect(s.mesurer('lag', 'a')).toBe(3);
    expect(s.toutLire('a')).toBe(3);
    expect(s.mesurer('lag', 'a')).toBe(0);
    expect(s.mesurer('lag', 'b')).toBe(2);
    expect(s.mesurer('lag', 'inconnu')).toBe(0);
  });

  it('un groupe sans consumer ne lit rien', () => {
    const s = new KafkaSim({ groupes: [{ nom: 'g', consumers: 0 }] });
    s.produire(null, 'x');
    expect(s.toutLire('g')).toBe(0);
    expect(s.mesurer('lag', 'g')).toBe(1);
  });

  it('élit un nouveau leader parmi l’ISR quand un broker s’arrête', () => {
    const s = new KafkaSim({ partitions: 3, brokers: 3 });
    expect(s.partitions.map((p) => p.replicas)).toEqual([
      [1, 2, 3],
      [2, 3, 1],
      [3, 1, 2],
    ]);
    s.arreterBroker(1);
    expect(s.partitions[0].leader).toBe(2);
    expect(s.partitions[0].isr).toEqual([2, 3]);
    expect(s.mesurer('leaders-changes', '')).toBe(1);
    expect(s.mesurer('brokers-actifs', '')).toBe(2);
    s.relancerBroker(1);
    expect(s.partitions[0].isr).toEqual([1, 2, 3]);
    expect(s.partitions[0].leader).toBe(2); // pas de retour automatique au leader préféré
  });

  it('met une partition hors ligne sans réplica synchronisé, et refuse d’y écrire', () => {
    const s = new KafkaSim({ partitions: 2, brokers: 1 });
    s.arreterBroker(1);
    expect(s.partitions.every((p) => p.leader === null)).toBe(true);
    expect(s.produire('client-1', 'x')).toBeNull();
    expect(s.produire(null, 'x')).toBeNull();
    s.relancerBroker(1);
    expect(s.partitions[0].leader).toBe(1);
    expect(s.produire(null, 'x')).not.toBeNull();
  });

  it('évalue les vérifications du contrat', () => {
    const s = new KafkaSim({ groupes: [{ nom: 'facturation', consumers: 0 }] });
    for (let i = 0; i < 3; i++) s.produire('client-1', 'x');
    expect(s.verifier('cle client-1 >= 3')).toBe(true);
    expect(s.verifier('cle-partitions client-1 == 1')).toBe(true);
    expect(s.verifier('consumers facturation == 2')).toBe(false);
    expect(s.verifier('groupes == 1')).toBe(true);
    expect(s.verifier('messages > 2')).toBe(true);
    expect(s.verifier('messages < 3')).toBe(false);
    expect(s.verifier('lag facturation <= 3')).toBe(true);
    expect(s.verifier('inconnue == 0')).toBe(false);
    expect(s.verifier('n’importe quoi')).toBe(false);
  });

  it('analyse une vérification', () => {
    expect(analyserVerification('cle client-1 >= 3')).toEqual({
      mesure: 'cle',
      arg: 'client-1',
      op: '>=',
      valeur: 3,
    });
    expect(analyserVerification('brokers-actifs==2')).toEqual({
      mesure: 'brokers-actifs',
      arg: '',
      op: '==',
      valeur: 2,
    });
  });
});
