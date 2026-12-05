import { Component, signal } from '@angular/core';
import { KafkaSimulator } from '../../core/kafka/kafka-simulator';
import { KafkaConfig } from '../../core/kafka/kafka-sim';

/** Outil : simulateur Kafka libre (topic, partitions, consumer groups, brokers). */
@Component({
  selector: 'app-simulateur-kafka-page',
  imports: [KafkaSimulator],
  templateUrl: './simulateur-kafka.html',
  styleUrl: './simulateur-kafka.scss',
})
export class SimulateurKafkaPage {
  protected readonly partitions = signal(3);
  protected readonly brokers = signal(3);
  protected readonly config = signal<KafkaConfig>({
    topic: 'commandes',
    partitions: 3,
    brokers: 3,
    groupes: [{ nom: 'facturation', consumers: 1 }],
  });

  /** Recrée le simulateur avec le nombre de partitions et de brokers choisi. */
  protected appliquer(event: Event): void {
    event.preventDefault();
    this.config.set({
      ...this.config(),
      partitions: this.partitions(),
      brokers: this.brokers(),
    });
  }
}
