## Ce que tu vas faire

Dans ce TP, tu lances **un vrai Kafka sur ton PC**, avec Docker, puis tu refais à la main ce que tu as vu dans le simulateur : créer un topic, écrire et lire des messages, observer un consumer group.

Il te faut :

- **Docker** avec **Docker Compose** (Docker Desktop sous Windows et macOS, Docker Engine sous Linux). Si tu ne connais pas Compose, commence par [Docker Compose : les bases](/cours/conteneurs/04-compose/01-compose-bases).
- Environ 1 Go d'espace disque pour les images, et 2 Go de mémoire libre.

Les sorties montrées dans ce TP ont été obtenues avec l'image `apache/kafka:4.3.1` et `kafbat/kafka-ui:v1.4.2`. Les identifiants (`TopicId`, `CONSUMER-ID`…) et les dates seront différents chez toi.

:::tip Ouvre deux terminaux
Plusieurs étapes demandent un producer et un consumer en même temps. Garde deux fenêtres de terminal côte à côte.
:::

## Étape 1 : le fichier docker-compose.yml

Crée un dossier `kafka-tp`, et télécharge dedans le fichier [docker-compose.yml](/kafka/docker-compose.yml) :

```bash
mkdir kafka-tp
cd kafka-tp
curl -O https://<adresse-du-site>/kafka/docker-compose.yml
```

(Remplace `<adresse-du-site>` par l'adresse de ce site, ou fais clic droit sur le lien, « Enregistrer sous ».)

Voici son contenu :

```yaml
services:
  kafka:
    image: apache/kafka:4.3.1
    container_name: kafka
    ports:
      - "9092:9092"
    environment:
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: broker,controller
      KAFKA_CONTROLLER_QUORUM_VOTERS: 1@kafka:9093
      KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER
      # EXTERNE : pour ton PC (localhost:9092) ; INTERNE : pour les autres conteneurs (kafka:29092)
      KAFKA_LISTENERS: EXTERNE://:9092,INTERNE://:29092,CONTROLLER://:9093
      KAFKA_ADVERTISED_LISTENERS: EXTERNE://localhost:9092,INTERNE://kafka:29092
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: EXTERNE:PLAINTEXT,INTERNE:PLAINTEXT,CONTROLLER:PLAINTEXT
      KAFKA_INTER_BROKER_LISTENER_NAME: INTERNE
      # Un seul broker : les topics internes ne peuvent avoir qu'une copie
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1
      KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: 0
      KAFKA_NUM_PARTITIONS: 3
    volumes:
      - kafka-data:/var/lib/kafka/data

  kafka-ui:
    image: kafbat/kafka-ui:v1.4.2
    container_name: kafka-ui
    ports:
      - "8081:8080"
    environment:
      KAFKA_CLUSTERS_0_NAME: local
      KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS: kafka:29092
    depends_on:
      - kafka

volumes:
  kafka-data:
```

Les lignes importantes :

| Ligne | Sens |
|---|---|
| `KAFKA_PROCESS_ROLES: broker,controller` | un seul nœud, à la fois broker et contrôleur [KRaft](/cours/kafka/01-fondamentaux/03-brokers-replication#qui-organise-tout-ca-kraft) |
| `KAFKA_LISTENERS` | les ports sur lesquels Kafka écoute **dans** le conteneur : 9092, 29092 et 9093 (contrôleur) |
| `KAFKA_ADVERTISED_LISTENERS` | l'adresse que Kafka **donne** aux clients pour le recontacter (voir ci-dessous) |
| `KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1` | le topic interne `__consumer_offsets` n'a qu'une copie (il n'y a qu'un broker) |
| `KAFKA_NUM_PARTITIONS: 3` | un topic créé automatiquement aura 3 partitions |
| `kafka-data` | un volume : les messages survivent à un redémarrage du conteneur |
| `"8081:8080"` | kafka-ui, l'interface web, sera sur http://localhost:8081 |

:::warning Pourquoi deux listeners ?
Un client Kafka se connecte d'abord à l'adresse qu'on lui donne (le *bootstrap server*), puis le broker lui répond : « pour me parler, utilise **telle adresse** ». C'est l'*advertised listener*.

- Ton application Spring Boot tourne **sur ton PC** : pour elle, Kafka est à `localhost:9092`.
- kafka-ui tourne **dans un conteneur** : pour lui, `localhost` est son propre conteneur. Il doit utiliser le nom du service, `kafka:29092`, sur le [réseau Docker](/cours/conteneurs/02-docker/02-volumes-reseaux) du projet.

Avec une seule adresse annoncée, l'un des deux ne pourrait pas se connecter. C'est l'erreur la plus fréquente quand on installe Kafka dans Docker.
:::

:::details Solution
Si `curl` n'est pas disponible, crée le fichier `docker-compose.yml` à la main et colle le contenu ci-dessus (attention à l'indentation : des espaces, jamais de tabulations). Vérifie-le sans rien lancer avec `docker compose config` : il réaffiche le fichier s'il est valide, ou une erreur avec le numéro de ligne.
:::

## Étape 2 : démarrer Kafka

Dans le dossier `kafka-tp` :

```bash
docker compose up -d
```

La première fois, Docker télécharge les deux images (quelques minutes). Ensuite :

```text
 Network kafka-tp_default Creating 
 Volume kafka-tp_kafka-data Creating 
 Volume kafka-tp_kafka-data Created 
 Network kafka-tp_default Created 
 Container kafka Creating 
 Container kafka Created 
 Container kafka-ui Creating 
 Container kafka-ui Created 
 Container kafka Starting 
 Container kafka Started 
 Container kafka-ui Starting 
 Container kafka-ui Started 
```

Vérifie que les deux conteneurs tournent :

```bash
docker compose ps
```

```text
NAME       IMAGE                    COMMAND                  SERVICE    CREATED          STATUS          PORTS
kafka      apache/kafka:4.3.1       "/__cacert_entrypoin…"   kafka      14 seconds ago   Up 14 seconds   0.0.0.0:9092->9092/tcp
kafka-ui   kafbat/kafka-ui:v1.4.2   "/bin/sh -c 'java --…"   kafka-ui   14 seconds ago   Up 14 seconds   0.0.0.0:8081->8080/tcp
```

Kafka met quelques secondes à démarrer. Quand il est prêt, ses logs contiennent `Kafka Server started` :

```bash
docker logs kafka | grep "Kafka Server started"
```

```text
[2026-12-05 23:33:26,320] INFO [KafkaRaftServer nodeId=1] Kafka Server started (kafka.server.KafkaRaftServer)
```

Ouvre maintenant **http://localhost:8081** : kafka-ui affiche le cluster `local`, en ligne (*Online*), avec 1 broker et aucun topic.

:::details Solution
- `port is already allocated` : un autre programme utilise déjà le port 9092 ou 8081. Arrête-le, ou change le port de gauche dans `ports:` (par exemple `"8082:8080"` pour kafka-ui).
- Le conteneur `kafka` s'arrête tout seul : regarde `docker logs kafka`. Une erreur de frappe dans les variables `KAFKA_…` empêche le démarrage.
- kafka-ui affiche le cluster hors ligne : attends 10 secondes que Kafka ait fini de démarrer, puis recharge la page.
:::

## Étape 3 : entrer dans le conteneur

Les outils en ligne de commande de Kafka sont dans l'image, dans `/opt/kafka/bin`. Ouvre un shell dans le conteneur :

```bash
docker exec -it kafka bash
cd /opt/kafka/bin
./kafka-topics.sh --version
```

```text
4.3.1
```

Toutes les commandes suivantes se tapent **dans ce shell**. Chacune prend l'option `--bootstrap-server localhost:9092` : l'adresse d'un broker pour démarrer la conversation.

:::details Solution
`docker exec -it kafka bash` lance `bash` dans le conteneur nommé `kafka` (`-it` : en mode interactif, avec un terminal). L'invite devient `appuser@…:/$` : tu es l'utilisateur `appuser`, dans le conteneur. `exit` (ou `Ctrl+D`) pour en sortir ; le conteneur continue de tourner.
:::

## Étape 4 : créer le topic commandes

```bash
./kafka-topics.sh --bootstrap-server localhost:9092 --create --topic commandes --partitions 3
```

```text
Created topic commandes.
```

Liste les topics, puis décris `commandes` :

```bash
./kafka-topics.sh --bootstrap-server localhost:9092 --list
./kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic commandes
```

```text
commandes
```

```text
Topic: commandes	TopicId: UtpSTEo-Rwee1QFPT_A82A	PartitionCount: 3	ReplicationFactor: 1	Configs: min.insync.replicas=1
	Topic: commandes	Partition: 0	Leader: 1	Replicas: 1	Isr: 1	Elr: 	LastKnownElr: 
	Topic: commandes	Partition: 1	Leader: 1	Replicas: 1	Isr: 1	Elr: 	LastKnownElr: 
	Topic: commandes	Partition: 2	Leader: 1	Replicas: 1	Isr: 1	Elr: 	LastKnownElr: 
```

Trois partitions, toutes sur le broker 1 (le seul), une seule copie chacune. Le topic apparaît aussi dans kafka-ui, onglet *Topics*.

:::details Solution
Si tu relances la même commande `--create`, Kafka refuse :

```text
Error while executing topic command : Topic 'commandes' already exists.
```

Et si tu demandes 3 copies sur ce cluster d'un seul broker (`--replication-factor 3`) :

```text
Error while executing topic command : Unable to replicate the partition 3 time(s): The target replication factor of 3 cannot be reached because only 1 broker(s) are registered or some brokers have all their log directories cordoned.
```
:::

## Étape 5 : produire des messages avec une clé

`kafka-console-producer.sh` envoie chaque ligne que tu tapes comme un message. Pour donner une clé, on lui dit de couper chaque ligne au premier `:` (avant : la clé, après : la valeur) :

```bash
./kafka-console-producer.sh --bootstrap-server localhost:9092 --topic commandes \
  --reader-property parse.key=true --reader-property key.separator=:
```

L'invite `>` attend tes messages. Tape ces trois lignes, puis `Ctrl+C` pour quitter :

```text
>client-1:{"id":"cmd-1","produit":"clavier"}
>client-2:{"id":"cmd-2","produit":"souris"}
>client-1:{"id":"cmd-3","produit":"ecran"}
>
```

Rien ne s'affiche en retour : pas de nouvelle, bonne nouvelle.

:::details Solution
Seul le **premier** `:` sert de séparateur : la valeur JSON, qui contient d'autres `:`, est gardée entière. Sans les options `--reader-property`, toute la ligne devient la valeur et la clé est vide (`null`).
:::

## Étape 6 : lire le topic

Lis tout le topic depuis le début, en affichant la partition, l'offset et la clé de chaque message :

```bash
./kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic commandes --from-beginning \
  --formatter-property print.partition=true --formatter-property print.offset=true \
  --formatter-property print.key=true
```

```text
The consumer rebalance protocol (KIP-848) is production-ready! Set group.protocol=consumer to try it out. See https://kafka.apache.org/documentation/#consumer_rebalance_protocol
Partition:0	Offset:0	client-1	{"id":"cmd-1","produit":"clavier"}
Partition:0	Offset:1	client-1	{"id":"cmd-3","produit":"ecran"}
Partition:1	Offset:0	client-2	{"id":"cmd-2","produit":"souris"}
```

Le consumer attend ensuite de nouveaux messages. `Ctrl+C` pour l'arrêter :

```text
Processed a total of 3 messages
```

Observe :

- les deux commandes de `client-1` sont dans la **partition 0**, dans l'ordre (offsets 0 et 1) ; celle de `client-2` est dans la partition 1. Ce sont les partitions annoncées dans [la leçon sur les partitions](/cours/kafka/01-fondamentaux/02-topics-partitions-offsets#la-cle-decide-de-la-partition) ;
- `cmd-2` s'affiche après `cmd-3` alors qu'elle a été envoyée avant : il n'y a **pas d'ordre** entre partitions.

:::details Solution
- La première ligne (KIP-848) est un simple message d'information, pas une erreur.
- Sans `--from-beginning`, le consumer commence **à la fin** et n'affiche que les messages envoyés après son démarrage. Essaie : lance-le sans cette option dans un terminal, et envoie un message avec le producer dans l'autre.
- Les options `print.…` ne changent que l'affichage, pas les messages.
:::

## Étape 7 : un consumer group et son lag

Lis le topic avec un **groupe** nommé `facturation` :

```bash
./kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic commandes \
  --from-beginning --group facturation
```

```text
{"id":"cmd-1","produit":"clavier"}
{"id":"cmd-3","produit":"ecran"}
{"id":"cmd-2","produit":"souris"}
```

`Ctrl+C`, puis regarde où en est le groupe :

```bash
./kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group facturation
```

```text

Consumer group 'facturation' has no active members.

GROUP           TOPIC           PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG             CONSUMER-ID     HOST            CLIENT-ID
facturation     commandes       0          2               2               0               -               -               -
facturation     commandes       1          1               1               0               -               -               -
facturation     commandes       2          0               0               0               -               -               -
```

Le groupe a commité ses offsets : il a tout lu (lag 0 partout). Relance **la même** commande de lecture avec `--group facturation` : cette fois, rien ne s'affiche. Le groupe reprend à ses offsets commités, et `--from-beginning` ne sert qu'à un groupe tout neuf.

Pour tout relire, on remet les offsets du groupe au début (le groupe doit être arrêté) :

```bash
./kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group facturation \
  --topic commandes --reset-offsets --to-earliest --execute
```

```text

GROUP           TOPIC           PARTITION  NEW-OFFSET
facturation     commandes       0          0
facturation     commandes       1          0
facturation     commandes       2          0
```

:::details Solution
- Le consumer sans `--group` de l'étape 6 a aussi créé un groupe, au nom aléatoire : `./kafka-consumer-groups.sh --bootstrap-server localhost:9092 --list` affiche par exemple `console-consumer-10268` et `facturation`.
- Pour voir un lag non nul : envoie deux messages avec le producer, **sans** lancer de consumer, puis décris le groupe. `LOG-END-OFFSET` a augmenté, pas `CURRENT-OFFSET`.
- Sans `--execute`, `--reset-offsets` affiche ce qu'il ferait sans rien changer (mode `--dry-run`).
:::

## Étape 8 : deux consumers dans le même groupe

Dans tes **deux** terminaux, entre dans le conteneur et lance la même commande :

```bash
docker exec -it kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 --topic commandes --group facturation
```

Puis, dans un troisième terminal :

```bash
docker exec -it kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 --describe --group facturation
```

```text
GROUP           TOPIC           PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG             CONSUMER-ID                                           HOST            CLIENT-ID
facturation     commandes       0          2               2               0               console-consumer-cfacbb10-a608-4740-bde7-21d69034cc43 /127.0.0.1      console-consumer
facturation     commandes       1          1               1               0               console-consumer-cfacbb10-a608-4740-bde7-21d69034cc43 /127.0.0.1      console-consumer
facturation     commandes       2          0               0               0               console-consumer-e7407614-4751-4291-8151-b85c72c16af9 /127.0.0.1      console-consumer
```

Un consumer a les partitions 0 et 1, l'autre la partition 2 : c'est la stratégie range. Comme les offsets du groupe avaient été remis à 0, le premier terminal a affiché les 3 commandes (elles sont toutes dans les partitions 0 et 1), le second rien.

Envoie maintenant, avec le producer, `client-3:{"id":"cmd-4","produit":"tapis"}` puis `client-5:{"id":"cmd-5","produit":"webcam"}`. `cmd-5` (clé `client-5`, partition 1) s'affiche dans le premier terminal, `cmd-4` (clé `client-3`, partition 2) dans le second : chaque message n'est lu que par **un** consumer du groupe.

:::details Solution
Ajoute `--state` à la commande `--describe` pour voir la stratégie et le nombre de membres :

```text
GROUP           COORDINATOR (ID)          ASSIGNMENT-STRATEGY  STATE                #MEMBERS
facturation     localhost:9092  (1)       range                Stable               2
```

Arrête un des deux consumers (`Ctrl+C`) puis décris de nouveau le groupe : après le rééquilibrage, le consumer restant a les 3 partitions.
:::

## Étape 9 : arrêter et nettoyer

Sors du conteneur (`exit`), puis, dans le dossier `kafka-tp` :

| Commande | Effet |
|---|---|
| `docker compose stop` | arrête les conteneurs ; `docker compose start` les relance |
| `docker compose down` | supprime les conteneurs et le réseau ; **les messages restent** dans le volume `kafka-data` |
| `docker compose down -v` | supprime aussi le volume : Kafka repart **vide** |

:::details Solution
Garde Kafka lancé si tu enchaînes avec [Spring Kafka](/cours/kafka/03-kafka-en-pratique/02-spring-kafka). Le topic `commandes` de ce TP n'a que des messages sans le champ `client` : fais `docker compose down -v` puis `docker compose up -d` pour repartir propre.
:::

## QCM

:::quiz Kafka sur ton PC
? Pourquoi kafka-ui utilise-t-il `kafka:29092` et pas `localhost:9092` ?
- [ ] Parce que le port 9092 est réservé à Spring Boot
- [x] Parce que, dans le conteneur de kafka-ui, `localhost` désigne kafka-ui lui-même
- [ ] Parce que kafka-ui ne parle pas le protocole Kafka
> Entre conteneurs du même projet Compose, on se joint par le nom du service.

? Tu relances `kafka-console-consumer.sh --group facturation --from-beginning` après avoir tout lu. Qu'affiche-t-il ?
- [ ] Tous les messages
- [x] Rien, jusqu'à l'arrivée de nouveaux messages
- [ ] Une erreur
> Le groupe a des offsets commités ; `--from-beginning` ne sert qu'au premier démarrage d'un groupe.

? Quelle commande montre le lag d'un groupe ?
- [ ] `kafka-topics.sh --describe`
- [x] `kafka-consumer-groups.sh --describe --group …`
- [ ] `kafka-console-consumer.sh --lag`

? Quelle commande efface aussi tous les messages ?
- [ ] `docker compose stop`
- [ ] `docker compose down`
- [x] `docker compose down -v`
> `-v` supprime le volume `kafka-data` où Kafka stocke les partitions.
:::

## Exercices

:::exercise
Toujours dans le conteneur, dans `/opt/kafka/bin` :

1. Crée un topic `notifications` à 2 partitions, puis vérifie-le avec `--describe`.
2. Envoie dans `commandes` les clés `client-3`, `client-4` et `client-5`. Dans quelles partitions arrivent-elles ? Compare avec [le tableau de la leçon](/cours/kafka/01-fondamentaux/02-topics-partitions-offsets#la-cle-decide-de-la-partition).
3. Passe le topic `commandes` à 6 partitions avec `--alter --partitions 6`, renvoie un message de clé `client-3`. Dans quelle partition arrive-t-il ? Essaie ensuite de redescendre à 2 partitions.
4. Avec `kafka-configs.sh`, règle la rétention de `commandes` à 1 jour.
5. Supprime le topic `notifications`.
:::

:::details Solutions
1. ```bash
   ./kafka-topics.sh --bootstrap-server localhost:9092 --create --topic notifications --partitions 2
   ./kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic notifications
   ```
2. Avec 3 partitions : `client-3` → 2, `client-4` → 0, `client-5` → 1. Pour les voir : le consumer avec `--formatter-property print.partition=true --formatter-property print.key=true`.
3. ```bash
   ./kafka-topics.sh --bootstrap-server localhost:9092 --alter --topic commandes --partitions 6
   ```
   La commande n'affiche rien si tout va bien. Avec 6 partitions, `client-3` va en partition **5** (elle allait en 2) :
   ```text
   Partition:5	client-3	{"id":"cmd-6","produit":"tapis"}
   ```
   Redescendre est refusé :
   ```text
   Error while executing topic command : The topic commandes currently has 6 partition(s); 2 would not be an increase.
   ```
4. ```bash
   ./kafka-configs.sh --bootstrap-server localhost:9092 --alter --entity-type topics \
     --entity-name commandes --add-config retention.ms=86400000
   ```
   Réponse : `Completed updating config for topic commandes.`
5. ```bash
   ./kafka-topics.sh --bootstrap-server localhost:9092 --delete --topic notifications
   ```
   La commande n'affiche rien ; `--list` confirme que le topic a disparu.
:::
