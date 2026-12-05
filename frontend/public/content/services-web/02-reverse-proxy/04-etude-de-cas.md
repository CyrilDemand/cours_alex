## Le site que tu lis

La plateforme sur laquelle tu lis ce cours est elle-même une application web, et elle utilise tout ce que tu viens d'apprendre : un site statique, un reverse proxy, des en-têtes `X-Forwarded-*`, HTTPS. Ses fichiers de configuration sont dans son dépôt. On les lit ensemble.

Elle a deux morceaux :

| Morceau | Technologie | Ce qu'il fait |
|---|---|---|
| le **front** | Angular | les pages que tu vois : du HTML, du JavaScript et du CSS **compilés** une fois pour toutes, plus les leçons en Markdown |
| le **back** | Spring Boot (Java 21) | une API sous `/api/…`, par exemple `POST /api/encode` qui décompose un texte en octets UTF-8 |

Le front est un [site statique](/cours/services-web/01-serveur-web/02-site-statique) : après compilation, ce ne sont que des fichiers. Le back est une application qui calcule ses réponses : il lui faut un [reverse proxy](/cours/services-web/02-reverse-proxy/01-reverse-proxy).

## L'architecture

```text
navigateur
    │  HTTPS, port 443
    ▼
Caddy (sur le serveur)                  certificat Let's Encrypt, HTTPS
    │  HTTP, 127.0.0.1:8080
    ▼
conteneur « frontend » : nginx :80
    ├── /           → fichiers Angular (HTML, JS, CSS)
    ├── /content/   → leçons Markdown
    └── /api/       → proxy_pass
                         │  HTTP, réseau privé Docker
                         ▼
               conteneur « backend » : Spring Boot :8080
```

Il y a **deux** reverse proxys l'un derrière l'autre :

1. **Caddy**, installé sur le serveur, reçoit tout le trafic d'Internet. Il s'occupe de HTTPS (il obtient tout seul un certificat Let's Encrypt) et transmet en HTTP au conteneur du front.
2. **nginx**, dans le conteneur `frontend`, sert les fichiers du front et transmet `/api/` au conteneur `backend`.

Les deux applications tournent dans des **conteneurs** Docker, décrits par un fichier `docker-compose.yml`. Si tu ne connais pas encore les conteneurs, retiens juste ceci : un conteneur est un programme isolé avec tout ce dont il a besoin, et Docker Compose en démarre plusieurs ensemble. Le cours [Conteneurs](/cours/conteneurs) explique tout, et sa leçon [Compose en vrai](/cours/conteneurs/04-compose/02-compose-projet) reprend ce même projet du côté Docker.

## Le docker-compose.yml

Voici le fichier `docker-compose.yml` du dépôt, en entier :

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

| Ligne | Sens |
|---|---|
| `backend:` / `frontend:` | deux **services**, donc deux conteneurs |
| `build: ./backend` | l'image est fabriquée à partir du dossier `backend` (son `Dockerfile`) |
| `restart: unless-stopped` | si le programme plante, Docker le relance |
| `depends_on: … service_healthy` | le front ne démarre que quand le back est **en bonne santé** |
| `ports: "…:8080:80"` | le port 80 du conteneur `frontend` est publié sur le port 8080 de la machine |

Deux détails importants pour la sécurité :

- **Le back n'a pas de `ports:`**. Il n'est joignable que par les autres conteneurs du projet, sur le réseau privé que Compose crée pour eux. Personne sur Internet ne peut lui parler directement : c'est l'équivalent de `127.0.0.1:3000` dans les leçons précédentes.
- `${HTTP_BIND:-0.0.0.0}` est une **variable** : sa valeur vient du fichier `.env`, et vaut `0.0.0.0` (toutes les adresses) si elle n'est pas définie. Le fichier `.env.example` du dépôt explique quoi y mettre :

```text
# 127.0.0.1 si un reverse proxy (nginx/Caddy/Traefik) tourne sur l'hôte, 0.0.0.0 sinon.
HTTP_BIND=0.0.0.0
```

En production, avec Caddy devant, on met `HTTP_BIND=127.0.0.1` : le port 8080 n'est ouvert que sur la boucle locale, et tout le monde passe par Caddy, donc par HTTPS.

### La santé du back

« En bonne santé » est vérifié par une sonde, écrite dans `backend/Dockerfile` :

```text
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health | grep -q UP || exit 1
```

Toutes les 30 secondes, Docker demande `/actuator/health` à Spring Boot et cherche `UP` dans la réponse. Pendant les 40 premières secondes (`start-period`, le temps que Java démarre), un échec ne compte pas. Le front attend ce feu vert : sinon, les premiers visiteurs recevraient des `502` sur `/api/`, le temps que le back démarre.

## Le nginx.conf du front

Le fichier `frontend/nginx.conf` est copié dans le conteneur par le `Dockerfile` du front (`COPY nginx.conf /etc/nginx/conf.d/default.conf`). Il contient un seul bloc `server`. On le lit morceau par morceau.

### Le site statique

```nginx
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    charset utf-8;
    charset_types text/markdown application/json text/css application/javascript;
```

Rien de nouveau : le front compilé est copié dans `/usr/share/nginx/html`. `charset utf-8` ajoute `; charset=utf-8` au `Content-Type` des types listés dans `charset_types` (et du HTML), pour que les accents des leçons s'affichent bien.

### L'API : le reverse proxy

```nginx
    # API Spring Boot (service « backend » du docker-compose)
    location /api/ {
        proxy_pass http://backend:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
```

Tu reconnais tout :

- `backend` est le **nom du service** dans `docker-compose.yml`. Compose fournit un petit DNS aux conteneurs : depuis le front, le nom `backend` donne l'adresse IP du conteneur du back.
- Pas de barre après `:8080` : le chemin est transmis **tel quel**. `/api/encode` arrive au back comme `/api/encode`, et c'est bien ce qu'il attend (`@RequestMapping("/api/encode")`). Revois [le piège de la barre finale](/cours/services-web/02-reverse-proxy/01-reverse-proxy#le-piege-de-la-barre-finale).
- Les trois en-têtes transmettent le nom demandé, l'IP du visiteur et le protocole d'origine.

Côté Spring Boot, `backend/src/main/resources/application.yml` contient :

```yaml
server:
  port: 8080
  forward-headers-strategy: framework
```

`forward-headers-strategy: framework` demande à Spring de **lire** les en-têtes `X-Forwarded-*` : l'application connaît alors l'IP du visiteur et sait qu'il est en HTTPS. C'est sans danger ici parce que le back n'est joignable **que** par nginx : personne d'autre ne peut lui envoyer de faux en-têtes.

:::note X-Forwarded-Proto vaut-il https ?
Caddy reçoit le visiteur en HTTPS, mais parle en HTTP à nginx : pour nginx, `$scheme` vaut `http`. Pour que l'information « le visiteur est en HTTPS » arrive jusqu'au back, il faut que nginx fasse suivre l'en-tête `X-Forwarded-Proto` posé par Caddy, au lieu d'écrire le sien. C'est la difficulté classique des proxys en chaîne : chacun doit transmettre ce qu'il a reçu du précédent.
:::

### Le cache : chaque fichier sa règle

Le navigateur garde une copie des fichiers (le **cache**) pour ne pas les retélécharger. L'en-tête **`Cache-Control`** lui dit combien de temps. Le fichier applique trois politiques :

```nginx
    # Contenu du cours : toujours revalidé pour voir les mises à jour immédiatement
    location /content/ {
        add_header Cache-Control "no-cache";
        try_files $uri =404;

        location ~ \.md$ {
            default_type text/markdown;
            types {}
            add_header Cache-Control "no-cache";
            try_files $uri =404;
        }
    }
```

```nginx
    # Fichiers JS/CSS hashés : cache long
    location ~* \.(?:js|css|woff2?|png|jpg|svg|ico)$ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }
```

| Fichiers | `Cache-Control` | Pourquoi |
|---|---|---|
| leçons (`/content/…`) | `no-cache` | le navigateur doit redemander à chaque fois si le fichier a changé : une correction de leçon est visible tout de suite |
| `main-ABC123.js`, `styles-XYZ.css` | `max-age=31536000, immutable` (un an) | Angular met une **empreinte** (*hash*) du contenu dans le nom : si le fichier change, son nom change. Un même nom a donc toujours le même contenu |
| `index.html` et les routes | `no-cache` | c'est lui qui donne les noms des fichiers JS du moment |

Deux nouveautés de syntaxe :

- `location ~ \.md$` est une location par **expression régulière** (`~`) : elle prend les chemins qui finissent par `.md`. `~*` fait de même sans tenir compte des majuscules. Les expressions régulières sont expliquées dans le cours [Linux](/cours/linux/03-processus-filtres/04-expressions-regulieres).
- `types {}` vide la table des types MIME **pour cette location**, et `default_type text/markdown` s'applique alors à tout. Sans ça, `.md` est inconnu de `mime.types`, et nginx répondrait `application/octet-stream` : le navigateur proposerait de télécharger la leçon. Le commentaire du fichier prévient : ce `types {}` ne doit **pas** être mis au niveau du `server`, sinon le HTML lui-même deviendrait `application/octet-stream`.

### Le routage Angular

```nginx
    # Routage Angular (SPA)
    location / {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ /index.html;
    }
}
```

L'adresse `/cours/linux/01-prise-en-main` ne correspond à **aucun fichier** : c'est le JavaScript d'Angular qui lit l'URL et affiche la bonne page. Une application de ce type s'appelle une **SPA** (*Single Page Application*). `try_files` renvoie donc `index.html` pour tout chemin inconnu, comme dans l'[exercice de la leçon site statique](/cours/services-web/01-serveur-web/02-site-statique#exercices). Sans cette ligne, recharger la page (F5) sur une leçon donnerait une erreur 404.

### Ce que ça donne

On a testé ce `nginx.conf` sur un nginx 1.24 (Ubuntu), avec un faux front (`index.html`, une leçon, un fichier JS) et l'adresse `backend` remplacée par `127.0.0.1`, sans back démarré. Les en-têtes obtenus avec `curl` :

| Requête | Code | `Content-Type` | `Cache-Control` |
|---|---:|---|---|
| `/` | 200 | `text/html; charset=utf-8` | `no-cache` |
| `/cours/linux/01-prise-en-main` | 200 (c'est `index.html`) | `text/html; charset=utf-8` | `no-cache` |
| `/content/linux/lecon.md` | 200 | `text/markdown; charset=utf-8` | `no-cache` |
| `/main-ABC123.js` | 200 | `application/javascript; charset=utf-8` | `public, max-age=31536000, immutable` |
| `/api/encode` (back arrêté) | 502 | `text/html; charset=utf-8` | |

:::warning Pas tout dans le labo
Le nginx du labo est compilé sans les expressions régulières (bibliothèque PCRE) ni la compression `gzip`. Les `location ~` et `gzip on;` de ce fichier y sont refusés par `nginx -t` (`using regex "\.md$" requires PCRE library`). Le TP ci-dessous reconstruit donc une version simplifiée.
:::

## Ce qu'on retrouve des leçons

| Notion du cours | Dans ce site |
|---|---|
| [site statique](/cours/services-web/01-serveur-web/02-site-statique), `try_files` | le front Angular, le routage SPA |
| [reverse proxy](/cours/services-web/02-reverse-proxy/01-reverse-proxy), `proxy_pass`, `X-Forwarded-For` | `location /api/` vers `backend:8080` |
| application cachée derrière le proxy | le back n'a pas de `ports:` ; `HTTP_BIND=127.0.0.1` derrière Caddy |
| [HTTPS](/cours/services-web/02-reverse-proxy/02-https), terminaison TLS | Caddy, certificat Let's Encrypt automatique |
| [redondance](/cours/services-web/02-reverse-proxy/03-repartition-charge) | `restart: unless-stopped`, sonde de santé ; mais un seul exemplaire de chaque : pas de répartition de charge |

:::info Et Caddy ?
Le dépôt ne contient pas la configuration de Caddy : elle appartient au serveur, pas au projet. Pour ce site, elle tiendrait en trois lignes, dans `/etc/caddy/Caddyfile` (avec le vrai nom de domaine) :

```text
cours.exemple.fr {
    reverse_proxy 127.0.0.1:8080
}
```

Le simple fait d'écrire un nom de domaine suffit à Caddy pour obtenir le certificat, rediriger HTTP vers HTTPS et ajouter les en-têtes `X-Forwarded-*`.
:::

## TP

:::labo TP : la même architecture, en miniature
Reconstruis l'architecture de ce site dans le labo. Le front « compilé » est dans `/srv/front` (avec une leçon dans `/srv/front/content/`). Le back est joué par `httpd`, qui sert `/srv/back` : sa route de santé est `/api/sante.json`. Crée un site nginx `cours` qui reproduit le `nginx.conf` de la leçon, sans les `location ~`.

@setup nginx -s stop 2>/dev/null || true
@setup sleep 1
@setup pkill -f '127[.]0[.]0[.]1:8080' || true
@setup rm -f /etc/nginx/sites-enabled/*
@setup rm -rf /srv/front /srv/back
@setup mkdir -p /srv/front/content /srv/back/api
@setup echo '<h1>Front Angular</h1>' > /srv/front/index.html
@setup echo '## Une leçon' > /srv/front/content/lecon.md
@setup echo '{"status":"UP"}' > /srv/back/api/sante.json
- [ ] Lance le back sur `127.0.0.1:8080` (dossier `/srv/back`) : il ne doit pas être joignable depuis le réseau | ss -tln | grep -q '127.0.0.1:8080 ' && ! ss -tln | grep -q '0.0.0.0:8080 '
- [ ] Le site `cours` sert le front sur le port 80 | test -L /etc/nginx/sites-enabled/cours && wget -qO- http://127.0.0.1/ | grep -q 'Front Angular'
- [ ] Une route Angular comme `/cours/linux/01-prise-en-main` renvoie `index.html` | wget -qO- http://127.0.0.1/cours/linux/01-prise-en-main | grep -q 'Front Angular'
- [ ] `/api/sante.json` est transmis au back **sans retirer** le préfixe `/api/`, avec les en-têtes `Host` et `X-Forwarded-For` | wget -qO- http://127.0.0.1/api/sante.json | grep -q UP && grep -q 'X-Forwarded-For' /etc/nginx/sites-enabled/cours && grep -q 'proxy_set_header *Host' /etc/nginx/sites-enabled/cours
- [ ] Les fichiers de `/content/` sont envoyés avec `Cache-Control: no-cache` | wget -S -O /dev/null http://127.0.0.1/content/lecon.md 2>&1 | grep -qi 'Cache-Control: no-cache'
- [ ] Depuis `serveur`, `/api/sante.json` répond par le port 80, mais pas en direct sur le port 8080 | dans serveur wget -qO- http://192.168.1.10/api/sante.json | grep -q UP && ! dans serveur wget -qO- -T 3 http://192.168.1.10:8080/api/sante.json
:::

## QCM

:::quiz Teste-toi
? Dans ce site, qui sert les fichiers HTML, JavaScript et Markdown ?
- [x] nginx, dans le conteneur `frontend`
- [ ] Spring Boot
- [ ] Caddy, directement depuis le disque
> Caddy transmet tout au conteneur `frontend` ; nginx y sert les fichiers et transmet `/api/` au back.

? Pourquoi `proxy_pass http://backend:8080;` n'a-t-il **pas** de barre finale ?
- [ ] Parce que nginx l'interdit avec un nom
- [x] Parce que le back attend des chemins qui commencent par `/api/`
- [ ] Pour activer le cache

? Que résout le nom `backend` dans `proxy_pass` ?
- [ ] Un enregistrement DNS public
- [x] Le DNS interne de Docker Compose, qui donne l'adresse du conteneur du service `backend`
- [ ] Une ligne de `/etc/hosts` du serveur

? Pourquoi les fichiers `main-ABC123.js` peuvent-ils être gardés un an dans le cache ?
- [ ] Parce qu'ils ne changent jamais
- [x] Parce que leur nom contient une empreinte du contenu : un nouveau contenu a un nouveau nom
- [ ] Parce que le JavaScript est compressé

? Que se passerait-il sans `try_files $uri $uri/ /index.html;` si on recharge la page `/cours/linux` ?
- [ ] Rien de spécial
- [x] Une erreur 404 : aucun fichier ne porte ce nom
- [ ] Une erreur 502

? Pourquoi le service `backend` n'a-t-il pas de ligne `ports:` ?
- [x] Pour qu'il ne soit joignable que par les autres conteneurs du projet, donc par nginx
- [ ] Parce que Spring Boot n'utilise pas de port
- [ ] Parce que Docker l'ajoute automatiquement
:::

## Exercices

:::exercise
1. Trace le chemin d'une requête `POST /api/encode` depuis le navigateur jusqu'à Spring Boot : quels programmes traverse-t-elle, avec quel protocole et sur quel port à chaque étape ?
2. Que contiendra `X-Forwarded-For` en arrivant au back, si le visiteur a l'IP `203.0.113.7` et que Caddy ajoute aussi cet en-tête ?
3. Un développeur ajoute `ports: - "8081:8080"` au service `backend` « pour tester ». Quel problème de sécurité crée-t-il, en lien avec `forward-headers-strategy` ?
4. Pourquoi faut-il `HTTP_BIND=127.0.0.1` quand Caddy tourne sur l'hôte ? Que se passerait-il avec `0.0.0.0` ?
5. Un rédacteur corrige une faute dans une leçon. Combien de temps faut-il pour que les lecteurs voient la correction ? Et si `/content/` avait le même `Cache-Control` que les fichiers JS ?
6. On veut deux exemplaires du back, pour la redondance. Que faudrait-il changer côté nginx ? (Indice : leçon [répartition de charge](/cours/services-web/02-reverse-proxy/03-repartition-charge).)
:::

:::details Solutions
1. Navigateur → **Caddy** (HTTPS, port 443 du serveur) → **nginx** du conteneur `frontend` (HTTP, port 8080 de l'hôte, qui arrive sur le port 80 du conteneur) → **Spring Boot** dans le conteneur `backend` (HTTP, port 8080, sur le réseau privé de Compose), chemin `/api/encode` inchangé.
2. `203.0.113.7, <IP de Caddy vue par nginx>`. Caddy écrit `203.0.113.7` ; nginx, avec `$proxy_add_x_forwarded_for`, ajoute l'adresse de celui qui lui parle, c'est-à-dire Caddy (vu à travers Docker, c'est l'adresse de la passerelle du réseau Docker).
3. Le back devient joignable directement sur le port 8081, sans passer par nginx ni par HTTPS. Et comme Spring croit les en-têtes `X-Forwarded-*`, n'importe qui peut lui envoyer `X-Forwarded-For: 1.2.3.4` et se faire passer pour une autre IP.
4. Avec `127.0.0.1`, le port 8080 n'est ouvert que sur la boucle locale : seul Caddy, sur la même machine, peut l'atteindre. Avec `0.0.0.0`, le site serait **aussi** joignable en HTTP simple sur `http://<ip-du-serveur>:8080`, sans HTTPS, en contournant Caddy (sauf si un pare-feu bloque ce port).
5. Tout de suite, au prochain chargement de la leçon : avec `no-cache`, le navigateur redemande toujours au serveur si le fichier a changé. Avec `max-age=31536000, immutable`, un lecteur qui a déjà lu la leçon garderait l'ancienne version jusqu'à un an, car le nom du fichier `.md`, lui, ne change pas.
6. Un bloc `upstream` avec les deux exemplaires, et `proxy_pass http://<nom-du-groupe>;` dans `location /api/`. Côté Compose, deux services (ou `--scale backend=2` ; le DNS de Compose donne alors plusieurs adresses pour `backend`). Et l'application doit être sans état, ou partager ses sessions.
:::
