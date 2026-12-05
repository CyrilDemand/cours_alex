## Ce que tu vas construire

Une petite boutique en **Spring Boot** qui parle à ton Kafka :

```text
curl POST /commandes ──► CommandeController ──KafkaTemplate──► topic « commandes »
                                                                   │
                                     ┌─────────────────────────────┴───────────────┐
                                     ▼                                             ▼
                      NotificationService (groupe notifications)    StockService (groupe stock)
                      « Mail à client-1 … »                         « Stock clavier : 10 -> 9 »
```

Pour rester simple, les trois rôles sont dans **une seule application**. Dans une vraie boutique, ce seraient trois applications séparées ; le code serait le même.

Il te faut :

- le Kafka du [TP précédent](/cours/kafka/03-kafka-en-pratique/01-installer-kafka), **remis à zéro** : dans `kafka-tp`, `docker compose down -v` puis `docker compose up -d` ;
- **Java 21** (`java -version`) ;
- les bases de Spring Boot : un contrôleur REST, l'injection par constructeur. Sinon, commence par [Ta première API](/cours/spring-boot/01-demarrer/01-premiere-api).

Versions utilisées pour vérifier ce TP : Spring Boot 4.2.0, Spring for Apache Kafka 4.2.0, client Kafka 4.4.0, Jackson 3.

## Étape 1 : le projet de départ

Télécharge [boutique-depart.zip](/kafka/boutique-depart.zip) et décompresse-le :

```text
boutique/
├── mvnw, mvnw.cmd, .mvn/       Maven Wrapper : pas besoin d'installer Maven
├── pom.xml
└── src/main/
    ├── java/fr/cours/boutique/
    │   ├── BoutiqueApplication.java
    │   └── Commande.java
    └── resources/application.yml
```

Le `pom.xml` contient deux dépendances : le web (pour l'API) et **Kafka** :

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-webmvc</artifactId>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-kafka</artifactId>
</dependency>
```

Une commande est un `record` Java (une classe immuable, avec ses accesseurs `id()`, `client()`… générés) :

```java
package fr.cours.boutique;

/** Une commande passée sur la boutique. */
public record Commande(String id, String client, String produit, int quantite) {}
```

Et `application.yml` indique où trouver Kafka :

```yaml
spring:
  application:
    name: boutique
  kafka:
    bootstrap-servers: localhost:9092
```

Lance l'application, depuis le dossier `boutique` :

```bash
./mvnw spring-boot:run
```

(Sous Windows : `mvnw.cmd spring-boot:run`.) Le premier lancement télécharge Maven et les dépendances. À la fin :

```text
2026-12-05T23:35:39.719Z  INFO 20106 --- [boutique] [           main] o.s.boot.tomcat.TomcatWebServer          : Tomcat started on port 8080 (http) with context path '/'
2026-12-05T23:35:39.724Z  INFO 20106 --- [boutique] [           main] fr.cours.boutique.BoutiqueApplication    : Started BoutiqueApplication in 1.966 seconds (process running for 2.355)
```

`Ctrl+C` pour l'arrêter. Tu la relanceras après chaque étape.

:::details Solution
- `JAVA_HOME is not defined` ou `java: command not found` : installe un JDK 21 (par exemple Temurin) et rouvre ton terminal.
- `Permission denied` sur `./mvnw` (Linux, macOS) : `chmod +x mvnw`.
- `Port 8080 was already in use` : un autre programme utilise le port 8080. Arrête-le, ou ajoute `server.port: 8090` dans `application.yml`.
:::

## Étape 2 : configurer le JSON

Kafka transporte des octets ([la sérialisation](/cours/kafka/02-produire-consommer/01-producers#la-serialisation)). Il faut dire à Spring comment transformer une `Commande` en JSON, et l'inverse. Remplace `application.yml` par :

```yaml
spring:
  application:
    name: boutique
  kafka:
    bootstrap-servers: localhost:9092
    producer:
      key-serializer: org.apache.kafka.common.serialization.StringSerializer
      value-serializer: org.springframework.kafka.support.serializer.JacksonJsonSerializer
    consumer:
      auto-offset-reset: earliest
      key-deserializer: org.apache.kafka.common.serialization.StringDeserializer
      value-deserializer: org.springframework.kafka.support.serializer.ErrorHandlingDeserializer
      properties:
        spring.deserializer.value.delegate.class: org.springframework.kafka.support.serializer.JacksonJsonDeserializer
        spring.json.trusted.packages: fr.cours.boutique
        spring.json.value.default.type: fr.cours.boutique.Commande
```

| Réglage | Rôle |
|---|---|
| `key-serializer: StringSerializer` | la clé (le client) est un simple texte |
| `value-serializer: JacksonJsonSerializer` | la valeur (la commande) est écrite en JSON par la bibliothèque Jackson |
| `auto-offset-reset: earliest` | un nouveau groupe lit tout l'historique ([rappel](/cours/kafka/02-produire-consommer/02-consumer-groups#un-nouveau-groupe-depuis-le-debut-ou-depuis-la-fin)) |
| `value-deserializer: ErrorHandlingDeserializer` | un « filet » autour du vrai désérialiseur : un message illisible ne fait pas planter le consumer (on s'en sert dans [la leçon suivante](/cours/kafka/03-kafka-en-pratique/03-erreurs-dead-letter)) |
| `spring.deserializer.value.delegate.class` | le vrai désérialiseur, protégé par le filet : JSON avec Jackson |
| `spring.json.trusted.packages` | les paquetages Java qu'on accepte de recréer depuis un message (sécurité) |
| `spring.json.value.default.type` | le type à recréer quand le message ne le précise pas |

:::warning JsonSerializer ou JacksonJsonSerializer ?
Les tutoriels plus anciens utilisent `JsonSerializer` et `JsonDeserializer`. Avec Spring Boot 4, qui utilise **Jackson 3**, ce sont `JacksonJsonSerializer` et `JacksonJsonDeserializer`.
:::

:::details Solution
Le YAML est sensible à l'indentation : `producer:` et `consumer:` sont **sous** `kafka:` (4 espaces), et les clés `spring.json…` sous `properties:`. Une erreur d'indentation ou de nom de classe fait échouer le démarrage : lis la première ligne `ERROR` ou `Caused by` des logs, elle indique la propriété en cause.
:::

## Étape 3 : publier les commandes

D'abord, une classe de configuration qui **crée le topic** au démarrage, s'il n'existe pas :

```java
package fr.cours.boutique;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
public class KafkaConfig {

  @Bean
  NewTopic commandes() {
    return TopicBuilder.name("commandes").partitions(3).replicas(1).build();
  }
}
```

Ensuite le contrôleur. Spring Boot fournit un **`KafkaTemplate`** déjà configuré avec les réglages du YAML : on le reçoit dans le constructeur.

```java
package fr.cours.boutique;

import org.springframework.http.ResponseEntity;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CommandeController {

  private final KafkaTemplate<String, Commande> kafka;

  public CommandeController(KafkaTemplate<String, Commande> kafka) {
    this.kafka = kafka;
  }

  @PostMapping("/commandes")
  public ResponseEntity<String> commander(@RequestBody Commande commande) {
    // clé = client : toutes les commandes d'un client vont dans la même partition
    var resultat = kafka.send("commandes", commande.client(), commande).join();
    var meta = resultat.getRecordMetadata();
    return ResponseEntity.accepted()
        .body("Commande " + commande.id() + " envoyée : partition "
            + meta.partition() + ", offset " + meta.offset() + "\n");
  }
}
```

- `kafka.send(topic, clé, valeur)` envoie le message et renvoie un `CompletableFuture` ;
- `.join()` attend la réponse du broker : on connaît alors la **partition** et l'**offset** du message ;
- on répond `202 Accepted` : la commande est acceptée, son traitement se fera plus tard.

Relance l'application, puis envoie trois commandes depuis un autre terminal :

```bash
curl -X POST localhost:8080/commandes -H 'Content-Type: application/json' \
  -d '{"id":"cmd-1","client":"client-1","produit":"clavier","quantite":1}'
curl -X POST localhost:8080/commandes -H 'Content-Type: application/json' \
  -d '{"id":"cmd-2","client":"client-2","produit":"ecran","quantite":2}'
curl -X POST localhost:8080/commandes -H 'Content-Type: application/json' \
  -d '{"id":"cmd-3","client":"client-1","produit":"souris","quantite":3}'
```

```text
Commande cmd-1 envoyée : partition 0, offset 0
Commande cmd-2 envoyée : partition 1, offset 0
Commande cmd-3 envoyée : partition 0, offset 1
```

Les deux commandes de `client-1` sont dans la partition 0, comme dans le TP en ligne de commande. Vérifie dans Kafka, depuis le dossier `kafka-tp`, avec les en-têtes :

```bash
docker exec -it kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic commandes --from-beginning --formatter-property print.partition=true \
  --formatter-property print.headers=true --formatter-property print.key=true
```

```text
Partition:0	__TypeId__:fr.cours.boutique.Commande	client-1	{"id":"cmd-1","client":"client-1","produit":"clavier","quantite":1}
Partition:0	__TypeId__:fr.cours.boutique.Commande	client-1	{"id":"cmd-3","client":"client-1","produit":"souris","quantite":3}
Partition:1	__TypeId__:fr.cours.boutique.Commande	client-2	{"id":"cmd-2","client":"client-2","produit":"ecran","quantite":2}
```

Le `JacksonJsonSerializer` a ajouté un **en-tête** `__TypeId__` : le nom de la classe Java. Le consumer s'en sert pour savoir quel objet recréer.

:::details Solution
- Sous Windows (PowerShell), les guillemets de `curl` posent problème : utilise `curl.exe` et entoure le JSON de guillemets doubles en doublant ceux de l'intérieur, ou envoie la requête avec un outil comme Bruno ou Postman.
- `415 Unsupported Media Type` : il manque l'en-tête `Content-Type: application/json`.
- La requête reste bloquée environ une minute puis échoue : l'application ne joint pas Kafka. Vérifie `docker compose ps` et `bootstrap-servers: localhost:9092`.
:::

## Étape 4 : lire avec @KafkaListener

Le service notifications : une méthode annotée **`@KafkaListener`**. Spring crée un consumer, le fait tourner en boucle, désérialise chaque message en `Commande` et appelle la méthode.

```java
package fr.cours.boutique;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {

  private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

  @KafkaListener(topics = "commandes", groupId = "notifications")
  public void confirmer(Commande commande) {
    log.info("Mail à {} : commande {} reçue ({} x {})",
        commande.client(), commande.id(), commande.quantite(), commande.produit());
  }
}
```

Relance l'application. Au démarrage, le groupe `notifications` reçoit ses partitions, puis, comme il est nouveau et en `earliest`, il lit les commandes présentes dans le topic :

```text
2026-12-05T23:37:07.511Z  INFO 21544 --- [boutique] [ntainer#0-0-C-1] o.s.k.l.KafkaMessageListenerContainer    : notifications: partitions assigned: [commandes-0, commandes-1, commandes-2]
2026-12-05T23:37:41.540Z  INFO 21544 --- [boutique] [ntainer#0-0-C-1] fr.cours.boutique.NotificationService    : Mail à client-1 : commande cmd-1 reçue (1 x clavier)
2026-12-05T23:37:41.579Z  INFO 21544 --- [boutique] [ntainer#0-0-C-1] fr.cours.boutique.NotificationService    : Mail à client-2 : commande cmd-2 reçue (2 x ecran)
2026-12-05T23:37:41.594Z  INFO 21544 --- [boutique] [ntainer#0-0-C-1] fr.cours.boutique.NotificationService    : Mail à client-1 : commande cmd-3 reçue (3 x souris)
```

Chez toi, les commandes de l'étape 3 sont lues dès le démarrage. Ici, elles ont été envoyées une demi-minute après, d'où l'écart d'horaires.

:::details Solution
- Rien ne s'affiche : vérifie `groupId` et `topics`, et que la classe a bien l'annotation `@Service` (sinon Spring ne la connaît pas).
- `The class 'xxx' is not in the trusted packages` : le message a un en-tête `__TypeId__` d'un paquetage absent de `spring.json.trusted.packages`.
- Relance l'application : les mails ne sont **pas** renvoyés. Le groupe a commité ses offsets.
:::

## Étape 5 : un deuxième service, le stock

```java
package fr.cours.boutique;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

@Service
public class StockService {

  private static final Logger log = LoggerFactory.getLogger(StockService.class);

  private final Map<String, Integer> stock = new ConcurrentHashMap<>(
      Map.of("clavier", 10, "souris", 20, "ecran", 3));

  @KafkaListener(topics = "commandes", groupId = "stock")
  public void traiter(Commande commande) {
    Integer avant = stock.get(commande.produit());
    if (avant == null) {
      throw new IllegalArgumentException("Produit inconnu : " + commande.produit());
    }
    int restant = avant - commande.quantite();
    stock.put(commande.produit(), restant);
    log.info("Stock {} : {} -> {}", commande.produit(), avant, restant);
  }
}
```

Le stock est une simple `Map` en mémoire (une `ConcurrentHashMap`, utilisable par plusieurs threads). Il repart de zéro à chaque redémarrage : c'est suffisant pour ce TP.

Relance l'application. Le groupe `stock` est **nouveau** : il lit tout l'historique, alors que `notifications` ne renvoie aucun mail.

```text
2026-12-05T23:38:01.244Z  INFO 22194 --- [boutique] [ntainer#1-0-C-1] o.s.k.l.KafkaMessageListenerContainer    : stock: partitions assigned: [commandes-0, commandes-1, commandes-2]
2026-12-05T23:38:01.246Z  INFO 22194 --- [boutique] [ntainer#0-0-C-1] o.s.k.l.KafkaMessageListenerContainer    : notifications: partitions assigned: [commandes-0, commandes-1, commandes-2]
2026-12-05T23:38:01.279Z  INFO 22194 --- [boutique] [ntainer#1-0-C-1] fr.cours.boutique.StockService           : Stock clavier : 10 -> 9
2026-12-05T23:38:01.280Z  INFO 22194 --- [boutique] [ntainer#1-0-C-1] fr.cours.boutique.StockService           : Stock souris : 20 -> 17
2026-12-05T23:38:01.280Z  INFO 22194 --- [boutique] [ntainer#1-0-C-1] fr.cours.boutique.StockService           : Stock ecran : 3 -> 1
```

Observe l'ordre : `cmd-1` (clavier) puis `cmd-3` (souris), toutes deux en partition 0, **puis** `cmd-2` (écran) en partition 1. L'ordre est respecté dans chaque partition, pas entre elles.

Une nouvelle commande est maintenant traitée par les **deux** groupes :

```bash
curl -X POST localhost:8080/commandes -H 'Content-Type: application/json' \
  -d '{"id":"cmd-4","client":"client-3","produit":"clavier","quantite":2}'
```

```text
Commande cmd-4 envoyée : partition 2, offset 0
```

```text
2026-12-05T23:38:30.983Z  INFO 22194 --- [boutique] [ntainer#1-0-C-1] fr.cours.boutique.StockService           : Stock clavier : 9 -> 7
2026-12-05T23:38:30.984Z  INFO 22194 --- [boutique] [ntainer#0-0-C-1] fr.cours.boutique.NotificationService    : Mail à client-3 : commande cmd-4 reçue (2 x clavier)
```

:::details Solution
`kafka-consumer-groups.sh --list` montre maintenant les groupes `stock` et `notifications` (et un `console-consumer-…` laissé par l'étape 3). Chaque `@KafkaListener` tourne dans son propre thread : `ntainer#0-0-C-1` pour notifications, `ntainer#1-0-C-1` pour stock (fin du nom de `org.springframework.kafka.KafkaListenerEndpointContainer#…`).
:::

## QCM

:::quiz Spring Kafka
? Quel objet Spring sert à envoyer un message ?
- [ ] `KafkaListener`
- [x] `KafkaTemplate`
- [ ] `KafkaConsumer`
> On le reçoit par injection ; Spring Boot le configure à partir de `application.yml`.

? Deux méthodes `@KafkaListener` lisent `commandes`, l'une avec `groupId = "stock"`, l'autre avec `groupId = "notifications"`. Une commande arrive. Combien de méthodes sont appelées ?
- [ ] Une seule, au hasard
- [x] Les deux
- [ ] Aucune tant qu'on n'a pas commité
> Deux groupes différents : chacun reçoit tous les messages.

? À quoi sert l'en-tête `__TypeId__` ajouté par `JacksonJsonSerializer` ?
- [ ] À choisir la partition
- [x] À dire au consumer quelle classe Java recréer
- [ ] À chiffrer le message
> Le consumer n'accepte que les classes des `trusted.packages`.

? On redémarre l'application. Pourquoi les mails ne sont-ils pas renvoyés ?
- [ ] Parce que les messages ont été supprimés du topic
- [x] Parce que le groupe `notifications` a commité ses offsets
- [ ] Parce que `auto-offset-reset` vaut `latest`
:::

## Exercices

:::exercise
1. Envoie trois commandes pour `client-4` et `client-5`. Les partitions annoncées par l'API correspondent-elles au [tableau de la leçon sur les partitions](/cours/kafka/01-fondamentaux/02-topics-partitions-offsets#la-cle-decide-de-la-partition) ?
2. Ajoute un service `FacturationService` (groupe `facturation`) qui affiche `Facture pour client-1 : 1 x clavier`. Au démarrage, combien de factures affiche-t-il ? Pourquoi ?
3. Change `groupId = "stock"` en `groupId = "stock-v2"` et relance. Que se passe-t-il ? Est-ce grave pour un vrai service de stock ?
4. Retire `.join()` dans le contrôleur. Que peux-tu encore renvoyer au client ?
:::

:::details Solutions
1. Oui : `client-4` → partition 0, `client-5` → partition 1 (avec 3 partitions). Le client Java utilise le même algorithme (murmur2) que l'outil en ligne de commande.
2. ```java
   @Service
   public class FacturationService {
     private static final Logger log = LoggerFactory.getLogger(FacturationService.class);

     @KafkaListener(topics = "commandes", groupId = "facturation")
     public void facturer(Commande commande) {
       log.info("Facture pour {} : {} x {}", commande.client(), commande.quantite(), commande.produit());
     }
   }
   ```
   Il affiche une facture pour **chaque** commande déjà présente dans le topic : c'est un nouveau groupe, en `earliest`.
3. `stock-v2` est un nouveau groupe : il relit tout l'historique et retire le stock une seconde fois pour chaque commande. Pour un vrai stock, ce serait faux : changer le `groupId` d'un service en production revient à le faire repartir de zéro.
4. Sans attendre, on ne connaît ni la partition ni l'offset au moment de répondre : on peut seulement dire « Commande reçue ». On peut réagir au résultat plus tard avec `kafka.send(...).whenComplete((resultat, erreur) -> ...)`, par exemple pour journaliser un échec.
:::
