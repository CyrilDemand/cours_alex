## Un message qui fait planter

Un client commande un **tapis** de souris. Le service stock ne connaît pas ce produit : la méthode `traiter` lance une exception.

Que faire de ce message ?

- **Réessayer** ? Utile si l'erreur est passagère (base de données momentanément indisponible). Inutile ici : le tapis restera inconnu.
- **L'ignorer** ? Le message est perdu, personne ne le saura.
- **Bloquer** la partition jusqu'à ce qu'un humain intervienne ? Toutes les commandes suivantes de cette partition attendent.

La bonne pratique : réessayer **quelques fois**, puis **mettre le message de côté** dans un topic spécial pour l'examiner plus tard, et passer au suivant.

:::definition Dead letter topic (DLT)
Un **dead letter topic** (« topic des lettres mortes », comme le service postal des lettres qu'on ne peut pas distribuer) est un topic où l'on range les messages qu'un consumer n'a pas réussi à traiter. On les y retrouve avec la raison de l'échec, pour les corriger et éventuellement les rejouer.
:::

On continue le projet de [la leçon précédente](/cours/kafka/03-kafka-en-pratique/02-spring-kafka), avec Kafka et l'application lancés.

## Étape 1 : le comportement par défaut

Envoie une commande de tapis :

```bash
curl -X POST localhost:8080/commandes -H 'Content-Type: application/json' \
  -d '{"id":"cmd-5","client":"client-4","produit":"tapis","quantite":1}'
```

```text
Commande cmd-5 envoyée : partition 0, offset 2
```

Les logs de l'application (lignes raccourcies) :

```text
23:38:41.725Z  INFO … NotificationService    : Mail à client-4 : commande cmd-5 reçue (1 x tapis)
23:38:41.731Z  INFO … ClassicKafkaConsumer   : [Consumer clientId=consumer-stock-2, groupId=stock] Seeking to offset 2 for partition commandes-0
23:38:41.731Z  INFO … KafkaMessageListenerContainer : Record in retry and not yet recovered
23:38:42.230Z  INFO … ClassicKafkaConsumer   : [Consumer clientId=consumer-stock-2, groupId=stock] Seeking to offset 2 for partition commandes-0
…  (9 fois en tout)
23:38:46.264Z ERROR … DefaultErrorHandler    : Backoff FixedBackOffExecution[interval=0, currentAttempts=10, maxAttempts=9] exhausted for commandes-0@2

org.springframework.kafka.listener.ListenerExecutionFailedException: Listener method 'public void fr.cours.boutique.StockService.traiter(fr.cours.boutique.Commande)' threw exception
…
Caused by: java.lang.IllegalArgumentException: Produit inconnu : tapis
```

Ce qui s'est passé :

1. `traiter` lance l'exception.
2. Le **gestionnaire d'erreurs** de Spring Kafka, `DefaultErrorHandler`, replace le consumer sur le même message (`Seeking to offset 2`) et réessaie : 1 essai + 9 nouvelles tentatives = 10 essais.
3. Après le 10ᵉ échec, il écrit une erreur dans les logs… et **passe au message suivant**. L'offset est commité : `cmd-5` est perdue pour le stock.

Le service notifications, lui, a bien envoyé son mail : chaque groupe gère ses erreurs de son côté.

:::warning Lire les logs
Une erreur dans un `@KafkaListener` ne remonte jamais jusqu'au client HTTP : la commande a été acceptée depuis longtemps. Si personne ne lit les logs, l'erreur passe inaperçue. D'où l'intérêt de garder ces messages dans un topic.
:::

## Étape 2 : DefaultErrorHandler et DeadLetterPublishingRecoverer

On remplace le gestionnaire par défaut par le nôtre. Dans `KafkaConfig`, ajoute le topic `commandes-dlt` et un bean `DefaultErrorHandler` :

```java
package fr.cours.boutique;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

@Configuration
public class KafkaConfig {

  @Bean
  NewTopic commandes() {
    return TopicBuilder.name("commandes").partitions(3).replicas(1).build();
  }

  @Bean
  NewTopic commandesDlt() {
    return TopicBuilder.name("commandes-dlt").partitions(3).replicas(1).build();
  }

  @Bean
  DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template);
    // 2 nouvelles tentatives, à 1 seconde d'intervalle, puis le dead letter topic
    return new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 2));
  }
}
```

| Pièce | Rôle |
|---|---|
| `FixedBackOff(1000L, 2)` | la politique de nouvelles tentatives : attendre 1 000 ms, 2 fois au plus |
| `DeadLetterPublishingRecoverer` | le « plan B » quand les tentatives sont épuisées : publier le message dans `<topic>-dlt`, **dans la même partition** |
| `DefaultErrorHandler` | le gestionnaire qui combine les deux |

Spring Boot repère tout seul un bean de type `DefaultErrorHandler` et l'utilise pour tous les `@KafkaListener`. Le topic `commandes-dlt` a autant de partitions que `commandes`, puisque le message garde son numéro de partition.

Relance, puis commande un autre tapis :

```bash
curl -X POST localhost:8080/commandes -H 'Content-Type: application/json' \
  -d '{"id":"cmd-6","client":"client-5","produit":"tapis","quantite":1}'
```

```text
Commande cmd-6 envoyée : partition 1, offset 1
```

```text
23:39:36.923Z  INFO … NotificationService    : Mail à client-5 : commande cmd-6 reçue (1 x tapis)
23:39:37.928Z  INFO … ClassicKafkaConsumer   : [Consumer clientId=consumer-stock-2, groupId=stock] Seeking to offset 1 for partition commandes-1
23:39:37.929Z  INFO … KafkaMessageListenerContainer : Record in retry and not yet recovered
23:39:38.934Z  INFO … ClassicKafkaConsumer   : [Consumer clientId=consumer-stock-2, groupId=stock] Seeking to offset 1 for partition commandes-1
23:39:38.935Z  INFO … KafkaMessageListenerContainer : Record in retry and not yet recovered
```

Deux nouvelles tentatives à une seconde d'intervalle, puis plus rien : pas d'`ERROR`, le message est parti dans le DLT. Lis-le :

```bash
docker exec -it kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic commandes-dlt --from-beginning \
  --formatter-property print.partition=true --formatter-property print.key=true
```

```text
Partition:1	client-5	{"id":"cmd-6","client":"client-5","produit":"tapis","quantite":1}
```

Même clé, même valeur, même partition (1) que le message d'origine. Ajoute `--formatter-property print.headers=true` : le recoverer a ajouté des **en-têtes** qui racontent l'échec.

| En-tête | Valeur pour `cmd-6` |
|---|---|
| `kafka_dlt-exception-fqcn` | `org.springframework.kafka.listener.ListenerExecutionFailedException` |
| `kafka_dlt-exception-cause-fqcn` | `java.lang.IllegalArgumentException` |
| `kafka_dlt-exception-message` | `Listener method '…' threw exception; Produit inconnu : tapis` |
| `kafka_dlt-exception-stacktrace` | la pile d'appels complète |
| `kafka_dlt-original-topic` | `commandes` |
| `kafka_dlt-original-partition`, `…-offset`, `…-timestamp` | position d'origine (en binaire, d'où un affichage illisible) |
| `kafka_dlt-original-consumer-group` | `stock` |

:::details Solution
- Le DLT reste vide : vérifie que le bean s'appelle bien `DefaultErrorHandler` (et pas une autre classe) et que la classe a `@Configuration`.
- Pour voir les en-têtes un par un, ajoute `--formatter-property headers.separator='#'` puis repère les `#`.
- Le nom `commandes-dlt` est le nom par défaut de Spring Kafka 4 : topic d'origine + `-dlt`. On peut en choisir un autre en passant une fonction au constructeur de `DeadLetterPublishingRecoverer`.
:::

## Étape 3 : le message illisible

Autre cas : un message qui n'est **même pas** du JSON. On l'appelle une **pilule empoisonnée** (*poison pill*). Envoie-le avec l'outil en ligne de commande, l'application étant arrêtée :

```bash
echo 'pas du json' | docker exec -i kafka /opt/kafka/bin/kafka-console-producer.sh \
  --bootstrap-server localhost:9092 --topic commandes
```

:::definition Poison pill
Un message qu'aucun consumer ne peut désérialiser. Sans protection, le consumer échoue avant même d'appeler ta méthode, et risque de bloquer sur ce message.
:::

C'est là que sert l'`ErrorHandlingDeserializer` configuré dans `application.yml` : au lieu de planter, il transmet une `DeserializationException` au gestionnaire d'erreurs. Celui-ci ne réessaie **pas** (relire les mêmes octets donnerait la même erreur) et envoie tout de suite le message au DLT.

Relance l'application, puis relis le DLT :

```text
Partition:1	client-5	{"id":"cmd-6","client":"client-5","produit":"tapis","quantite":1}
Partition:2	null	"cGFzIGR1IGpzb24="
Partition:2	null	"cGFzIGR1IGpzb24="
```

Deux remarques :

- Le message est là **deux fois** : il a échoué dans le groupe `stock` **et** dans le groupe `notifications`, chacun l'a mis de côté.
- La valeur n'est plus `pas du json` mais `"cGFzIGR1IGpzb24="`. Le recoverer a reçu les octets bruts du message (un `byte[]`), et notre `KafkaTemplate` les a passés au `JacksonJsonSerializer`, qui écrit un tableau d'octets en **Base64** entre guillemets. On peut le vérifier :

```bash
printf '%s' 'pas du json' | base64
```

```text
cGFzIGR1IGpzb24=
```

:::details Solution
La Base64 code 3 octets en 4 caractères pris parmi 64 (A–Z, a–z, 0–9, `+`, `/`) ; `=` complète la fin. `pas du json` fait 11 octets, d'où 16 caractères. Le message n'est pas perdu, mais il faut le décoder avant de le lire (`echo cGFzIGR1IGpzb24= | base64 -d`). L'étape suivante corrige ce défaut.
:::

## Étape 4 : garder les octets bruts

Il faut un `KafkaTemplate` qui écrive les `byte[]` **tels quels**, et le reste en JSON. Spring Kafka fournit un sérialiseur aiguilleur, `DelegatingByTypeSerializer`, qui choisit un sérialiseur selon le **type** de la valeur. Remplace le bean `errorHandler` :

```java
  @Bean
  DefaultErrorHandler errorHandler(ProducerFactory<Object, Object> pf) {
    // Le message en erreur part tel quel dans <topic>-dlt :
    // octets bruts s'il n'a pas pu être lu, JSON sinon.
    var valeurs = new DelegatingByTypeSerializer(Map.of(
        byte[].class, new ByteArraySerializer(),
        Object.class, new JacksonJsonSerializer<>()), true);
    var template = new KafkaTemplate<>(new DefaultKafkaProducerFactory<>(
        pf.getConfigurationProperties(), new StringSerializer(), valeurs));
    var recoverer = new DeadLetterPublishingRecoverer(template);
    // Après l'échec : 2 nouveaux essais, à 1 seconde d'intervalle, puis le DLT
    return new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 2));
  }
```

Avec ces imports en plus :

```java
import java.util.Map;
import org.apache.kafka.common.serialization.ByteArraySerializer;
import org.apache.kafka.common.serialization.StringSerializer;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.ProducerFactory;
import org.springframework.kafka.support.serializer.DelegatingByTypeSerializer;
import org.springframework.kafka.support.serializer.JacksonJsonSerializer;
```

- `pf.getConfigurationProperties()` reprend les réglages de `application.yml` (adresse de Kafka, etc.) ;
- le `true` final autorise l'aiguillage par **sous-type** : une `Commande` n'est pas exactement `Object`, mais elle en hérite, elle part donc en JSON.

Arrête l'application, renvoie `pas du json` avec la commande de l'étape 3, relance l'application, puis relis le DLT :

```text
Partition:1	Offset:0	client-5	{"id":"cmd-6","client":"client-5","produit":"tapis","quantite":1}
Partition:2	Offset:0	null	"cGFzIGR1IGpzb24="
Partition:2	Offset:1	null	"cGFzIGR1IGpzb24="
Partition:2	Offset:2	null	pas du json
Partition:2	Offset:3	null	pas du json
```

(Affiché ici avec `--formatter-property print.offset=true` en plus.) Les nouveaux messages illisibles sont rangés **tels quels**.

:::details Solution
Le fichier complet est dans la solution du mini-projet, [boutique-solution.zip](/kafka/boutique-solution.zip), `src/main/java/fr/cours/boutique/KafkaConfig.java` (il contient en plus le topic `alertes-stock` de [la leçon suivante](/cours/kafka/03-kafka-en-pratique/04-mini-projet)).

Si la compilation échoue sur `DelegatingByTypeSerializer`, vérifie l'import `org.springframework.kafka.support.serializer.DelegatingByTypeSerializer`.
:::

## Quelles erreurs réessayer ?

| Type d'erreur | Exemple | Réessayer ? |
|---|---|---|
| Passagère | base de données ou API indisponible quelques secondes | oui, avec un délai qui grandit (`ExponentialBackOff`) |
| Définitive | produit inconnu, données invalides | non : DLT directement |
| Désérialisation | message illisible | non : DLT directement (déjà le cas par défaut) |

On peut dire au gestionnaire de ne pas réessayer certaines exceptions :

```java
var handler = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 2));
handler.addNotRetryableExceptions(IllegalArgumentException.class);
```

## QCM

:::quiz Erreurs et DLT
? Sans configuration, que fait Spring Kafka d'un message dont le traitement échoue toujours ?
- [ ] Il bloque la partition pour toujours
- [x] Il réessaie 10 fois en tout, écrit une erreur dans les logs, puis passe au suivant
- [ ] Il l'envoie dans un dead letter topic
> Le `DefaultErrorHandler` par défaut n'a pas de recoverer : le message est simplement sauté.

? Comment s'appelle par défaut le dead letter topic de `commandes` avec Spring Kafka 4 ?
- [ ] `commandes.DLT`
- [x] `commandes-dlt`
- [ ] `dead-letters`

? Avec `new FixedBackOff(1000L, 2)`, combien de fois la méthode est-elle appelée en tout pour un message qui échoue toujours ?
- [ ] 2
- [x] 3
- [ ] 1000
> 1 essai + 2 nouvelles tentatives, espacées d'1 seconde.

? Pourquoi une `DeserializationException` n'est-elle pas réessayée ?
- [x] Les mêmes octets donneront toujours la même erreur
- [ ] Parce que Kafka supprime le message
- [ ] Parce que le producer le renvoie automatiquement

? Un message illisible apparaît deux fois dans `commandes-dlt`. Pourquoi ?
- [ ] Le producer l'a envoyé deux fois
- [x] Deux groupes (`stock` et `notifications`) ont chacun échoué et l'ont mis de côté
- [ ] Le DLT duplique toujours les messages
:::

## Exercices

:::exercise
1. Modifie l'error handler pour faire 4 nouvelles tentatives espacées de 500 ms. Combien de temps, au minimum, un message en échec met-il à arriver dans le DLT ?
2. Fais en sorte que `IllegalArgumentException` parte directement dans le DLT, sans nouvelle tentative. Vérifie dans les logs qu'il n'y a plus de `Seeking to offset`.
3. Écris un `@KafkaListener` sur `commandes-dlt` (groupe `support`) qui affiche `À vérifier : <valeur>`. Quel type de paramètre faut-il, sachant que le DLT contient du JSON **et** du texte brut ?
4. Une commande est rejetée parce que le produit `tapis` n'était pas encore au catalogue. On l'ajoute. Comment « rejouer » la commande ?
:::

:::details Solutions
1. `new FixedBackOff(500L, 4)` : 4 attentes de 500 ms, soit au moins 2 secondes (plus le temps des 5 appels).
2. ```java
   var handler = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 2));
   handler.addNotRetryableExceptions(IllegalArgumentException.class);
   return handler;
   ```
   Le message part au DLT dès le premier échec.
3. Le plus simple est de recevoir le message brut et d'afficher sa valeur en texte. Comme la configuration globale désérialise en `Commande`, on surcharge le désérialiseur pour ce listener :
   ```java
   @KafkaListener(topics = "commandes-dlt", groupId = "support", properties = {
       "value.deserializer=org.apache.kafka.common.serialization.StringDeserializer"})
   public void aVerifier(String valeur) {
     log.warn("À vérifier : {}", valeur);
   }
   ```
4. Relire le message dans `commandes-dlt` et le renvoyer dans `commandes` (avec la même clé), par exemple avec un petit programme ou un endpoint d'administration. On peut aussi, pour quelques messages, le recopier à la main avec `kafka-console-producer.sh`. Le traitement du stock doit alors être idempotent ([rappel](/cours/kafka/02-produire-consommer/03-garanties-livraison#ecrire-un-consumer-idempotent)).
:::
