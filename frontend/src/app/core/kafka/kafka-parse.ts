/**
 * Bloc `:::kafka` (simulateur Kafka dans une leçon) : analyse du Markdown, utilisée par
 * MarkdownService. Syntaxe documentée dans docs/CONTENT_GUIDE.md.
 *
 *   :::kafka TP : titre facultatif
 *   Texte d'intro en Markdown (facultatif).
 *
 *   @topic commandes 3        (défaut : commandes 3)
 *   @brokers 3                (défaut : 1)
 *   @groupe facturation 0     (0 à n lignes)
 *   - [ ] Énoncé | cle client-1 >= 3
 *   :::
 *
 * Le séparateur énoncé / vérification suit la même règle que `:::labo` (splitStep).
 */
import { splitStep, LaboStep } from '../labo/labo-parse';
import { CONFIG_DEFAUT, KafkaConfig } from './kafka-sim';

export interface KafkaBlock {
  intro: string;
  config: KafkaConfig;
  steps: LaboStep[];
}

export function parseKafka(body: string): KafkaBlock {
  const intro: string[] = [];
  const steps: LaboStep[] = [];
  const config: KafkaConfig = { ...CONFIG_DEFAUT, groupes: [] };
  for (const line of body.split('\n')) {
    const t = line.trim();
    let m: RegExpExecArray | null;
    if ((m = /^@topic\s+(\S+)(?:\s+(\d+))?\s*$/.exec(t))) {
      config.topic = m[1];
      if (m[2]) config.partitions = Number(m[2]);
    } else if ((m = /^@brokers\s+(\d+)\s*$/.exec(t))) {
      config.brokers = Number(m[1]);
    } else if ((m = /^@groupe\s+(\S+)(?:\s+(\d+))?\s*$/.exec(t))) {
      config.groupes.push({ nom: m[1], consumers: Number(m[2] ?? 0) });
    } else if ((m = /^\s*[-*]\s+\[[ xX]\]\s+(.*)$/.exec(line))) {
      steps.push(splitStep(m[1]));
    } else {
      intro.push(line);
    }
  }
  return { intro: intro.join('\n').trim(), config, steps };
}
