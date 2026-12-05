## Les données d'un conteneur sont jetables

Écris un fichier dans un conteneur, supprime le conteneur, puis cherche ton fichier dans un nouveau conteneur :

```bash
docker run --name note alpine:3.20 sh -c 'echo "ma note" > /note.txt; cat /note.txt'
docker rm note
docker run --rm alpine:3.20 cat /note.txt
```

```text
ma note
note
cat: can't open '/note.txt': No such file or directory
```

Le fichier a disparu. Tu as vu pourquoi dans [le système de fichiers en couches](/cours/conteneurs/01-virtualisation/02-conteneurs-linux#le-systeme-de-fichiers-en-couches) : tout ce qu'un conteneur écrit va dans **sa** couche modifiable, et `docker rm` supprime cette couche. Le nouveau conteneur repart de l'image, intacte.

C'est voulu : on doit pouvoir jeter un conteneur et en relancer un neuf à tout moment (pour changer de version, par exemple). Mais une base de données qui perd ses données à chaque mise à jour, ce n'est pas possible. Il faut ranger les données **ailleurs** que dans le conteneur.

Docker propose deux solutions, qu'on appelle des **montages** : on « branche » un dossier extérieur sur un chemin du conteneur.

| Type | Le dossier extérieur est… | Usage typique |
|---|---|---|
| **volume** | géré par Docker, rangé dans `/var/lib/docker/volumes/` | les données d'une base, d'une application |
| **bind mount** | un dossier de ton choix sur l'hôte | le code ou la configuration que tu modifies toi-même |

## Les volumes

:::definition Volume
Un **volume** est un espace de stockage créé et géré par Docker, indépendant de tout conteneur. On le monte sur un chemin du conteneur : ce qui est écrit à ce chemin va dans le volume, et survit à la suppression du conteneur.
:::

### Créer et utiliser un volume

```bash
docker volume create notes
docker run --rm -v notes:/data alpine:3.20 sh -c 'echo "ma note" > /data/note.txt'
docker run --rm -v notes:/data alpine:3.20 cat /data/note.txt
```

```text
notes
ma note
```

L'option `-v NOM_DU_VOLUME:CHEMIN_DANS_LE_CONTENEUR` monte le volume `notes` sur `/data`. Le premier conteneur écrit, puis disparaît (`--rm`) ; le second, tout neuf, retrouve le fichier.

:::tip Pas besoin de docker volume create
Si le volume nommé n'existe pas, `docker run -v notes:/data …` le crée tout seul. `docker volume create` sert surtout à rendre les choses explicites.
:::

### Où sont les données ?

```bash
docker volume ls
docker volume inspect notes
```

```text
DRIVER    VOLUME NAME
…
local     notes
[
    {
        "CreatedAt": "2026-12-05T02:56:49Z",
        "Driver": "local",
        "Labels": null,
        "Mountpoint": "/var/lib/docker/volumes/notes/_data",
        "Name": "notes",
        "Options": null,
        "Scope": "local"
    }
]
```

`Mountpoint` donne le vrai dossier sur l'hôte. Il appartient à root : on n'y touche pas à la main, on passe par un conteneur.

### Un exemple réel : une base PostgreSQL

PostgreSQL range ses données dans `/var/lib/postgresql/data`. On y monte un volume `pgdata`, on crée une table, puis on **supprime** le conteneur et on en recrée un :

```bash
docker run -d --name base -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data postgres:16-alpine
docker exec base psql -U postgres -c "CREATE TABLE eleve (nom text); INSERT INTO eleve VALUES ('Alex');"
docker rm -f base

docker run -d --name base -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data postgres:16-alpine
docker exec base psql -U postgres -c "SELECT * FROM eleve;"
```

```text
648386ac74d85200e9db6ce709e6ed78f39a0238667c8c4675e9639de26cfd8f
CREATE TABLE
INSERT 0 1
base
d951c6ae558c26d9d4503bcac4db342698ad7f802e60663d574be12be9b2d7ef
 nom  
------
 Alex
(1 row)
```

La ligne `Alex` a survécu. Pour passer de PostgreSQL 16.1 à 16.2, on fait exactement ça : on jette le conteneur et on en relance un avec la nouvelle image, sur le **même volume**. (Le `\` en fin de ligne permet de couper une longue commande en plusieurs lignes. Les requêtes SQL sont expliquées dans le cours [Bases de données](/cours/bases-de-donnees).)

:::warning Attends quelques secondes
Juste après `docker run -d`, PostgreSQL démarre encore : un `docker exec … psql` trop rapide échoue. Attends que `docker logs base` affiche `database system is ready to accept connections`.
:::

### Supprimer un volume

Imagine qu'un conteneur `tient` utilise encore le volume `notes` :

```bash
docker run -d --name tient -v notes:/data alpine:3.20 sleep 300
docker volume rm notes
```

```text
25c42158130aea358c73e7b5e857c6b2a6d66264bb5aba74b9a966e6d8430220
Error response from daemon: remove notes: volume is in use - [25c42158130aea358c73e7b5e857c6b2a6d66264bb5aba74b9a966e6d8430220]
```

Docker refuse : un conteneur (même arrêté) utilise encore le volume, et il donne son identifiant. Supprime d'abord le conteneur, puis le volume :

```bash
docker rm -f tient
docker volume rm notes pgdata
```

```text
tient
notes
pgdata
```

:::danger Supprimer un volume, c'est supprimer les données
Il n'y a pas de corbeille. `docker volume rm` et `docker volume prune` (qui supprime tous les volumes inutilisés) effacent définitivement le contenu.
:::

### Les volumes anonymes

Certaines images déclarent qu'un dossier doit être un volume (on verra l'instruction `VOLUME` du [Dockerfile](/cours/conteneurs/03-images/01-dockerfile)). C'est le cas de `postgres` (`/var/lib/postgresql/data`) et de `redis` (`/data`). Si tu ne montes rien à cet endroit, Docker crée un **volume anonyme**, au nom illisible (`b25bc6463888cbd0…`).

`docker rm` ne supprime **pas** les volumes anonymes : ils s'accumulent. Utilise `docker rm -v` (ou `--rm` au lancement), qui les supprime avec le conteneur.

## Les bind mounts

:::definition Bind mount
Un **bind mount** monte un dossier **de ton choix** de l'hôte dans le conteneur. Les deux voient les mêmes fichiers, en direct : une modification d'un côté se voit aussitôt de l'autre.
:::

Exemple : servir ton propre site avec nginx, sans construire d'image. Dans un dossier `monsite` qui contient un `index.html` :

```bash
cd ~/monsite
echo '<h1>Mon site</h1>' > index.html
docker run -d --name web -p 8080:80 -v "$(pwd)":/usr/share/nginx/html:ro nginx:alpine
curl -s http://localhost:8080
```

```text
c95b97cb81ea6d2a4c0464aa543e49f0a51fe2f2aa76a8c5f0af3e7a5f05b19b
<h1>Mon site</h1>
```

Modifie le fichier **sur ton PC**, puis redemande la page :

```bash
echo '<h1>Mon site, version 2</h1>' > index.html
curl -s http://localhost:8080
```

```text
<h1>Mon site, version 2</h1>
```

Pas besoin de relancer le conteneur : nginx lit directement ton dossier. C'est très pratique pendant le développement.

Décortiquons `-v "$(pwd)":/usr/share/nginx/html:ro` :

| Morceau | Sens |
|---|---|
| `"$(pwd)"` | le dossier courant de l'hôte (`pwd` affiche son chemin absolu ; les guillemets protègent les espaces) |
| `/usr/share/nginx/html` | où il apparaît dans le conteneur (là où nginx cherche les pages) |
| `:ro` | *read-only* : le conteneur peut lire, pas écrire |

Comment Docker sait-il que c'est un bind mount et pas un volume ? **Le premier morceau commence par `/` ou `.`** : c'est un chemin. Sinon (`notes`), c'est un nom de volume.

### :ro, la lecture seule

Le conteneur ne peut pas modifier le site :

```bash
docker exec web sh -c "echo pirate > /usr/share/nginx/html/index.html"
docker inspect -f "{{json .Mounts}}" web
```

```text
sh: can't create /usr/share/nginx/html/index.html: Read-only file system
[{"Type":"bind","Source":"/home/etudiant/monsite","Destination":"/usr/share/nginx/html","Mode":"ro","RW":false,"Propagation":"rprivate"}]
```

`docker inspect` affiche tous les détails d'un conteneur en JSON ; `-f` en extrait une partie (ici, les montages). Mets `:ro` dès que le conteneur n'a pas besoin d'écrire : si l'application est piratée, elle ne pourra pas modifier tes fichiers.

### Le piège des propriétaires

Un conteneur tourne souvent en **root**. Les fichiers qu'il crée dans un bind mount appartiennent donc à root, sur ton PC aussi, et tu ne pourras plus les modifier sans `sudo`. L'option `-u UID:GID` lance le conteneur avec un autre utilisateur :

```bash
docker run --rm -v "$(pwd)":/data alpine:3.20 touch /data/par-root.txt
docker run --rm -u 1000:1000 -v "$(pwd)":/data alpine:3.20 touch /data/par-1000.txt
ls -ln
```

```text
total 4
-rw-r--r-- 1 1000 1000 29 Dec  5 02:57 index.html
-rw-r--r-- 1 1000 1000  0 Dec  5 02:57 par-1000.txt
-rw-r--r-- 1    0    0  0 Dec  5 02:57 par-root.txt
```

`ls -n` affiche les numéros d'utilisateur (UID) au lieu des noms : `0` est root, `1000` est en général le premier compte créé sur un Linux de bureau (le tien : vérifie avec `id -u`). Revois [utilisateurs et groupes](/cours/linux/02-utilisateurs-droits/01-utilisateurs-groupes) si besoin.

:::warning Un chemin qui n'existe pas
Avec `-v ./absent:/data`, si `./absent` n'existe pas, Docker le **crée**, vide et appartenant à root, au lieu de signaler une faute de frappe. Si ton conteneur ne trouve pas ses fichiers, vérifie d'abord le chemin.
:::

### Volume ou bind mount ?

| | Volume | Bind mount |
|---|---|---|
| Où ? | géré par Docker | un dossier que tu choisis |
| Syntaxe | `-v nom:/chemin` | `-v /chemin/hôte:/chemin` ou `-v ./dossier:/chemin` |
| Tu édites les fichiers toi-même ? | non | oui, avec ton éditeur |
| Pour… | les données d'une base | le code en développement, un fichier de configuration |

:::info L'autre syntaxe : --mount
`--mount type=volume,source=notes,target=/data` fait la même chose que `-v notes:/data`, en plus long mais plus explicite. Tu la croiseras dans des documentations ; `-v` est plus courant.
:::

## Les réseaux Docker

Une application réelle est faite de plusieurs conteneurs : un site web, une API, une base de données. Ils doivent **se parler**. Comment l'API trouve-t-elle la base ?

### Le réseau par défaut : bridge

Chaque conteneur a son propre namespace réseau, avec une interface `eth0` et une adresse IP privée :

```bash
docker run -d --name seul nginx:alpine
docker inspect -f "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}" seul
docker run --rm alpine:3.20 ip -4 -o addr
```

```text
f03b3f90d5592dd6496ad34b3371a92012fe0711becebabb6d253e4dcee8d87b
172.17.0.2
1: lo    inet 127.0.0.1/8 scope host lo\       valid_lft forever preferred_lft forever
2: eth0    inet 172.17.0.3/16 brd 172.17.255.255 scope global eth0\       valid_lft forever preferred_lft forever
```

Tous ces conteneurs sont branchés sur un même réseau virtuel appelé `bridge`, le réseau `172.17.0.0/16` (revois [les masques](/cours/reseaux/01-bases/03-adressage-ipv4)). Côté hôte, c'est un **pont** Linux (un switch logiciel) nommé `docker0`, d'adresse `172.17.0.1` : c'est la passerelle des conteneurs vers l'extérieur. C'est exactement le montage du [labo](/cours/conteneurs/01-virtualisation/02-conteneurs-linux#les-machines-du-labo-sont-des-conteneurs) : des namespaces réseau reliés à un pont.

Un conteneur peut joindre `seul` par son adresse IP :

```bash
docker run --rm alpine:3.20 sh -c "wget -qO- http://172.17.0.2 | grep h1"
```

```text
<h1>Welcome to nginx!</h1>
```

Mais **pas par son nom** :

```bash
docker run --rm alpine:3.20 wget -qO- http://seul
```

```text
wget: bad address 'seul'
```

Or l'adresse IP change à chaque recréation du conteneur. Impossible de l'écrire dans la configuration de ton API.

### Créer son réseau : le DNS intégré

La solution : créer **ton** réseau. Sur un réseau créé par toi, Docker fournit un **DNS** (le service qui traduit un nom en adresse IP, voir [le DNS](/cours/reseaux/04-services-securite/01-dns)) : chaque conteneur est joignable **par son nom**.

```bash
docker network create monreseau
docker network ls
```

```text
9fb2a603574bbc839678650e3aec36bf61514fc1477c9179275d74f2852f72f2
NETWORK ID     NAME        DRIVER    SCOPE
97b80fd9889e   bridge      bridge    local
bc184f7b8d2d   host        host      local
9fb2a603574b   monreseau   bridge    local
056d0c7ed36a   none        null      local
```

`--network` branche un conteneur sur ce réseau :

```bash
docker run -d --name web1 --network monreseau nginx:alpine
docker run --rm --network monreseau alpine:3.20 sh -c "wget -qO- http://web1 | grep h1"
docker run --rm --network monreseau alpine:3.20 nslookup web1
```

```text
a07ad17fd56d6a2e2f3b763aa99d2680d8d99464dbed5a67e3ef75859a50a088
<h1>Welcome to nginx!</h1>
Server:		127.0.0.11
Address:	127.0.0.11:53

Non-authoritative answer:

Non-authoritative answer:
Name:	web1
Address: 172.18.0.2
```

`web1` est devenu un nom de machine. Le serveur DNS `127.0.0.11` est le DNS intégré de Docker, que Docker a écrit dans le `/etc/resolv.conf` du conteneur. Le nouveau réseau a sa propre plage d'adresses, `172.18.0.0/16`.

:::tip La règle à retenir
Des conteneurs qui doivent se parler : **un réseau à toi**, et ils s'appellent **par leur nom** (`--name`). C'est ce que [Docker Compose](/cours/conteneurs/04-compose/01-compose-bases) fera automatiquement pour toi.
:::

### Exemple : une application et son cache

Redis est une base de données en mémoire, souvent utilisée comme cache. On lance un serveur Redis nommé `cache`, puis un client dans un autre conteneur :

```bash
docker network create appli
docker run -d --name cache --network appli redis:7-alpine
docker run --rm --network appli redis:7-alpine redis-cli -h cache SET visites 41
docker run --rm --network appli redis:7-alpine redis-cli -h cache INCR visites
```

```text
20d4d379ddbe4d33a6fe54d25502604d958ba7de06db4e66153fc1446af4e72e
5d906fede63907d89b2e3594cfc86bc28dc14ba1b640b0dbf6191e74270ff7be
OK
42
```

`-h cache` : le client se connecte à la machine `cache`. Depuis un conteneur qui n'est **pas** sur le réseau `appli` :

```bash
docker run --rm redis:7-alpine redis-cli -h cache PING
```

```text
Could not connect to Redis at cache:6379: Name does not resolve
```

Les réseaux **isolent** aussi : deux applications sur deux réseaux différents ne se voient pas. On ne met ensemble que ce qui doit communiquer.

:::note Pas de -p entre conteneurs
Tu remarques qu'on n'a pas mis `-p` : il ne sert qu'à ouvrir un port **depuis l'hôte** (ou l'extérieur). Entre conteneurs du même réseau, tous les ports sont accessibles directement (`cache:6379`). Moins on publie de ports, mieux c'est : ici, la base n'est pas joignable depuis Internet.
:::

### Brancher, débrancher, supprimer

```bash
docker network connect monreseau seul
docker inspect -f "{{range \$k,\$v := .NetworkSettings.Networks}}{{\$k}}={{\$v.IPAddress}} {{end}}" seul
```

```text
bridge=172.17.0.2 monreseau=172.18.0.3 
```

Un conteneur peut être sur plusieurs réseaux à la fois : il a alors une interface (et une adresse) dans chacun. `docker network disconnect` le débranche, `docker network rm` supprime un réseau (une fois qu'aucun conteneur ne l'utilise).

### Les autres réseaux : host et none

| Réseau | Effet |
|---|---|
| `bridge` (par défaut) | réseau privé, sortie vers Internet par NAT, pas de DNS par nom |
| un réseau créé (`docker network create`) | comme `bridge`, **plus** le DNS par nom |
| `host` | pas d'isolation réseau : le conteneur utilise directement les interfaces de l'hôte (pas besoin de `-p`) |
| `none` | aucun réseau, seulement `lo` |

```bash
docker run --rm --network none alpine:3.20 ip -4 -o addr
docker run --rm --network none alpine:3.20 wget -qO- http://example.com
```

```text
1: lo    inet 127.0.0.1/8 scope host lo\       valid_lft forever preferred_lft forever
wget: bad address 'example.com'
```

`--network none` est utile pour un traitement qui ne doit **rien** envoyer sur le réseau (convertir des fichiers sensibles, par exemple).

## Publier un port : les détails

Tu connais `-p 8080:80` depuis la [leçon précédente](/cours/conteneurs/02-docker/01-premiers-conteneurs#publier-un-port-p). Par défaut, le port est ouvert sur **toutes** les adresses de l'hôte (`0.0.0.0`) : n'importe quelle machine du réseau peut s'y connecter. On peut préciser l'adresse :

```bash
docker run -d --name web -p 127.0.0.1:8080:80 nginx:alpine
docker port web
```

```text
6d9849d4728fbb6156f241f1e7dcae7f10f75d79997a7f69293b6fc95d61e56e
80/tcp -> 127.0.0.1:8080
```

`127.0.0.1` est l'adresse de **bouclage** (*loopback*) : seul ton PC peut joindre ce port. C'est ce qu'on veut pour une base de données en développement, ou pour un service placé derrière un reverse proxy.

| Option | Ouvert à… |
|---|---|
| `-p 8080:80` | tout le monde, sur le port 8080 |
| `-p 127.0.0.1:8080:80` | seulement la machine elle-même |
| `-p 8080:80/udp` | en UDP au lieu de TCP |

:::warning Docker et le pare-feu
Docker écrit lui-même ses règles de NAT dans le noyau. Sur beaucoup de systèmes, un port publié avec `-p 8080:80` est joignable **même si** ton pare-feu (`ufw` par exemple) semble le bloquer. Sur un serveur, publie sur `127.0.0.1` tout ce qui n'a pas à être public. Voir [le pare-feu](/cours/reseaux/04-services-securite/04-pare-feu).
:::

## Variables d'environnement : -e et --env-file

Avec beaucoup de variables, les `-e` deviennent pénibles. `--env-file` les lit dans un fichier, une variable `NOM=valeur` par ligne :

```bash
cat config.env
docker run --rm --env-file config.env alpine:3.20 sh -c 'echo "Salut $PRENOM de $VILLE"'
docker run --rm --env-file config.env -e VILLE=Paris alpine:3.20 sh -c 'echo "Salut $PRENOM de $VILLE"'
```

```text
PRENOM=Alex
VILLE=Lyon
Salut Alex de Lyon
Salut Alex de Paris
```

Un `-e` écrit sur la ligne de commande l'emporte sur le fichier.

:::warning Les mots de passe
Un fichier `.env` contient souvent des mots de passe : ne le mets **jamais** dans Git (ajoute-le au `.gitignore`). Et sache que les variables d'environnement d'un conteneur sont visibles par quiconque peut lancer `docker inspect`. On verra de meilleures solutions dans les [bonnes pratiques](/cours/conteneurs/05-aller-plus-loin/01-bonnes-pratiques#les-secrets).
:::

## Récapitulatif

| Je veux… | Commande |
|---|---|
| garder les données d'un conteneur | `-v nom-volume:/chemin` |
| partager un dossier de mon PC | `-v "$(pwd)":/chemin` (ajouter `:ro` si lecture seule) |
| lister / inspecter / supprimer les volumes | `docker volume ls`, `docker volume inspect nom`, `docker volume rm nom` |
| supprimer un conteneur et ses volumes anonymes | `docker rm -v nom` |
| que des conteneurs se parlent par leur nom | `docker network create net` puis `--network net` sur chacun |
| publier un port pour ma machine seulement | `-p 127.0.0.1:8080:80` |
| passer beaucoup de variables | `--env-file fichier.env` |

## QCM

:::quiz Teste-toi
? Tu supprimes un conteneur PostgreSQL lancé **sans** `-v`. Que deviennent les données ?
- [ ] Elles restent dans l'image
- [ ] Elles sont copiées dans un volume nommé `postgres`
- [x] Elles étaient dans un volume anonyme (ou dans la couche du conteneur) : le conteneur recréé ne les retrouvera pas
> Seul un volume **nommé**, remonté sur le nouveau conteneur, permet de retrouver les données.

? Dans `-v donnees:/var/lib/mysql`, qu'est-ce que `donnees` ?
- [x] Le nom d'un volume géré par Docker
- [ ] Un dossier `donnees` du répertoire courant
- [ ] Le nom du conteneur
> Pas de `/` ni de `.` au début : c'est un nom de volume. Pour le dossier courant, il faudrait `./donnees`.

? À quoi sert `:ro` à la fin de `-v ./site:/usr/share/nginx/html:ro` ?
- [ ] À monter le dossier uniquement pour root
- [x] À interdire au conteneur d'écrire dans ce dossier
- [ ] À copier le dossier au lieu de le partager
> *read-only*. Le conteneur lit les fichiers mais ne peut pas les modifier.

? Deux conteneurs sont sur le réseau `bridge` par défaut. Le premier peut-il joindre le second par son nom ?
- [ ] Oui, toujours
- [x] Non : le DNS par nom ne marche que sur un réseau créé avec `docker network create`
- [ ] Oui, si on a mis `-p`
> Sur `bridge`, il faut l'adresse IP, qui change. D'où l'intérêt de créer son réseau.

? Ton API (conteneur `api`) doit se connecter à la base (conteneur `db`, port 5432) sur le même réseau. Que faut-il ?
- [ ] Publier le port de la base avec `-p 5432:5432`
- [x] Rien de plus : l'API se connecte à `db:5432`
- [ ] Mettre les deux conteneurs en `--network host`
> Entre conteneurs du même réseau, tous les ports sont joignables. `-p` ne sert qu'à ouvrir un port depuis l'hôte.

? Qui peut joindre un conteneur lancé avec `-p 127.0.0.1:5432:5432` ?
- [x] Seulement les programmes de la machine hôte
- [ ] Toutes les machines du réseau local
- [ ] Personne
> `127.0.0.1` est l'adresse de bouclage : elle n'est joignable que depuis la machine elle-même.

? Lesquelles de ces affirmations sur les volumes sont vraies ? (plusieurs réponses)
- [x] Un volume survit à la suppression du conteneur
- [x] Plusieurs conteneurs peuvent monter le même volume
- [ ] `docker rm` supprime aussi les volumes nommés
- [x] `docker volume rm` efface définitivement les données
> `docker rm -v` ne supprime que les volumes **anonymes** ; un volume nommé ne part qu'avec `docker volume rm` ou `prune`.
:::

## Exercices

:::exercise
Ces exercices se font sur une machine avec Docker (pas dans le labo).

1. Crée un volume `compteur`. Lance trois fois de suite `docker run --rm -v compteur:/data alpine:3.20 sh -c 'echo x >> /data/f; wc -l < /data/f'`. Qu'affiche chaque lancement ? Et si tu enlèves `-v compteur:/data` ?
2. Crée un dossier `page` contenant un `index.html`, et sers-le avec nginx sur le port 8081, en lecture seule. Modifie `index.html` sans toucher au conteneur et vérifie avec `curl`.
3. Lance `docker run -d --name rd redis:7-alpine`, puis `docker rm -f rd`. Lance `docker volume ls` : que remarques-tu ? Comment l'éviter ?
4. Crée un réseau `tp`, un conteneur nginx nommé `site` sur ce réseau, **sans** `-p`. Depuis un conteneur `alpine:3.20` du même réseau, récupère la page d'accueil. Peux-tu l'ouvrir depuis le navigateur de ton PC ? Pourquoi ?
5. Explique la différence entre `-v data:/data` et `-v ./data:/data`.
6. Une collègue lance sa base de développement avec `-p 5432:5432` sur le Wi-Fi de l'IUT. Quel risque ? Que lui conseilles-tu ?
:::

:::details Solutions
1. `1`, puis `2`, puis `3` : le fichier `/data/f` est dans le volume et grossit d'une ligne à chaque fois. Sans le volume, chaque conteneur repart de l'image, qui n'a pas de dossier `/data` : `sh: can't create /data/f: nonexistent directory`. Même avec un dossier existant (par exemple `/tmp/f`), on obtiendrait `1` à chaque fois.
2. `mkdir page && echo '<h1>TP</h1>' > page/index.html`, puis `docker run -d --name page -p 8081:80 -v "$(pwd)/page":/usr/share/nginx/html:ro nginx:alpine`. Après `echo '<h1>TP modifié</h1>' > page/index.html`, `curl -s http://localhost:8081` affiche la nouvelle version sans relancer le conteneur.
3. Un volume anonyme au nom illisible est resté : l'image `redis` déclare `/data` comme volume, et `docker rm` ne supprime pas les volumes anonymes. Il fallait `docker rm -f -v rd` (ou lancer avec `--rm`, ou monter un volume nommé si on veut garder les données). Pour supprimer le volume orphelin : `docker volume rm <son nom>`.
4. `docker network create tp`, `docker run -d --name site --network tp nginx:alpine`, puis `docker run --rm --network tp alpine:3.20 wget -qO- http://site`. Le navigateur de ton PC ne peut pas l'ouvrir : aucun port n'est publié sur l'hôte (pas de `-p`). Le conteneur n'est joignable que depuis le réseau `tp`.
5. `data` (sans `/` ni `.`) est le nom d'un **volume** géré par Docker, rangé dans `/var/lib/docker/volumes/data/_data`. `./data` est un **bind mount** du dossier `data` du répertoire courant, que tu vois et modifies directement.
6. Le port 5432 est publié sur toutes les adresses de son PC : n'importe qui sur le Wi-Fi peut tenter de se connecter à sa base (avec souvent un mot de passe faible comme `secret`). Conseil : `-p 127.0.0.1:5432:5432`, ou ne pas publier le port du tout si seuls d'autres conteneurs y accèdent.
:::
