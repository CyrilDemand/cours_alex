## Un consumer lit en boucle

Un **consumer** ne reçoit pas les messages tout seuls : c'est lui qui les **demande** au broker, en boucle. Chaque demande s'appelle un `poll` (« sonder »).

```java
while (true) {
  var messages = consumer.poll(Duration.ofMillis(500)); // jusqu'à 500 messages par défaut
  for (var message : messages) {
    traiter(message.value());
  }
  // puis : enregistrer jusqu'où on a lu (le commit, voir plus bas)
}
```

Avec Spring, tu n'écris pas cette boucle : `@KafkaListener` la fait pour toi et appelle ta méthode pour chaque message (voir [Spring Kafka](/cours/kafka/03-kafka-en-pratique/02-spring-kafka)).

:::info Pourquoi « tirer » plutôt que « pousser » ?
Comme c'est le consumer qui demande, il ne reçoit jamais plus qu'il ne peut traiter. Un consumer lent prend du retard, mais il n'est pas noyé sous les messages.
:::

## Le consumer group

Pendant les soldes, un seul consumer du service stock n'arrive plus à suivre. On lance donc **plusieurs copies** du service stock. Il ne faut pas que chaque copie traite toutes les commandes (le stock serait retiré deux fois !) : elles doivent **se partager** le travail.

:::definition Consumer group
Un **consumer group** est un ensemble de consumers qui lisent un topic **ensemble** et se partagent ses partitions. Chaque groupe a un nom, son `group.id` (par exemple `stock`). Dans un groupe, **chaque partition est lue par un seul consumer à la fois**.
:::

Avec le topic `commandes` (3 partitions) :

| Consumers dans le groupe `stock` | Répartition |
|---:|---|
| 1 | C1 lit les partitions 0, 1 et 2 |
| 2 | C1 lit 0 et 1, C2 lit 2 |
| 3 | C1 lit 0, C2 lit 1, C3 lit 2 |
| 4 | C1 lit 0, C2 lit 1, C3 lit 2, **C4 ne fait rien** |

:::warning Pas plus de consumers que de partitions
Une partition n'est jamais partagée entre deux consumers d'un même groupe. Au-delà du nombre de partitions, les consumers en trop restent **inactifs**. Le nombre de partitions fixe donc le nombre maximal de consumers utiles dans un groupe.
:::

Vérifié sur un vrai Kafka : 4 consumers dans le groupe `demo` sur le topic `commandes` à 3 partitions. La colonne `#PARTITIONS` montre que l'un d'eux n'a rien :

```bash
kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group demo --members
```

```text
GROUP           CONSUMER-ID                                           HOST            CLIENT-ID        #PARTITIONS     
demo            console-consumer-83015175-3e70-42fd-9150-b5a54d8c1932 /127.0.0.1      console-consumer 1               
demo            console-consumer-4fe31f19-b157-4302-a549-96f44da0337b /127.0.0.1      console-consumer 1               
demo            console-consumer-e757b73a-4e5c-4929-932b-44f2d41722d2 /127.0.0.1      console-consumer 0               
demo            console-consumer-dd915949-e9c5-490f-851a-974f3aac04bc /127.0.0.1      console-consumer 1               
```

## Plusieurs groupes : chacun lit tout

Les services stock et notifications ont chacun **leur** groupe (`stock` et `notifications`). Les groupes sont indépendants : **chaque groupe reçoit tous les messages** du topic.

```text
                       topic « commandes »
                  ┌────────┬────────┬────────┐
                  │ part 0 │ part 1 │ part 2 │
                  └────────┴────────┴────────┘
groupe stock :        C1        C1       C2         (se partagent les partitions)
groupe notifications: N1        N1       N1         (lit tout, seul)
```

| Tu veux… | Alors… |
|---|---|
| que plusieurs copies d'un service **se partagent** le travail | même `group.id` |
| que plusieurs services différents reçoivent **tous** les messages | un `group.id` par service |

## Le rééquilibrage

Quand un consumer rejoint ou quitte le groupe (démarrage, arrêt, plantage), les partitions sont redistribuées : c'est un **rééquilibrage** (*rebalance*).

:::definition Rééquilibrage
Un **rééquilibrage** est la nouvelle répartition des partitions entre les consumers d'un groupe. Il est déclenché par l'arrivée ou le départ d'un consumer, ou par l'ajout de partitions au topic. C'est un broker, le **coordinateur** du groupe, qui l'organise.
:::

Par défaut, le client Java utilise la stratégie **range** : il trie les partitions et les découpe en tranches consécutives. Avec 2 consumers et 3 partitions, le premier reçoit 0 et 1, le second 2. C'est ce qu'affiche un vrai Kafka avec deux consumers dans le groupe `facturation` :

```text
GROUP           COORDINATOR (ID)          ASSIGNMENT-STRATEGY  STATE                #MEMBERS
facturation     localhost:9092  (1)       range                Stable               2
```

Dans une application Spring Boot, les logs montrent chaque rééquilibrage. Quand une seconde copie de l'application démarre, la première lâche ses partitions puis en récupère une partie :

```text
stock: partitions revoked: [commandes-0, commandes-1, commandes-2]
stock: partitions assigned: [commandes-2]
```

Pendant un rééquilibrage, le groupe concerné ne lit pas : c'est une petite pause, à éviter de déclencher sans arrêt.

:::info Un nouveau protocole
Kafka 4 propose un nouveau protocole de rééquilibrage, plus rapide (KIP-848). Les outils en ligne de commande le signalent par ce message : `The consumer rebalance protocol (KIP-848) is production-ready! Set group.protocol=consumer to try it out.` Le principe (une partition = un consumer du groupe) ne change pas.
:::

## Les offsets commités

Chaque groupe doit retenir, **pour chaque partition**, jusqu'où il a lu. Sinon, après un redémarrage, il ne saurait pas où reprendre.

:::definition Commit d'offset
**Commiter** un offset, c'est enregistrer dans Kafka « le groupe G a traité la partition P jusqu'ici ». Kafka stocke ces positions dans un topic interne, `__consumer_offsets`. L'offset commité est celui du **prochain** message à lire.
:::

Qui commite, et quand ?

- Le client Java seul commite **automatiquement** toutes les 5 secondes (`enable.auto.commit = true`, `auto.commit.interval.ms = 5000`).
- **Spring Kafka** désactive ce mode (tu verras `enable.auto.commit = false` dans les logs) et commite lui-même, après que ta méthode `@KafkaListener` a traité les messages reçus par un `poll`. C'est plus sûr : un message n'est marqué « lu » qu'une fois traité.

## Le lag : le retard d'un groupe

:::definition Lag
Le **lag** d'un groupe sur une partition est le nombre de messages qu'il lui reste à lire : `LOG-END-OFFSET − CURRENT-OFFSET` (offset du prochain message qui sera écrit, moins l'offset commité).
:::

Après avoir tout lu, le groupe `stock` a un lag nul. On envoie ensuite deux commandes (clés `client-4` et `client-5`, qui vont en partitions 0 et 1), sans qu'aucun consumer ne tourne :

```text
Consumer group 'stock' has no active members.

GROUP           TOPIC           PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG             CONSUMER-ID     HOST            CLIENT-ID
stock           commandes       0          2               3               1               -               -               -
stock           commandes       1          2               3               1               -               -               -
stock           commandes       2          1               1               0               -               -               -
```

Le groupe a 1 message de retard sur les partitions 0 et 1. Un lag qui grandit sans cesse est **le** signal d'alerte : le service n'arrive plus à suivre, il faut le réparer ou ajouter des consumers (et donc avoir assez de partitions).

## Un nouveau groupe : depuis le début ou depuis la fin ?

Un groupe qui n'a encore **jamais** commité ne sait pas où commencer. C'est le réglage `auto.offset.reset` qui décide :

| `auto.offset.reset` | Le nouveau groupe commence… |
|---|---|
| `latest` (défaut du client Kafka) | à la fin : il ne lit que les **nouveaux** messages |
| `earliest` | au début : il lit tout l'historique encore présent |

Ce réglage ne sert **qu'une fois**, au tout premier démarrage du groupe. Ensuite, le groupe reprend toujours à son offset commité. Dans le projet Spring de ce cours, on met `earliest`.

## TP

:::kafka TP : se partager les partitions
Le groupe `facturation` a un consumer, le groupe `stock` aucun. Fais grandir le groupe `facturation` et observe les rééquilibrages.

@topic commandes 3
@groupe facturation 1
@groupe stock 0
- [ ] Envoie au moins 6 commandes | messages >= 6
- [ ] Ajoute un deuxième consumer au groupe `facturation` | consumers facturation >= 2
- [ ] Observe le rééquilibrage : les partitions ont été redistribuées | rebalances facturation >= 1
- [ ] Monte à 4 consumers : l'un d'eux reste inactif | inactifs facturation >= 1
- [ ] Fais lire tous les messages au groupe `facturation` | lus facturation >= 6
- [ ] Ajoute un consumer au groupe `stock` et lis tout : il reçoit les mêmes messages | lus stock >= 6
:::

## QCM

:::quiz Consumer groups
? Un topic a 4 partitions. Un groupe a 6 consumers. Combien de consumers sont inactifs ?
- [ ] 0
- [x] 2
- [ ] 4
> Une partition par consumer au plus : 4 actifs, 2 inactifs.

? Les services stock et notifications doivent recevoir toutes les commandes. Que faire ?
- [ ] Les mettre dans le même groupe
- [x] Donner à chacun son propre `group.id`
- [ ] Créer un topic par service
> Chaque groupe reçoit tous les messages du topic.

? Qu'est-ce qui déclenche un rééquilibrage ? (plusieurs réponses)
- [x] Un consumer rejoint le groupe
- [x] Un consumer du groupe plante
- [ ] Un producer envoie un message
- [x] On ajoute des partitions au topic
> Envoyer un message ne change pas la répartition des partitions.

? Le groupe `stock` a `CURRENT-OFFSET` 40 et `LOG-END-OFFSET` 55 sur une partition. Quel est son lag ?
- [ ] 40
- [x] 15
- [ ] 55
> 55 − 40 = 15 messages à lire.

? Un groupe existant redémarre après une panne. Où reprend-il ?
- [ ] Au début du topic
- [ ] À la fin du topic
- [x] À ses offsets commités
> `auto.offset.reset` ne sert que pour un groupe sans offset commité.
:::

## Exercices

:::exercise
1. Le topic `commandes` a 3 partitions. Tu lances 5 copies du service stock (même groupe). Combien travaillent vraiment ? Que proposes-tu pour en faire travailler 5 ?
2. Avec la stratégie range, comment sont réparties 6 partitions entre 4 consumers ? (Indice : les premiers consumers reçoivent une partition de plus.)
3. Un nouveau service **statistiques** démarre avec `auto.offset.reset=latest`. Il ne voit aucune des commandes d'hier. Pourquoi ? Que fallait-il mettre ?
4. Explique ce que signifie cette sortie :
   ```text
   GROUP   TOPIC      PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
   stock   commandes  0          120             120             0
   stock   commandes  1          80              310             230
   ```
5. Pourquoi Spring Kafka commite-t-il après le traitement plutôt que toutes les 5 secondes ?
:::

:::details Solutions
1. 3 consumers travaillent (une partition chacun), 2 sont inactifs. Pour en faire travailler 5, il faut au moins 5 partitions : on peut en ajouter (sachant que [les clés changeront de partition](/cours/kafka/01-fondamentaux/02-topics-partitions-offsets#ajouter-des-partitions-deplace-les-cles)).
2. 6 / 4 = 1, reste 2 : les deux premiers consumers reçoivent 2 partitions, les deux autres 1. C1 : 0 et 1 ; C2 : 2 et 3 ; C3 : 4 ; C4 : 5.
3. Un groupe sans offset commité commence à la fin avec `latest` : il ne lit que les messages arrivés après son premier démarrage. Il fallait `earliest` pour relire l'historique encore présent.
4. Sur la partition 0, le groupe est à jour. Sur la partition 1, il a 230 messages de retard : le consumer de cette partition est lent, bloqué ou arrêté.
5. Avec le commit automatique, un offset peut être commité **avant** que le message soit traité ; si l'application plante juste après, ce message ne sera jamais traité. En commitant après le traitement, on ne perd rien (au pire, on traite deux fois : voir [les garanties de livraison](/cours/kafka/02-produire-consommer/03-garanties-livraison)).
:::
