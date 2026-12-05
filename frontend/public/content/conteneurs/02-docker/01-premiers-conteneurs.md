## Le problème que Docker résout

« Chez moi, ça marche ! » Ton application Python tourne sur ton PC, mais pas sur celui de ton binôme : il n'a pas la même version de Python, il manque une bibliothèque, le serveur de production est sous une autre distribution…

Docker propose d'**emballer** l'application avec **tout** ce dont elle a besoin (son langage, ses bibliothèques, ses fichiers de configuration) dans un paquet unique : une **image**. Cette image se lance de la même façon partout où Docker est installé. Ce qui tourne est un **conteneur** : des processus isolés, comme vu dans la [leçon précédente](/cours/conteneurs/01-virtualisation/02-conteneurs-linux).

## Trois mots à connaître

:::definition Image
Une **image** est un modèle en lecture seule : un système de fichiers en couches (un mini système Linux, l'application, ses dépendances) et des réglages (la commande à lancer, les variables d'environnement, le port utilisé). Elle ne « tourne » pas.
:::

:::definition Conteneur
Un **conteneur** est une image **en cours d'utilisation** : Docker ajoute une couche modifiable au-dessus de l'image, crée les namespaces et cgroups, et lance la commande. On peut lancer plusieurs conteneurs depuis la même image.
:::

:::definition Registre
Un **registre** (*registry*) est un serveur qui stocke des images, comme un dépôt Git stocke du code. Le registre public par défaut est **Docker Hub** (`hub.docker.com`). Il en existe d'autres : GitHub (`ghcr.io`), GitLab, ou un registre privé dans ton entreprise.
:::

L'analogie avec Java (voir le cours [Java](/cours/java)) : l'image est une **classe**, le conteneur un **objet** créé à partir d'elle. Une classe, plusieurs objets ; une image, plusieurs conteneurs.

Une image se désigne par un **nom** et un **tag** (une étiquette, souvent la version), séparés par `:`.

| Nom complet | Sens |
|---|---|
| `alpine:3.20` | l'image `alpine` (une distribution Linux minuscule), version `3.20` |
| `nginx:alpine` | le serveur web nginx, variante construite sur Alpine |
| `python:3.12-alpine` | Python 3.12 sur Alpine |
| `nginx` | sans tag, Docker prend le tag `latest` : `nginx:latest` |
| `ghcr.io/moi/appli:1.0` | une image hébergée sur un autre registre (`ghcr.io`) |

:::warning latest ne veut pas dire « la dernière »
`latest` est un tag comme un autre : c'est juste celui que Docker prend par défaut. Il change de contenu quand l'éditeur le décide. Pour qu'un projet reste reproductible, **indique toujours un tag précis** (`nginx:1.29-alpine`, `alpine:3.20`).
:::

## Installer Docker

- **Linux** : installe **Docker Engine** en suivant la documentation officielle (docs.docker.com, rubrique *Install Docker Engine*) pour ta distribution. Sur Debian ou Ubuntu, le paquet `docker.io` existe aussi, en version un peu plus ancienne.
- **Windows et macOS** : installe **Docker Desktop**. Il fait tourner une petite VM Linux en coulisse.

Vérifie l'installation :

```bash
docker version
```

Docker est fait de deux morceaux : le **client** (la commande `docker` que tu tapes) et le **démon** `dockerd` (un service qui tourne en root et fait le vrai travail). Le client envoie ses demandes au démon par un fichier spécial, la *socket* `/var/run/docker.sock`.

:::danger Le groupe docker
Pour utiliser `docker` sans `sudo`, on ajoute son compte au groupe `docker` (`sudo usermod -aG docker $USER`, puis se reconnecter). Mais pouvoir parler au démon, c'est pouvoir lancer un conteneur qui monte `/` de l'hôte en root : être dans le groupe `docker` revient **à être root**. Ne l'accorde qu'aux personnes qui pourraient l'être. Voir [utilisateurs et groupes](/cours/linux/02-utilisateurs-droits/01-utilisateurs-groupes).
:::

:::note Les sorties de ce cours
Les sorties Docker de ce cours ont été obtenues avec Docker 29 sur un vrai Linux ; les images ont été téléchargées depuis le miroir `mirror.gcr.io/library/…` (le même contenu que Docker Hub) puis renommées avec leur nom habituel. Chez toi, les identifiants (`28a684b77ad2`…), les noms tirés au hasard, les dates et les tailles seront différents. Les identifiants longs sont parfois raccourcis. Docker 29 affiche `docker images` avec des colonnes `DISK USAGE` et `CONTENT SIZE` ; les versions plus anciennes affichent une seule colonne `SIZE`.
:::

## Ton premier conteneur

```bash
docker run hello-world
```

```text
Unable to find image 'hello-world:latest' locally
latest: Pulling from library/hello-world
4f55086f7dd0: Pulling fs layer
4f55086f7dd0: Download complete
4f55086f7dd0: Pull complete
d5e71e642bf5: Download complete
Digest: sha256:1e4c05b897a751332ce85c7e9449da2d93514ea2dea6dbb0e2753c9e949b2bfa
Status: Downloaded newer image for hello-world:latest

Hello from Docker!
This message shows that your installation appears to be working correctly.

To generate this message, Docker took the following steps:
 1. The Docker client contacted the Docker daemon.
 2. The Docker daemon pulled the "hello-world" image from the Docker Hub.
    (amd64)
 3. The Docker daemon created a new container from that image which runs the
    executable that produces the output you are currently reading.
 4. The Docker daemon streamed that output to the Docker client, which sent it
    to your terminal.
…
```

Docker raconte lui-même ce qu'il a fait :

1. l'image `hello-world:latest` n'était pas sur la machine (`Unable to find image … locally`) ;
2. il l'a téléchargée depuis Docker Hub (*pull*), couche par couche ;
3. il a créé un conteneur et lancé son programme, qui a affiché ce texte ;
4. le programme s'est terminé, donc le conteneur s'est arrêté.

Le **digest** (`sha256:1e4c…`) est l'empreinte du contenu de l'image (voir [les fonctions de hachage](/cours/architecture-ordinateurs) si tu les as vues). Deux images de même digest sont identiques à l'octet près.

## docker run : lancer une commande

La forme générale :

```text
docker run [options] IMAGE [commande arguments…]
```

Sans commande, Docker lance la commande par défaut de l'image. Avec une commande, il la lance à la place :

```bash
docker run alpine:3.20 echo "Bonjour depuis un conteneur"
docker run alpine:3.20 cat /etc/os-release
```

```text
Bonjour depuis un conteneur
NAME="Alpine Linux"
ID=alpine
VERSION_ID=3.20.10
PRETTY_NAME="Alpine Linux v3.20"
HOME_URL="https://alpinelinux.org/"
BUG_REPORT_URL="https://gitlab.alpinelinux.org/alpine/aports/-/issues"
```

Ton PC est peut-être sous Ubuntu, Fedora ou Debian : `cat` a lu le fichier de **l'image Alpine**, pas le tien. Le conteneur a sa propre racine `/`.

### Un shell dans le conteneur : -it

Pour travailler **dans** le conteneur, lance un shell avec deux options :

- `-i` (*interactive*) : garde l'entrée clavier ouverte ;
- `-t` (*tty*) : simule un vrai terminal (invite, couleurs, Ctrl+C).

```bash
docker run -it --name essai alpine:3.20 sh
```

```text
/ # cat /etc/alpine-release
3.20.10
/ # ls /
bin    etc    lib    mnt    proc   run    srv    tmp    var
dev    home   media  opt    root   sbin   sys    usr
/ # exit
```

L'invite `/ #` montre que tu es root, dans le dossier `/`, **dans** le conteneur. `exit` termine le shell, donc le conteneur.

## Lister les conteneurs : docker ps

```bash
docker ps
```

```text
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
```

Vide : `docker ps` ne montre que les conteneurs **en marche**. Ceux qui sont arrêtés existent toujours ; `-a` (*all*) les affiche :

```bash
docker ps -a
```

```text
CONTAINER ID   IMAGE         COMMAND                  CREATED         STATUS                              PORTS     NAMES
14430aceb7c0   alpine:3.20   "cat /etc/os-release"    1 second ago    Exited (0) Less than a second ago             vibrant_chatelet
9ea8c61ab40a   alpine:3.20   "echo 'Bonjour depui…"   2 seconds ago   Exited (0) 1 second ago                       sweet_noyce
602effca809b   hello-world   "/hello"                 9 seconds ago   Exited (0) 6 seconds ago                      boring_pike
```

| Colonne | Sens |
|---|---|
| `CONTAINER ID` | identifiant (les 12 premiers caractères suffisent, ou même moins) |
| `IMAGE` | l'image de départ |
| `COMMAND` | la commande lancée |
| `STATUS` | `Up …` en marche, `Exited (0)` arrêté avec le code de retour 0 |
| `PORTS` | les ports publiés (voir plus bas) |
| `NAMES` | le nom ; Docker en invente un (`vibrant_chatelet`) si tu n'en donnes pas |

Le nombre entre parenthèses de `Exited` est le **code de retour** de la commande, comme `$?` dans le shell (voir [les codes de retour](/cours/linux/03-processus-filtres/02-redirections-pipes#les-codes-de-retour)).

## Le cycle de vie d'un conteneur

```text
          docker create          docker start
  image ───────────────▶ Created ────────────▶ Up (running)
                                                │      ▲
                       la commande se termine   │      │ docker start
                       ou docker stop           ▼      │
                                             Exited ───┘
                                                │
                                   docker rm    ▼
                                            (supprimé)
```

`docker run` = `docker create` + `docker start`. Un conteneur arrêté garde sa couche modifiable : on peut le relancer avec `docker start`.

```bash
docker run --name salut alpine:3.20 echo "Bonjour depuis un conteneur"
docker start -a salut     # -a : afficher la sortie
docker rm salut
```

```text
Bonjour depuis un conteneur
Bonjour depuis un conteneur
salut
```

### --rm : supprimer à l'arrêt

Les conteneurs arrêtés s'accumulent vite. Pour une commande ponctuelle, `--rm` supprime le conteneur dès qu'il s'arrête :

```bash
docker run --rm alpine:3.20 cat /etc/alpine-release
```

```text
3.20.10
```

## Un serveur en arrière-plan : -d, --name, -p

Un serveur web ne s'arrête jamais tout seul. On le lance **détaché** (`-d`, *detached*) : Docker rend la main et affiche l'identifiant complet du conteneur.

```bash
docker run -d --name web -p 8080:80 nginx:alpine
docker ps
```

```text
28a684b77ad2ba189c629459b44aef3d25710eb8cb4ef13533fb3d638a0b3d4d
CONTAINER ID   IMAGE          COMMAND                  CREATED        STATUS        PORTS                  NAMES
28a684b77ad2   nginx:alpine   "/docker-entrypoint.…"   1 second ago   Up 1 second   0.0.0.0:8080->80/tcp   web
```

### Publier un port : -p

nginx écoute sur le port 80, mais **dans** le namespace réseau du conteneur : depuis l'hôte, on ne peut pas l'atteindre directement. L'option `-p PORT_HÔTE:PORT_CONTENEUR` **publie** le port : tout ce qui arrive sur le port 8080 de l'hôte est renvoyé vers le port 80 du conteneur. `0.0.0.0:8080->80/tcp` dans `docker ps` le confirme (`0.0.0.0` : toutes les adresses de l'hôte).

```bash
curl -s http://localhost:8080 | grep '<h1>'
docker port web
```

```text
<h1>Welcome to nginx!</h1>
80/tcp -> 0.0.0.0:8080
```

(`curl` récupère une page web en ligne de commande ; tu peux aussi ouvrir http://localhost:8080 dans ton navigateur.)

:::tip Les ports, côté réseau
Un port identifie un programme sur une machine (voir [ports et sockets](/cours/reseaux/02-transport/02-ports-sockets)). Docker réalise `-p` avec une règle de **NAT** (traduction d'adresse) sur l'hôte : voir [le NAT](/cours/reseaux/03-routage/03-nat). Deux conteneurs peuvent écouter tous les deux sur leur port 80 (chacun dans son namespace), mais un port de l'hôte ne peut être publié qu'une fois : `-p 8080:80` pour l'un, `-p 8081:80` pour l'autre.
:::

## Observer et intervenir

### docker logs : ce que le conteneur affiche

Tout ce que le programme écrit sur sa sortie standard est gardé par Docker :

```bash
docker logs web
```

```text
/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration
…
2026/12/04 23:41:16 [notice] 1#1: nginx/1.31.10
…
172.17.0.1 - - [04/Dec/2026:23:41:18 +0000] "GET / HTTP/1.1" 200 896 "-" "curl/8.5.0" "-"
```

La dernière ligne est la requête faite par `curl`. Options utiles : `--tail 20` (les 20 dernières lignes), `-f` (suivre en direct, comme `tail -f` ; Ctrl+C pour arrêter de suivre).

### docker exec : lancer une commande dans un conteneur en marche

```bash
docker exec web nginx -v
docker exec web ps
```

```text
nginx version: nginx/1.31.10
PID   USER     TIME  COMMAND
    1 root      0:00 nginx: master process nginx -g daemon off;
   20 nginx     0:00 nginx: worker process
   21 nginx     0:00 nginx: worker process
   22 nginx     0:00 nginx: worker process
   23 nginx     0:00 nginx: worker process
   41 root      0:00 ps
```

Avec `-it` et un shell, tu peux explorer (et modifier) le conteneur :

```bash
docker exec -it web sh
```

```text
/ # cd /usr/share/nginx/html
/usr/share/nginx/html # ls
50x.html    index.html
/usr/share/nginx/html # echo "<h1>Coucou</h1>" > index.html
/usr/share/nginx/html # exit
```

```bash
curl -s http://localhost:8080
```

```text
<h1>Coucou</h1>
```

:::warning Une modification à la main ne dure pas
Tu viens de modifier la couche du haut de **ce** conteneur. Supprime-le et relance-en un depuis l'image : la page d'accueil de nginx revient. Pour changer durablement le contenu, on utilise un **volume** ([leçon suivante](/cours/conteneurs/02-docker/02-volumes-reseaux)) ou on construit **sa propre image** ([le Dockerfile](/cours/conteneurs/03-images/01-dockerfile)).
:::

### Arrêter, relancer, supprimer

```bash
docker stop web
docker start web
docker rm web
docker rm -f web
```

```text
web
web
Error response from daemon: cannot remove container "web": container is running: stop the container before removing or force remove
web
```

`docker stop` envoie le signal `SIGTERM` au processus principal du conteneur, attend 10 secondes, puis envoie `SIGKILL` s'il n'est pas parti (revois [les signaux](/cours/linux/03-processus-filtres/01-processus#arreter-un-processus-kill-et-les-signaux)). `docker rm` refuse un conteneur en marche ; `-f` (*force*) l'arrête et le supprime d'un coup.

## Variables d'environnement : -e

Beaucoup d'images se configurent par des **variables d'environnement** (des paires `NOM=valeur` transmises au programme au démarrage). L'option `-e` en ajoute :

```bash
docker run --rm -e PRENOM=Alex -e VILLE=Lyon alpine:3.20 sh -c 'echo "Salut $PRENOM de $VILLE"'
```

```text
Salut Alex de Lyon
```

(Les apostrophes empêchent ton shell de remplacer `$PRENOM` lui-même : c'est le `sh` du conteneur qui le fait.) Exemple réel : l'image `postgres` exige `-e POSTGRES_PASSWORD=…` pour définir le mot de passe de la base.

## Gérer les images

```bash
docker images python
```

```text
IMAGE                ID             DISK USAGE   CONTENT SIZE   EXTRA
python:3.12          c4aa5ba43fd2       1.62GB          430MB
python:3.12-alpine   c5ba3deef00c       74.8MB         18.7MB
python:3.12-slim     5b5fe805d367        179MB         45.4MB
```

Trois variantes de Python 3.12, de 75 Mo à 1,6 Go : le choix de l'image de base compte (on y revient dans les [bonnes pratiques](/cours/conteneurs/05-aller-plus-loin/01-bonnes-pratiques)). `CONTENT SIZE` est la taille compressée téléchargée, `DISK USAGE` la taille une fois décompressée.

On ne peut pas supprimer une image utilisée par un conteneur, même arrêté :

```bash
docker rmi hello-world
docker rm essai3        # le conteneur qui l'utilisait
docker rmi hello-world
```

```text
Error response from daemon: conflict: unable to delete hello-world:latest (must be forced) - container 9b9ebca2e105 is using its referenced image 1e4c05b897a7
essai3
Untagged: hello-world:latest
Deleted: sha256:1e4c05b897a751332ce85c7e9449da2d93514ea2dea6dbb0e2753c9e949b2bfa
```

## Récapitulatif

| Je veux… | Commande |
|---|---|
| télécharger une image | `docker pull nginx:alpine` |
| lancer une commande et jeter le conteneur | `docker run --rm alpine:3.20 commande` |
| un shell dans un nouveau conteneur | `docker run -it alpine:3.20 sh` |
| un serveur en arrière-plan | `docker run -d --name web -p 8080:80 nginx:alpine` |
| passer une variable | `-e NOM=valeur` |
| voir les conteneurs | `docker ps` (en marche), `docker ps -a` (tous) |
| lire la sortie | `docker logs web`, `docker logs -f web` |
| entrer dans un conteneur en marche | `docker exec -it web sh` |
| arrêter / relancer | `docker stop web`, `docker start web` |
| supprimer | `docker rm web`, `docker rm -f web` (même en marche) |
| voir / supprimer les images | `docker images`, `docker rmi image` |

## QCM

:::quiz Teste-toi
? Quelle est la relation entre une image et un conteneur ?
- [ ] Ce sont deux noms pour la même chose
- [x] Un conteneur est une instance en cours d'utilisation d'une image ; une image peut donner plusieurs conteneurs
- [ ] Une image contient plusieurs conteneurs
> Comme une classe et ses objets.

? Que fait `docker run nginx` si l'image n'est pas sur la machine ?
- [ ] Il affiche une erreur
- [x] Il la télécharge depuis le registre (Docker Hub par défaut), puis lance le conteneur
- [ ] Il la compile
> `Unable to find image … locally`, puis le *pull*.

? Quel tag Docker utilise-t-il pour `docker run nginx` ?
- [ ] `stable`
- [x] `latest`
- [ ] le plus grand numéro de version
> Sans tag, c'est `latest`, qui n'est qu'une étiquette choisie par l'éditeur.

? Tu as lancé un conteneur et il n'apparaît pas dans `docker ps`. Pourquoi ?
- [ ] Il a été supprimé automatiquement
- [x] Il est arrêté : sa commande s'est terminée ; `docker ps -a` le montre
- [ ] `docker ps` ne montre que les conteneurs root
> `docker ps` n'affiche que les conteneurs en marche.

? Que fait `-p 8080:80` ?
- [x] Le port 8080 de l'hôte est renvoyé vers le port 80 du conteneur
- [ ] Le port 80 de l'hôte est renvoyé vers le port 8080 du conteneur
- [ ] Le conteneur peut utiliser 80 ports
> Toujours `HÔTE:CONTENEUR`.

? Quelle commande ouvre un shell dans un conteneur **déjà lancé** nommé `web` ?
- [ ] `docker run -it web sh`
- [x] `docker exec -it web sh`
- [ ] `docker start -it web sh`
> `docker run` crée un nouveau conteneur à partir d'une image ; `exec` entre dans un conteneur existant.

? Lesquelles de ces options sont de vraies options de `docker run` ? (plusieurs réponses)
- [x] `-d`
- [x] `--rm`
- [x] `-e`
- [ ] `--port`
> Le port se publie avec `-p` (ou `--publish`).

? Pourquoi est-il dangereux d'ajouter n'importe qui au groupe `docker` ?
- [ ] Parce que Docker est payant
- [x] Parce que pouvoir commander le démon Docker revient à être root sur la machine
- [ ] Parce que ça désactive le pare-feu
> On peut monter `/` de l'hôte dans un conteneur root et tout modifier.
:::

## Exercices

:::exercise
Ces exercices se font sur une machine avec Docker (pas dans le labo).

1. Lance `docker run alpine:3.20 hostname` deux fois. Les deux résultats sont-ils identiques ? D'où vient ce nom ?
2. Lance un conteneur `alpine:3.20` qui affiche la date (`date`), en le supprimant automatiquement à la fin. Vérifie avec `docker ps -a` qu'il n'en reste rien.
3. Lance deux serveurs nginx nommés `web1` et `web2`, accessibles sur les ports 8081 et 8082 de ta machine. Que se passe-t-il si tu lances un troisième conteneur avec `-p 8081:80` ?
4. Dans `web1`, remplace la page d'accueil par `<h1>Serveur 1</h1>`. Vérifie avec `curl`. Puis supprime `web1` et recrée-le : que vaut la page ?
5. `docker run --rm alpine:3.20 sh -c 'exit 3'`, puis `echo $?`. Qu'obtiens-tu ? À quoi ça peut servir ?
6. Range ces commandes dans l'ordre pour obtenir un conteneur nommé `test` lancé puis entièrement nettoyé : `docker rm test`, `docker run -d --name test nginx:alpine`, `docker stop test`, `docker ps -a`.
:::

:::details Solutions
1. Non : chaque conteneur reçoit un nom de machine différent, égal au début de **son identifiant** (par exemple `e0b797e17d7b`). Docker crée un namespace UTS par conteneur.
2. `docker run --rm alpine:3.20 date`. `docker ps -a` ne le montre pas : `--rm` l'a supprimé à l'arrêt.
3. `docker run -d --name web1 -p 8081:80 nginx:alpine` et `docker run -d --name web2 -p 8082:80 nginx:alpine`. Un troisième `-p 8081:80` échoue au démarrage : le port 8081 de l'hôte est déjà pris (`Bind for 0.0.0.0:8081 failed: port is already allocated`). Le conteneur est créé mais pas démarré : supprime-le avec `docker rm`.
4. `docker exec web1 sh -c 'echo "<h1>Serveur 1</h1>" > /usr/share/nginx/html/index.html'`, puis `curl -s http://localhost:8081` affiche `<h1>Serveur 1</h1>`. Après `docker rm -f web1` et recréation, on retrouve `Welcome to nginx!` : la modification était dans la couche du conteneur supprimé.
5. `3` : `docker run` renvoie le code de retour de la commande du conteneur. Un script peut donc tester si un traitement lancé dans un conteneur a réussi (`if docker run … ; then …`).
6. `docker run -d --name test nginx:alpine`, `docker stop test`, `docker rm test`, puis `docker ps -a` pour vérifier qu'il n'est plus là.
:::
