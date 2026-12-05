## Pourquoi mettre nginx devant une application ?

Tu as écrit une application web, en Spring Boot par exemple. Elle écoute sur le port 8080 et répond très bien. Pourquoi ne pas la mettre directement sur Internet ?

- Il faudrait que l'application gère elle-même HTTPS, les certificats, la compression, les fichiers statiques…
- Une seule machine, un seul port 443 : comment héberger **plusieurs** applications ?
- Si l'application plante ou redémarre, le visiteur reçoit une erreur brute.

La solution habituelle : placer un serveur web **devant** l'application. Il reçoit toutes les requêtes et les transmet à la bonne application. C'est un **reverse proxy**.

:::definition Reverse proxy
Un **reverse proxy** (*mandataire inverse*) est un serveur qui reçoit les requêtes des clients **à la place** d'une ou plusieurs applications, les leur transmet, puis renvoie leur réponse au client. Le client ne parle qu'au proxy : il ne voit jamais l'application.
:::

```text
                        ┌──────────── labo (192.168.1.10) ─────────┐
 client       ──HTTP──▶ │  nginx :80  ──HTTP──▶  application :3000 │
 (serveur,    ◀──────── │  (proxy)    ◀───────   (127.0.0.1)       │
 192.168.1.20)          └──────────────────────────────────────────┘
```

Le mot **upstream** (« en amont ») désigne le serveur vers lequel le proxy transmet : ici, l'application.

:::note Proxy ou reverse proxy ?
Un **proxy** « tout court » (*forward proxy*) travaille pour les **clients** : dans une entreprise, tous les postes passent par lui pour sortir sur Internet. Un **reverse proxy** travaille pour les **serveurs** : il est placé devant eux, côté hébergeur. Même mécanique, rôle inverse.
:::

## Une application sur 127.0.0.1:3000

Dans le labo, l'application est jouée par le petit serveur `httpd` de BusyBox. Il sert le dossier `/srv/app`, déjà prêt :

```bash
httpd -p 127.0.0.1:3000 -h /srv/app
wget -qO- http://127.0.0.1:3000/
```

```text
<!doctype html>
<html><head><meta charset="utf-8"><title>Application</title></head>
<body><h1>Réponse de l'application (port 3000)</h1></body></html>
```

| Option | Sens |
|---|---|
| `-p 127.0.0.1:3000` | écouter sur le port 3000, **seulement** sur l'adresse `127.0.0.1` |
| `-h /srv/app` | le dossier à servir (*home*) |

`httpd` passe tout seul en arrière-plan : tu récupères l'invite tout de suite. Regarde où il écoute :

```bash
ss -tln
```

```text
State      Recv-Q     Send-Q         Local Address:Port           Peer Address:Port     Process
LISTEN     0          1000                 0.0.0.0:22                  0.0.0.0:*
LISTEN     0          9                  127.0.0.1:3000                0.0.0.0:*
LISTEN     0          1000                    [::]:22                     [::]:*
```

`127.0.0.1` est l'adresse de **boucle locale** (*loopback*) : elle n'existe qu'à l'intérieur de la machine. Depuis `serveur` (`machine serveur`), l'application est injoignable :

```bash
wget -qO- http://192.168.1.10:3000/
```

```text
wget: can't connect to remote host (192.168.1.10): Connection refused
```

C'est voulu : personne ne doit parler à l'application sans passer par le proxy. Reviens sur `labo` avec `exit`.

:::tip Une vraie application
Une application Spring Boot écoute sur `8080`, une application Node.js souvent sur `3000`, une application Python (Flask) sur `5000`. Pour Spring Boot, `server.address=127.0.0.1` dans `application.properties` la limite à la boucle locale. Voir le cours [Spring Boot](/cours/spring-boot).
:::

## proxy_pass : transmettre les requêtes

Crée `/etc/nginx/sites-available/appli` :

```nginx
server {
    listen 80;
    server_name _;

    location / {
        proxy_pass http://127.0.0.1:3000;
    }
}
```

Une seule nouvelle directive : **`proxy_pass`**. Pour toute requête qui tombe dans `location /`, nginx ne cherche plus de fichier sur le disque : il refait la requête vers `http://127.0.0.1:3000` et renvoie la réponse.

Active le site, teste, démarre (si un autre site est activé, supprime d'abord son lien de `sites-enabled`) :

```bash
sudo ln -s /etc/nginx/sites-available/appli /etc/nginx/sites-enabled/
sudo nginx -t
sudo nginx
wget -qO- http://localhost/
```

```text
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
<!doctype html>
<html><head><meta charset="utf-8"><title>Application</title></head>
<body><h1>Réponse de l'application (port 3000)</h1></body></html>
```

Depuis `serveur`, l'application est maintenant joignable, **par le port 80** :

```bash
wget -qO- http://192.168.1.10/
```

```text
<!doctype html>
<html><head><meta charset="utf-8"><title>Application</title></head>
<body><h1>Réponse de l'application (port 3000)</h1></body></html>
```

Et c'est bien nginx qui répond (de retour sur `labo`) :

```bash
wget -S -O /dev/null http://localhost/
```

```text
Connecting to localhost (127.0.0.1:80)
  HTTP/1.1 200 OK
  Server: nginx/1.24.0
  Date: Sat, 05 Dec 2026 03:01:57 GMT
  Content-Type: text/html
  Content-Length: 151
  Connection: close
  Accept-Ranges: bytes
  Last-Modified: Fri, 04 Dec 2026 23:34:31 GMT
  ETag: "6b134e07-97"
…
```

(Les dernières lignes, la barre de progression de `wget`, ne sont pas recopiées.)

L'en-tête `Server` annonce nginx, mais le reste (taille, `ETag`, date de modification) vient de l'application : nginx a recopié sa réponse.

## Quand l'application ne répond pas : 502

Arrête l'application, puis redemande la page :

```bash
pkill -f "httpd -p 127.0.0.1:3000"
wget -qO- http://localhost/
```

```text
wget: server returned error: HTTP/1.1 502 Bad Gateway
```

:::definition 502 Bad Gateway
Le code **502** veut dire : « je suis un intermédiaire (une *passerelle*, *gateway*), et le serveur derrière moi ne m'a pas donné de réponse valable ». Le proxy fonctionne ; c'est l'application qui ne répond pas.
:::

Le journal d'erreurs dit exactement pourquoi :

```bash
sudo tail -n 1 /var/log/nginx/error.log
```

```text
2026/12/05 03:01:58 [error] 271#0: *7 connect() failed (111: Connection refused) while connecting to upstream, client: 127.0.0.1, server: _, request: "GET / HTTP/1.1", upstream: "http://127.0.0.1:3000/", host: "localhost"
```

`Connection refused` while connecting to **upstream** : personne n'écoute sur `127.0.0.1:3000`. Relance l'application (`httpd -p 127.0.0.1:3000 -h /srv/app`) et la page revient.

| Code | Qui est en cause ? | Exemple |
|---:|---|---|
| `502` | l'application : arrêtée, plantée, mauvaise adresse dans `proxy_pass` | `Connection refused` |
| `504` | l'application : elle répond trop lentement (*Gateway Timeout*) | `upstream timed out` |
| `404` | la page n'existe pas (réponse de l'application, ou de nginx) | |

:::tip Diagnostic d'un 502
1. L'application tourne-t-elle ? `ps`, `ss -tln`.
2. Répond-elle en direct ? `wget -qO- http://127.0.0.1:3000/` **sur le serveur**.
3. L'adresse et le port de `proxy_pass` sont-ils les bons ?
:::

## Les en-têtes : qui demande quoi ?

### Ce que voit l'application

Pour voir ce que l'application reçoit, on lui ajoute un petit script **CGI** : un programme que `httpd` exécute à chaque requête, et dont la sortie devient la réponse. `httpd` lui passe les informations de la requête dans des variables d'environnement. Crée `/srv/app/cgi-bin/qui` (avec `sudo mkdir /srv/app/cgi-bin` puis `sudo vi`) :

```bash
#!/bin/sh
echo "Content-Type: text/plain"
echo ""
echo "Host            : $HTTP_HOST"
echo "REMOTE_ADDR     : $REMOTE_ADDR"
echo "X-Forwarded-For : $HTTP_X_FORWARDED_FOR"
```

Rends-le exécutable (`sudo chmod 755 /srv/app/cgi-bin/qui`). Le script affiche l'en-tête `Host`, l'adresse IP de celui qui s'est connecté (`REMOTE_ADDR`) et l'en-tête `X-Forwarded-For`, qu'on va expliquer. Depuis `serveur` :

```bash
wget -qO- http://192.168.1.10/cgi-bin/qui
```

```text
Host            : 127.0.0.1:3000
REMOTE_ADDR     : 127.0.0.1
X-Forwarded-For :
```

Deux informations sont perdues :

- **Le nom demandé** : le client a demandé `192.168.1.10`, l'application croit qu'on a demandé `127.0.0.1:3000`. Si elle fabrique des liens absolus ou des redirections, ils pointeront vers `127.0.0.1:3000`, injoignable pour le visiteur.
- **L'IP du client** : la connexion vient de nginx, donc de `127.0.0.1`. L'application ne sait pas que le visiteur est `192.168.1.20`. Impossible de tenir des statistiques, de bloquer un attaquant ou de limiter le nombre de requêtes par client.

C'est normal : nginx a ouvert **une nouvelle connexion** vers l'application. Pour elle, le client, c'est nginx.

### proxy_set_header

`proxy_set_header` ajoute ou remplace un en-tête dans la requête transmise. Modifie le site `appli` :

```nginx
server {
    listen 80;
    server_name _;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Les mots qui commencent par `$` sont des **variables** de nginx, remplies pour chaque requête :

| En-tête envoyé | Variable | Valeur |
|---|---|---|
| `Host` | `$host` | le nom demandé par le client |
| `X-Real-IP` | `$remote_addr` | l'IP du client connecté à nginx |
| `X-Forwarded-For` | `$proxy_add_x_forwarded_for` | l'en-tête `X-Forwarded-For` reçu, s'il y en a un, suivi de `, ` et de l'IP du client |
| `X-Forwarded-Proto` | `$scheme` | `http` ou `https` : le protocole utilisé par le client |

```bash
sudo nginx -t && sudo nginx -s reload
```

Depuis `serveur` :

```bash
wget -qO- http://192.168.1.10/cgi-bin/qui
```

```text
Host            : 192.168.1.10
REMOTE_ADDR     : 127.0.0.1
X-Forwarded-For : 192.168.1.20
```

`REMOTE_ADDR` reste `127.0.0.1` (la connexion vient toujours de nginx), mais l'application trouve la vraie IP du visiteur dans `X-Forwarded-For`, et le bon nom dans `Host`.

### X-Forwarded-For : une liste

Si la requête traverse **plusieurs** proxys, chacun ajoute l'IP de celui qui lui a parlé à la fin de la liste. C'est le rôle de `$proxy_add_x_forwarded_for`. On peut le simuler en envoyant soi-même un en-tête :

```bash
wget -qO- --header "X-Forwarded-For: 6.6.6.6" http://localhost/cgi-bin/qui
```

```text
Host            : localhost
REMOTE_ADDR     : 127.0.0.1
X-Forwarded-For : 6.6.6.6, 127.0.0.1
```

:::warning Ne crois pas n'importe quel X-Forwarded-For
N'importe quel client peut écrire `X-Forwarded-For: 6.6.6.6`, comme on vient de le faire. Seule la **dernière** adresse, ajoutée par **ton** proxy, est sûre. Une application ne doit faire confiance à cet en-tête que s'il vient de ses propres proxys. Spring Boot le fait avec `server.forward-headers-strategy` (voir l'[étude de cas](/cours/services-web/02-reverse-proxy/04-etude-de-cas)).
:::

:::info L'en-tête standard Forwarded
Les en-têtes `X-…` sont des conventions, pas des normes. La norme (RFC 7239) définit un en-tête unique, `Forwarded: for=192.168.1.20;proto=http;host=192.168.1.10`. Dans la pratique, `X-Forwarded-For` reste le plus utilisé.
:::

## Plusieurs applications derrière un seul nginx

Ajoute une deuxième application, une petite « API » qui sert du JSON, sur le port 3001 :

```bash
sudo mkdir /srv/api
echo '{"version": "1.0"}' | sudo tee /srv/api/version.json
httpd -p 127.0.0.1:3001 -h /srv/api
wget -qO- http://127.0.0.1:3001/version.json
```

```text
{"version": "1.0"}
{"version": "1.0"}
```

(La première ligne est affichée par `tee`, la seconde par `wget`.) Il y a deux façons de publier deux applications sur le même port 80.

### Par chemin

Une seule adresse, et le **début du chemin** choisit l'application : `/api/…` va à l'API, tout le reste à l'application principale. C'est le travail des blocs `location` (voir la leçon [site statique](/cours/services-web/01-serveur-web/02-site-statique)) :

```nginx
server {
    listen 80;
    server_name _;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:3001/;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

```bash
wget -qO- http://localhost/
wget -qO- http://localhost/api/version.json
```

```text
<!doctype html>
<html><head><meta charset="utf-8"><title>Application</title></head>
<body><h1>Réponse de l'application (port 3000)</h1></body></html>
{"version": "1.0"}
```

### Le piège de la barre finale

Regarde bien : `proxy_pass http://127.0.0.1:3001/;` se termine par une **barre** `/`. Elle change tout.

| `proxy_pass` | Requête reçue | Requête transmise |
|---|---|---|
| `http://127.0.0.1:3001/` (avec `/`) | `/api/version.json` | `/version.json` : le préfixe `/api/` est **remplacé** par `/` |
| `http://127.0.0.1:3001` (sans `/`) | `/api/version.json` | `/api/version.json` : transmise **telle quelle** |

Sans la barre, l'API cherche `/srv/api/api/version.json`, qui n'existe pas :

```text
wget: server returned error: HTTP/1.1 404 Not Found
```

Les deux sont utiles : sans barre si l'application attend elle-même le préfixe `/api/` (c'est le cas de ce site, voir l'[étude de cas](/cours/services-web/02-reverse-proxy/04-etude-de-cas)), avec barre si elle ne sait pas qu'on l'a publiée sous `/api/`.

### Par nom

Deuxième façon : un **nom** par application, avec les [hôtes virtuels](/cours/services-web/01-serveur-web/03-hotes-virtuels). `app.lan` va à l'application, `api.lan` à l'API :

```nginx
server {
    listen 80;
    server_name app.lan;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}

server {
    listen 80;
    server_name api.lan;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

```bash
wget -qO- --header 'Host: app.lan' http://localhost/
wget -qO- --header 'Host: api.lan' http://localhost/version.json
```

```text
<!doctype html>
<html><head><meta charset="utf-8"><title>Application</title></head>
<body><h1>Réponse de l'application (port 3000)</h1></body></html>
{"version": "1.0"}
```

| Méthode | Exemple | Avantage |
|---|---|---|
| par chemin | `exemple.fr/` et `exemple.fr/api/` | un seul nom, un seul certificat ; pas de problème de « CORS » entre le site et l'API (même origine) |
| par nom | `app.exemple.fr` et `api.exemple.fr` | les applications sont bien séparées ; chacune peut déménager sur un autre serveur en changeant le DNS |

:::tip Le reverse proxy, point d'entrée unique
Avec un reverse proxy, une seule machine reçoit tout le trafic. C'est là que l'on centralise HTTPS (leçon suivante), les journaux, les limites de débit et la [répartition de charge](/cours/services-web/02-reverse-proxy/03-repartition-charge). Les applications, elles, restent cachées sur `127.0.0.1` ou sur un réseau interne.
:::

## TP

:::labo TP : nginx devant deux applications
Place nginx devant l'application de `/srv/app` et l'API de `/srv/api`. Le script `/srv/app/cgi-bin/qui` est déjà prêt : il affiche ce que l'application reçoit.

@setup nginx -s stop 2>/dev/null || true
@setup sleep 1
@setup pkill -f '127[.]0[.]0[.]1:300' || true
@setup rm -f /etc/nginx/sites-enabled/* /home/etudiant/erreur.txt
@setup rm -rf /srv/api /srv/app/cgi-bin
@setup mkdir -p /srv/api /srv/app/cgi-bin
@setup echo '{"version": "1.0"}' > /srv/api/version.json
@setup printf '#!/bin/sh\necho "Content-Type: text/plain"\necho ""\necho "Host            : $HTTP_HOST"\necho "REMOTE_ADDR     : $REMOTE_ADDR"\necho "X-Forwarded-For : $HTTP_X_FORWARDED_FOR"\n' > /srv/app/cgi-bin/qui
@setup chmod 755 /srv/app/cgi-bin/qui
- [ ] Lance l'application de `/srv/app` sur `127.0.0.1:3000` | ss -tln | grep -q '127.0.0.1:3000 '
- [ ] Crée et active un site `appli` qui transmet toutes les requêtes à l'application, puis démarre nginx | test -L /etc/nginx/sites-enabled/appli && wget -qO- http://127.0.0.1/ | grep -q 'application (port 3000)'
- [ ] Transmets le nom et l'IP du client : depuis `serveur`, `wget -qO- http://192.168.1.10/cgi-bin/qui` doit afficher `192.168.1.10` dans `Host` et `192.168.1.20` dans `X-Forwarded-For` | dans serveur wget -qO- http://192.168.1.10/cgi-bin/qui | grep -q 'Host *: 192.168.1.10$' && dans serveur wget -qO- http://192.168.1.10/cgi-bin/qui | grep -q 'X-Forwarded-For : 192.168.1.20'
- [ ] Lance l'API de `/srv/api` sur `127.0.0.1:3001` et publie-la sous `/api/` : `http://localhost/api/version.json` doit répondre | wget -qO- http://127.0.0.1/api/version.json | grep -q '"version"'
- [ ] Arrête l'API, demande `/api/version.json` (502), copie la ligne d'erreur de `error.log` dans `/home/etudiant/erreur.txt`, puis relance l'API | grep -q 'Connection refused) while connecting to upstream' /home/etudiant/erreur.txt && grep -q '127.0.0.1:3001' /home/etudiant/erreur.txt
:::

## QCM

:::quiz Teste-toi
? Que fait un reverse proxy ?
- [ ] Il permet aux postes d'une entreprise de sortir sur Internet
- [x] Il reçoit les requêtes à la place des applications et les leur transmet
- [ ] Il chiffre le disque du serveur
> Le proxy « tout court » travaille pour les clients ; le reverse proxy travaille pour les serveurs.

? nginx répond `502 Bad Gateway`. Où est le problème le plus probable ?
- [ ] Dans le navigateur du client
- [x] Dans l'application derrière nginx : arrêtée, plantée ou mauvaise adresse
- [ ] Dans le DNS
> Le proxy fonctionne (il a répondu), mais il n'a pas obtenu de réponse de l'upstream. `error.log` donne la raison.

? Sans `proxy_set_header`, quelle adresse IP voit l'application comme client ?
- [ ] Celle du visiteur
- [x] Celle de nginx (`127.0.0.1` s'ils sont sur la même machine)
- [ ] Aucune
> nginx ouvre une nouvelle connexion vers l'application : pour elle, le client, c'est nginx.

? Que contient `X-Forwarded-For` après `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`, si le client `192.168.1.20` n'a envoyé aucun en-tête de ce type ?
- [x] `192.168.1.20`
- [ ] `127.0.0.1`
- [ ] `192.168.1.10, 192.168.1.20`

? Avec `location /api/ { proxy_pass http://127.0.0.1:3001/; }`, quel chemin reçoit l'application pour `/api/clients/3` ?
- [ ] `/api/clients/3`
- [x] `/clients/3`
- [ ] `/api/`
> Avec une barre (un chemin) après le port, le préfixe de la `location` est remplacé par ce chemin.

? Pourquoi faire écouter l'application sur `127.0.0.1` plutôt que sur `0.0.0.0` ?
- [ ] Pour qu'elle soit plus rapide
- [x] Pour qu'on ne puisse l'atteindre qu'en passant par le proxy
- [ ] Parce que nginx ne sait pas joindre une autre adresse
> `0.0.0.0` veut dire « toutes les adresses de la machine » : l'application serait joignable directement, sans HTTPS ni journaux du proxy.

? Quelle méthode publie deux applications sur `exemple.fr/` et `exemple.fr/api/` ?
- [x] Deux blocs `location` dans le même `server`
- [ ] Deux blocs `server` avec deux `server_name`
- [ ] Deux nginx sur le même port
:::

## Exercices

:::exercise
1. Explique avec tes mots la différence entre un proxy et un reverse proxy. Donne un exemple de chacun.
2. Un collègue a configuré `proxy_pass http://127.0.0.1:8000;` mais son application Spring Boot écoute sur `8080`. Que voit le visiteur ? Que trouve-t-on dans `error.log` ?
3. Écris le bloc `server` qui publie une application Spring Boot (`127.0.0.1:8080`) sous le nom `notes.lan`, en transmettant le nom demandé, l'IP du client et le protocole.
4. Un site publie un blog (port 4000) sous `/blog/`. Le blog ne sait pas qu'il est sous `/blog/` : il attend des chemins comme `/articles/1`. Écris la `location`.
5. Une requête passe par deux proxys : le client `203.0.113.7` parle au proxy A (`10.0.0.1`), qui parle au proxy B, qui parle à l'application. Les deux proxys utilisent `$proxy_add_x_forwarded_for`. Que contient `X-Forwarded-For` quand la requête arrive à l'application ?
6. Dans le labo, arrête nginx (`sudo nginx -s stop`) sans arrêter l'application, et demande `http://localhost/`. Quelle erreur obtiens-tu ? Pourquoi n'est-ce pas un 502 ?
:::

:::details Solutions
1. Un proxy travaille pour les **clients** : les postes d'une entreprise passent par lui pour aller sur Internet (filtrage, cache). Un reverse proxy travaille pour les **serveurs** : il est placé devant les applications d'un hébergeur, reçoit les requêtes des visiteurs et les leur transmet (nginx devant Spring Boot).
2. Une erreur `502 Bad Gateway`. Dans `error.log` : `connect() failed (111: Connection refused) while connecting to upstream`, avec `upstream: "http://127.0.0.1:8000/"`. Il faut corriger le port dans `proxy_pass`.
3. 
```nginx
server {
    listen 80;
    server_name notes.lan;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
4. Avec une barre finale, pour retirer le préfixe :
```nginx
location /blog/ {
    proxy_pass http://127.0.0.1:4000/;
}
```
`/blog/articles/1` est transmis comme `/articles/1`.
5. `203.0.113.7, 10.0.0.1`. Le proxy A ajoute l'IP de son client (`203.0.113.7`) ; le proxy B ajoute celle du sien, le proxy A (`10.0.0.1`).
6. `wget: can't connect to remote host (127.0.0.1): Connection refused`. Personne n'écoute sur le port 80 : il n'y a pas d'intermédiaire pour répondre 502. Le code 502 est une réponse **du proxy** ; si le proxy est arrêté, il n'y a pas de réponse HTTP du tout.
:::
