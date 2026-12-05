## Le projet

Tu termines la boutique. Le service stock ne se contente plus de lire : quand un produit devient rare, il **publie à son tour un événement**, et le service notifications prévient le magasinier.

```text
POST /commandes ──► topic « commandes » (clé = client, 3 partitions)
                         │                          │
                         ▼                          ▼
              StockService (groupe stock)   NotificationService (groupe notifications)
              retire le stock               « Mail à client-1 … »
                         │
          stock ≤ 2 ?    ▼
                  topic « alertes-stock » (clé = produit)
                         │
                         ▼
              NotificationService (groupe notifications)
              « Mail au magasinier : plus que 1 ecran en stock »

  en cas d'échec ──► topic « commandes-dlt »
```

Puis tu lanceras **deux copies** de l'application pour voir le groupe `stock` se partager les partitions… et découvrir un piège.

Tu pars du projet de [la leçon précédente](/cours/kafka/03-kafka-en-pratique/03-erreurs-dead-letter). Si tu es perdu, la solution complète est dans [boutique-solution.zip](/kafka/boutique-solution.zip).

## Étape 1 : l'événement AlerteStock

Un nouveau `record`, dans `fr.cours.boutique` :

```java
package fr.cours.boutique;

/** Publiée par le service stock quand un produit devient rare. */
public record AlerteStock(String produit, int restant) {}
```

Et un nouveau topic dans `KafkaConfig`, à côté des deux autres :

```java
  @Bean
  NewTopic alertesStock() {
    return TopicBuilder.name("alertes-stock").partitions(1).replicas(1).build();
  }
```

:::details Solution
Une seule partition suffit : il y aura peu d'alertes. Le nom du topic suit la convention du projet : en minuscules, mots séparés par des tirets, au pluriel.
:::

## Étape 2 : le stock publie des alertes

Le service stock reçoit un `KafkaTemplate` et publie une alerte quand il reste 2 articles ou moins :

```java
package fr.cours.boutique;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

@Service
public class StockService {

  private static final Logger log = LoggerFactory.getLogger(StockService.class);
  private static final int SEUIL_ALERTE = 2;

  private final Map<String, Integer> stock = new ConcurrentHashMap<>(
      Map.of("clavier", 10, "souris", 20, "ecran", 3));
  private final KafkaTemplate<String, AlerteStock> kafka;

  public StockService(KafkaTemplate<String, AlerteStock> kafka) {
    this.kafka = kafka;
  }

  @KafkaListener(topics = "commandes", groupId = "stock")
  public void traiter(Commande commande) {
    Integer avant = stock.get(commande.produit());
    if (avant == null) {
      throw new IllegalArgumentException("Produit inconnu : " + commande.produit());
    }
    int restant = avant - commande.quantite();
    stock.put(commande.produit(), restant);
    log.info("Stock {} : {} -> {}", commande.produit(), avant, restant);
    if (restant <= SEUIL_ALERTE) {
      kafka.send("alertes-stock", commande.produit(), new AlerteStock(commande.produit(), restant));
    }
  }
}
```

Ici, pas de `.join()` : on n'a pas besoin d'attendre la réponse du broker pour continuer.

:::details Solution
Le même `KafkaTemplate` sert pour `Commande` et `AlerteStock` : le `JacksonJsonSerializer` accepte n'importe quel objet et met le bon nom de classe dans l'en-tête `__TypeId__`. Le paramètre de type (`<String, AlerteStock>`) n'est qu'une aide pour le compilateur.
:::

## Étape 3 : les notifications lisent les alertes

Ajoute une seconde méthode à `NotificationService` :

```java
  @KafkaListener(topics = "alertes-stock", groupId = "notifications")
  public void alerter(AlerteStock alerte) {
    log.warn("Mail au magasinier : plus que {} {} en stock", alerte.restant(), alerte.produit());
  }
```

Le service notifications lit donc **deux topics** avec le même groupe. Le consumer reçoit un `AlerteStock` et non une `Commande` grâce à l'en-tête `__TypeId__` (le type par défaut `Commande` du YAML ne sert qu'aux messages sans en-tête).

Relance l'application et commande deux écrans (il y en a 3 au départ) :

```bash
curl -X POST localhost:8080/commandes -H 'Content-Type: application/json' \
  -d '{"id":"cmd-7","client":"client-1","produit":"ecran","quantite":2}'
```

```text
Commande cmd-7 envoyée : partition 0, offset 3
```

```text
2026-12-05T23:45:25.973Z  INFO 27125 --- [boutique] [ntainer#2-0-C-1] fr.cours.boutique.StockService           : Stock ecran : 3 -> 1
2026-12-05T23:45:25.973Z  INFO 27125 --- [boutique] [ntainer#0-0-C-1] fr.cours.boutique.NotificationService    : Mail à client-1 : commande cmd-7 reçue (2 x ecran)
2026-12-05T23:45:25.988Z  WARN 27125 --- [boutique] [ntainer#1-0-C-1] fr.cours.boutique.NotificationService    : Mail au magasinier : plus que 1 ecran en stock
```

Trois threads, trois consumers : la commande traverse deux topics en une quinzaine de millisecondes.

:::details Solution
- Pas d'alerte : vérifie le topic dans kafka-ui (onglet *Topics*, `alertes-stock`, *Messages*). S'il est vide, le stock n'a pas publié (seuil, nom du topic). S'il contient l'alerte, c'est la lecture qui coince (`topics`, `groupId`, `@Service`).
- `Stock ecran : 3 -> 1` alors que tu avais déjà commandé des écrans avant : normal, le stock est en mémoire et repart de 3 à chaque redémarrage. Les commandes déjà lues ne sont pas relues (offsets commités).
:::

## Étape 4 : deux copies de l'application

Pendant les soldes, une copie ne suffit plus. Laisse la première tourner et lance-en une **seconde** dans un autre terminal, sur le port 8082 (8080 est pris par la première, 8081 par kafka-ui) :

```bash
./mvnw spring-boot:run -Dspring-boot.run.arguments=--server.port=8082
```

Au démarrage de la seconde copie, regarde les logs de la **première** : un rééquilibrage a lieu.

```text
stock: partitions revoked: [commandes-0, commandes-1, commandes-2]
notifications: partitions revoked: [commandes-0, commandes-1, commandes-2]
notifications: partitions revoked: [alertes-stock-0]
stock: partitions assigned: [commandes-0, commandes-1]
notifications: partitions assigned: [commandes-0, commandes-1]
notifications: partitions assigned: [alertes-stock-0]
```

Et ceux de la **seconde** :

```text
Tomcat started on port 8082 (http) with context path '/'
stock: partitions assigned: [commandes-2]
notifications: partitions assigned: []
notifications: partitions assigned: [commandes-2]
```

(Lignes raccourcies : on n'a gardé que la fin.) Chaque groupe s'est réparti les partitions : la première copie lit les partitions 0 et 1 de `commandes`, la seconde la partition 2. Le topic `alertes-stock` n'a qu'une partition : un seul consumer du groupe la lit, l'autre n'a rien (`[]`).

Vérifie avec l'outil en ligne de commande :

```bash
docker exec -it kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --describe --group stock --members
```

```text
GROUP           CONSUMER-ID                                           HOST            CLIENT-ID        #PARTITIONS     
stock           consumer-stock-1-b2a23e77-e2dc-4db4-9417-bc864861e937 /172.18.0.1     consumer-stock-1 1               
stock           consumer-stock-1-8f91d93b-4a40-4ea2-9bed-46bf12c57ef8 /172.18.0.1     consumer-stock-1 2               
```

:::details Solution
- `-Dspring-boot.run.arguments=--server.port=8082` passe l'argument `--server.port=8082` à l'application : il remplace le port de `application.yml`. Sous PowerShell, mets l'option entre guillemets : `"-Dspring-boot.run.arguments=--server.port=8082"`.
- Arrête la seconde copie (`Ctrl+C`) : la première récupère toutes les partitions après un nouveau rééquilibrage.
:::

## Étape 5 : le piège de l'état en mémoire

Les deux copies tournent. Commande trois souris, une par client, via la seconde copie :

```bash
for i in 1 2 3; do
  curl -X POST localhost:8082/commandes -H 'Content-Type: application/json' \
    -d "{\"id\":\"cmd-1$i\",\"client\":\"client-$i\",\"produit\":\"souris\",\"quantite\":1}"
done
```

```text
Commande cmd-11 envoyée : partition 0, offset 4
Commande cmd-12 envoyée : partition 1, offset 2
Commande cmd-13 envoyée : partition 2, offset 3
```

Logs de la première copie (partitions 0 et 1) :

```text
fr.cours.boutique.StockService           : Stock souris : 20 -> 19
fr.cours.boutique.NotificationService    : Mail à client-1 : commande cmd-11 reçue (1 x souris)
fr.cours.boutique.NotificationService    : Mail à client-2 : commande cmd-12 reçue (1 x souris)
fr.cours.boutique.StockService           : Stock souris : 19 -> 18
```

Logs de la seconde copie (partition 2) :

```text
fr.cours.boutique.StockService           : Stock souris : 20 -> 19
fr.cours.boutique.NotificationService    : Mail à client-3 : commande cmd-13 reçue (1 x souris)
```

Trois souris vendues… et aucune des deux copies ne trouve 17 ! Chaque copie a **sa propre** `Map` en mémoire. Comme la clé est le **client**, les commandes d'un même produit sont réparties entre les copies, et chacune ne voit qu'une partie des ventes.

:::warning Où ranger l'état ?
Un service qu'on veut lancer en plusieurs copies ne doit pas garder son état métier en mémoire. Deux solutions :

- **une base de données partagée** par toutes les copies (le plus courant, voir [Spring Boot](/cours/spring-boot) et [Bases de données](/cours/bases-de-donnees)) ;
- **partitionner selon l'état** : si les commandes avaient le **produit** en clé, toutes les commandes de souris iraient dans la même partition, donc dans la même copie. Mais on perdrait l'ordre par client ; il faudrait alors un topic dédié au stock, avec le produit en clé.
:::

## Pour aller plus loin

| Idée | Ce que tu pratiques |
|---|---|
| Stocker le stock dans une base (Spring Data JPA, PostgreSQL dans le `docker-compose.yml`) | état partagé, transactions |
| Rendre `traiter` idempotent (table des commandes déjà traitées) | [garanties de livraison](/cours/kafka/02-produire-consommer/03-garanties-livraison) |
| Séparer en trois applications (commandes, stock, notifications) | microservices, un `groupId` par application |
| Ajouter un topic compacté `stock-produits` (clé = produit, valeur = quantité) | [compaction](/cours/kafka/02-produire-consommer/04-retention-compaction) |
| Écrire un test avec un Kafka embarqué (`spring-kafka-test`, `@EmbeddedKafka`) | tests automatisés |

Quand tu as fini : `Ctrl+C` dans les terminaux des applications, puis `docker compose down` dans `kafka-tp` (ajoute `-v` pour tout effacer).

## QCM

:::quiz Mini-projet
? Deux copies de l'application tournent. Combien de consumers du groupe `stock` lisent le topic `commandes` (3 partitions) ?
- [ ] 1
- [x] 2, l'un avec 2 partitions, l'autre avec 1
- [ ] 3
> Chaque copie a un consumer `stock` ; range donne 0 et 1 au premier, 2 au second.

? Pourquoi les deux copies affichent-elles un stock de souris différent ?
- [ ] Kafka a perdu un message
- [x] Chaque copie garde son stock dans sa propre mémoire, et ne reçoit qu'une partie des commandes
- [ ] Le rééquilibrage a dupliqué des commandes
> Kafka a bien livré chaque commande une fois à un consumer du groupe : c'est l'état qui n'est pas partagé.

? Comment le consumer `alerter` sait-il qu'il doit recréer un `AlerteStock` et pas une `Commande` ?
- [x] Grâce à l'en-tête `__TypeId__` du message
- [ ] Grâce au nom du topic
- [ ] Grâce à la clé du message

? Avec 2 copies, combien de consumers du groupe `notifications` lisent `alertes-stock` (1 partition) ?
- [x] 1, l'autre n'a aucune partition
- [ ] 2, chacun reçoit la moitié des alertes
- [ ] 2, chacun reçoit toutes les alertes
:::

## Exercices

:::exercise
1. Lance une **troisième** copie (port 8083). Comment sont réparties les 3 partitions de `commandes` dans le groupe `stock` ? Et avec une quatrième copie ?
2. Les deux copies tournent. Arrête-en une et envoie 3 commandes. Qui les traite ? Vérifie avec `kafka-consumer-groups.sh --describe --group stock`.
3. Arrête **les deux** copies, envoie 4 commandes avec `curl`… impossible : l'API est arrêtée. Envoie-les plutôt avec `kafka-console-producer.sh` (JSON sans en-tête `__TypeId__`, grâce au type par défaut). Quel est le lag du groupe `stock` ? Que se passe-t-il au redémarrage ?
4. Le magasinier reçoit une alerte pour **chaque** commande d'écran une fois sous le seuil (1, puis 0, puis -1…). Modifie `StockService` pour n'alerter qu'au moment où l'on **passe** sous le seuil. Et que faire quand le stock devient négatif ?
5. Pourquoi l'alerte a-t-elle le **produit** en clé ?
:::

:::details Solutions
1. Avec 3 copies : une partition chacune. Avec 4 : trois copies ont une partition, la quatrième n'en a aucune (`#PARTITIONS` à 0) ; elle ne sert à rien tant qu'on n'ajoute pas de partitions.
2. Après le rééquilibrage, la copie restante a les 3 partitions : elle traite les 3 commandes. `--describe` montre un seul `CONSUMER-ID` sur les 3 lignes.
3. Par exemple : `echo '{"id":"cmd-30","client":"client-1","produit":"clavier","quantite":1}' | docker exec -i kafka /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic commandes`. Sans consumer actif, le lag du groupe `stock` vaut 4 (somme sur les partitions). Au redémarrage, le groupe reprend à ses offsets commités et traite les 4 commandes : rien n'est perdu.
4. Alerter seulement si `avant > SEUIL_ALERTE && restant <= SEUIL_ALERTE`. Pour le stock négatif : refuser la commande en amont (le service commandes devrait connaître le stock) ou publier un événement `RuptureDeStock` pour que la boutique prévienne le client. Lancer une exception ne serait pas une bonne idée : le message finirait dans le DLT, alors que la commande est valide.
5. Pour que toutes les alertes d'un même produit aillent dans la même partition, donc soient lues **dans l'ordre** (même si, ici, le topic n'a qu'une partition). C'est aussi ce qui permettrait de compacter ce topic pour ne garder que la dernière alerte de chaque produit.
:::
