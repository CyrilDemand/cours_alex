## Le docker-compose.yml de ce site

Le site que tu lis tourne avec Docker Compose. Voici son fichier, `docker-compose.yml`, à la racine du dépôt :

```yaml
# Lancement : docker compose up -d --build
# Le site est servi sur http://localhost:${HTTP_PORT:-8080}
services:
  backend:
    build: ./backend
    restart: unless-stopped
    environment:
      SPRING_PROFILES_ACTIVE: ${SPRING_PROFILES_ACTIVE:-prod}

  frontend:
    build: ./frontend
    restart: unless-stopped
    depends_on:
      backend:
        condition: service_healthy
    ports:
      - "${HTTP_BIND:-0.0.0.0}:${HTTP_PORT:-8080}:80"
```

Deux services, construits avec les Dockerfile vus dans [la leçon sur le multi-stage](/cours/conteneurs/03-images/02-multi-stage#les-dockerfile-de-ce-site) :

- `backend` : l'API Spring Boot, **sans port publié** : on ne peut l'atteindre que depuis l'autre conteneur ;
- `frontend` : nginx, qui sert le site et transmet `/api/` à `http://backend:8080` (voir `frontend/nginx.conf`). C'est le **seul** point d'entrée.

Tu reconnais `build`, `environment`, `depends_on` et `ports`. Restent trois nouveautés : `restart`, `condition: service_healthy`, et les `${…}`. On les étudie une par une sur le projet `mon-appli` de la [leçon précédente](/cours/conteneurs/04-compose/01-compose-bases), avant de revenir à ce fichier.

## Attendre qu'un service soit prêt : healthcheck

### Le problème

`depends_on: [api]` garantit que le **conteneur** `api` est démarré avant `web`. Mais une application met du temps à être **prête** : Spring Boot prend plusieurs secondes à démarrer, PostgreSQL aussi. Pendant ce temps, `web` envoie déjà des requêtes… qui échouent.

:::definition Healthcheck
Un **healthcheck** (test de santé) est une commande que Docker lance **régulièrement dans le conteneur** pour savoir si l'application va bien. Code de retour 0 : en bonne santé (*healthy*) ; autre code : en mauvaise santé (*unhealthy*). Revois [les codes de retour](/cours/linux/03-processus-filtres/02-redirections-pipes#les-codes-de-retour).
:::

### Le healthcheck dans compose.yaml

```yaml
  api:
    build: ./api
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:8000/"]
      interval: 5s
      timeout: 3s
      retries: 3
      start_period: 5s
```

| Clé | Sens |
|---|---|
| `test` | la commande de test ; `CMD` puis le programme et ses arguments. Ici : demander la page d'accueil de l'API avec `wget` (présent dans Alpine) |
| `interval` | toutes les 5 secondes |
| `timeout` | si la commande dure plus de 3 secondes, c'est un échec |
| `retries` | 3 échecs d'affilée pour passer *unhealthy* |
| `start_period` | délai de grâce au démarrage : les échecs n'y comptent pas |

Le test tourne **dans** le conteneur : `127.0.0.1` est donc l'API elle-même.

### condition: service_healthy

Côté `web`, on remplace la liste `depends_on` par une forme détaillée :

```yaml
  web:
    depends_on:
      api:
        condition: service_healthy
```

| Condition | `web` démarre quand… |
|---|---|
| `service_started` (par défaut) | le conteneur `api` est lancé |
| `service_healthy` | le healthcheck de `api` a réussi |
| `service_completed_successfully` | `api` s'est **terminé** avec le code 0 (pour une tâche de préparation, comme créer les tables) |

```bash
docker compose up -d
```

```text
 Container mon-appli-api-1 Starting
 Container mon-appli-api-1 Started
 Container mon-appli-api-1 Waiting
 Container mon-appli-api-1 Healthy
 Container mon-appli-web-1 Starting
 Container mon-appli-web-1 Started
```

`Waiting`, puis `Healthy` (environ 5 secondes plus tard), et **seulement alors** `web` démarre. `docker compose ps` affiche l'état de santé :

```text
SERVICE   STATUS                   PORTS
api       Up 5 seconds (healthy)   8000/tcp
db        Up 5 seconds             5432/tcp
web       Up Less than a second    0.0.0.0:9090->80/tcp
```

(Le port 9090 vient du fichier `.env`, [plus bas](#le-fichier-env).) Le détail des derniers tests est dans `docker inspect` :

```bash
docker inspect -f '{{json .State.Health}}' mon-appli-api-1
```

```json
{
    "Status": "healthy",
    "FailingStreak": 0,
    "Log": [
        {
            "Start": "2026-12-05T03:15:27.045936825Z",
            "End": "2026-12-05T03:15:27.121763618Z",
            "ExitCode": 0,
            "Output": "Salut depuis l'API !\n"
        }
    ]
}
```

### Quand le test échoue

Faisons exprès une erreur : le test interroge le port 9999, où rien n'écoute.

```text
 Container mon-appli-api-1 Waiting
 Container mon-appli-api-1 Error dependency api failed to start
 Container mon-appli-web-1 not started: condition "service_healthy" of service "api" not met
dependency failed to start: container mon-appli-api-1 is unhealthy
```

```text
SERVICE   STATUS
api       Up 15 seconds (unhealthy)
db        Up 15 seconds
web       Created
```

Au bout de 15 secondes (5 s de grâce, puis 3 échecs espacés de 5 s), `api` est *unhealthy*, et Compose **refuse** de démarrer `web`. Le journal du test donne la raison : `wget: can't connect to remote host (127.0.0.1): Connection refused`.

:::tip Healthcheck dans le Dockerfile ou dans Compose ?
Les deux marchent. Dans le Dockerfile (`HEALTHCHECK …`), il voyage avec l'image : c'est le choix de ce site, dans `backend/Dockerfile` (il interroge `/actuator/health`, la page de santé de Spring Boot) et dans `frontend/Dockerfile`. Dans `compose.yaml`, il peut être ajouté à une image qui n'en a pas (comme `postgres`, qu'on teste avec `pg_isready`).
:::

## Redémarrer tout seul : restart

Un serveur doit continuer à tourner après un plantage, ou après un redémarrage de la machine. C'est la **politique de redémarrage** :

| `restart:` | Docker relance le conteneur… |
|---|---|
| `no` (par défaut) | jamais |
| `on-failure` | s'il s'arrête avec un code d'erreur (différent de 0) |
| `always` | toujours, même après un `docker compose stop` suivi d'un redémarrage de Docker |
| `unless-stopped` | toujours, **sauf** si tu l'as arrêté toi-même |

`unless-stopped` est le choix habituel pour un serveur : il revient après un plantage ou un redémarrage de la machine, mais respecte un arrêt volontaire. Essai : on tue le processus principal de l'API.

```bash
docker compose exec api kill 1
docker compose ps api
docker inspect -f "{{.RestartCount}} {{.HostConfig.RestartPolicy.Name}}" mon-appli-api-1
docker compose logs api
```

```text
SERVICE   STATUS
api       Up 1 second (health: starting)
1 unless-stopped
api-1  | Serveur prêt sur le port 8000
api-1  | 127.0.0.1 - - [05/Dec/2026 03:15:57] "GET / HTTP/1.1" 200 -
api-1  | Serveur prêt sur le port 8000
```

L'API s'est arrêtée, Docker l'a relancée aussitôt (`RestartCount` vaut 1), et `Serveur prêt` apparaît deux fois. La ligne du milieu est le healthcheck (il vient de `127.0.0.1`).

:::warning restart ne répare rien
Si l'application plante à cause d'un bug ou d'une mauvaise configuration, elle replantera à chaque redémarrage. `docker compose ps` affiche alors `Restarting` en boucle : lis `docker compose logs` pour trouver la cause.
:::

## Variables et fichier .env

### ${VARIABLE:-défaut}

Un même `compose.yaml` sert sur ton PC et sur le serveur, avec des réglages différents (port, mots de passe). Compose remplace les `${…}` par des **variables d'environnement**, comme le shell :

| Écriture | Résultat |
|---|---|
| `${HTTP_PORT}` | la valeur de `HTTP_PORT` (vide si elle n'existe pas, avec un avertissement) |
| `${HTTP_PORT:-8080}` | la valeur de `HTTP_PORT`, ou `8080` si elle est vide ou absente |
| `${POSTGRES_PASSWORD:?message}` | la valeur, ou **erreur** avec ce message si elle est absente |

Notre `mon-appli` devient :

```yaml
services:
  web:
    image: nginx:alpine
    restart: unless-stopped
    ports:
      - "${HTTP_BIND:-0.0.0.0}:${HTTP_PORT:-8080}:80"
    …
  api:
    environment:
      MESSAGE: ${MESSAGE:-Salut}
    …
  db:
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?Définis POSTGRES_PASSWORD dans .env}
      POSTGRES_DB: cours
```

Sans aucune variable définie :

```bash
docker compose config
```

```text
Error while interpolating services.db.environment.POSTGRES_PASSWORD: required variable POSTGRES_PASSWORD is missing a value: Définis POSTGRES_PASSWORD dans .env
```

Bien : plus de mot de passe `secret` écrit en dur, et un message clair si on l'oublie. `docker compose config` affiche le fichier **après** remplacement des variables : c'est l'outil pour vérifier ce que Compose va vraiment faire.

### Le fichier .env

Compose lit automatiquement un fichier `.env` placé à côté de `compose.yaml` :

```text
HTTP_PORT=9090
POSTGRES_PASSWORD=un-vrai-mot-de-passe
```

```bash
docker compose config | grep -E 'published|host_ip|MESSAGE|POSTGRES_PASSWORD'
```

```text
      MESSAGE: Salut
      POSTGRES_PASSWORD: un-vrai-mot-de-passe
        host_ip: 0.0.0.0
        published: "9090"
```

`HTTP_PORT` vient du `.env`, `MESSAGE` et `HTTP_BIND` de leur valeur par défaut. Une variable du shell est **prioritaire** sur le `.env` :

```bash
HTTP_PORT=7070 MESSAGE=Hello docker compose config | grep -E 'published|MESSAGE'
```

```text
      MESSAGE: Hello
        published: "7070"
```

(`VAR=valeur commande` définit la variable pour cette seule commande.)

:::danger .env ne va pas dans Git
Le `.env` contient les mots de passe de **ta** machine. Ajoute-le au `.gitignore`, et versionne à la place un modèle sans secret, `.env.example`. C'est ce que fait ce dépôt :

```text
# Copier en .env et adapter.
# Port exposé par le conteneur nginx du front.
HTTP_PORT=8080
# 127.0.0.1 si un reverse proxy (nginx/Caddy/Traefik) tourne sur l'hôte, 0.0.0.0 sinon.
HTTP_BIND=0.0.0.0
SPRING_PROFILES_ACTIVE=prod
```
:::

:::warning Deux fichiers .env différents
Le `.env` de Compose sert à **remplacer les `${…}`** du fichier `compose.yaml`. Il n'est **pas** transmis tel quel aux conteneurs. Pour passer un fichier de variables à un conteneur, c'est la clé `env_file:` du service (l'équivalent de `--env-file`, vu avec les [variables d'environnement](/cours/conteneurs/02-docker/02-volumes-reseaux#variables-d-environnement-e-et-env-file)).
:::

## Retour au fichier de ce site

Tu peux maintenant tout lire :

| Ligne | Sens |
|---|---|
| `build: ./backend` | construire l'image du back avec `backend/Dockerfile` |
| `restart: unless-stopped` | relancer après un plantage ou un redémarrage du serveur |
| `SPRING_PROFILES_ACTIVE: ${SPRING_PROFILES_ACTIVE:-prod}` | le profil Spring (réglages de production), modifiable par le `.env` |
| `condition: service_healthy` | nginx ne démarre qu'une fois Spring Boot prêt (healthcheck `/actuator/health` du Dockerfile) |
| `"${HTTP_BIND:-0.0.0.0}:${HTTP_PORT:-8080}:80"` | publier nginx sur l'adresse et le port choisis, `0.0.0.0:8080` par défaut |

Ce que Compose comprend, sans `.env` :

```bash
docker compose config
```

```text
services:
  backend:
    restart: unless-stopped
    environment:
      SPRING_PROFILES_ACTIVE: prod
    …
  frontend:
    …
    depends_on:
      backend:
        condition: service_healthy
        required: true
    ports:
      - mode: ingress
        host_ip: 0.0.0.0
        target: 80
        published: "8080"
        protocol: tcp
```

Et avec `HTTP_BIND=127.0.0.1` et `HTTP_PORT=9000` (dans le `.env` ou le shell), la partie `ports` devient `host_ip: 127.0.0.1` et `published: "9000"`.

Pourquoi `HTTP_BIND=127.0.0.1` ? Sur un serveur qui héberge **plusieurs** sites, un seul programme peut écouter sur le port 80 (et 443 pour HTTPS) : un **reverse proxy**. Chaque site écoute alors sur un port local (`127.0.0.1:9000`, `127.0.0.1:9001`…), invisible depuis Internet, et le reverse proxy leur transmet les requêtes selon le nom de domaine demandé. Voir [le reverse proxy](/cours/services-web/02-reverse-proxy/01-reverse-proxy).

## Un reverse proxy pour conteneurs : Traefik

Avec nginx comme reverse proxy, il faut écrire un bloc de configuration par site, et le modifier à chaque nouveau conteneur. **Traefik** est un reverse proxy pensé pour Docker : il **lit la liste des conteneurs** et leurs **étiquettes** (*labels*), et se configure tout seul.

```yaml
services:
  traefik:
    image: traefik:v3.6
    command:
      - --providers.docker=true
      - --providers.docker.exposedbydefault=false
      - --entrypoints.web.address=:80
    ports:
      - "8080:80"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro

  api:
    build: ./api
    labels:
      - traefik.enable=true
      - traefik.http.routers.api.rule=Host(`api.localhost`)

  site:
    image: nginx:alpine
    labels:
      - traefik.enable=true
      - traefik.http.routers.site.rule=Host(`site.localhost`)
```

- `command:` remplace le `CMD` de l'image : ce sont les options de Traefik. `providers.docker` : chercher les conteneurs dans Docker ; `exposedbydefault=false` : ignorer ceux qui n'ont pas `traefik.enable=true` ; `entrypoints.web.address=:80` : écouter sur le port 80.
- Le volume `/var/run/docker.sock` donne à Traefik accès à la socket du démon Docker, pour voir les conteneurs.
- Les `labels` de `api` et `site` disent : « envoie-moi les requêtes dont le nom d'hôte (l'en-tête HTTP `Host`) est `api.localhost` ». Traefik trouve tout seul le port grâce à l'`EXPOSE 8000` du Dockerfile (voilà à quoi il sert !).

```bash
docker compose up -d
curl -s http://api.localhost:8080/
curl -s http://site.localhost:8080/ | grep h1
curl -s http://localhost:8080/
```

```text
Bonjour depuis l'API !
<h1>Welcome to nginx!</h1>
404 page not found
```

Un seul port publié (8080), deux applications, choisies par le nom demandé. `localhost` ne correspond à aucune règle : erreur 404. (Les noms en `.localhost` désignent toujours ta propre machine, pas besoin de DNS pour essayer.) Ajouter un site, c'est ajouter un service avec deux labels : Traefik le voit apparaître et met sa configuration à jour, sans redémarrage. En production, Traefik sait aussi obtenir tout seul les certificats HTTPS (voir [HTTPS](/cours/services-web/02-reverse-proxy/02-https)) et répartir la charge entre plusieurs conteneurs (voir [la répartition de charge](/cours/services-web/02-reverse-proxy/03-repartition-charge)).

:::danger La socket Docker, c'est root
Monter `/var/run/docker.sock` dans un conteneur lui donne le contrôle total de Docker, donc de la machine (comme le [groupe docker](/cours/conteneurs/02-docker/01-premiers-conteneurs#installer-docker)). Monte-la en lecture seule (`:ro`), seulement dans des images de confiance, et ne publie jamais le tableau de bord de Traefik sans mot de passe.
:::

## Récapitulatif

| Je veux… | Dans compose.yaml |
|---|---|
| tester la santé d'un service | `healthcheck:` avec `test`, `interval`, `timeout`, `retries`, `start_period` |
| attendre qu'un service soit prêt | `depends_on:` → `service:` → `condition: service_healthy` |
| relancer après un plantage ou un redémarrage | `restart: unless-stopped` |
| une valeur par défaut modifiable | `${VAR:-défaut}` |
| une variable obligatoire | `${VAR:?message d'erreur}` |
| régler sans modifier le fichier | un `.env` à côté (pas dans Git), ou une variable du shell |
| voir le résultat final | `docker compose config` |
| un reverse proxy automatique | Traefik et des `labels` |

## QCM

:::quiz Teste-toi
? Quelle est la différence entre `condition: service_started` et `condition: service_healthy` ?
- [ ] Aucune
- [x] `service_started` attend que le conteneur soit lancé ; `service_healthy` attend que son healthcheck réussisse
- [ ] `service_healthy` redémarre le service s'il tombe
> Démarré ≠ prêt. Une application Spring Boot peut mettre plusieurs secondes à être prête.

? Où s'exécute la commande d'un healthcheck ?
- [ ] Sur l'hôte
- [x] Dans le conteneur testé
- [ ] Dans le conteneur qui dépend de lui
> D'où `127.0.0.1` dans le test : c'est l'application elle-même.

? Un serveur redémarre. Quels conteneurs repartent seuls ?
- [ ] Tous
- [x] Ceux qui ont une politique `restart` comme `always` ou `unless-stopped` (et qui n'avaient pas été arrêtés à la main pour `unless-stopped`)
- [ ] Aucun, il faut toujours relancer `docker compose up`
> Sans politique de redémarrage (`no` par défaut), un conteneur ne repart pas.

? `ports: ["${HTTP_PORT:-8080}:80"]`, sans `.env` ni variable `HTTP_PORT`. Quel port est publié ?
- [ ] 80
- [x] 8080
- [ ] Aucun, c'est une erreur
> `:-` donne une valeur par défaut.

? `HTTP_PORT=9090` est dans le `.env`, et tu lances `HTTP_PORT=7070 docker compose up -d`. Quel port est publié ?
- [ ] 9090
- [x] 7070
- [ ] 8080
> La variable du shell l'emporte sur le `.env`.

? Pourquoi ne faut-il pas versionner le fichier `.env` dans Git ?
- [ ] Parce que Git refuse les fichiers commençant par un point
- [x] Parce qu'il contient les réglages et les mots de passe propres à une machine
- [ ] Parce que Compose ne le lit que s'il n'est pas dans Git
> On versionne un modèle sans secret, `.env.example`.

? Comment Traefik sait-il vers quel conteneur envoyer une requête pour `api.localhost` ?
- [ ] Par un fichier de configuration écrit à la main
- [x] En lisant les labels des conteneurs via la socket Docker
- [ ] Par le DNS
> Le label ``traefik.http.routers.api.rule=Host(`api.localhost`)`` lui donne la règle.
:::

## Exercices

:::exercise
Ces exercices se font sur une machine avec Docker (pas dans le labo).

1. Ajoute à `db` un healthcheck qui utilise `pg_isready -U postgres` (une commande fournie par l'image `postgres` qui renvoie 0 quand la base accepte les connexions). Écris le bloc, puis vérifie avec `docker compose ps`.
2. Avec `interval: 5s`, `retries: 3` et `start_period: 5s`, combien de temps faut-il au minimum pour qu'une API qui ne démarre jamais soit déclarée *unhealthy* ?
3. Remplace `restart: unless-stopped` par `restart: "no"` pour `api`, puis tue son processus avec `docker compose exec api kill 1`. Que montre `docker compose ps -a` ?
4. Écris un `.env` pour que le site de ce dépôt soit servi uniquement sur la machine elle-même, sur le port 8090. Comment le vérifier sans rien lancer ?
5. Que se passe-t-il si tu lances `docker compose up -d` avec `${POSTGRES_PASSWORD:?…}` et sans `.env` ?
6. Ajoute au projet Traefik un service `whoami` basé sur `nginx:alpine`, accessible sur `whoami.localhost`. Quelles lignes ajoutes-tu ?
:::

:::details Solutions
1. ```yaml
     db:
       image: postgres:16-alpine
       healthcheck:
         test: ["CMD", "pg_isready", "-U", "postgres"]
         interval: 5s
         timeout: 3s
         retries: 5
   ```
   Après quelques secondes, `docker compose ps` affiche `Up … (healthy)` pour `db`. Les services qui utilisent la base peuvent alors mettre `condition: service_healthy` sur `db`.
2. Environ 15 secondes : 5 s de délai de grâce, puis 3 échecs à 5 s d'intervalle. C'est ce qu'on a mesuré dans la leçon (`real 0m15.835s`).
3. `api` reste arrêté : `Exited (0)` (le programme a traité `SIGTERM` et quitté proprement). Avec `restart: "no"`, Docker ne le relance pas. (Les guillemets autour de `no` évitent que YAML le lise comme le booléen « faux ».)
4. ```text
   HTTP_BIND=127.0.0.1
   HTTP_PORT=8090
   ```
   `docker compose config` doit afficher `host_ip: 127.0.0.1` et `published: "8090"` dans la partie `ports` du service `frontend`.
5. Compose refuse de démarrer quoi que ce soit et affiche le message : `required variable POSTGRES_PASSWORD is missing a value: Définis POSTGRES_PASSWORD dans .env`.
6. ```yaml
     whoami:
       image: nginx:alpine
       labels:
         - traefik.enable=true
         - traefik.http.routers.whoami.rule=Host(`whoami.localhost`)
   ```
   Après `docker compose up -d`, `curl -s http://whoami.localhost:8080/ | grep h1` affiche `<h1>Welcome to nginx!</h1>`. Chaque routeur doit avoir son propre nom (`whoami`) dans le label.
:::
