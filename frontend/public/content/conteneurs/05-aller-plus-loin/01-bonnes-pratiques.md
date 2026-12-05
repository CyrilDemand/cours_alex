## Avant la production

Ton application tourne dans un conteneur sur ton PC. Avant de la mettre sur un serveur, joignable depuis Internet, pose-toi quelques questions :

- l'image contient-elle des choses inutiles (donc des failles en plus) ?
- si un attaquant prend le contrôle de l'application, que peut-il faire ?
- un bug peut-il manger toute la mémoire du serveur ?
- où sont les mots de passe ?

Un conteneur **isole**, mais il ne rend pas une application sûre à lui seul. Il partage le noyau de l'hôte (revois [VM ou conteneur ?](/cours/conteneurs/01-virtualisation/02-conteneurs-linux#vm-ou-conteneur)) : une mauvaise configuration peut ouvrir une porte vers la machine entière. Cette leçon rassemble les bonnes pratiques, chacune vérifiée par un essai. Le cours [Sécurité](/cours/securite) approfondit les attaques et les défenses en général.

## Une image légère

### Moins de choses, moins de failles

Compare trois variantes de l'image Python 3.12 :

```bash
docker run --rm python:3.12 sh -c "dpkg -l | grep -c ^ii"
docker run --rm python:3.12-slim sh -c "dpkg -l | grep -c ^ii"
docker run --rm python:3.12-alpine sh -c "apk info 2>/dev/null | wc -l"
```

```text
469
87
38
```

(`dpkg -l` liste les paquets installés sur Debian, `apk info` sur Alpine.)

| Image | Base | Paquets | Taille |
|---|---|---:|---:|
| `python:3.12` | Debian complète | 469 | 1,62 Go |
| `python:3.12-slim` | Debian réduite | 87 | 179 Mo |
| `python:3.12-alpine` | Alpine | 38 | 74,8 Mo |

Chaque paquet est un logiciel qui peut contenir une faille de sécurité, découverte demain. Et chaque outil présent peut servir à un attaquant :

```bash
docker run --rm python:3.12 sh -c "which gcc curl git wget"
docker run --rm python:3.12-alpine sh -c "which gcc curl git wget"
```

```text
/usr/bin/gcc
/usr/bin/curl
/usr/bin/git
/usr/bin/wget
/usr/bin/wget
```

Dans l'image complète, un attaquant trouve un compilateur et de quoi télécharger ses outils. Ton serveur web Python n'a besoin d'aucun des deux.

:::tip Comment choisir ?
- Par défaut, une variante **`-alpine`** ou **`-slim`**.
- Alpine utilise une autre bibliothèque C (*musl* au lieu de *glibc*) : certains programmes compilés pour Debian n'y fonctionnent pas. Dans ce cas, `-slim`.
- Pour un langage compilé, le [multi-stage](/cours/conteneurs/03-images/02-multi-stage) : on compile dans une grosse image, on livre dans une petite.
- Il existe même des images **distroless** (sans distribution : pas de shell, pas de gestionnaire de paquets, juste ton programme et ses bibliothèques), ou `FROM scratch` (vide) pour un binaire autonome en Go ou en Rust.
:::

### Des images à jour

Une image figée est une image qui vieillit : les failles découvertes après sa construction restent dedans. Reconstruis régulièrement avec `docker build --pull` (qui retélécharge l'image de base) et relance les conteneurs. Des **scanners de vulnérabilités** (Trivy, Docker Scout, Grype) comparent le contenu d'une image aux listes publiques de failles connues (les CVE) ; on les branche en général dans l'intégration continue.

## Ne pas tourner en root

### Le problème

Par défaut, le processus d'un conteneur tourne en **root** (UID 0) :

```bash
docker run --rm alpine:3.20 id
```

```text
uid=0(root) gid=0(root) groups=0(root),0(root),1(bin),2(daemon),3(sys),4(adm),6(disk),10(wheel),11(floppy),20(dialout),26(tape),27(video)
```

Les namespaces limitent ce que ce root voit, mais c'est **le même UID 0** que le root de l'hôte. Dès qu'un dossier de l'hôte est monté, il en a tous les droits. Exemple avec un fichier lisible seulement par root (droits `600`) :

```bash
ls -l secret.txt
docker run --rm -v "$(pwd)":/hote alpine:3.20 cat /hote/secret.txt
docker run --rm -u 1000:1000 -v "$(pwd)":/hote alpine:3.20 cat /hote/secret.txt
```

```text
-rw------- 1 root root 15 Dec  5 03:19 secret.txt
secret de root
cat: can't open '/hote/secret.txt': Permission denied
```

En root, le conteneur lit le fichier ; avec un utilisateur ordinaire (`-u 1000:1000`), le noyau applique les [droits](/cours/linux/02-utilisateurs-droits/02-droits-rwx) normalement. Et si une faille permet un jour de **sortir** du conteneur (on parle d'*évasion*), mieux vaut se retrouver simple utilisateur que root.

### La solution : USER dans le Dockerfile

Tu l'as fait dans [le Dockerfile](/cours/conteneurs/03-images/01-dockerfile#run-executer-une-commande-pendant-la-construction) : on crée un utilisateur sans droits et on bascule dessus **après** les installations.

```dockerfile
FROM python:3.12-alpine
WORKDIR /app
RUN adduser -D -H appli
COPY app.py .
USER appli
CMD ["python", "app.py"]
```

```bash
docker run --rm bonjour:1.1 whoami
```

```text
appli
```

Le back de ce site fait pareil (`RUN addgroup -S app && adduser -S app -G app` puis `USER app`). Les fichiers de l'application restent à root : `appli` peut les lire, pas les modifier.

:::warning Un utilisateur non-root ne peut pas écouter sur le port 80
Sous Linux, les ports en dessous de 1024 sont réservés à root. Une application non-root écoute donc sur 8000 ou 8080, et on publie `-p 80:8080` si besoin. C'est pour ça que notre API écoute sur 8000 et le back sur 8080.
:::

### Retirer les super-pouvoirs : capabilities

Le noyau découpe les pouvoirs de root en morceaux, les **capabilities** : changer le propriétaire d'un fichier (`CAP_CHOWN`), écouter sur un port bas (`CAP_NET_BIND_SERVICE`)… Docker en donne une partie aux conteneurs. `--cap-drop ALL` les retire toutes :

```bash
docker run --rm alpine:3.20 chown nobody /tmp && echo ok
docker run --rm --cap-drop ALL alpine:3.20 chown nobody /tmp
```

```text
ok
chown: /tmp: Operation not permitted
```

Même root ne peut plus faire `chown`. On retire tout, puis on rajoute seulement ce qui manque (`--cap-add NET_BIND_SERVICE`, par exemple).

## Limiter les ressources

Sans limite, un conteneur peut utiliser **toute** la mémoire et tout le processeur de l'hôte : une fuite mémoire dans une application fait tomber toutes les autres. Docker pose les limites avec les [cgroups](/cours/conteneurs/01-virtualisation/02-conteneurs-linux#les-cgroups-limiter-les-ressources) :

| Option | Limite |
|---|---|
| `-m 64m` (`--memory`) | mémoire maximale |
| `--cpus 0.5` | la moitié d'un cœur de processeur au maximum |
| `--pids-limit 50` | 50 processus au maximum |

### La mémoire

Un programme Python qui réserve 100 Mo, avec une limite de 50 Mo puis de 200 Mo :

```bash
docker run --rm -m 50m python:3.12-alpine python -c "a = bytearray(100 * 1024 * 1024); print('alloué')"; echo "code $?"
docker run --rm -m 200m python:3.12-alpine python -c "a = bytearray(100 * 1024 * 1024); print('alloué')"; echo "code $?"
```

```text
code 137
alloué
code 0
```

Avec 50 Mo, le programme est tué net : code 137 (128 + 9, `SIGKILL`), sans même un message. C'est le **OOM killer** du noyau (*Out Of Memory*) qui l'a tué. `docker inspect` le confirme :

```bash
docker inspect -f "{{.State.OOMKilled}} {{.State.ExitCode}}" gourmand
```

```text
true 137
```

(`gourmand` est le nom d'un conteneur lancé avec la même commande, sans `--rm`, pour pouvoir l'inspecter.)

### Surveiller : docker stats

```bash
docker run -d --name limite -m 64m --cpus 0.5 --pids-limit 50 nginx:alpine
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.PIDs}}" limite
```

```text
1c8f4bf87dec4570a49b3414acd99d259fe20ec43571328bc6916953458ff88b
NAME      CPU %     MEM USAGE / LIMIT   PIDS
limite    0.00%     4.992MiB / 64MiB    5
```

`docker stats` (sans `--no-stream`) s'actualise en direct, comme `top`. nginx utilise 5 Mo sur les 64 autorisés.

### Les processus

Une **fork bomb** est un programme qui se copie en boucle jusqu'à saturer la machine. Avec `--pids-limit`, elle bute vite sur la limite :

```bash
docker run --rm --pids-limit 10 alpine:3.20 sh -c 'for i in $(seq 20); do sleep 5 & done; wait'
```

```text
sh: can't fork: Resource temporarily unavailable
```

Dans Compose, les mêmes limites s'écrivent :

```yaml
services:
  api:
    build: ./api
    mem_limit: 256m
    cpus: 0.5
    pids_limit: 100
```

:::tip La JVM et les limites
Une JVM moderne lit la limite mémoire du conteneur pour dimensionner son tas. C'est le rôle de `-XX:MaxRAMPercentage=75` dans le [Dockerfile du back](/cours/conteneurs/03-images/02-multi-stage#le-back-spring-boot-backend-dockerfile) : 75 % de la limite pour le tas, le reste pour la JVM elle-même.
:::

## Un système de fichiers en lecture seule

Si un attaquant prend la main sur l'application, sa première idée sera d'écrire : déposer un programme, modifier une page. `--read-only` rend tout le système de fichiers du conteneur **non modifiable** ; on ouvre seulement les dossiers qui doivent l'être, en **tmpfs** (un système de fichiers en mémoire, vidé à l'arrêt) :

```bash
docker run --rm --read-only alpine:3.20 touch /fichier
docker run --rm --read-only --tmpfs /tmp alpine:3.20 sh -c "touch /tmp/fichier && echo ok"
```

```text
touch: /fichier: Read-only file system
ok
```

Une vraie application a souvent besoin d'écrire quelque part. nginx, par exemple, refuse de démarrer :

```bash
docker run -d --name ro --read-only nginx:alpine
docker logs ro
```

```text
…
nginx: [emerg] mkdir() "/var/cache/nginx/client_temp" failed (30: Read-only file system)
```

Il faut lui donner ses dossiers de travail :

```bash
docker run -d --name ro --read-only --tmpfs /var/cache/nginx --tmpfs /run --tmpfs /tmp nginx:alpine
docker exec ro sh -c "echo pirate > /usr/share/nginx/html/index.html"
```

```text
2f91c9d413aef8e52e94a8da85be6afd3891d32c25a0768b091b77cc8b571f9d
sh: can't create /usr/share/nginx/html/index.html: Read-only file system
```

nginx tourne, mais personne ne peut modifier le site depuis le conteneur. En Compose : `read_only: true` et `tmpfs: [/tmp, /run]`.

## Les secrets

Un **secret**, c'est un mot de passe, une clé d'API, un jeton d'accès, une clé privée. Trois erreurs classiques.

### Erreur 1 : le secret dans le Dockerfile

```dockerfile
FROM alpine:3.20
ENV API_KEY=abc123
CMD ["sh"]
```

```bash
docker history --format "{{.CreatedBy}}" fuite-secret
docker image inspect -f "{{json .Config.Env}}" fuite-secret
```

```text
CMD ["sh"]
ENV API_KEY=abc123
…
["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin","API_KEY=abc123"]
```

Quiconque a l'image a la clé. Même chose avec un `COPY` d'un fichier secret, ou un `ARG` utilisé dans un `RUN` : tout ce qui entre dans une couche y reste (voir [.dockerignore](/cours/conteneurs/03-images/01-dockerfile#le-contexte-et-dockerignore)).

### Erreur 2 : le secret dans Git

Un `compose.yaml` avec `POSTGRES_PASSWORD: secret`, ou un `.env` commité, finit sur GitHub. Des robots parcourent en permanence les dépôts publics à la recherche de clés. Mets les valeurs dans un `.env` ignoré par Git (voir [les variables dans Compose](/cours/conteneurs/04-compose/02-compose-projet#variables-et-fichier-env)). Et si un secret a été publié une fois, **change-le** : le supprimer de Git ne suffit pas, l'historique le garde.

### Mieux : les variables d'environnement… avec prudence

`-e` et `environment:` gardent le secret hors de l'image, c'est déjà bien. Mais il reste visible de quiconque peut lancer `docker inspect` :

```bash
docker run -d --name base -e POSTGRES_PASSWORD=motdepasse123 postgres:16-alpine
docker inspect -f "{{json .Config.Env}}" base
```

```text
831a2278c525178954cfea1fa48838b89179e5664addfc8195439e219575b99e
["POSTGRES_PASSWORD=motdepasse123","PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",…]
```

Et une application qui plante affiche parfois toutes ses variables dans ses journaux.

### Encore mieux : les secrets de Compose

Compose sait monter un secret comme un **fichier** dans `/run/secrets/`, au lieu d'une variable. Beaucoup d'images officielles acceptent une variante `_FILE` de leurs variables : `POSTGRES_PASSWORD_FILE` au lieu de `POSTGRES_PASSWORD`.

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password

secrets:
  db_password:
    file: ./db_password.txt
```

```bash
docker compose up -d
docker compose exec db ls -l /run/secrets
docker inspect -f "{{json .Config.Env}}" sec2-db-1
```

```text
total 4
-rw-------    1 root     root            21 Dec  5 03:19 db_password
["POSTGRES_PASSWORD_FILE=/run/secrets/db_password",…]
```

Le mot de passe n'apparaît plus dans `docker inspect` : seulement le **chemin** du fichier. Le fichier `db_password.txt` reste sur l'hôte, hors de Git, avec des droits `600`.

### Un secret pendant le build

Parfois, le **build** a besoin d'un secret (un jeton pour télécharger une dépendance privée). `RUN --mount=type=secret` le rend disponible pendant **une seule** instruction, sans l'écrire dans une couche :

```dockerfile
FROM alpine:3.20
RUN --mount=type=secret,id=jeton \
    echo "Le jeton fait $(wc -c < /run/secrets/jeton) octets" > /info.txt
CMD ["cat", "/info.txt"]
```

```bash
docker build --secret id=jeton,src=jeton.txt -t avec-secret .
docker run --rm avec-secret
docker run --rm avec-secret ls /run/secrets
```

```text
Le jeton fait 18 octets
ls: /run/secrets: No such file or directory
```

Le `RUN` a pu lire le jeton, mais il n'est pas dans l'image.

## La liste de contrôle

| Question | Bonne pratique |
|---|---|
| Image de base ? | `-alpine`, `-slim` ou distroless ; multi-stage pour les langages compilés ; tag précis |
| Image à jour ? | `docker build --pull` régulier, scanner de vulnérabilités |
| Utilisateur ? | `USER` non-root dans le Dockerfile, port au-dessus de 1024 |
| Pouvoirs ? | `--cap-drop ALL`, ne rajouter que le nécessaire ; jamais `--privileged` |
| Ressources ? | `-m`, `--cpus`, `--pids-limit` (ou `mem_limit`, `cpus`, `pids_limit`) |
| Écriture ? | `--read-only` + `--tmpfs` ; volumes en `:ro` quand c'est possible |
| Secrets ? | jamais dans l'image ni dans Git ; `.env` ignoré, secrets Compose, `--mount=type=secret` |
| Ports ? | ne publier que le point d'entrée ; `127.0.0.1:` pour ce qui n'est pas public |
| Socket Docker ? | ne la monter que dans des outils de confiance, en `:ro` |
| Journaux ? | l'application écrit sur sa sortie standard (`docker logs`) |

:::danger --privileged
`docker run --privileged` donne au conteneur **toutes** les capabilities et l'accès à tous les périphériques de l'hôte : il n'y a quasiment plus d'isolation. Tu le croiseras dans des tutoriels « pour que ça marche » : c'est presque toujours une mauvaise réponse.
:::

## QCM

:::quiz Teste-toi
? Pourquoi préférer `python:3.12-alpine` à `python:3.12` pour un serveur ?
- [ ] Parce qu'Alpine est plus rapide pour exécuter Python
- [x] Moins de paquets (38 contre 469) : image plus petite et moins de failles possibles
- [ ] Parce que `python:3.12` ne fonctionne pas dans Docker
> Chaque paquet inutile est une faille potentielle et un outil pour un attaquant.

? Un conteneur tourne en root et monte un dossier de l'hôte. Que peut-il faire sur ce dossier ?
- [ ] Rien, les namespaces l'en empêchent
- [x] Tout ce que root peut faire : lire et modifier tous les fichiers, quels que soient leurs droits
- [ ] Seulement lire
> C'est le même UID 0 que le root de l'hôte. D'où `USER` et `:ro`.

? Que signifie un conteneur arrêté avec le code 137 et `OOMKilled: true` ?
- [ ] Il a été arrêté par `docker stop` proprement
- [x] Il a dépassé sa limite mémoire et le noyau l'a tué avec `SIGKILL`
- [ ] Il a dépassé sa limite de processeur
> 137 = 128 + 9 (`SIGKILL`) ; OOM = *Out Of Memory*.

? Quelle option empêche un conteneur d'écrire ailleurs que dans les dossiers explicitement autorisés ?
- [ ] `--cap-drop ALL`
- [x] `--read-only` (avec `--tmpfs` pour les dossiers de travail)
- [ ] `-u 1000`
> `--read-only` rend la couche du conteneur non modifiable.

? Où **ne jamais** mettre un mot de passe ? (plusieurs réponses)
- [x] Dans un `ENV` du Dockerfile
- [x] Dans un fichier copié dans l'image
- [x] Dans un `compose.yaml` versionné dans Git
- [ ] Dans un fichier `.env` ignoré par Git
> Tout ce qui est dans une image ou dans Git doit être considéré comme public.

? Quel est l'avantage de `POSTGRES_PASSWORD_FILE` avec un secret Compose sur `POSTGRES_PASSWORD` ?
- [ ] Le mot de passe est chiffré
- [x] Le mot de passe n'apparaît pas dans `docker inspect` ni dans les variables d'environnement
- [ ] Il n'y a plus besoin de mot de passe
> Seul le chemin `/run/secrets/db_password` est visible.

? Pourquoi une application non-root écoute-t-elle souvent sur le port 8080 plutôt que 80 ?
- [x] Les ports en dessous de 1024 sont réservés à root
- [ ] Le port 80 est réservé à Docker
- [ ] Le port 8080 est plus rapide
> On publie ensuite `-p 80:8080` si on veut le port 80 sur l'hôte.
:::

## Exercices

:::exercise
Ces exercices se font sur une machine avec Docker (pas dans le labo).

1. Lance `docker run --rm -m 50m python:3.12-alpine python -c "a = bytearray(30 * 1024 * 1024); print('ok')"`. Le programme passe-t-il ? Et avec 60 Mo au lieu de 30 ?
2. Ce Dockerfile pose trois problèmes de sécurité. Lesquels ? Corrige-le.
   ```dockerfile
   FROM python:3.12
   ENV DB_PASSWORD=azerty
   COPY . /app
   CMD python /app/app.py
   ```
3. Lance nginx avec `--cap-drop ALL`. Démarre-t-il ? Lis `docker logs`. Quelle capability faut-il rendre (indice : nginx change d'utilisateur pour ses processus *worker*) ?
4. Pourquoi `docker run -u 1000:1000 nginx:alpine` échoue-t-il, alors que l'image `nginxinc/nginx-unprivileged` (une variante officielle) fonctionne sans root ? Donne deux différences probables.
5. Ton binôme a commité un `.env` contenant la clé d'API de production sur un dépôt public, puis l'a supprimé dans le commit suivant. Est-ce réglé ? Que faut-il faire ?
6. Réécris la commande suivante en service Compose : `docker run -d --name api -m 256m --cpus 0.5 --read-only --tmpfs /tmp --cap-drop ALL -u 1000:1000 mon-api:1.0`.
:::

:::details Solutions
1. Avec 30 Mo, `ok` s'affiche : Python lui-même plus 30 Mo tiennent dans 50 Mo. Avec 60 Mo, le programme est tué (code 137), car l'allocation dépasse la limite à elle seule.
2. (a) `python:3.12` : image complète de 1,6 Go, 469 paquets → `python:3.12-alpine` ou `-slim`. (b) `ENV DB_PASSWORD=azerty` : le mot de passe est dans l'image → le passer au lancement (secret Compose ou `-e`). (c) Pas de `USER` : le conteneur tourne en root → créer un utilisateur. En plus : `COPY . /app` copie tout (`.git`, `.env`…) sans `.dockerignore`, et la forme shell de `CMD` pose le problème du PID 1.
   ```dockerfile
   FROM python:3.12-alpine
   WORKDIR /app
   RUN adduser -D -H appli
   COPY app.py .
   USER appli
   CMD ["python", "app.py"]
   ```
3. Non : nginx s'arrête (`Exited (1)`), et `docker logs` montre `nginx: [emerg] chown("/var/cache/nginx/client_temp", 101) failed (1: Operation not permitted)`. Le processus maître (root) doit changer le propriétaire de ses dossiers de cache (`CHOWN`), changer d'utilisateur pour ses *workers* (`SETUID`, `SETGID`) et écouter sur le port 80 (`NET_BIND_SERVICE`). Avec `--cap-drop ALL --cap-add CHOWN --cap-add SETUID --cap-add SETGID --cap-add NET_BIND_SERVICE`, nginx démarre et sert sa page. Autre solution : une image prévue pour tourner sans root.
4. `docker logs` affiche `mkdir() "/var/cache/nginx/client_temp" failed (13: Permission denied)`. L'image `nginx:alpine` est prévue pour démarrer en root : elle écoute sur le port 80 (réservé à root) et écrit dans `/var/cache/nginx` et `/run`, qui appartiennent à root. La variante *unprivileged* écoute sur le port 8080 et a changé les droits de ces dossiers pour son utilisateur.
5. Non : la clé reste dans l'historique Git, et elle a pu être copiée dans la minute par un robot. Il faut **révoquer** la clé et en générer une nouvelle, puis ajouter `.env` au `.gitignore` (et éventuellement réécrire l'historique, mais ça ne remplace pas la révocation).
6. ```yaml
   services:
     api:
       image: mon-api:1.0
       mem_limit: 256m
       cpus: 0.5
       read_only: true
       tmpfs:
         - /tmp
       cap_drop:
         - ALL
       user: "1000:1000"
   ```
   Le nom du conteneur sera `<projet>-api-1` (ajouter `container_name: api` pour forcer `api`).
:::
