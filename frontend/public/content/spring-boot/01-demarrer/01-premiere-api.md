## Spring, Spring Boot : c'est quoi ?

:::definition Spring et Spring Boot
**Spring** est un framework Java qui fournit les briques d'une application : serveur web, accès aux bases de données, sécurité, etc.
**Spring Boot** est une surcouche qui configure tout ça automatiquement : tu ajoutes une dépendance, et elle fonctionne sans configuration. Il embarque aussi son propre serveur web (Tomcat), donc l'application se lance avec un simple `java -jar`.
:::

Dans ce cours, on construit une petite **API REST** qui gère une liste de tâches. Une API REST est un programme qui répond à des requêtes HTTP (`GET`, `POST`…) en renvoyant des données, en général au format **JSON**.

:::info Prérequis
Les bases de Java : classes, objets, records et collections. Voir le cours [Développement Java](/cours/java).
:::

## L'idée clé : l'injection de dépendances

Sans Spring, chaque classe crée elle-même les objets dont elle a besoin :

```java
public class TacheController {
    private final TacheService service = new TacheService(); // couplage fort
}
```

Avec Spring, la classe **déclare** ce dont elle a besoin dans son constructeur, et c'est Spring qui le lui fournit :

```java
public class TacheController {
    private final TacheService service;

    public TacheController(TacheService service) { // Spring passe le service
        this.service = service;
    }
}
```

:::definition Bean et conteneur
Spring crée et gère lui-même certains objets, appelés **beans** : en général une seule instance de chacun pour toute l'application. L'ensemble forme le **conteneur** (ou *contexte*). Une classe annotée `@Service`, `@RestController`, `@Component` ou `@Repository` devient un bean.
:::

:::tip Pourquoi c'est utile
- On peut remplacer un bean par un autre (une fausse base de données dans les tests, par exemple) sans toucher au code qui l'utilise.
- On n'a plus à gérer le cycle de vie des objets ni l'ordre de création.
:::

## Créer le projet

Va sur **[start.spring.io](https://start.spring.io)** et choisis :

| Option | Valeur |
|---|---|
| Project | Maven |
| Language | Java |
| Java | 21 |
| Dependencies | **Spring Web**, **Validation** |

Télécharge le zip, ouvre-le dans ton IDE (IntelliJ IDEA conseillé). Structure obtenue :

```text
mon-api/
├── pom.xml                         dépendances (Maven)
├── mvnw, mvnw.cmd                  Maven embarqué : pas besoin de l'installer
└── src/
    ├── main/
    │   ├── java/fr/exemple/api/
    │   │   └── ApiApplication.java  classe principale (@SpringBootApplication)
    │   └── resources/
    │       └── application.properties   configuration (port, BDD…)
    └── test/                       tests
```

:::warning Où mettre tes classes
Spring ne trouve que les classes rangées dans le **même package** que la classe `@SpringBootApplication`, ou dans un **sous-package** (ici `fr.exemple.api.todo`, par exemple). Une classe placée ailleurs sera ignorée sans message d'erreur.
:::

## Coder l'API, couche par couche

Une application Spring se découpe en **couches** :

| Couche | Annotation | Rôle |
|---|---|---|
| Contrôleur | `@RestController` | Reçoit la requête HTTP, renvoie la réponse. Pas de logique métier. |
| Service | `@Service` | La logique métier : règles, calculs. |
| Repository | `@Repository` | L'accès aux données (base de données). On le verra plus tard. |

### Les données : des records

```java
public record Tache(long id, String titre, boolean faite) {}

public record NouvelleTache(@NotBlank String titre) {}
```

`Tache` est ce que l'API renvoie. `NouvelleTache` est ce que le client envoie pour créer une tâche : juste un titre, qui ne doit pas être vide (`@NotBlank`).

### Le service

```java
@Service
public class TacheService {

    private final List<Tache> taches = new ArrayList<>();
    private final AtomicLong compteur = new AtomicLong();

    public List<Tache> toutes() {
        return taches;
    }

    public Optional<Tache> parId(long id) {
        return taches.stream().filter(t -> t.id() == id).findFirst();
    }

    public Tache creer(String titre) {
        Tache tache = new Tache(compteur.incrementAndGet(), titre, false);
        taches.add(tache);
        return tache;
    }
}
```

:::note Stockage en mémoire
Pour commencer, les tâches sont dans une simple `List` : elles disparaissent quand l'application s'arrête. Brancher une vraie base de données (Spring Data JPA) fera l'objet d'une prochaine leçon.
:::

### Le contrôleur

```java
@RestController
@RequestMapping("/api/taches")
public class TacheController {

    private final TacheService service;

    public TacheController(TacheService service) {
        this.service = service;
    }

    @GetMapping
    public List<Tache> lister() {
        return service.toutes();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Tache> trouver(@PathVariable long id) {
        return service.parId(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Tache creer(@Valid @RequestBody NouvelleTache demande) {
        return service.creer(demande.titre());
    }
}
```

| Annotation | Signification |
|---|---|
| `@RestController` | Les méthodes renvoient des données, converties automatiquement en JSON |
| `@RequestMapping("/api/taches")` | Préfixe commun à toutes les routes de la classe |
| `@GetMapping`, `@PostMapping` | La méthode HTTP et le chemin traités |
| `@PathVariable` | Récupère une partie de l'URL (`/api/taches/42` → `id = 42`) |
| `@RequestBody` | Convertit le JSON reçu en objet Java |
| `@Valid` | Applique les contraintes (`@NotBlank`…) ; si elles échouent, réponse 400 |
| `@ResponseStatus(CREATED)` | Répond 201 au lieu de 200 |

## Lancer et tester

```bash
./mvnw spring-boot:run      # Windows : mvnw.cmd spring-boot:run
```

Dans les logs, attends la ligne `Tomcat started on port 8080`. Puis, dans un autre terminal :

```bash
curl -i -X POST localhost:8080/api/taches \
     -H 'Content-Type: application/json' \
     -d '{"titre":"Réviser le binaire"}'
# HTTP/1.1 201
# {"id":1,"titre":"Réviser le binaire","faite":false}

curl localhost:8080/api/taches
# [{"id":1,"titre":"Réviser le binaire","faite":false}]

curl -i localhost:8080/api/taches/42
# HTTP/1.1 404

curl -i -X POST localhost:8080/api/taches -H 'Content-Type: application/json' -d '{"titre":""}'
# HTTP/1.1 400
```

:::details-open Les codes HTTP à connaître
| Code | Nom | Quand |
|:---:|---|---|
| 200 | OK | Requête réussie |
| 201 | Created | Ressource créée (après un `POST`) |
| 204 | No Content | Réussi, rien à renvoyer (souvent après un `DELETE`) |
| 400 | Bad Request | Données envoyées invalides |
| 404 | Not Found | La ressource n'existe pas |
| 500 | Internal Server Error | Bug côté serveur (une exception non gérée) |
:::

:::tip Changer le port
Dans `src/main/resources/application.properties` : `server.port=9090`.
:::

## Exercices

:::exercise
1. Ajouter une route `DELETE /api/taches/{id}` qui supprime une tâche et répond 204, ou 404 si elle n'existe pas.
2. Ajouter une route `PATCH /api/taches/{id}/faite` qui marque la tâche comme faite.
3. Que se passe-t-il si tu crées une méthode `new TacheService()` dans le contrôleur au lieu de l'injecter ? Les tâches créées via le contrôleur seront-elles visibles par un autre bean qui reçoit `TacheService` ?
:::

:::details Solutions
1. Dans le service : `public boolean supprimer(long id) { return taches.removeIf(t -> t.id() == id); }`. Dans le contrôleur :
   ```java
   @DeleteMapping("/{id}")
   public ResponseEntity<Void> supprimer(@PathVariable long id) {
       return service.supprimer(id)
               ? ResponseEntity.noContent().build()
               : ResponseEntity.notFound().build();
   }
   ```
2. Un record est immuable : on **remplace** la tâche par une copie modifiée.
   ```java
   public Optional<Tache> marquerFaite(long id) {
       for (int i = 0; i < taches.size(); i++) {
           Tache t = taches.get(i);
           if (t.id() == id) {
               Tache faite = new Tache(t.id(), t.titre(), true);
               taches.set(i, faite);
               return Optional.of(faite);
           }
       }
       return Optional.empty();
   }
   ```
3. Non. Le contrôleur aurait **sa propre instance** du service, différente de celle que Spring donne aux autres beans : deux listes de tâches séparées. C'est l'intérêt de l'injection : tout le monde partage le même bean.
:::
