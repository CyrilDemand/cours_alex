## Un seul serveur, c'est fragile

Si Kafka tourne sur un seul serveur et que son disque lâche, toutes les commandes en attente sont perdues, et plus aucun service ne peut écrire ni lire. En production, Kafka tourne donc sur **plusieurs serveurs**.

:::definition Broker et cluster
Un **broker** est un serveur Kafka (un programme Java qui tourne sur une machine). Plusieurs brokers reliés entre eux forment un **cluster**. Chaque broker a un numéro, son **id** : 1, 2, 3…
:::

Les partitions d'un topic sont réparties entre les brokers. Avec 3 brokers et un topic à 3 partitions, chaque broker en héberge une : le travail est partagé.

## Les réplicas

Partager ne suffit pas : si le broker 2 tombe, sa partition devient inaccessible. Kafka garde donc **plusieurs copies** de chaque partition, sur des brokers différents.

:::definition Réplica et facteur de réplication
Un **réplica** est une copie d'une partition. Le **facteur de réplication** (*replication factor*) est le nombre de copies de chaque partition. Avec un facteur 3, chaque partition existe sur 3 brokers différents.
:::

Parmi les réplicas d'une partition, un seul a un rôle spécial :

- le **leader** reçoit toutes les écritures des producers et les lectures des consumers ;
- les autres sont des **followers** : ils recopient en continu les nouveaux messages du leader.

Voici un vrai cluster de 3 brokers. On crée le topic `commandes` avec 3 partitions et 3 copies, puis on le décrit :

```bash
kafka-topics.sh --bootstrap-server kafka1:9092 --create --topic commandes \
  --partitions 3 --replication-factor 3
kafka-topics.sh --bootstrap-server kafka1:9092 --describe --topic commandes
```

```text
Created topic commandes.
Topic: commandes	TopicId: W3mM8RT9RnOuHyuJaK4SgQ	PartitionCount: 3	ReplicationFactor: 3	Configs: min.insync.replicas=1
	Topic: commandes	Partition: 0	Leader: 3	Replicas: 3,1,2	Isr: 3,1,2	Elr: 	LastKnownElr: 
	Topic: commandes	Partition: 1	Leader: 1	Replicas: 1,2,3	Isr: 1,2,3	Elr: 	LastKnownElr: 
	Topic: commandes	Partition: 2	Leader: 2	Replicas: 2,3,1	Isr: 2,3,1	Elr: 	LastKnownElr: 
```

Comment lire une ligne, par exemple la partition 0 :

| Colonne | Valeur | Sens |
|---|---|---|
| `Leader` | `3` | le broker 3 est le leader de la partition 0 |
| `Replicas` | `3,1,2` | la partition 0 a une copie sur les brokers 3, 1 et 2 |
| `Isr` | `3,1,2` | les trois copies sont à jour |

Kafka a réparti les leaders : chaque broker est leader d'une partition et follower des deux autres. La charge est équilibrée.

:::info Elr, LastKnownElr
Ces colonnes récentes (Kafka 4) listent des réplicas qui pourraient redevenir leader dans certains cas de panne. Tu peux les ignorer dans ce cours.
:::

## Les ISR : les copies à jour

Un follower peut prendre du retard : broker surchargé, réseau lent, machine arrêtée. Kafka tient donc la liste des copies **à jour**.

:::definition ISR (*In-Sync Replicas*)
Les **ISR** sont les réplicas synchronisés avec le leader (le leader en fait partie). Un follower qui ne suit plus depuis un moment (30 secondes par défaut) est retiré de la liste ; il y revient quand il a rattrapé son retard.
:::

Seul un réplica de la liste ISR peut devenir leader : c'est ce qui évite de perdre des messages quand un leader tombe.

## Quand un broker tombe

Sur le même cluster, on arrête le broker 3 (`docker stop kafka3`), puis on décrit de nouveau le topic :

```text
Topic: commandes	TopicId: W3mM8RT9RnOuHyuJaK4SgQ	PartitionCount: 3	ReplicationFactor: 3	Configs: min.insync.replicas=1
	Topic: commandes	Partition: 0	Leader: 1	Replicas: 3,1,2	Isr: 1,2	Elr: 	LastKnownElr: 
	Topic: commandes	Partition: 1	Leader: 1	Replicas: 1,2,3	Isr: 1,2	Elr: 	LastKnownElr: 
	Topic: commandes	Partition: 2	Leader: 2	Replicas: 2,3,1	Isr: 2,1	Elr: 	LastKnownElr: 
```

Ce qui a changé :

- La partition 0 avait pour leader le broker 3. Kafka a **élu un nouveau leader** parmi les ISR restants : le broker 1.
- Le broker 3 a disparu de toutes les listes ISR. Il reste dans `Replicas` : c'est toujours là que la copie **devrait** être.
- Les producers et les consumers se reconnectent tout seuls au nouveau leader. On a pu écrire un message juste après sans erreur.

On relance le broker 3 (`docker start kafka3`). Il rattrape son retard, puis revient dans les ISR :

```text
	Topic: commandes	Partition: 0	Leader: 1	Replicas: 3,1,2	Isr: 1,2,3	Elr: 	LastKnownElr: 
	Topic: commandes	Partition: 1	Leader: 1	Replicas: 1,2,3	Isr: 1,2,3	Elr: 	LastKnownElr: 
	Topic: commandes	Partition: 2	Leader: 2	Replicas: 2,3,1	Isr: 1,2,3	Elr: 	LastKnownElr: 
```

Le broker 1 reste leader de la partition 0 pour l'instant. Kafka rééquilibre les leaders plus tard, tout seul (vérification toutes les 5 minutes par défaut), pour rendre la partition 0 à son leader « préféré », le premier de la liste `Replicas`.

:::tip Combien de pannes peut-on encaisser ?
Avec un facteur de réplication de 3, une partition reste disponible tant qu'il reste au moins une copie à jour. C'est la valeur conseillée en production. Sur ton PC, avec un seul broker, le facteur ne peut être que 1 : aucune copie de secours.
:::

## Qui organise tout ça ? KRaft

Il faut bien quelqu'un pour savoir quels brokers sont vivants, qui est leader de quelle partition, quels topics existent. C'est le rôle des **contrôleurs**.

:::definition KRaft
**KRaft** (*Kafka Raft*) est le mode de fonctionnement où des brokers jouent aussi le rôle de **contrôleur** : ils gardent les métadonnées du cluster (topics, partitions, leaders) et se mettent d'accord entre eux grâce à l'algorithme de consensus **Raft**.
:::

Pendant longtemps, Kafka avait besoin d'un second logiciel, **ZooKeeper**, pour ce travail. Depuis **Kafka 4.0** (2025), ZooKeeper n'est plus pris en charge : tout se fait en KRaft. Si tu lis un vieux tutoriel avec un conteneur `zookeeper`, il est dépassé.

Dans le `docker-compose.yml` du [TP sur ton PC](/cours/kafka/03-kafka-en-pratique/01-installer-kafka), tu verras ces lignes : le broker unique y est à la fois broker et contrôleur.

```yaml
KAFKA_NODE_ID: 1
KAFKA_PROCESS_ROLES: broker,controller
```

## TP

:::kafka TP : un broker tombe en panne
Le cluster a 3 brokers et le topic `commandes` a 3 partitions, chacune copiée sur 3 brokers. Dans le simulateur, observe le leader de chaque partition, puis provoque des pannes.

@topic commandes 3
@brokers 3
- [ ] Envoie au moins 3 commandes | messages >= 3
- [ ] Arrête un broker qui est leader d'une partition : un nouveau leader est élu | leaders-changes >= 1
- [ ] Envoie encore 2 commandes : le topic fonctionne toujours | messages >= 5
- [ ] Arrête un deuxième broker : il ne reste qu'un broker actif | brokers-actifs == 1
:::

## QCM

:::quiz Brokers et réplication
? Un topic a un facteur de réplication de 3. Que cela veut-il dire ?
- [ ] Chaque message est envoyé 3 fois au consumer
- [x] Chaque partition existe en 3 copies, sur 3 brokers différents
- [ ] Le topic a 3 partitions
> Le nombre de partitions et le facteur de réplication sont deux réglages différents.

? Qui reçoit les écritures des producers pour une partition ?
- [x] Le leader de la partition
- [ ] Tous les réplicas en même temps
- [ ] Le follower le moins chargé
> Les followers recopient ensuite les messages depuis le leader.

? Le leader d'une partition tombe. Parmi quels réplicas Kafka choisit-il le nouveau leader ?
- [ ] N'importe lequel
- [x] Parmi les ISR, les copies à jour
- [ ] Le broker qui a l'id le plus petit
> Choisir une copie en retard ferait perdre des messages.

? À quoi servait ZooKeeper ?
- [ ] À stocker les messages des topics
- [x] À gérer les métadonnées du cluster, remplacé par KRaft depuis Kafka 4.0
- [ ] À compresser les messages
:::

## Exercices

:::exercise
1. Un cluster a 3 brokers. Peut-on créer un topic avec un facteur de réplication de 4 ? Pourquoi ?
2. Dans la sortie ci-dessous, quel broker est en retard ou arrêté ?
   ```text
   Topic: paiements	Partition: 0	Leader: 2	Replicas: 2,3,1	Isr: 2,1
   ```
3. Sur ton PC, avec un seul broker, tu lances `--replication-factor 3`. Que va-t-il se passer ?
4. Le broker 2 tombe. Il était leader de la partition 2 (`Replicas: 2,3,1`, `Isr: 2,3,1`). Quels brokers peuvent devenir leader ?
:::

:::details Solutions
1. Non. Les copies d'une partition doivent être sur des brokers **différents** : avec 3 brokers, on ne peut avoir que 3 copies au plus.
2. Le broker 3 : il est dans `Replicas` mais pas dans `Isr`.
3. Kafka refuse de créer le topic : il n'y a qu'un broker disponible pour 3 copies (`InvalidReplicationFactorException`).
4. Le broker 3 ou le broker 1, qui sont dans les ISR.
:::
