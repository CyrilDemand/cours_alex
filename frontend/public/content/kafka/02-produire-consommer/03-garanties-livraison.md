## Perdu ou en double ?

Le service stock traite une commande, puis l'application plante. Au redémarrage, deux questions :

- La commande a-t-elle été **perdue** (jamais traitée) ?
- A-t-elle été **traitée deux fois** (stock retiré deux fois) ?

La réponse dépend d'un seul détail : **l'ordre entre le traitement et le commit de l'offset**. Kafka propose trois niveaux de garantie.

| Garantie | En anglais | Perte possible ? | Doublon possible ? |
|---|---|:---:|:---:|
| Au plus une fois | *at-most-once* | oui | non |
| Au moins une fois | *at-least-once* | non | oui |
| Exactement une fois | *exactly-once* | non | non |

## Au plus une fois : commit, puis traitement

```text
1. poll        → reçoit cmd-7 (offset 7)
2. commit 8    → « j'ai lu jusqu'à 7 »
3. traitement  → PLANTAGE avant la fin
4. redémarrage → reprend à l'offset 8 : cmd-7 n'est jamais traitée
```

Le message est **perdu** pour ce groupe. C'est ce qui peut arriver avec le commit automatique toutes les 5 secondes : le commit peut tomber avant la fin du traitement.

Acceptable pour des données sans importance (statistiques de clics, mesures de capteurs).

## Au moins une fois : traitement, puis commit

```text
1. poll        → reçoit cmd-7 (offset 7)
2. traitement  → stock clavier : 10 → 9
3. commit 8    → PLANTAGE avant le commit
4. redémarrage → reprend à l'offset 7 : cmd-7 est traitée une 2ᵉ fois (9 → 8)
```

Rien n'est perdu, mais le message peut être traité **deux fois**. C'est le comportement de **Spring Kafka** par défaut : il commite après que ta méthode `@KafkaListener` a fini.

:::tip La solution courante : au moins une fois + consumer idempotent
En pratique, on choisit « au moins une fois », et on écrit un consumer **idempotent** : traiter deux fois le même message a le même effet que le traiter une fois.
:::

## Écrire un consumer idempotent

Le service stock reçoit `cmd-7` deux fois. Comment ne retirer le stock qu'une fois ? On **retient les identifiants** des commandes déjà traitées :

```java
private final Set<String> dejaTraitees = ConcurrentHashMap.newKeySet();

@KafkaListener(topics = "commandes", groupId = "stock")
public void traiter(Commande commande) {
  if (!dejaTraitees.add(commande.id())) {
    log.info("Commande {} déjà traitée, ignorée", commande.id());
    return;
  }
  retirerDuStock(commande.produit(), commande.quantite());
}
```

`Set.add` renvoie `false` si l'élément était déjà présent. Ici l'ensemble est en mémoire, donc perdu au redémarrage : dans une vraie application, on le stocke en base de données, idéalement **dans la même transaction** que la mise à jour du stock (par exemple une table `commandes_traitees` avec l'id en clé primaire, voir le cours [Bases de données](/cours/bases-de-donnees)).

Autres façons d'être idempotent :

| Au lieu de… | Écrire… |
|---|---|
| « retire 1 clavier » | « le stock de clavier vaut maintenant 9 » (une valeur absolue) |
| `INSERT` d'une facture | `INSERT` avec l'id de commande en clé primaire : le doublon est refusé |
| envoyer un mail à chaque message | noter « mail envoyé pour cmd-7 » et vérifier avant d'envoyer |

## Exactement une fois

Kafka sait faire « exactement une fois » dans un cas précis : quand on **lit** dans Kafka et qu'on **écrit** dans Kafka. Il faut alors :

- un producer **idempotent** (actif par défaut) : pas de doublon dû aux nouvelles tentatives ;
- des **transactions** Kafka : l'écriture des messages produits et le commit des offsets lus réussissent ou échouent **ensemble** ;
- des consumers en `isolation.level=read_committed`, pour ne pas voir les messages d'une transaction annulée (le défaut est `read_uncommitted`).

:::warning Pas de magie au-delà de Kafka
Dès que ton consumer agit **en dehors** de Kafka (base de données, mail, appel HTTP), les transactions Kafka ne suffisent plus : un mail envoyé ne peut pas être « annulé ». Il faut revenir à « au moins une fois + consumer idempotent ».
:::

## Ne rien perdre côté producer

La garantie commence à l'écriture. Côté producer et topic, trois réglages travaillent ensemble :

| Réglage | Où | Valeur sûre |
|---|---|---|
| `acks` | producer | `all` (défaut) |
| `replication.factor` | topic | 3 |
| `min.insync.replicas` | topic | 2 |

:::definition min.insync.replicas
Le nombre **minimal** de copies à jour (ISR) pour qu'une écriture avec `acks=all` soit acceptée. Sa valeur par défaut est 1. Avec 3 copies et `min.insync.replicas=2`, un message confirmé est toujours sur au moins 2 brokers.
:::

Expérience sur un vrai cluster de 3 brokers : topic `paiements` avec 3 copies et `min.insync.replicas=2`. On arrête deux brokers : il ne reste qu'une copie à jour.

```text
Topic: paiements	TopicId: 6XsNMmenSnypVTQSWYILuw	PartitionCount: 1	ReplicationFactor: 3	Configs: min.insync.replicas=2
	Topic: paiements	Partition: 0	Leader: 1	Replicas: 2,3,1	Isr: 1	Elr: 2	LastKnownElr: 
```

Un producer en `acks=all` est **refusé** :

```text
[2026-12-05 23:26:02,256] ERROR Error when sending message to topic paiements with key: null, value: 10 bytes with error: (org.apache.kafka.clients.producer.internals.ErrorLoggingCallback)
org.apache.kafka.common.errors.NotEnoughReplicasException: Messages are rejected since there are fewer in-sync replicas than required.
```

Kafka préfère refuser l'écriture plutôt que de confirmer un message qui n'existerait qu'en un seul exemplaire. Le producer reçoit une erreur et peut prévenir l'utilisateur ou réessayer plus tard. Avec `acks=1`, le même envoi a été accepté sans erreur… avec le risque de perte si le dernier broker tombe à son tour.

## Récapitulatif

| Je veux… | Je fais… |
|---|---|
| ne perdre aucune commande | `acks=all`, 3 copies, `min.insync.replicas=2`, commit **après** traitement |
| ne pas retirer deux fois le stock | consumer idempotent (ids déjà traités, valeurs absolues, clés primaires) |
| exactement une fois de Kafka à Kafka | producer idempotent + transactions + `read_committed` |

## QCM

:::quiz Garanties de livraison
? Le consumer commite l'offset **avant** de traiter le message. Quelle garantie obtient-on ?
- [x] Au plus une fois
- [ ] Au moins une fois
- [ ] Exactement une fois
> Un plantage entre le commit et le traitement fait perdre le message.

? Quel est le comportement par défaut d'un `@KafkaListener` Spring ?
- [ ] Au plus une fois
- [x] Au moins une fois
- [ ] Exactement une fois
> Spring commite après le traitement : un message peut être retraité après un plantage.

? Lesquels de ces traitements sont idempotents ? (plusieurs réponses)
- [ ] `stock = stock - 1`
- [x] `stock = 9`
- [x] `INSERT` d'une facture dont l'id de commande est la clé primaire
- [ ] Envoyer un SMS
> Les deux autres changent le résultat à chaque répétition.

? Un topic a 3 copies et `min.insync.replicas=2`. Deux brokers tombent. Que se passe-t-il pour un producer en `acks=all` ?
- [ ] Ses messages sont acceptés et copiés plus tard
- [x] Ses écritures sont refusées (`NotEnoughReplicasException`)
- [ ] Il bascule tout seul en `acks=1`
:::

## Exercices

:::exercise
1. Pour chaque cas, choisis la garantie et justifie : (a) compter les visites d'une page, (b) débiter un compte bancaire, (c) envoyer un mail de confirmation.
2. Le service notifications reçoit deux fois `cmd-12` après un redémarrage. Propose une façon d'éviter le double mail.
3. Pourquoi `min.insync.replicas=3` avec un facteur de réplication de 3 est-il une mauvaise idée ?
4. Réécris le traitement « ajouter 10 points de fidélité au client » pour qu'il soit idempotent.
:::

:::details Solutions
1. (a) Au plus une fois suffit : perdre une visite n'est pas grave, et c'est le plus rapide. (b) Au moins une fois avec un traitement idempotent (id de l'opération en clé primaire), ou exactement une fois si tout reste dans Kafka : on ne doit ni perdre ni doubler. (c) Au moins une fois + mémoriser les mails déjà envoyés : mieux vaut un mail en double que pas de mail, et la mémoire des envois évite la plupart des doublons.
2. Enregistrer l'id des commandes déjà notifiées (en base) et vérifier avant d'envoyer ; ignorer `cmd-12` si elle y est déjà.
3. Il suffit qu'**un seul** broker tombe (ou soit en maintenance) pour que toutes les écritures soient refusées. Avec 2, on encaisse une panne tout en gardant deux copies de chaque message.
4. Mémoriser les commandes déjà récompensées : si l'id de la commande est déjà dans la table `points_attribues` (clé primaire), ne rien faire ; sinon, ajouter les points et l'id dans la même transaction.
:::
