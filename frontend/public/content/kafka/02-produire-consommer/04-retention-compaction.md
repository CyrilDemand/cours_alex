## Kafka ne garde pas tout pour toujours

Les messages ne sont pas effacés quand on les lit. Mais le disque n'est pas infini : il faut bien les supprimer un jour. Chaque topic a une **politique de nettoyage** (`cleanup.policy`) :

| `cleanup.policy` | Ce que Kafka supprime |
|---|---|
| `delete` (défaut) | les messages trop **vieux** (ou quand le topic devient trop **gros**) |
| `compact` | les anciennes valeurs d'une clé : il ne garde que la **dernière** valeur de chaque clé |

## La rétention par durée ou par taille

:::definition Rétention
La **rétention** est la durée pendant laquelle Kafka garde les messages d'un topic, qu'ils aient été lus ou non.
:::

Les réglages d'un topic, et leurs valeurs par défaut lues sur un vrai Kafka 4.3 avec `kafka-configs.sh --describe --all` :

| Réglage | Défaut | Sens |
|---|---:|---|
| `retention.ms` | 604800000 | durée de vie des messages : 604 800 000 ms = 7 jours |
| `retention.bytes` | -1 | taille maximale **par partition** ; -1 = pas de limite |
| `segment.bytes` | 1073741824 | taille d'un fichier segment : 1 Gio |

```text
  retention.bytes=-1 sensitive=false synonyms={DEFAULT_CONFIG:log.retention.bytes=-1}
  retention.ms=604800000 sensitive=false synonyms={}
  segment.bytes=1073741824 sensitive=false synonyms={DEFAULT_CONFIG:log.segment.bytes=1073741824}
```

Calcul : 7 jours × 24 h × 3 600 s × 1 000 ms = 604 800 000 ms.

Pour garder les commandes un jour seulement (86 400 000 ms) :

```bash
kafka-configs.sh --bootstrap-server localhost:9092 --alter \
  --entity-type topics --entity-name commandes --add-config retention.ms=86400000
```

```text
Completed updating config for topic commandes.
```

:::warning La rétention s'applique aussi aux consumers en retard
Si le service stock est arrêté 8 jours avec une rétention de 7 jours, les messages qu'il n'a pas lus sont **effacés**. À son retour, son offset commité n'existe plus ; il repart selon `auto.offset.reset` (début ou fin de ce qui reste). Surveille le lag !
:::

## Les segments

Sur le disque du broker, une partition n'est pas un seul gros fichier. Elle est découpée en **segments**.

:::definition Segment
Un **segment** est un fichier qui contient une tranche consécutive des messages d'une partition. Kafka écrit toujours dans le dernier segment, le segment **actif**. Quand il atteint `segment.bytes` (ou après `segment.ms`, 7 jours par défaut), Kafka le ferme et en ouvre un nouveau.
:::

Kafka efface des **segments entiers**, jamais un message isolé : un segment est supprimé quand son message le plus récent a dépassé `retention.ms`. Le segment actif n'est jamais effacé ni compacté. Conséquence : des messages peuvent vivre un peu plus longtemps que `retention.ms`.

## La compaction : la dernière valeur de chaque clé

Le service stock publie le stock de chaque produit dans un topic `stock-produits`, avec le produit en clé :

```text
clavier → 12
souris  → 30
clavier → 11
clavier → 10
souris  → 29
```

Un nouveau service qui démarre n'a besoin que du **stock actuel** : `clavier → 10` et `souris → 29`. Les anciennes valeurs ne servent à rien. C'est le cas d'usage de la compaction.

:::definition Topic compacté
Dans un topic **compacté** (`cleanup.policy=compact`), Kafka supprime régulièrement les anciens messages d'une clé quand un message plus récent existe pour cette clé. Il garde **au moins la dernière valeur** de chaque clé, sans limite de durée.
:::

Expérience sur un vrai Kafka. On crée le topic avec des réglages qui forcent une compaction rapide (pour la démonstration seulement) :

```bash
kafka-topics.sh --bootstrap-server localhost:9092 --create --topic stock-produits \
  --partitions 1 --config cleanup.policy=compact --config segment.ms=1000 \
  --config min.cleanable.dirty.ratio=0.01 --config delete.retention.ms=1000
```

On envoie les 5 messages ci-dessus (clé `:` valeur), puis, 3 secondes plus tard, un sixième `ecran:5` pour fermer le segment. Une vingtaine de secondes après, on relit tout le topic depuis le début :

```text
Offset:3	clavier	10
Offset:4	souris	29
Offset:5	ecran	5
Processed a total of 3 messages
```

Les offsets 0, 1 et 2 (`clavier 12`, `souris 30`, `clavier 11`) ont disparu : il ne reste que la dernière valeur de chaque clé. Les offsets restants **n'ont pas changé** : un offset n'est jamais renuméroté.

:::note Pourquoi ces réglages bizarres ?
Par défaut, Kafka ne compacte que les segments fermés, et seulement quand au moins la moitié du topic est « sale » (`min.cleanable.dirty.ratio=0.5`). Sur un petit topic de démonstration, il faudrait attendre des jours. En production, on garde les valeurs par défaut.
:::

## Supprimer une clé : la tombstone

Le clavier n'est plus vendu. Pour faire disparaître la clé `clavier` d'un topic compacté, on envoie un message avec cette clé et une valeur **nulle**.

:::definition Tombstone
Une **tombstone** (pierre tombale) est un message avec une clé et une valeur `null`. Dans un topic compacté, elle annonce « cette clé est supprimée » ; après compaction, Kafka efface les anciennes valeurs de la clé, puis la tombstone elle-même après `delete.retention.ms` (1 jour par défaut).
:::

## Quand utiliser quoi ?

| Topic | Politique | Pourquoi |
|---|---|---|
| `commandes` | `delete`, 7 jours | des événements : chaque commande compte, on n'a besoin que des récents |
| `stock-produits` | `compact` | un état : seule la dernière valeur par produit compte |
| `clients` (adresse, nom…) | `compact` | un nouveau service peut reconstruire toute la liste des clients |
| `__consumer_offsets` | `compact` | Kafka n'a besoin que du dernier offset commité de chaque groupe et partition |

## QCM

:::quiz Rétention et compaction
? Quelle est la rétention par défaut d'un topic ?
- [ ] 1 jour
- [x] 7 jours
- [ ] Pour toujours
> `retention.ms=604800000`, soit 7 jours.

? Un topic compacté contient `a:1`, `b:5`, `a:2`, `a:3`. Que reste-t-il au minimum après compaction ?
- [ ] `a:1` et `b:5`
- [x] `b:5` et `a:3`
- [ ] Seulement `a:3`
> Kafka garde la dernière valeur de chaque clé.

? Après compaction, que deviennent les offsets des messages restants ?
- [ ] Ils sont renumérotés à partir de 0
- [x] Ils ne changent pas
> Dans l'expérience, il restait les offsets 3, 4 et 5.

? Comment supprimer la clé `clavier` d'un topic compacté ?
- [ ] Avec `kafka-topics.sh --delete`
- [x] En envoyant un message de clé `clavier` et de valeur `null`
- [ ] En envoyant la valeur `0`
> C'est une tombstone. `--delete` supprimerait tout le topic.

? Kafka efface les messages trop vieux…
- [ ] un par un, dès qu'ils dépassent la rétention
- [x] par segments entiers, jamais dans le segment actif
:::

## Exercices

:::exercise
1. Quelle valeur de `retention.ms` faut-il pour garder les messages 3 jours ?
2. Un topic a 6 partitions et `retention.bytes=1073741824`. Combien de données au plus le topic peut-il garder (environ), en Gio ?
3. Pour chaque topic, choisis `delete` ou `compact` : (a) les clics des visiteurs, (b) le prix actuel de chaque produit, (c) les paiements.
4. Un topic compacté reçoit `souris:30`, `clavier:12`, `souris:29`, `clavier:null`. Que peut-on lire après une compaction complète (et après `delete.retention.ms`) ?
5. Le service de facturation est en panne depuis 10 jours ; le topic `commandes` a la rétention par défaut. Que se passe-t-il à son redémarrage ?
:::

:::details Solutions
1. 3 × 24 × 3 600 × 1 000 = 259 200 000 ms.
2. `retention.bytes` s'applique **par partition** : 6 × 1 Gio = 6 Gio environ (un peu plus, car Kafka efface par segments entiers).
3. (a) `delete` : ce sont des événements, on n'a pas besoin de tout l'historique. (b) `compact` : seul le dernier prix compte. (c) `delete` (avec une rétention adaptée, ou un archivage ailleurs) : chaque paiement est un événement à part, on ne veut pas que le dernier paiement d'un client efface les précédents.
4. Seulement `souris:29`. Les anciennes valeurs de `souris` sont compactées ; `clavier` a reçu une tombstone, donc ses valeurs disparaissent, puis la tombstone elle-même.
5. Les messages de plus de 7 jours ont été effacés : la facturation a perdu 3 jours de commandes. Son offset commité pointe vers des messages qui n'existent plus ; elle repart selon `auto.offset.reset` (début de ce qui reste avec `earliest`).
:::
