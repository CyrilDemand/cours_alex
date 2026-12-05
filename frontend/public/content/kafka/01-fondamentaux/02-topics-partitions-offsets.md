## Un topic, c'est un journal

Un **topic** ressemble à un cahier où l'on n'écrit qu'**à la fin** : on ajoute des lignes, on ne modifie jamais une ligne déjà écrite, et on n'en insère pas au milieu.

:::definition Journal (log)
Un **journal** (*log* en anglais) est une suite de messages **en ajout seul** (*append-only*) : chaque nouveau message va à la fin. Les messages déjà écrits ne changent plus.
:::

Chaque message reçoit un numéro, dans l'ordre d'arrivée : 0, 1, 2… Ce numéro s'appelle l'**offset**.

```text
topic « commandes » (une seule partition pour l'instant)

offset :   0          1          2          3
        ┌──────────┬──────────┬──────────┬──────────┐
        │ cmd-1    │ cmd-2    │ cmd-3    │ cmd-4    │  ◄── le prochain message aura l'offset 4
        └──────────┴──────────┴──────────┴──────────┘
```

:::definition Offset
L'**offset** est la position d'un message dans sa partition : 0 pour le premier, 1 pour le suivant, etc. Il ne change jamais, et il n'est jamais réutilisé, même quand d'anciens messages sont effacés.
:::

Un consumer lit les messages **dans l'ordre des offsets**. Pour savoir où il en est, il retient le prochain offset à lire, comme un marque-page.

## Les partitions

Un seul journal, sur un seul disque, a ses limites : pendant les soldes, un seul serveur n'arrive plus à suivre. Kafka découpe donc chaque topic en plusieurs **partitions**.

:::definition Partition
Une **partition** est un morceau d'un topic : un journal indépendant, avec ses propres offsets qui commencent à 0. Un topic a une ou plusieurs partitions, numérotées à partir de 0. Elles peuvent être sur des brokers différents.
:::

```text
topic « commandes », 3 partitions

partition 0 :  [0: cmd-1] [1: cmd-3] [2: cmd-6]
partition 1 :  [0: cmd-2] [1: cmd-5]
partition 2 :  [0: cmd-4]
```

Il y a donc **trois** messages d'offset 0 dans ce topic : un par partition. Pour désigner un message de façon unique, il faut le triplet **(topic, partition, offset)**. Spring et les outils Kafka l'écrivent souvent `commandes-2@0` : topic `commandes`, partition 2, offset 0.

Pourquoi découper ?

- **Répartir le stockage et le travail** : chaque partition peut vivre sur un broker différent.
- **Lire à plusieurs** : plusieurs consumers d'un même service se partagent les partitions (on le verra avec les [consumer groups](/cours/kafka/02-produire-consommer/02-consumer-groups)).

## L'ordre n'est garanti que dans une partition

:::warning À retenir
Kafka garantit l'ordre des messages **à l'intérieur d'une partition**. Entre deux partitions, il n'y a **aucun ordre** : un consumer peut lire `cmd-4` (partition 2) avant `cmd-3` (partition 0).
:::

Est-ce grave ? Pour la boutique, l'ordre compte surtout **pour un même client** : si client-1 passe une commande puis l'annule, le service stock doit voir la commande **avant** l'annulation. L'ordre entre client-1 et client-2, lui, n'a pas d'importance.

Il suffit donc que tous les messages d'un même client aillent dans la **même partition**. C'est le rôle de la clé.

## La clé décide de la partition

Chaque message peut avoir une **clé**. Quand il y en a une, le producer calcule la partition ainsi :

```text
partition = hachage(clé) modulo nombre_de_partitions
```

:::definition Fonction de hachage
Une **fonction de hachage** transforme une donnée (ici, les octets de la clé) en un nombre. Elle donne **toujours le même nombre pour la même donnée**. Kafka utilise la fonction **murmur2** sur les octets UTF-8 de la clé. Le **modulo** (reste de la division entière, `%` en Java) ramène ce nombre entre 0 et le nombre de partitions moins 1.
:::

Conséquence : **même clé ⇒ même partition ⇒ ordre garanti** pour cette clé.

Voici les partitions obtenues sur un vrai Kafka (version 4.3) pour le topic `commandes` à 3 partitions, avec le client en clé :

| Clé | Partition (3 partitions) |
|---|---:|
| `client-1` | 0 |
| `client-2` | 1 |
| `client-3` | 2 |
| `client-4` | 0 |
| `client-5` | 1 |

Ces valeurs ont été relevées en envoyant des messages avec `kafka-console-producer.sh`, puis en les relisant avec la partition affichée (tu le feras toi-même dans [le TP sur ton PC](/cours/kafka/03-kafka-en-pratique/01-installer-kafka)) :

```text
Partition:0	Offset:0	client-1	cmd-1 clavier
Partition:0	Offset:1	client-1	cmd-3 écran
Partition:1	Offset:0	client-2	cmd-2 souris
Partition:1	Offset:1	client-2	cmd-5 tapis
Partition:2	Offset:0	client-3	cmd-4 câble
```

Remarque que `client-1` et `client-4` partagent la partition 0 : plusieurs clés peuvent tomber dans la même partition. Ce qui est garanti, c'est qu'**une** clé va toujours au même endroit.

:::info Et sans clé ?
Sans clé, le producer répartit les messages sur toutes les partitions pour équilibrer la charge. Aucun ordre n'est alors garanti entre deux messages. Détails dans [la leçon sur les producers](/cours/kafka/02-produire-consommer/01-producers).
:::

## Ajouter des partitions déplace les clés

On peut **augmenter** le nombre de partitions d'un topic existant, jamais le diminuer. Mais attention : le modulo change. Voici ce qu'a donné le même Kafka après être passé de 3 à 6 partitions, pour de nouveaux messages :

| Clé | Avec 3 partitions | Avec 6 partitions |
|---|---:|---:|
| `client-1` | 0 | 0 |
| `client-2` | 1 | 1 |
| `client-3` | 2 | **5** |
| `client-4` | 0 | **3** |
| `client-5` | 1 | **4** |

Les anciens messages de `client-3` sont restés en partition 2, les nouveaux vont en partition 5. Un consumer peut alors lire un nouveau message de `client-3` avant un ancien : l'ordre par client est cassé.

:::tip Choisir le nombre de partitions dès le départ
Prévois un peu large dès la création du topic (par exemple 6 ou 12 plutôt que 3 si le trafic va grandir), pour ne pas avoir à en ajouter plus tard.
:::

## Ce que contient un message

| Partie | Rôle | Exemple |
|---|---|---|
| Clé | facultative ; choisit la partition | `client-1` |
| Valeur | le contenu de l'événement | `{"id":"cmd-1","produit":"clavier","quantite":1}` |
| En-têtes (*headers*) | métadonnées facultatives, paires nom/valeur | `__TypeId__: fr.cours.boutique.Commande` |
| Horodatage (*timestamp*) | date de création, en millisecondes | `1796512629934` |

Pour Kafka, la clé et la valeur ne sont que des **suites d'octets**. C'est le producer qui transforme un objet en octets (texte, JSON…) et le consumer qui fait l'inverse : c'est la **sérialisation**, vue dans [la leçon sur les producers](/cours/kafka/02-produire-consommer/01-producers). Si tu as suivi le cours d'architecture, tu sais déjà [comment un texte devient des octets en UTF-8](/cours/architecture-ordinateurs/02-texte/02-unicode-utf8).

## TP

:::kafka TP : la clé décide de la partition
Le topic `commandes` a 3 partitions. Envoie des messages **avec une clé** et observe dans quelle partition ils arrivent. Le simulateur calcule la partition avec le même algorithme que Kafka : tu dois retrouver les valeurs du tableau ci-dessus.

@topic commandes 3
- [ ] Envoie 3 commandes avec la clé `client-1` | cle client-1 >= 3
- [ ] Vérifie qu'elles sont toutes dans la même partition (la partition 0) | cle-partitions client-1 == 1
- [ ] Envoie 2 commandes avec la clé `client-2` | cle client-2 >= 2
- [ ] Envoie 2 commandes avec la clé `client-3` : elles remplissent la partition 2 | partition 2 >= 2
- [ ] Envoie une commande avec la clé `client-4` : la partition 0 contient maintenant 4 messages au moins | partition 0 >= 4
:::

## QCM

:::quiz Topics, partitions, offsets
? Un topic a 3 partitions. Combien de messages peuvent avoir l'offset 0 ?
- [ ] Un seul
- [x] Trois, un par partition
- [ ] Aucun, les offsets commencent à 1
> Chaque partition est un journal indépendant qui numérote à partir de 0.

? Que garantit Kafka sur l'ordre des messages ?
- [ ] L'ordre global dans tout le topic
- [x] L'ordre à l'intérieur d'une partition
- [ ] Aucun ordre
> Entre deux partitions, il n'y a pas d'ordre. D'où l'intérêt de la clé.

? Comment s'assurer que toutes les commandes de client-1 sont lues dans l'ordre ?
- [ ] Utiliser un topic à 1 000 partitions
- [x] Mettre l'identifiant du client en clé
- [ ] Ne pas mettre de clé
> Même clé ⇒ même partition ⇒ ordre garanti pour ce client.

? Deux clés différentes peuvent-elles aller dans la même partition ?
- [x] Oui
- [ ] Non, chaque clé a sa partition
> `client-1` et `client-4` vont toutes deux en partition 0 avec 3 partitions.

? On passe un topic de 3 à 6 partitions. Que se passe-t-il ? (plusieurs réponses)
- [x] Certaines clés vont désormais dans une autre partition
- [ ] Les anciens messages sont redistribués
- [x] L'ordre des messages d'une même clé peut être cassé
- [ ] Kafka refuse : on ne peut jamais changer le nombre de partitions
> Les anciens messages ne bougent pas ; seuls les nouveaux suivent le nouveau calcul. On peut augmenter, jamais diminuer.
:::

## Exercices

:::exercise
1. Dans le topic `commandes`, on lit `commandes-1@7`. Que signifie cette notation ?
2. Un topic a 4 partitions. Le hachage d'une clé (après passage en nombre positif) vaut 2 024. Dans quelle partition va le message ?
3. La boutique publie les mouvements de stock dans un topic `stock`. Quelle clé choisir pour que les mouvements d'un même produit restent dans l'ordre ?
4. Un collègue met la **date du jour** en clé de toutes les commandes. Quel problème vois-tu ?
5. Pourquoi un offset n'est-il jamais réutilisé, même quand les vieux messages sont effacés ?
:::

:::details Solutions
1. Le message de la partition 1 du topic `commandes`, à l'offset 7 (le 8ᵉ message de cette partition).
2. 2 024 modulo 4 = 0 (2 024 = 4 × 506) : partition 0.
3. L'identifiant du produit (par exemple `clavier`) : tous les mouvements d'un produit iront dans la même partition, dans l'ordre.
4. Toutes les commandes d'une journée ont la même clé, donc vont dans **la même partition** : une seule partition travaille, les autres restent vides. Il faut une clé avec beaucoup de valeurs différentes (client, commande…) pour bien répartir.
5. Les consumers retiennent leur position par un offset. Si un numéro était réutilisé, un consumer pourrait croire avoir déjà lu un nouveau message. Un offset désigne toujours le même message.
:::
