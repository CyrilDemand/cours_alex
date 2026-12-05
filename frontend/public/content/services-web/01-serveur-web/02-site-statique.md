## Un site statique, c'est quoi ?

Un site **statique** est un ensemble de fichiers (HTML, CSS, images, JavaScript) que le serveur renvoie **tels quels**. Le serveur ne calcule rien : il lit un fichier sur le disque et l'envoie. Un site de présentation, une documentation ou une application Angular compilée sont des sites statiques.

À l'inverse, un site **dynamique** fabrique ses pages à chaque requête (une application Spring Boot, PHP…). On verra dans le chapitre suivant comment nginx les place derrière lui, en [reverse proxy](/cours/services-web/02-reverse-proxy/01-reverse-proxy).

Dans cette leçon, tu construis le site `monsite` :

```text
/srv/monsite/
├── index.html
├── contact.html
├── style.css
├── 404.html
├── docs/
│   ├── guide.txt
│   └── plan.txt
└── prive/
    └── secret.txt
```

## Créer les fichiers

`/srv` appartient à root : il faut `sudo`. `tee` écrit ce qu'il reçoit dans un fichier, et l'affiche aussi.

```bash
sudo mkdir -p /srv/monsite/docs /srv/monsite/prive
echo '<h1>Accueil de mon site</h1>' | sudo tee /srv/monsite/index.html
echo '<h1>Contact</h1>' | sudo tee /srv/monsite/contact.html
echo 'h1 { color: navy; }' | sudo tee /srv/monsite/style.css
echo 'Guide du site' | sudo tee /srv/monsite/docs/guide.txt
echo 'Plan du site' | sudo tee /srv/monsite/docs/plan.txt
echo 'mot de passe : 1234' | sudo tee /srv/monsite/prive/secret.txt
echo '<h1>Oups, cette page n existe pas</h1>' | sudo tee /srv/monsite/404.html
```

:::note Les droits
Les workers de nginx tournent sous `www-data` : ils doivent pouvoir **lire** les fichiers (`r`) et **traverser** les dossiers (`x`). Avec les droits par défaut (`644` pour les fichiers, `755` pour les dossiers), c'est le cas. Sinon, tu obtiens une erreur `403 Forbidden` et `Permission denied` dans `error.log`. Revois la leçon sur les [droits](/cours/linux/02-utilisateurs-droits/02-droits-rwx) si besoin.
:::

## La configuration du site

Crée `/etc/nginx/sites-available/monsite` (avec `sudo vi`, par exemple) :

```nginx
server {
    listen 80;
    server_name _;
    root /srv/monsite;
    index index.html;

    location / {
        try_files $uri $uri.html $uri/ =404;
    }

    location /docs/ {
        autoindex on;
    }

    location /prive/ {
        deny all;
    }

    error_page 404 /404.html;
}
```

Active-le, teste, démarre (si le site `defaut` est activé, supprime d'abord son lien : `sudo rm /etc/nginx/sites-enabled/defaut`) :

```bash
sudo ln -s /etc/nginx/sites-available/monsite /etc/nginx/sites-enabled/
sudo nginx -t
sudo nginx
```

```text
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

Les sections suivantes expliquent chaque directive.

## root et index : de l'URL au fichier

`root` donne le dossier de départ. nginx **colle** le chemin de l'URL derrière :

| URL demandée | Fichier cherché |
|---|---|
| `http://localhost/contact.html` | `/srv/monsite` + `/contact.html` = `/srv/monsite/contact.html` |
| `http://localhost/docs/guide.txt` | `/srv/monsite/docs/guide.txt` |
| `http://localhost/` | un dossier : nginx cherche le fichier `index`, `/srv/monsite/index.html` |

```bash
wget -qO- http://localhost/
```

```text
<h1>Accueil de mon site</h1>
```

## Les types MIME

Le navigateur doit savoir ce qu'il reçoit : une page HTML, une feuille de style, une image ? C'est l'en-tête `Content-Type` qui le dit. nginx le choisit d'après l'**extension** du fichier, grâce à la table `/etc/nginx/mime.types` :

```bash
grep -E "html|css|png|json" /etc/nginx/mime.types
```

```text
    text/html                                        html htm shtml;
    text/css                                         css;
    image/png                                        png;
    application/json                                 json;
    application/xhtml+xml                            xhtml;
```

```bash
wget -S -O /dev/null http://localhost/style.css 2>&1 | grep Content-Type
```

```text
  Content-Type: text/css
```

:::definition Type MIME
Un **type MIME** (*Multipurpose Internet Mail Extensions*) décrit la nature d'un contenu sous la forme `type/sous-type` : `text/html`, `text/css`, `image/png`, `application/json`. Une extension absente de la table reçoit le type par défaut, `application/octet-stream` (« des octets quelconques ») : le navigateur propose alors de **télécharger** le fichier au lieu de l'afficher.
:::

## Les blocs location

Un bloc `location` applique des réglages à une partie des URL. Pour chaque requête, nginx choisit **un seul** bloc : celui dont le préfixe est **le plus long** parmi ceux qui correspondent.

| Requête | Blocs qui correspondent | Bloc choisi |
|---|---|---|
| `/contact.html` | `/` | `location /` |
| `/docs/guide.txt` | `/` et `/docs/` | `location /docs/` (le plus long) |
| `/prive/secret.txt` | `/` et `/prive/` | `location /prive/` |

Il existe d'autres formes :

| Forme | Sens | Exemple |
|---|---|---|
| `location /docs/` | préfixe | tout ce qui commence par `/docs/` |
| `location = /sante` | URL **exacte** (prioritaire) | `/sante`, et seulement elle |
| `location ^~ /images/` | préfixe, prioritaire sur les expressions régulières | |
| `location ~ \.php$` | **expression régulière** (voir la leçon sur les [regex](/cours/linux/03-processus-filtres/04-expressions-regulieres)) | les URL qui finissent par `.php` |

:::warning Pas d'expressions régulières dans le labo
Le nginx du labo est compilé sans la bibliothèque PCRE (qui gère les expressions régulières). Un `location ~` y donne : `nginx: [emerg] using regex "\.txt$" requires PCRE library`. Sur Debian, elles fonctionnent normalement.
:::

### Lister un dossier : autoindex

Dans `location /docs/`, `autoindex on;` fait afficher la **liste** des fichiers quand on demande le dossier (et qu'il n'a pas d'`index.html`) :

```bash
wget -qO- http://localhost/docs/
```

```text
<html>
<head><title>Index of /docs/</title></head>
<body>
<h1>Index of /docs/</h1><hr><pre><a href="../">../</a>
<a href="guide.txt">guide.txt</a>                                          04-Dec-2026 23:40                  14
<a href="plan.txt">plan.txt</a>                                           04-Dec-2026 23:40                  13
</pre><hr></body>
</html>
```

Sans `autoindex`, nginx répond `403 Forbidden` pour un dossier sans `index.html` : c'est le comportement par défaut, et c'est bien, car on ne veut pas montrer tout le contenu d'un serveur.

### Interdire un dossier : deny

`deny all;` refuse l'accès à tout le monde (on peut aussi écrire `allow 192.168.1.0/24;` avant, pour autoriser un réseau) :

```bash
wget -qO- http://localhost/prive/secret.txt
```

```text
wget: server returned error: HTTP/1.1 403 Forbidden
```

Et dans `error.log` :

```text
2026/12/04 23:40:08 [error] 268#0: *6 access forbidden by rule, client: 127.0.0.1, server: _, request: "GET /prive/secret.txt HTTP/1.1", host: "localhost"
```

:::danger Un fichier secret n'a rien à faire sous root
`deny` protège, mais une faute de frappe dans la configuration suffit à exposer le fichier. Un mot de passe, une clé ou une sauvegarde ne doivent **jamais** être rangés dans le dossier d'un site. Ici, c'est un exemple pour apprendre.
:::

## try_files : essayer plusieurs fichiers

`try_files $uri $uri.html $uri/ =404;` dit : « essaie ces fichiers dans l'ordre, et prends le premier qui existe ».

| Élément | Pour `/contact` | Sens |
|---|---|---|
| `$uri` | `/srv/monsite/contact` | le chemin tel quel (n'existe pas) |
| `$uri.html` | `/srv/monsite/contact.html` | le chemin + `.html` (existe : on le renvoie) |
| `$uri/` | `/srv/monsite/contact/` | un dossier de ce nom |
| `=404` | | rien trouvé : erreur 404 |

`$uri` est une **variable** : nginx la remplace par le chemin de la requête. Résultat, les adresses sans extension marchent :

```bash
wget -qO- http://localhost/contact
```

```text
<h1>Contact</h1>
```

:::tip Le cas des applications Angular ou React
Une application monopage (*SPA*, *Single Page Application*) n'a qu'un vrai fichier, `index.html` : c'est le JavaScript qui affiche la bonne page selon l'URL. Pour qu'un lien direct comme `/cours/linux` marche, on écrit `try_files $uri $uri/ /index.html;` : tout chemin inconnu renvoie l'application. C'est exactement ce que fait le serveur de cette plateforme (voir l'[étude de cas](/cours/services-web/02-reverse-proxy/04-etude-de-cas)).
:::

## Une page d'erreur personnalisée

`error_page 404 /404.html;` remplace la page d'erreur de nginx par la tienne. Le code reste `404` (c'est important : un moteur de recherche doit savoir que la page n'existe pas). `wget` n'affiche pas le corps d'une erreur ; `nc` montre toute la réponse :

```bash
printf 'GET /absent HTTP/1.0\r\n\r\n' | nc localhost 80
```

```text
HTTP/1.1 404 Not Found
Server: nginx/1.24.0
Date: Fri, 04 Dec 2026 23:40:08 GMT
Content-Type: text/html
Content-Length: 39
Connection: close
ETag: "6b134f55-27"

<h1>Oups, cette page n existe pas</h1>
```

## Récapitulatif

| Directive | Rôle |
|---|---|
| `root /srv/monsite;` | dossier de départ des fichiers |
| `index index.html;` | fichier renvoyé pour un dossier |
| `location /chemin/ { … }` | réglages pour une partie des URL |
| `try_files a b c =404;` | essayer plusieurs fichiers dans l'ordre |
| `autoindex on;` | lister le contenu d'un dossier |
| `deny all;` / `allow …;` | interdire / autoriser l'accès |
| `error_page 404 /404.html;` | page d'erreur personnalisée |

## TP

:::labo TP : le site vitrine
Les fichiers du site sont prêts dans `/srv/vitrine` (regarde-les avec `find /srv/vitrine`). Écris sa configuration dans `/etc/nginx/sites-available/vitrine`.

@setup nginx -s stop 2>/dev/null || true
@setup sleep 1
@setup rm -f /etc/nginx/sites-enabled/* /etc/nginx/sites-available/vitrine
@setup rm -rf /srv/vitrine && mkdir -p /srv/vitrine/admin
@setup echo '<h1>Vitrine</h1>' > /srv/vitrine/index.html
@setup echo '<h1>Tarifs</h1>' > /srv/vitrine/tarifs.html
@setup echo '<h1>Page introuvable</h1>' > /srv/vitrine/erreur.html
@setup echo 'admin:secret' > /srv/vitrine/admin/config.txt
- [ ] Crée et active le site `vitrine` (port 80, dossier `/srv/vitrine`), puis démarre nginx : la page d'accueil s'affiche | wget -qO- http://localhost/ | grep -q Vitrine
- [ ] L'adresse `http://localhost/tarifs` (sans `.html`) affiche la page des tarifs | wget -qO- http://localhost/tarifs | grep -q Tarifs
- [ ] Le dossier `/admin/` est interdit (code `403`) | wget -S -O /dev/null http://localhost/admin/config.txt 2>&1 | grep -q '403 Forbidden'
- [ ] Une page inexistante renvoie le code `404` **et** le contenu de `erreur.html` | r=$(printf 'GET /nexistepas HTTP/1.0\r\n\r\n' | nc localhost 80); echo "$r" | grep -q '^HTTP/1.1 404' && echo "$r" | grep -q 'Page introuvable'
:::

## QCM

:::quiz Teste-toi
? Avec `root /var/www/site;`, quel fichier nginx cherche-t-il pour `http://exemple.fr/img/logo.png` ?
- [ ] `/img/logo.png`
- [x] `/var/www/site/img/logo.png`
- [ ] `/var/www/site/logo.png`
> nginx colle le chemin de l'URL derrière le dossier `root`.

? Une requête `/docs/a.txt` correspond à `location /` et à `location /docs/`. Lequel est choisi ?
- [ ] `location /`, car il est écrit en premier
- [x] `location /docs/`, car son préfixe est le plus long
- [ ] Les deux, dans l'ordre
> Pour les préfixes, nginx garde le plus long, quel que soit l'ordre dans le fichier.

? Que fait `try_files $uri $uri/ /index.html;` pour un chemin qui n'existe pas ?
- [ ] Il renvoie une erreur 404
- [x] Il renvoie `/index.html`
- [ ] Il liste le dossier
> C'est la configuration classique d'une application Angular ou React.

? Un fichier `rapport.xyz` (extension inconnue de `mime.types`) est demandé. Quel `Content-Type` reçoit-il ?
- [ ] `text/plain`
- [x] `application/octet-stream`
- [ ] `text/html`
> C'est la valeur de `default_type` dans `nginx.conf`.

? Que renvoie nginx pour un dossier sans `index.html`, sans `autoindex` ?
- [ ] La liste des fichiers
- [x] Une erreur 403
- [ ] Une erreur 500

? Pourquoi garder le code `404` sur une page d'erreur personnalisée ?
- [ ] Parce que nginx ne sait pas faire autrement
- [x] Pour que les navigateurs, robots et outils sachent que la page n'existe pas
- [ ] Pour que la page s'affiche plus vite

? Après `deny all;` dans `location /prive/`, un fichier de `/prive/` renvoie :
- [ ] 404
- [x] 403
- [ ] 301
:::

## Exercices

:::exercise
1. Avec `root /srv/monsite;`, quels fichiers nginx cherche-t-il pour `/`, `/docs/plan.txt` et `/contact` (avec le `try_files` de la leçon) ?
2. Écris un bloc `location` qui n'autorise l'accès à `/stats/` qu'au réseau `192.168.1.0/24`.
3. Le site d'un collègue renvoie `403 Forbidden` sur toutes ses pages. `error.log` dit `Permission denied`. Les fichiers ont les droits `rw-------` et appartiennent à `alice`. Que se passe-t-il, et comment corriger ?
4. Une application Angular est compilée dans `/srv/app`. Écris le bloc `server` qui la sert sur le port 80, en renvoyant `index.html` pour toute URL inconnue.
5. Dans le labo, ajoute à `monsite` une page d'erreur personnalisée pour le code `403`. Vérifie avec `nc`.
6. Pourquoi est-ce une mauvaise idée d'activer `autoindex on;` sur `location /` ?
:::

:::details Solutions
1. `/` : un dossier, donc `/srv/monsite/index.html`. `/docs/plan.txt` : `/srv/monsite/docs/plan.txt`. `/contact` : `try_files` essaie `/srv/monsite/contact` (absent), puis `/srv/monsite/contact.html` (trouvé).
2. 
```nginx
location /stats/ {
    allow 192.168.1.0/24;
    deny all;
}
```
Les règles sont lues dans l'ordre : la première qui correspond au client gagne.
3. Les workers tournent sous `www-data`, qui n'est ni `alice` ni dans son groupe : avec `rw-------`, il ne peut pas lire les fichiers. Il faut donner le droit de lecture aux autres : `chmod 644` sur les fichiers (et `755` sur les dossiers), ou changer le groupe des fichiers en `www-data` avec `chmod 640`.
4. 
```nginx
server {
    listen 80;
    server_name _;
    root /srv/app;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```
5. Créer la page (`echo '<h1>Accès interdit</h1>' | sudo tee /srv/monsite/403.html`), ajouter `error_page 403 /403.html;` dans le bloc `server`, puis `sudo nginx -t` et `sudo nginx -s reload`. `printf 'GET /prive/secret.txt HTTP/1.0\r\n\r\n' | nc localhost 80` doit afficher `HTTP/1.1 403 Forbidden` suivi du contenu de `403.html`.
6. N'importe qui verrait la liste de tous les fichiers du site, y compris ceux qu'on a oublié de supprimer (anciennes versions, sauvegardes, fichiers de configuration).
:::
