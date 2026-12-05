## Fabriquer sa propre image

Jusqu'ici, tu as utilisé des images toutes prêtes : `alpine`, `nginx`, `postgres`. Pour **ton** application, il faut ta propre image : un système de base, ton langage, ton code, et la commande qui lance le tout.

On pourrait lancer un conteneur, y installer des choses à la main avec `docker exec`, puis le sauvegarder. Mais personne ne saurait refaire l'image à l'identique. On écrit plutôt une **recette** dans un fichier texte : le `Dockerfile`.

:::definition Dockerfile
Un **Dockerfile** est un fichier texte, nommé `Dockerfile` (sans extension), qui décrit étape par étape comment construire une image. Chaque ligne commence par une **instruction** en majuscules (`FROM`, `COPY`, `RUN`…). La commande `docker build` lit ce fichier et produit l'image.
:::

Le Dockerfile se range dans Git, avec le code : n'importe qui peut reconstruire exactement la même image.

## Un premier Dockerfile

Notre application : un petit serveur web en Python, sans aucune bibliothèque à installer. Il répond `Bonjour depuis le conteneur !` à toute requête. Le message vient d'une variable d'environnement `MESSAGE`.

```python
import os
from http.server import BaseHTTPRequestHandler, HTTPServer

MESSAGE = os.environ.get("MESSAGE", "Bonjour")


class Accueil(BaseHTTPRequestHandler):
    def do_GET(self):
        corps = f"{MESSAGE} depuis le conteneur !\n".encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(corps)


print("Serveur prêt sur le port 8000", flush=True)
HTTPServer(("0.0.0.0", 8000), Accueil).serve_forever()
```

Range ce code dans un dossier `bonjour`, sous le nom `app.py`. À côté, crée un fichier `Dockerfile` :

```dockerfile
FROM python:3.12-alpine
WORKDIR /app
COPY app.py .
ENV MESSAGE="Bonjour"
EXPOSE 8000
CMD ["python", "app.py"]
```

Six lignes, six instructions :

| Instruction | Rôle ici |
|---|---|
| `FROM python:3.12-alpine` | part de l'image Python 3.12 sur Alpine : tout Dockerfile commence par `FROM` |
| `WORKDIR /app` | crée le dossier `/app` et s'y place (comme `mkdir -p` puis `cd`) pour la suite **et** pour le conteneur |
| `COPY app.py .` | copie `app.py` de ton PC vers le dossier courant de l'image (`.`, donc `/app`) |
| `ENV MESSAGE="Bonjour"` | définit une variable d'environnement par défaut |
| `EXPOSE 8000` | **documente** que l'application écoute sur le port 8000 |
| `CMD ["python", "app.py"]` | la commande lancée au démarrage d'un conteneur |

:::warning EXPOSE ne publie rien
`EXPOSE` est une simple information pour celui qui lit le Dockerfile (et pour certains outils). Il n'ouvre **aucun** port sur l'hôte : il faudra toujours `-p` au lancement.
:::

:::note 0.0.0.0, pas 127.0.0.1
Le serveur écoute sur `0.0.0.0` (toutes les interfaces du conteneur). S'il écoutait sur `127.0.0.1`, il ne serait joignable que **depuis l'intérieur** du conteneur, et `-p` ne servirait à rien. C'est une erreur classique quand on « dockerise » une application.
:::

## Construire l'image : docker build

Dans le dossier `bonjour` :

```bash
docker build -t bonjour:1.0 .
```

- `-t bonjour:1.0` (*tag*) : le nom et la version de l'image ;
- `.` : le **contexte de construction**, le dossier dont Docker pourra copier les fichiers (ici le dossier courant). Docker y cherche aussi le `Dockerfile`.

Docker affiche chaque étape (ici en version texte, celle qu'on obtient avec `--progress=plain` ; dans un terminal, l'affichage est plus compact) :

```text
#2 [internal] load metadata for docker.io/library/python:3.12-alpine
#3 [internal] load .dockerignore
#4 [internal] load build context
#4 transferring context: 28B done
#5 [1/3] FROM docker.io/library/python:3.12-alpine@sha256:c5ba3deef00c7758561a0f03c26f44f10589263d40e732b8748e0d1f38f6dd89
#6 [2/3] WORKDIR /app
#7 [3/3] COPY app.py .
#8 exporting to image
…
#8 naming to docker.io/library/bonjour:1.0 done
```

Les étapes numérotées `[1/3]`, `[2/3]`, `[3/3]` sont les instructions qui modifient des fichiers. `ENV`, `EXPOSE` et `CMD` ne font que changer les réglages de l'image.

```bash
docker images bonjour
```

```text
IMAGE           ID             DISK USAGE   CONTENT SIZE   EXTRA
bonjour:1.0     b1542640e121       74.1MB         18.1MB
```

74,1 Mo : presque tout vient de `python:3.12-alpine` (74,8 Mo affichés dans la [leçon sur les images](/cours/conteneurs/02-docker/01-premiers-conteneurs#gerer-les-images)). Ton code ne pèse que quelques centaines d'octets.

## Lancer son image

C'est une image comme les autres :

```bash
docker run -d --name bonjour -p 8000:8000 bonjour:1.0
curl -s http://localhost:8000
docker logs bonjour
```

```text
a94d58391ebba26f781834ca85190d68f9d3716c39e7624cc53f75c6f5dd999d
Bonjour depuis le conteneur !
Serveur prêt sur le port 8000
172.17.0.1 - - [05/Dec/2026 03:03:45] "GET / HTTP/1.1" 200 -
```

La variable `MESSAGE` a une valeur par défaut (`ENV`), mais `-e` la remplace au lancement :

```bash
docker run -d --name salut -p 8001:8000 -e MESSAGE=Salut bonjour:1.0
curl -s http://localhost:8001
```

```text
ae4c5d41aab4a8027c013fe9841255c47a4b44ba2ff60b89a5c2c3e1d2543392
Salut depuis le conteneur !
```

Une seule image, deux conteneurs configurés différemment. C'est le principe : **l'image ne change pas d'un environnement à l'autre, seule la configuration change**.

:::tip Pourquoi flush=True ?
`print(…, flush=True)` force Python à écrire tout de suite. Sans lui, quand la sortie n'est pas un terminal (c'est le cas dans un conteneur détaché), Python garde le texte en mémoire et `docker logs` reste vide un moment.
:::

## RUN : exécuter une commande pendant la construction

`RUN` lance une commande **dans l'image en construction**, et garde le résultat. On s'en sert pour installer des paquets, créer un utilisateur, compiler…

Par défaut, un conteneur tourne en root. Ajoutons un utilisateur sans droits, `appli`, et demandons au conteneur de l'utiliser (on verra pourquoi c'est important dans les [bonnes pratiques](/cours/conteneurs/05-aller-plus-loin/01-bonnes-pratiques)) :

```dockerfile
FROM python:3.12-alpine
WORKDIR /app
RUN adduser -D -H appli
COPY app.py .
ENV MESSAGE="Bonjour"
EXPOSE 8000
USER appli
CMD ["python", "app.py"]
```

- `RUN adduser -D -H appli` : la commande Alpine pour créer un utilisateur, sans mot de passe (`-D`) ni dossier personnel (`-H`) ;
- `USER appli` : les instructions suivantes et le conteneur tournent sous cet utilisateur.

```bash
docker build -t bonjour:1.1 .
docker run --rm bonjour:1.1 whoami
docker run --rm bonjour:1.1 ls -l
```

```text
appli
total 4
-rw-r--r--    1 root     root           512 Dec  5 03:00 app.py
```

Remarque : passer une commande après le nom de l'image (`whoami`, `ls -l`) remplace le `CMD`. Le dossier de travail est bien `/app`, et `app.py` appartient à root : `appli` peut le lire mais pas le modifier. Parfait.

:::warning RUN et CMD ne se ressemblent qu'en apparence
`RUN` s'exécute **une fois, pendant `docker build`** ; son résultat est figé dans l'image. `CMD` s'exécute **à chaque `docker run`**. Un `RUN python app.py` bloquerait la construction pour toujours (le serveur ne s'arrête jamais).
:::

## Les couches et le cache

### Une instruction, une couche

`docker history` montre comment une image a été construite :

```bash
docker history bonjour:1.1
```

```text
IMAGE          CREATED          CREATED BY                                      SIZE      COMMENT
0cddbe034ef9   14 seconds ago   CMD ["python" "app.py"]                         0B        buildkit.dockerfile.v0
<missing>      14 seconds ago   USER appli                                      0B        buildkit.dockerfile.v0
<missing>      14 seconds ago   EXPOSE [8000/tcp]                               0B        buildkit.dockerfile.v0
<missing>      14 seconds ago   ENV MESSAGE=Bonjour                             0B        buildkit.dockerfile.v0
<missing>      14 seconds ago   COPY app.py . # buildkit                        12.3kB    buildkit.dockerfile.v0
<missing>      14 seconds ago   RUN /bin/sh -c adduser -D -H appli # buildkit   32.8kB    buildkit.dockerfile.v0
<missing>      3 hours ago      WORKDIR /app                                    8.19kB    buildkit.dockerfile.v0
<missing>      4 weeks ago      CMD ["python3"]                                 0B        buildkit.dockerfile.v0
<missing>      4 weeks ago      RUN /bin/sh -c set -eux;  for src in idle3 p…   16.4kB    buildkit.dockerfile.v0
<missing>      4 weeks ago      RUN /bin/sh -c set -eux;   apk add --no-cach…   44.1MB    buildkit.dockerfile.v0
<missing>      4 weeks ago      ENV PYTHON_SHA256=b5796915dc45ff745cfb4e990a…   0B        buildkit.dockerfile.v0
<missing>      4 weeks ago      ENV PYTHON_VERSION=3.12.16                      0B        buildkit.dockerfile.v0
<missing>      4 weeks ago      ENV GPG_KEY=7169605F62C751356D054A26A821E680…   0B        buildkit.dockerfile.v0
<missing>      4 weeks ago      RUN /bin/sh -c set -eux;  apk add --no-cache…   2.81MB    buildkit.dockerfile.v0
<missing>      4 weeks ago      ENV LANG=C.UTF-8                                0B        buildkit.dockerfile.v0
<missing>      4 weeks ago      ENV PATH=/usr/local/bin:/usr/local/sbin:/usr…   0B        buildkit.dockerfile.v0
<missing>      4 weeks ago      CMD ["/bin/sh"]                                 0B        buildkit.dockerfile.v0
<missing>      4 weeks ago      ADD alpine-minirootfs-3.24.4-x86_64.tar.gz /…   9.09MB    buildkit.dockerfile.v0
```

À lire **de bas en haut** :

- tout en bas, les lignes de l'image `alpine` (le système de fichiers Alpine, 9 Mo) ;
- au-dessus, celles de l'image `python:3.12-alpine` (Python compilé et installé, 44 Mo) : son propre Dockerfile, il y a quatre semaines ;
- tout en haut, **tes** six instructions.

Chaque instruction qui touche aux fichiers (`RUN`, `COPY`, `WORKDIR`) crée une **couche**, exactement les couches d'[overlayfs](/cours/conteneurs/01-virtualisation/02-conteneurs-linux#le-systeme-de-fichiers-en-couches) : la couche de `RUN adduser` ne contient que les fichiers modifiés par `adduser` (`/etc/passwd`, `/etc/group`…). Les autres instructions (`ENV`, `CMD`…) pèsent 0 octet : elles ne changent que les réglages.

### Le cache : ne refaire que ce qui a changé

Relance le même build sans rien modifier :

```text
#6 [2/4] WORKDIR /app
#6 CACHED
#7 [3/4] RUN adduser -D -H appli
#7 CACHED
#8 [4/4] COPY app.py .
#8 CACHED
```

Tout est `CACHED` : Docker a réutilisé les couches déjà construites. Le build prend moins d'une seconde.

Modifions maintenant `app.py` (on remplace `depuis le conteneur !` par `depuis mon image !`), puis reconstruisons :

```bash
docker build -t bonjour:1.2 .
```

```text
#6 [2/4] WORKDIR /app
#6 CACHED
#7 [3/4] RUN adduser -D -H appli
#7 CACHED
#8 [4/4] COPY app.py .
#8 DONE 0.0s
```

Seul le `COPY` est refait. La règle :

:::definition Le cache de construction
Pour chaque instruction, Docker regarde s'il a déjà construit **la même instruction** sur **la même couche de départ** (et, pour `COPY`, avec **les mêmes fichiers**, comparés par leur contenu). Si oui, il réutilise la couche. Dès qu'une étape change, **elle et toutes les suivantes** sont refaites.
:::

### L'ordre des instructions compte

Que se passe-t-il si on copie le code **avant** de créer l'utilisateur ?

```dockerfile
FROM python:3.12-alpine
WORKDIR /app
COPY app.py .
RUN adduser -D -H appli
…
```

Après une modification de `app.py` :

```text
#6 [2/4] WORKDIR /app
#6 CACHED
#7 [3/4] COPY app.py .
#7 DONE 0.0s
#8 [4/4] RUN adduser -D -H appli
#8 DONE 0.2s
```

Le `RUN` est refait **à chaque modification du code**, alors qu'il n'a rien à voir avec lui. Ici, ça coûte 0,2 seconde. Mais remplace `adduser` par l'installation de 300 dépendances (`npm ci`, `mvn dependency:go-offline`, `pip install`) : chaque petite modification du code coûte plusieurs minutes de téléchargement.

:::tip La règle d'or
Mets **en haut** ce qui change rarement (système, dépendances), **en bas** ce qui change souvent (ton code). Pour un projet avec des dépendances, on copie d'abord **seulement** le fichier qui les liste, on les installe, **puis** on copie le reste du code.
:::

C'est exactement ce que fait le `Dockerfile` du front de ce site (`frontend/Dockerfile`) :

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
```

`package.json` et `package-lock.json` listent les dépendances JavaScript ; `npm ci` les installe (plusieurs centaines de Mo). Tant que ces deux fichiers ne changent pas, `npm ci` reste en cache, même si tu modifies tout le code de `src/`. (La ligne `AS build` est expliquée dans la [leçon suivante](/cours/conteneurs/03-images/02-multi-stage).)

## Le contexte et .dockerignore

`docker build .` envoie **tout le dossier** au démon Docker : c'est le contexte. Et `COPY . .` copie tout le contexte dans l'image. Prenons un projet qui contient, en plus de `app.py`, un dossier `.git`, un environnement Python local `venv` (50 Mo) et un fichier `.env` avec un mot de passe :

```dockerfile
FROM python:3.12-alpine
WORKDIR /app
COPY . .
CMD ["python", "app.py"]
```

```bash
docker build -t projet:sans-ignore .
docker run --rm projet:sans-ignore ls -a
docker run --rm projet:sans-ignore cat .env
```

```text
#6 [internal] load build context
#6 transferring context: 50.01MB 0.2s done
…
.
..
.env
.git
Dockerfile
app.py
venv
MOT_DE_PASSE=azerty123
```

Trois problèmes : 50 Mo envoyés à chaque build, une image alourdie, et **un mot de passe dans l'image**, lisible par quiconque la télécharge.

Le fichier `.dockerignore`, à la racine du contexte, liste ce que Docker doit ignorer (même syntaxe que `.gitignore`) :

```text
.git
.env
venv
Dockerfile
.dockerignore
```

```bash
docker build -t projet:avec-ignore .
docker run --rm projet:avec-ignore ls -a
docker images projet
```

```text
#4 [internal] load build context
#4 transferring context: 28B 0.0s done
…
.
..
app.py
IMAGE                ID             DISK USAGE   CONTENT SIZE   EXTRA
projet:avec-ignore   f316ff1dac5f       74.1MB         18.1MB
projet:sans-ignore   c4d30bf85344        174MB         68.1MB
```

100 Mo de moins, et plus de secret. Le `.dockerignore` du front de ce site exclut `node_modules`, `dist`, `.angular` et `.vscode` : les dépendances sont réinstallées proprement par `npm ci` dans l'image, pas copiées depuis ton PC.

:::danger Un secret dans une image y reste
Même si tu supprimes un fichier dans une instruction suivante (`RUN rm .env`), il reste dans la couche du `COPY` : `docker history` et l'export de l'image permettent de le récupérer. La seule protection : **ne jamais le copier**.
:::

## CMD et ENTRYPOINT

Deux instructions définissent ce qui se lance au démarrage. Un exemple pour voir la différence :

```dockerfile
FROM alpine:3.20
ENTRYPOINT ["echo", "Bonjour"]
CMD ["le monde"]
```

```bash
docker build -t salut .
docker run --rm salut
docker run --rm salut Alex
docker run --rm salut Alex et Sam
```

```text
Bonjour le monde
Bonjour Alex
Bonjour Alex et Sam
```

Docker lance **`ENTRYPOINT` suivi de `CMD`**. Les mots écrits après le nom de l'image **remplacent `CMD`**, jamais `ENTRYPOINT`.

| | `CMD` | `ENTRYPOINT` |
|---|---|---|
| Rôle | commande (ou arguments) **par défaut** | le programme **toujours** lancé |
| Remplacé par… | les arguments de `docker run image …` | l'option `--entrypoint` |
| Quand l'utiliser | presque toujours, seul | quand l'image se comporte comme **une commande** à laquelle on passe des arguments |

Avec seulement `CMD`, les arguments remplacent **toute** la commande :

```dockerfile
FROM alpine:3.20
CMD ["echo", "Bonjour le monde"]
```

```bash
docker run --rm salut-cmd
docker run --rm salut-cmd Alex
```

```text
Bonjour le monde
docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: error during container init: exec: "Alex": executable file not found in $PATH
```

Docker a essayé de lancer un programme nommé `Alex`. Et pour contourner un `ENTRYPOINT` (pour déboguer, par exemple) :

```bash
docker run --rm --entrypoint date salut
```

```text
Sat Dec  5 03:04:11 UTC 2026
```

## Forme exec et forme shell : le piège du PID 1

### Un arrêt qui prend 10 secondes

Arrête un conteneur `bonjour:1.1` en chronométrant (`time` mesure la durée d'une commande) :

```bash
docker run -d --name bonjour bonjour:1.1
docker exec bonjour ps
time docker stop bonjour
docker ps -a --filter name=bonjour
```

```text
PID   USER     TIME  COMMAND
    1 appli     0:00 python app.py
    7 appli     0:00 ps
bonjour

real	0m10.123s
…
bonjour Exited (137) Less than a second ago
```

10 secondes, et un code 137 (= 128 + 9, donc tué par le signal 9, `SIGKILL`). Que s'est-il passé ?

1. `docker stop` envoie `SIGTERM` (« arrête-toi s'il te plaît ») au processus **PID 1** du conteneur.
2. Notre programme Python est le PID 1. Or le noyau Linux protège le PID 1 : un signal dont le programme n'a **pas prévu le traitement** est tout simplement ignoré (pour `init`, le PID 1 d'un vrai système, c'est une sécurité).
3. Au bout de 10 secondes, Docker perd patience et envoie `SIGKILL`, qui ne peut pas être ignoré. Le programme est tué brutalement, sans pouvoir fermer ses fichiers ou ses connexions.

Revois [les signaux](/cours/linux/03-processus-filtres/01-processus#arreter-un-processus-kill-et-les-signaux) si besoin.

### Deux solutions

**Traiter `SIGTERM` dans le programme.** En Python, deux lignes :

```python
import signal
import sys

# docker stop envoie SIGTERM : on quitte proprement
signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
```

```bash
docker build -t bonjour:1.3 .
docker run -d --name bonjour -p 8000:8000 bonjour:1.3
time docker stop bonjour
docker ps -a --filter name=bonjour
```

```text
bonjour

real	0m0.177s
…
bonjour Exited (0) Less than a second ago
```

Arrêt immédiat, code 0. Les frameworks sérieux (Spring Boot, nginx, PostgreSQL…) traitent déjà `SIGTERM`.

**Ou ajouter un mini-`init`** avec `docker run --init` : Docker lance un petit programme (`docker-init`) comme PID 1, qui transmet les signaux à ton application. Avec `bonjour:1.1`, sans rien changer au code, l'arrêt prend alors 0,1 seconde.

### La forme shell

`CMD` (comme `RUN` et `ENTRYPOINT`) s'écrit de deux façons :

| Forme | Exemple | Ce que Docker lance |
|---|---|---|
| **exec** (tableau JSON) | `CMD ["python", "app.py"]` | directement `python app.py` |
| **shell** (texte) | `CMD python app.py` | `/bin/sh -c "python app.py"` |

Avec la forme shell, c'est `sh` qui est le PID 1, et `sh` **ne transmet pas** `SIGTERM` à ton programme. Essai avec l'application qui traite pourtant `SIGTERM`, sur une image `python:3.12-slim` (basée sur Debian) et `CMD python app.py` :

```bash
docker top forme-shell -o pid,args
time docker stop forme-shell
```

```text
PID                 COMMAND
11966               /bin/sh -c python app.py
11980               python app.py
forme-shell

real	0m10.135s
```

(`docker top` liste les processus d'un conteneur vus depuis l'hôte, d'où les grands numéros de PID.) Python n'a jamais reçu le signal : 10 secondes, puis `SIGKILL`.

:::tip Retiens la forme exec
Écris `CMD`, `ENTRYPOINT` en **forme exec** : `["programme", "arg1", "arg2"]`, avec des guillemets **doubles** (c'est du JSON). Sur Alpine, le `sh` de BusyBox se remplace souvent lui-même par la commande et masque le problème : ne compte pas dessus. Pour `RUN`, la forme shell est très bien (on veut justement les `&&`, les `|`…).
:::

## Les autres instructions

| Instruction | Rôle | Exemple |
|---|---|---|
| `ARG` | variable utilisable **seulement pendant le build** (`docker build --build-arg`) | `ARG VERSION=1.0` |
| `ADD` | comme `COPY`, mais sait aussi décompresser une archive `.tar` ; préfère `COPY` | `ADD site.tar.gz /srv/` |
| `USER` | change d'utilisateur | `USER appli` |
| `VOLUME` | déclare un dossier qui sera un volume ([volumes anonymes](/cours/conteneurs/02-docker/02-volumes-reseaux#les-volumes-anonymes)) | `VOLUME /data` |
| `LABEL` | ajoute des informations (auteur, version…) | `LABEL org.opencontainers.image.authors="moi"` |
| `HEALTHCHECK` | une commande qui teste si l'application va bien (vue avec [Compose](/cours/conteneurs/04-compose/02-compose-projet)) | `HEALTHCHECK CMD wget -qO- http://127.0.0.1:8000/` |

## Récapitulatif

| Je veux… | Je fais… |
|---|---|
| partir d'une image | `FROM image:tag` (première ligne) |
| choisir le dossier de travail | `WORKDIR /app` |
| copier mes fichiers | `COPY source destination` |
| installer, créer, compiler | `RUN commande` |
| une variable d'environnement par défaut | `ENV NOM=valeur` |
| documenter le port | `EXPOSE 8000` |
| la commande de démarrage | `CMD ["prog", "arg"]` (forme exec) |
| construire | `docker build -t nom:tag .` |
| voir les couches | `docker history nom:tag` |
| ne pas envoyer certains fichiers | `.dockerignore` |

## QCM

:::quiz Teste-toi
? Quelle instruction doit être la première d'un Dockerfile ?
- [ ] `WORKDIR`
- [x] `FROM`
- [ ] `RUN`
> On part toujours d'une image de base (`FROM alpine:3.20`, `FROM python:3.12-alpine`…).

? Quelle est la différence entre `RUN` et `CMD` ?
- [x] `RUN` s'exécute pendant `docker build`, `CMD` à chaque démarrage d'un conteneur
- [ ] `RUN` s'exécute en root, `CMD` en utilisateur normal
- [ ] Aucune, ce sont des synonymes
> Le résultat de `RUN` est figé dans une couche ; `CMD` n'est qu'un réglage lu au `docker run`.

? Ton Dockerfile contient `EXPOSE 8000`. Ton navigateur peut-il ouvrir `http://localhost:8000` après un simple `docker run -d mon-image` ?
- [ ] Oui, `EXPOSE` publie le port
- [x] Non, il faut publier le port avec `-p 8000:8000`
> `EXPOSE` n'est qu'une documentation.

? Tu modifies une ligne de ton code. Quelles étapes `docker build` refait-il ?
- [ ] Toutes
- [ ] Seulement le `FROM`
- [x] Le `COPY` qui copie ce code et toutes les instructions qui le suivent
> Dès qu'une étape change, elle et toutes les suivantes sont refaites.

? Pourquoi copie-t-on `package.json` **avant** le reste du code, puis lance-t-on `npm ci` ?
- [ ] Parce que `npm ci` exige d'être lancé en premier
- [x] Pour que l'installation des dépendances reste en cache tant que `package.json` ne change pas
- [ ] Pour que l'image soit plus petite
> Le code change souvent, les dépendances rarement.

? Le Dockerfile contient `ENTRYPOINT ["echo", "Bonjour"]` et `CMD ["le monde"]`. Qu'affiche `docker run --rm image Sam` ?
- [ ] `Bonjour le monde Sam`
- [x] `Bonjour Sam`
- [ ] `Sam`
> Les arguments remplacent `CMD`, l'`ENTRYPOINT` reste.

? Pourquoi `docker stop` met-il 10 secondes à arrêter un conteneur lancé avec `CMD python app.py` (forme shell) ?
- [ ] Parce que Python est lent à démarrer
- [x] Parce que `sh` est le PID 1 et ne transmet pas `SIGTERM` à Python : Docker finit par envoyer `SIGKILL`
- [ ] Parce que la forme shell désactive les signaux
> Préfère la forme exec `["python", "app.py"]`, et traite `SIGTERM` dans ton programme.

? Que mettre dans `.dockerignore` ? (plusieurs réponses)
- [x] `.git`
- [x] `.env`
- [x] `node_modules`
- [ ] `package.json`
> `package.json` est indispensable au build ; le reste alourdit l'image ou contient des secrets.
:::

## Exercices

:::exercise
Ces exercices se font sur une machine avec Docker (pas dans le labo).

1. Écris le Dockerfile d'une image `horloge` basée sur `alpine:3.20` qui affiche la date quand on la lance (`docker run --rm horloge`). Construis-la et teste-la.
2. Dans le Dockerfile de `bonjour:1.0`, remplace `ENV MESSAGE="Bonjour"` par `ENV MESSAGE="Coucou"`, reconstruis : quelles étapes sont `CACHED` ? Que répond `curl` ? Et si tu lances avec `-e MESSAGE=Hello` ?
3. Ce Dockerfile est mal ordonné. Réécris-le pour profiter du cache.
   ```dockerfile
   FROM node:22-alpine
   WORKDIR /app
   COPY . .
   RUN npm ci
   CMD ["node", "serveur.js"]
   ```
4. Une image a `ENTRYPOINT ["ping", "-c", "2"]` et `CMD ["localhost"]`. Écris la commande qui pinge `example.com`. Que fait `docker run --rm image` tout court ?
5. Un camarade a écrit `RUN python app.py` à la fin de son Dockerfile. Que se passe-t-il au `docker build` ?
6. Un Dockerfile contient `COPY . .` puis `RUN rm -f .env`. Le mot de passe du `.env` est-il protégé ? Que faut-il faire ?
:::

:::details Solutions
1. ```dockerfile
   FROM alpine:3.20
   CMD ["date"]
   ```
   `docker build -t horloge .` puis `docker run --rm horloge` affiche par exemple `Sat Dec  5 03:04:11 UTC 2026` (l'heure est en UTC : le conteneur n'a pas ton fuseau horaire).
2. `WORKDIR` et `COPY` restent `CACHED` (`ENV` vient **après** eux) ; `ENV` ne crée pas de couche de fichiers. `curl` répond `Coucou depuis le conteneur !`. Avec `-e MESSAGE=Hello`, la valeur du `docker run` l'emporte : `Hello depuis le conteneur !`.
3. ```dockerfile
   FROM node:22-alpine
   WORKDIR /app
   COPY package.json package-lock.json ./
   RUN npm ci
   COPY . .
   CMD ["node", "serveur.js"]
   ```
   Et un `.dockerignore` avec au moins `node_modules` et `.git`.
4. `docker run --rm image example.com` lance `ping -c 2 example.com`. Sans argument, c'est `CMD` qui sert : `ping -c 2 localhost`.
5. Le build lance le serveur… qui ne s'arrête jamais : `docker build` reste bloqué sur cette étape. Il faut `CMD ["python", "app.py"]` : la commande se lance au **démarrage** du conteneur, pas à la construction.
6. Non : le fichier est dans la couche du `COPY`, la couche du `RUN rm` ne fait que le masquer (un *whiteout*, comme dans le [TP sur les couches](/cours/conteneurs/01-virtualisation/02-conteneurs-linux#tp)). Il faut l'exclure avec `.dockerignore` (ou ne copier que les fichiers utiles) et changer le mot de passe s'il a déjà été publié.
:::
