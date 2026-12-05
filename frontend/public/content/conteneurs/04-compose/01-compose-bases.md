## Trop de commandes à retenir

Une application web classique, c'est souvent trois morceaux :

- un **serveur web** (nginx) qui envoie les pages et transmet les appels `/api/` ;
- une **API** (ton code, dans ta propre image) ;
- une **base de données** (PostgreSQL), avec ses données dans un volume.

Avec ce que tu sais déjà, il faut créer un réseau, un volume, construire une image, puis lancer trois `docker run` avec chacun ses `-p`, `-v`, `-e`, `--network`, `--name`… dans le bon ordre. Et refaire tout ça à l'identique sur le PC de ton binôme. Personne ne retient ces commandes.

:::definition Docker Compose
**Docker Compose** est un outil qui lit un fichier de description, `compose.yaml`, et crée tout ce qu'il décrit (conteneurs, réseau, volumes) avec **une seule commande** : `docker compose up`. On décrit **ce qu'on veut obtenir**, Compose se charge des commandes.
:::

Compose est livré avec Docker Desktop et avec les paquets récents de Docker Engine (le paquet `docker-compose-plugin`). Vérifie :

```bash
docker compose version
```

```text
Docker Compose version v5.7.1
```

:::warning docker compose ou docker-compose ?
L'ancienne version s'appelait `docker-compose` (avec un tiret), un programme séparé écrit en Python. Elle n'est plus maintenue. Aujourd'hui, c'est `docker compose` (avec une espace), une sous-commande de `docker`. Les fichiers sont compatibles ; tu croiseras aussi l'ancien nom de fichier `docker-compose.yml`, toujours accepté.
:::

## Le format YAML en deux minutes

`compose.yaml` est écrit en **YAML** (*YAML Ain't Markup Language*), un format texte pour décrire des données, comme JSON, mais plus lisible :

```yaml
# un commentaire
nom: Alex              # une clé et sa valeur
age: 20
adresse:               # une clé dont la valeur est un dictionnaire…
  ville: Lyon          # …indenté de 2 espaces
  code: "69001"        # guillemets : rester du texte
langages:              # une liste : un tiret par élément
  - java
  - python
```

Le même contenu en JSON :

```json
{
  "nom": "Alex",
  "age": 20,
  "adresse": { "ville": "Lyon", "code": "69001" },
  "langages": ["java", "python"]
}
```

:::danger L'indentation, c'est la structure
En YAML, **ce sont les espaces** qui disent ce qui est dans quoi. Utilise toujours des **espaces** (jamais de tabulations), 2 par niveau, et aligne soigneusement. Une seule espace de trop et le fichier est refusé :

```text
yaml: line 4: mapping values are not allowed in this context
```
:::

## Un projet en trois services

Voici le projet `mon-appli` :

```text
mon-appli/
├── compose.yaml
├── api/
│   ├── Dockerfile        l'image Python de la leçon sur le Dockerfile
│   └── app.py            répond « <MESSAGE> depuis l'API ! »
└── web/
    ├── nginx.conf        configuration de nginx
    └── site/
        └── index.html    <h1>Mon appli</h1>
```

`api/Dockerfile` et `api/app.py` sont ceux de [la leçon sur le Dockerfile](/cours/conteneurs/03-images/01-dockerfile) (version 1.3, qui traite `SIGTERM`). `web/nginx.conf` envoie les pages du dossier `site`, et transmet à l'API tout ce qui commence par `/api/` :

```nginx
server {
    listen 80;
    root /usr/share/nginx/html;

    # Tout ce qui commence par /api/ part vers le service « api »
    location /api/ {
        proxy_pass http://api:8000/;
    }
}
```

`http://api:8000/` : l'API est désignée **par son nom**. C'est le DNS des [réseaux Docker](/cours/conteneurs/02-docker/02-volumes-reseaux#creer-son-reseau-le-dns-integre). (nginx est détaillé dans le cours [Services web](/cours/services-web/02-reverse-proxy/01-reverse-proxy).)

Et le cœur du projet, `compose.yaml` :

```yaml
services:
  web:
    image: nginx:alpine
    ports:
      - "8080:80"
    volumes:
      - ./web/nginx.conf:/etc/nginx/conf.d/default.conf:ro
      - ./web/site:/usr/share/nginx/html:ro
    depends_on:
      - api

  api:
    build: ./api
    environment:
      MESSAGE: "Salut"

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: cours
    volumes:
      - donnees:/var/lib/postgresql/data

volumes:
  donnees:
```

## Ligne par ligne

### services

Sous `services:`, un bloc par conteneur à lancer. Le nom du bloc (`web`, `api`, `db`) est le **nom du service** : c'est aussi le nom de machine sous lequel les autres le joignent.

### image ou build

| Clé | Sens | Équivalent |
|---|---|---|
| `image: nginx:alpine` | utiliser une image existante | `docker run … nginx:alpine` |
| `build: ./api` | construire l'image à partir du `Dockerfile` du dossier `./api` | `docker build ./api` |

### ports

```yaml
    ports:
      - "8080:80"
```

Exactement le `-p 8080:80` de `docker run` : `HÔTE:CONTENEUR`. Seul `web` publie un port : `api` et `db` ne sont joignables que **depuis les autres conteneurs**. Mets les ports entre guillemets, comme le recommande la documentation de Compose : dans l'ancienne version du format YAML, une valeur comme `22:22` sans guillemets était lue comme un nombre en base 60 !

### volumes

```yaml
    volumes:
      - ./web/nginx.conf:/etc/nginx/conf.d/default.conf:ro
      - donnees:/var/lib/postgresql/data
```

Comme `-v` : un chemin qui commence par `./` est un **bind mount** (relatif au dossier du `compose.yaml`) ; un nom simple est un **volume**. Les volumes nommés doivent être déclarés dans la section `volumes:` tout en bas du fichier.

### environment

```yaml
    environment:
      MESSAGE: "Salut"
```

Comme `-e MESSAGE=Salut`.

### depends_on

```yaml
    depends_on:
      - api
```

Compose démarre `api` **avant** `web`. Attention : « avant » veut seulement dire que le conteneur est lancé, pas que l'application à l'intérieur est prête. On verra comment attendre qu'elle le soit dans [la leçon suivante](/cours/conteneurs/04-compose/02-compose-projet#attendre-qu-un-service-soit-pret-healthcheck).

## docker compose up

Dans le dossier `mon-appli` :

```bash
docker compose up -d
```

```text
 Image mon-appli-api Building
…
 Image mon-appli-api Built
 Network mon-appli_default Creating
 Volume mon-appli_donnees Creating
 Volume mon-appli_donnees Created
 Network mon-appli_default Created
 Container mon-appli-db-1 Creating
 Container mon-appli-api-1 Creating
 Container mon-appli-api-1 Created
 Container mon-appli-web-1 Creating
 Container mon-appli-db-1 Created
 Container mon-appli-web-1 Created
 Container mon-appli-api-1 Starting
 Container mon-appli-db-1 Starting
 Container mon-appli-api-1 Started
 Container mon-appli-web-1 Starting
 Container mon-appli-web-1 Started
 Container mon-appli-db-1 Started
```

En une commande, Compose a :

1. **construit** l'image de l'API (`mon-appli-api`) ;
2. créé un **réseau** `mon-appli_default`, sur lequel il branche tous les services ;
3. créé le **volume** `mon-appli_donnees` ;
4. créé et démarré les trois conteneurs, `web` **après** `api` (grâce à `depends_on`).

Tout est préfixé par le **nom du projet**, `mon-appli` : par défaut, le nom du dossier. Deux projets dans deux dossiers différents ne se mélangent pas. `-d` lance tout en arrière-plan, comme pour `docker run`.

```bash
curl -s http://localhost:8080
curl -s http://localhost:8080/api/
```

```text
<h1>Mon appli</h1>
Salut depuis l'API !
```

La première requête est servie par nginx ; la seconde est transmise par nginx à l'API, qui répond avec la valeur de `MESSAGE` donnée dans `compose.yaml`.

## Observer : ps, logs, exec

```bash
docker compose ps
```

```text
NAME              IMAGE                COMMAND                  SERVICE   CREATED                  STATUS                  PORTS
mon-appli-api-1   mon-appli-api        "python app.py"          api       Less than a second ago   Up Less than a second   8000/tcp
mon-appli-db-1    postgres:16-alpine   "docker-entrypoint.s…"   db        Less than a second ago   Up Less than a second   5432/tcp
mon-appli-web-1   nginx:alpine         "/docker-entrypoint.…"   web       Less than a second ago   Up Less than a second   0.0.0.0:8080->80/tcp
```

Seuls les conteneurs **de ce projet** apparaissent. Le `-1` à la fin des noms : c'est le premier (et ici le seul) conteneur de chaque service.

Les commandes de Compose prennent un **nom de service**, pas un nom de conteneur :

```bash
docker compose logs api
docker compose logs --tail 3 web
```

```text
api-1  | Serveur prêt sur le port 8000
api-1  | 172.18.0.3 - - [05/Dec/2026 03:12:37] "GET / HTTP/1.1" 200 -
web-1  | 2026/12/05 03:12:34 [notice] 1#1: start worker process 22
web-1  | 172.18.0.1 - - [05/Dec/2026:03:12:37 +0000] "GET / HTTP/1.1" 200 19 "-" "curl/8.5.0" "-"
web-1  | 172.18.0.1 - - [05/Dec/2026:03:12:37 +0000] "GET /api/ HTTP/1.1" 200 32 "-" "curl/8.5.0" "-"
```

Regarde l'adresse dans le journal de l'API : `172.18.0.3`, c'est le conteneur `web` (sur le réseau du projet), pas ton `curl`. Sans nom de service, `docker compose logs` mélange les journaux de tous les services, chacun avec sa couleur ; `-f` les suit en direct.

```bash
docker compose exec db psql -U postgres -d cours -c "SELECT current_database();"
docker compose exec web wget -qO- http://api:8000/
```

```text
 current_database 
------------------
 cours
(1 row)

Salut depuis l'API !
```

La base `cours` a bien été créée (variable `POSTGRES_DB`), et depuis `web`, le nom `api` fonctionne.

:::tip Où est le réseau ?
```bash
docker network ls --filter name=mon-appli
docker volume ls --filter name=mon-appli
```

```text
NETWORK ID     NAME                DRIVER    SCOPE
5ef6df1d10fe   mon-appli_default   bridge    local
DRIVER    VOLUME NAME
local     mon-appli_donnees
```

Compose n'invente rien : il crée les mêmes réseaux et volumes que tu créais à la main dans la [leçon précédente](/cours/conteneurs/02-docker/02-volumes-reseaux).
:::

## Modifier et relancer

### Changer la configuration

Remplace `MESSAGE: "Salut"` par `MESSAGE: "Coucou"` dans `compose.yaml`, puis relance **la même commande** :

```bash
docker compose up -d
curl -s http://localhost:8080/api/
```

```text
 Container mon-appli-web-1 Running
 Container mon-appli-db-1 Running
 Container mon-appli-api-1 Recreate
 Container mon-appli-api-1 Recreated
 Container mon-appli-api-1 Starting
 Container mon-appli-api-1 Started
Coucou depuis l'API !
```

Compose compare le fichier à ce qui tourne et ne **recrée que ce qui a changé** : `api`. `web` et `db` continuent sans interruption.

### Changer le code

Modifie maintenant `api/app.py` (par exemple `depuis l'API v2 !`). Un simple `up -d` ne voit rien : `Container mon-appli-api-1 Running`, et l'ancienne réponse revient. Compose ne reconstruit pas une image qui existe déjà. Il faut le lui demander :

```bash
docker compose up -d --build
curl -s http://localhost:8080/api/
```

```text
 Image mon-appli-api Building
 Image mon-appli-api Built
 Container mon-appli-web-1 Running
 Container mon-appli-db-1 Running
 Container mon-appli-api-1 Recreate
 Container mon-appli-api-1 Recreated
 Container mon-appli-api-1 Starting
 Container mon-appli-api-1 Started
Coucou depuis l'API v2 !
```

(Les lignes du build, cachées ici, montrent que seul le `COPY app.py` est refait : le [cache](/cours/conteneurs/03-images/01-dockerfile#les-couches-et-le-cache) marche aussi avec Compose.)

## Arrêter : stop, down, down -v

| Commande | Conteneurs | Réseau | Volumes nommés |
|---|---|---|---|
| `docker compose stop` | arrêtés (mais gardés) | gardé | gardés |
| `docker compose down` | **supprimés** | supprimé | **gardés** |
| `docker compose down -v` | supprimés | supprimé | **supprimés** |

Vérifions que `down` garde bien les données. On crée une table, on supprime tout, on relance :

```bash
docker compose exec db psql -U postgres -d cours -c "CREATE TABLE visite (n int); INSERT INTO visite VALUES (1);"
docker compose down
docker volume ls --filter name=mon-appli
docker compose up -d
docker compose exec db psql -U postgres -d cours -c "SELECT * FROM visite;"
```

```text
CREATE TABLE
INSERT 0 1
 Container mon-appli-db-1 Stopping
 Container mon-appli-web-1 Stopping
 …
 Container mon-appli-api-1 Removed
 Network mon-appli_default Removing
 Network mon-appli_default Removed
DRIVER    VOLUME NAME
local     mon-appli_donnees
 …
 n 
---
 1
(1 row)
```

Les conteneurs et le réseau ont été supprimés, le volume est resté, et la table avec lui. Avec `down -v`, la sortie se termine par :

```text
 Volume mon-appli_donnees Removing
 Network mon-appli_default Removing
 Network mon-appli_default Removed
 Volume mon-appli_donnees Removed
```

:::danger down -v efface la base
`docker compose down -v` supprime les volumes du projet, donc **toutes les données** de la base. Pratique pour repartir de zéro en développement, catastrophique en production.
:::

## Récapitulatif

| Je veux… | Commande |
|---|---|
| tout construire et lancer en arrière-plan | `docker compose up -d` |
| reconstruire après une modification du code | `docker compose up -d --build` |
| voir les conteneurs du projet | `docker compose ps` |
| lire les journaux | `docker compose logs`, `docker compose logs -f api` |
| une commande dans un service | `docker compose exec db psql -U postgres` |
| arrêter sans supprimer / relancer | `docker compose stop`, `docker compose start` |
| tout supprimer (sauf les données) | `docker compose down` |
| tout supprimer, données comprises | `docker compose down -v` |
| vérifier le fichier | `docker compose config` |

## QCM

:::quiz Teste-toi
? Que fait `docker compose up -d` ?
- [ ] Met à jour Docker
- [x] Crée le réseau, les volumes et les conteneurs décrits dans `compose.yaml`, et les démarre en arrière-plan
- [ ] Télécharge le dernier `compose.yaml` depuis Docker Hub
> Une seule commande pour tout le projet.

? Dans `compose.yaml`, comment le service `api` joint-il la base décrite dans le service `db` ?
- [ ] Par `localhost:5432`
- [x] Par le nom `db`, sur le port 5432
- [ ] Il faut publier le port 5432 avec `ports`
> Compose met tous les services sur un réseau commun, avec le DNS par nom.

? Quelle est la différence entre `image:` et `build:` ?
- [x] `image:` utilise une image existante, `build:` construit une image à partir d'un Dockerfile
- [ ] `image:` est pour les images Alpine, `build:` pour les autres
- [ ] Aucune
> `build: ./api` = `docker build ./api`.

? Tu as modifié `app.py`. Quelle commande prend en compte le changement ?
- [ ] `docker compose up -d`
- [x] `docker compose up -d --build`
- [ ] `docker compose restart`
> Sans `--build`, Compose réutilise l'image déjà construite.

? Que garantit `depends_on: [api]` dans le service `web` ?
- [ ] Que l'API répond aux requêtes avant que `web` démarre
- [x] Que le conteneur `api` est démarré avant le conteneur `web`
- [ ] Que `web` redémarre si `api` plante
> Démarré ne veut pas dire prêt : il faut un healthcheck pour ça.

? Quelle commande supprime les conteneurs **et** les données de la base ?
- [ ] `docker compose stop`
- [ ] `docker compose down`
- [x] `docker compose down -v`
> `down` seul garde les volumes nommés.

? En YAML, qu'est-ce qui indique qu'une clé est à l'intérieur d'une autre ?
- [ ] Les accolades
- [x] L'indentation (des espaces)
- [ ] Les points-virgules
> D'où l'importance de ne jamais mélanger espaces et tabulations.
:::

## Exercices

:::exercise
Ces exercices se font sur une machine avec Docker (pas dans le labo). Reprends le projet `mon-appli` de la leçon.

1. Traduis en `compose.yaml` cette commande : `docker run -d --name web -p 8080:80 -v "$(pwd)/site":/usr/share/nginx/html:ro nginx:alpine`.
2. Ajoute à `mon-appli` un service `cache` basé sur `redis:7-alpine`, sans port publié. Lance `docker compose up -d`, puis vérifie qu'il répond avec `docker compose run --rm cache redis-cli -h cache PING`.
3. Change le port publié de `web` en `8081`, puis relance `docker compose up -d`. Quels conteneurs sont recréés ?
4. Ce fichier est refusé. Trouve l'erreur.
   ```yaml
   services:
     web:
       image: nginx:alpine
        ports:
         - "8080:80"
   ```
5. Et celui-ci ? Lance `docker compose config` pour le savoir.
   ```yaml
   services:
     web:
       image: nginx:alpine
       enviroment:
         A: b
   ```
6. Tu lances `docker compose down`, puis `docker compose up -d`. Les données de PostgreSQL sont-elles toujours là ? Et l'historique de `docker compose logs` ?
:::

:::details Solutions
1. ```yaml
   services:
     web:
       image: nginx:alpine
       ports:
         - "8080:80"
       volumes:
         - ./site:/usr/share/nginx/html:ro
   ```
   Le nom du conteneur sera `<dossier>-web-1` (on peut le forcer avec `container_name: web`, mais c'est rarement utile).
2. On ajoute, au même niveau que `db` :
   ```yaml
     cache:
       image: redis:7-alpine
   ```
   `docker compose run --rm cache redis-cli -h cache PING` lance un conteneur **temporaire** du service `cache` (avec la commande `redis-cli` au lieu du serveur), sur le réseau du projet, qui interroge le vrai `cache` : réponse `PONG`.
3. Seul `web` est recréé (`Container mon-appli-web-1 Recreate`) ; `api`, `db` et `cache` restent `Running`.
4. `ports:` a une espace de trop : il n'est pas aligné avec `image:`. Compose répond `yaml: line 4: mapping values are not allowed in this context`.
5. `enviroment` est mal orthographié (il manque un `n`). Le YAML est valide, mais Compose ne connaît pas cette clé : `validating …: services.web.enviroment false schema`. `docker compose config` vérifie le fichier sans rien lancer.
6. Les données sont là : `down` garde les volumes nommés. Les journaux, eux, sont perdus : ils appartenaient aux conteneurs supprimés.
:::
