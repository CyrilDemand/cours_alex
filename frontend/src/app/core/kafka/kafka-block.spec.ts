import { describe, expect, it } from 'vitest';
import { MarkdownService } from '../markdown.service';
import { parseKafka } from './kafka-parse';
import { KafkaSim } from './kafka-sim';
import { verifierEtapes } from './kafka-block';

const SOURCE = [
  ':::kafka TP : la clé décide de la partition',
  'Intro.',
  '',
  '@topic commandes 3',
  '@brokers 3',
  '@groupe facturation 0',
  '@groupe stock',
  '- [ ] Envoie 3 messages avec la clé `client-1` | cle client-1 >= 3',
  '- [ ] Vérifie la partition | cle-partitions client-1 == 1',
  '- [ ] Ajoute 2 consumers au groupe `facturation` | consumers facturation == 2',
  '- [ ] Fais tout lire au groupe | lag facturation == 0',
  '- [ ] Étape non vérifiée',
  ':::',
].join('\n');

describe(':::kafka', () => {
  it('analyse les directives et les étapes', () => {
    const b = parseKafka(SOURCE.split('\n').slice(1, -1).join('\n'));
    expect(b.intro).toBe('Intro.');
    expect(b.config).toEqual({
      topic: 'commandes',
      partitions: 3,
      brokers: 3,
      groupes: [
        { nom: 'facturation', consumers: 0 },
        { nom: 'stock', consumers: 0 },
      ],
    });
    expect(b.steps[0]).toEqual({
      text: 'Envoie 3 messages avec la clé `client-1`',
      check: 'cle client-1 >= 3',
    });
    expect(b.steps[4].check).toBe('');
  });

  it('a une configuration par défaut', () => {
    expect(parseKafka('- [ ] X | messages >= 1').config).toEqual({
      topic: 'commandes',
      partitions: 3,
      brokers: 1,
      groupes: [],
    });
  });

  it('coche les étapes en direct et affiche le score', () => {
    const div = document.createElement('div');
    div.innerHTML = new MarkdownService().render(SOURCE).html;
    const bloc = div.querySelector<HTMLElement>('[data-kafka]')!;
    expect(bloc.querySelector('.labo-title-text')?.textContent).toBe(
      'TP : la clé décide de la partition',
    );
    expect(bloc.querySelector('[data-kafka-score]')?.textContent).toBe('0 / 4 étapes');
    const config = JSON.parse(bloc.dataset['config']!);
    expect(config.brokers).toBe(3);

    const sim = new KafkaSim(config);
    for (let i = 0; i < 3; i++) sim.produire('client-1', 'x');
    verifierEtapes(bloc, sim);
    const etapes = [...bloc.querySelectorAll('[data-kafka-step]')];
    expect(etapes.map((e) => e.classList.contains('is-ok'))).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    expect(bloc.querySelector('[data-kafka-score]')?.textContent).toBe('2 / 4 étapes');

    sim.ajouterConsumer('facturation');
    sim.ajouterConsumer('facturation');
    sim.toutLire('facturation');
    verifierEtapes(bloc, sim);
    expect(bloc.querySelector('[data-kafka-score]')?.textContent).toBe('4 / 4 étapes');
    expect(bloc.classList.contains('is-done')).toBe(true);
  });
});
