## Ce que fait un producer

Le service commandes de la boutique veut publier chaque commande dans le topic `commandes`. En Java, c'est le rôle d'un **producer** (`KafkaProducer`, ou `KafkaTemplate` avec Spring, vu dans [Spring Kafka](/cours/kafka/03-kafka-en-pratique/02-spring-kafka)).

Pour chaque message, le producer fait quatre choses :

1. **Sérialiser** la clé et la valeur : transformer les objets Java en octets.
2. **Choisir la partition**.
3. **Regrouper** les messages par partition en **lots** (*batches*).
4. **Envoyer** les lots au broker leader de chaque partition, puis attendre son accusé de réception.

## La sérialisation

Kafka ne stocke que des octets. Il ne sait pas ce qu'est une `Commande` Java.

:::definition Sérialisation
**Sérialiser**, c'est transformer un objet en une suite d'octets qu'on peut stocker ou envoyer sur le réseau. **Désérialiser**, c'est l'opération inverse. Le producer sérialise, le consumer désérialise : ils doivent utiliser le **même format**.
:::

Les formats les plus courants :

| Format | Exemple de valeur | Quand l'utiliser |
|---|---|---|
| Texte (`StringSerializer`) | `client-1` | les clés, des messages simples |
| JSON | `{"id":"cmd-1","produit":"clavier","quantite":1}` | lisible, facile à déboguer : le format de ce cours |
| Avro, Protobuf | octets binaires + schéma | gros volumes, contrat strict entre équipes |

La commande `cmd-1` sérialisée en JSON occupe 67 octets (en UTF-8) :

```text
{"id":"cmd-1","client":"client-1","produit":"clavier","quantite":1}
```

:::warning Changer le format casse les consumers
Si le producer renomme le champ `quantite` en `qte`, les consumers qui attendent `quantite` liront 0 ou planteront. Le format des messages est un **contrat** entre producer et consumers : on le fait évoluer avec précaution (ajouter des champs plutôt que renommer).
:::

## Le choix de la partition

C'est le **partitionneur** du producer qui choisit, avant l'envoi :

| Cas | Partition choisie |
|---|---|
| Partition imposée par le code | celle-là |
| Message **avec clé** | `murmur2(clé) modulo nombre de partitions` : toujours la même pour une clé (voir [la leçon précédente](/cours/kafka/01-fondamentaux/02-topics-partitions-offsets#la-cle-decide-de-la-partition)) |
| Message **sans clé** | le producer remplit un lot pour une partition, puis passe à une autre (*sticky partitioner*) : sur la durée, toutes les partitions reçoivent à peu près autant de messages |

:::note Le simulateur simplifie
Sans clé, le simulateur du cours envoie chaque message dans la partition suivante (0, 1, 2, 0, 1…). Le vrai client Java « colle » à une partition le temps d'un lot, c'est plus efficace. Le résultat est le même sur la durée : une répartition équilibrée, sans ordre garanti.
:::

## Les lots : linger.ms et batch.size

Envoyer chaque message seul sur le réseau coûterait cher. Le producer garde donc les messages quelques instants et les envoie **par lots**, un lot par partition.

| Réglage | Défaut (client Kafka 4.4) | Rôle |
|---|---:|---|
| `linger.ms` | 5 | temps d'attente maximal avant d'envoyer un lot, en millisecondes |
| `batch.size` | 16384 | taille maximale d'un lot, en octets (16 Kio) |
| `compression.type` | `none` | compression des lots : `gzip`, `snappy`, `lz4`, `zstd` |

Un lot part dès qu'il est plein **ou** que `linger.ms` est écoulé. Augmenter `linger.ms` donne de plus gros lots (meilleur débit) au prix d'un peu d'attente.

Ces valeurs sont celles affichées par une application Spring Boot 4.2 au démarrage de son producer, dans le bloc `ProducerConfig values`.

## Les acks : quand l'écriture est-elle réussie ?

Le broker leader répond au producer par un **accusé de réception** (*acknowledgment*, ou *ack*). Le réglage `acks` dit **quand** il répond :

| `acks` | Le leader répond… | Risque |
|---|---|---|
| `0` | il ne répond pas du tout | message perdu sans que personne le sache |
| `1` | dès qu'il a écrit le message sur **son** disque | perdu si le leader tombe avant que les followers l'aient copié |
| `all` (ou `-1`) | quand **tous les ISR** ont le message | le plus sûr ; c'est le **défaut** |

Dans les logs d'une application Spring Boot, tu verras `acks = -1` : c'est la même chose que `all`.

`acks=all` va de pair avec un réglage du topic, `min.insync.replicas` : le nombre minimal de copies à jour pour accepter une écriture. On le détaille dans [les garanties de livraison](/cours/kafka/02-produire-consommer/03-garanties-livraison).

## Les nouvelles tentatives et l'idempotence

Si l'envoi échoue (réseau coupé, changement de leader), le producer **réessaie** tout seul : `retries` vaut 2147483647 par défaut (c'est-à-dire « sans limite »), dans la limite de `delivery.timeout.ms` (120 000 ms, soit 2 minutes).

Mais réessayer crée un risque de **doublon** : si le broker a bien écrit le message mais que sa réponse s'est perdue, le producer renvoie un message déjà écrit.

:::definition Producer idempotent
Une opération est **idempotente** quand la faire deux fois donne le même résultat que la faire une fois. Un **producer idempotent** numérote ses messages ; le broker repère un numéro déjà reçu et ignore le doublon. Activé par défaut (`enable.idempotence = true`) : au démarrage, le client affiche `Instantiated an idempotent producer.`
:::

## Envoyer : asynchrone par défaut

L'envoi d'un message ne bloque pas : `send()` rend la main tout de suite et le résultat arrive plus tard. Avec Spring, `kafkaTemplate.send(...)` renvoie un `CompletableFuture` ; on peut attendre le résultat avec `.join()` pour connaître la partition et l'offset du message :

```java
var resultat = kafka.send("commandes", commande.client(), commande).join();
var meta = resultat.getRecordMetadata();
// meta.partition() -> 0, meta.offset() -> 0 pour la première commande de client-1
```

Attendre chaque envoi est plus lent mais plus simple à comprendre. Tu écriras ce code dans [le TP Spring Kafka](/cours/kafka/03-kafka-en-pratique/02-spring-kafka).

## TP

:::kafka TP : avec ou sans clé
Observe comment le producer répartit les messages selon qu'ils ont une clé ou non.

@topic commandes 3
- [ ] Envoie 3 messages **sans clé** et regarde dans quelles partitions ils arrivent | messages >= 3
- [ ] Envoie 2 messages avec la clé `alice` | cle alice >= 2
- [ ] Envoie 2 messages avec la clé `bob` | cle bob >= 2
- [ ] `alice` et `bob` sont deux clés différentes, et pourtant… elles tombent dans la même partition, la 0 | partition 0 >= 4
:::

## QCM

:::quiz Les producers
? Que fait la sérialisation ?
- [ ] Elle chiffre le message
- [x] Elle transforme un objet en octets
- [ ] Elle choisit la partition
> Kafka ne stocke que des octets ; le producer sérialise, le consumer désérialise.

? Quelle est la valeur par défaut de `acks` dans les clients Kafka récents ?
- [ ] `0`
- [ ] `1`
- [x] `all`
> Elle s'affiche `acks = -1` dans les logs, ce qui revient au même.

? Avec `acks=1`, dans quel cas un message confirmé peut-il être perdu ?
- [ ] Jamais
- [x] Si le leader tombe avant que les followers l'aient copié
- [ ] Si le consumer est en panne
> Le leader a confirmé après sa seule écriture ; la copie n'existait pas encore ailleurs.

? Pourquoi le producer regroupe-t-il les messages en lots ?
- [x] Pour envoyer moins de requêtes réseau et augmenter le débit
- [ ] Pour garantir l'ordre entre partitions
- [ ] Pour chiffrer les messages
> Un lot = une requête pour plusieurs messages d'une même partition.

? À quoi sert le producer idempotent ?
- [ ] À envoyer chaque message deux fois par sécurité
- [x] À éviter les doublons quand le producer réessaie un envoi
- [ ] À supprimer les messages lus
:::

## Exercices

:::exercise
1. Quelle est la taille, en octets, de la valeur JSON `{"id":"cmd-1","client":"client-1","produit":"clavier","quantite":1}` ? Vérifie avec `printf '%s' '…' | wc -c`.
2. Une appli de statistiques envoie 50 000 clics par seconde ; perdre quelques clics n'est pas grave. Quels réglages de `acks` et `linger.ms` proposes-tu ?
3. Une appli bancaire envoie des virements. Quels réglages ?
4. Pourquoi deux messages **sans clé** envoyés l'un après l'autre peuvent-ils être lus dans le désordre ?
5. Le producer renomme le champ `produit` en `article`. Que se passe-t-il pour les consumers qui ne sont pas mis à jour ?
:::

:::details Solutions
1. 67 octets : `printf '%s' '{"id":"cmd-1","client":"client-1","produit":"clavier","quantite":1}' | wc -c` affiche `67`. Tous les caractères sont ASCII, donc 1 octet chacun en UTF-8.
2. `acks=1` (ou même `0`) et un `linger.ms` plus grand (20 à 100 ms) pour faire de gros lots, éventuellement avec compression. On privilégie le débit.
3. `acks=all` (le défaut), producer idempotent (le défaut), et côté topic un facteur de réplication de 3 avec `min.insync.replicas=2`. On privilégie la sécurité.
4. Ils peuvent aller dans deux partitions différentes, et l'ordre n'est garanti qu'à l'intérieur d'une partition.
5. Les consumers ne trouvent plus le champ `produit` : selon leur code, ils lisent `null` ou plantent. Il vaut mieux ajouter le champ `article` en gardant `produit` le temps que tous les consumers soient mis à jour.
:::
