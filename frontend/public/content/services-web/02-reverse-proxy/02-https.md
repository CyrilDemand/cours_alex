## Pourquoi HTTPS ?

En HTTP, tout circule **en clair** : n'importe quelle machine sur le chemin (le Wi-Fi d'un café, un routeur, un fournisseur d'accès) peut lire les mots de passe et modifier les pages. **HTTPS**, c'est HTTP à l'intérieur d'un tunnel chiffré **TLS** (*Transport Layer Security*). Il apporte trois garanties :

| Garantie | Sens |
|---|---|
| confidentialité | personne sur le chemin ne peut lire les échanges |
| intégrité | personne ne peut les modifier sans que ça se voie |
| authentification | tu parles bien au serveur `app.lan`, pas à un imposteur |

Le fonctionnement de TLS (échange de clés, chiffrement symétrique et asymétrique) est expliqué dans le cours Sécurité : [certificats](/cours/securite/02-protocoles/01-certificats) et [TLS et HTTPS](/cours/securite/02-protocoles/02-tls-https). Ici, on s'occupe du côté pratique : activer HTTPS sur le reverse proxy.

## Certificat, clé privée, autorité

Pour parler HTTPS, le serveur a besoin de deux fichiers :

:::definition Clé privée
Un nombre secret, généré au hasard, qui ne quitte **jamais** le serveur. Celui qui la possède peut se faire passer pour le site.
:::

:::definition Certificat
Un document **public** qui dit « la clé publique que voici appartient au nom `app.lan` », valable entre deux dates, et **signé** par quelqu'un. Le serveur l'envoie à chaque client au début de la connexion.
:::

:::definition Autorité de certification (AC, ou CA)
Un organisme qui **signe** les certificats après avoir vérifié que le demandeur contrôle bien le nom. Les navigateurs ont une liste d'autorités de confiance. **Let's Encrypt** est une autorité gratuite et automatique, utilisée par une grande partie du web.
:::

Un certificat **auto-signé** est signé par sa propre clé, sans autorité. Il chiffre aussi bien qu'un autre, mais aucun navigateur ne lui fait confiance : il affiche un avertissement. C'est parfait pour un labo ou un réseau interne, pas pour un site public.

## Fabriquer un certificat auto-signé

Il faut une application derrière le proxy, comme dans la [leçon précédente](/cours/services-web/02-reverse-proxy/01-reverse-proxy) :

```bash
httpd -p 127.0.0.1:3000 -h /srv/app
```

Puis on range clé et certificat dans `/etc/nginx/ssl` :

```bash
sudo mkdir /etc/nginx/ssl
sudo openssl req -config /dev/null -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout /etc/nginx/ssl/app.key -out /etc/nginx/ssl/app.crt \
  -subj "/CN=app.lan" -addext "subjectAltName=DNS:app.lan"
```

(La barre `\` en fin de ligne permet de couper une longue commande sur plusieurs lignes.) `openssl` affiche des lignes de points et de `+` pendant qu'il cherche les grands nombres premiers de la clé RSA. Ce n'est pas une erreur.

| Option | Sens |
|---|---|
| `req -x509` | fabriquer directement un certificat (au lieu d'une simple demande de certificat) |
| `-newkey rsa:2048` | créer en même temps une nouvelle clé RSA de 2048 bits |
| `-nodes` | ne pas protéger la clé par une phrase de passe (*no DES*) : nginx doit pouvoir la lire seul au démarrage |
| `-days 365` | valable un an |
| `-keyout` / `-out` | où écrire la clé et le certificat |
| `-subj "/CN=app.lan"` | le nom du certificat (*Common Name*) |
| `-addext "subjectAltName=DNS:app.lan"` | la liste des noms couverts (*SAN*) : c'est elle que les clients vérifient |
| `-config /dev/null` | ne lire aucun fichier de configuration d'`openssl` |

:::note -config /dev/null
L'`openssl` du labo n'a pas de fichier de configuration : sans cette option, `req` s'arrête sur `Can't open "/tmp/vmbuild/ossl/ssl/openssl.cnf"`. Sur une Debian, l'option est inutile mais ne gêne pas.
:::

```bash
sudo ls -l /etc/nginx/ssl
```

```text
total 8
-rw-r--r--    1 root     root          1066 Dec  5 03:09 app.crt
-rw-------    1 root     root          1704 Dec  5 03:09 app.key
```

Le certificat est lisible par tous (il est public), la clé seulement par root (`rw-------`, 600). Garde-la ainsi : le maître nginx tourne en root et la lit au démarrage.

Lis le certificat :

```bash
openssl x509 -in /etc/nginx/ssl/app.crt -noout -subject -issuer -dates -ext subjectAltName
```

```text
subject=CN = app.lan
issuer=CN = app.lan
notBefore=Dec  5 03:09:34 2026 GMT
notAfter=Dec  5 03:09:34 2027 GMT
X509v3 Subject Alternative Name:
    DNS:app.lan
```

`subject` (le titulaire) et `issuer` (le signataire) sont identiques : c'est la marque d'un certificat auto-signé.

## listen 443 ssl

Crée `/etc/nginx/sites-available/app` :

```nginx
server {
    listen 443 ssl;
    server_name app.lan;

    ssl_certificate     /etc/nginx/ssl/app.crt;
    ssl_certificate_key /etc/nginx/ssl/app.key;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

| Directive | Sens |
|---|---|
| `listen 443 ssl;` | écouter sur le port 443, et parler TLS sur ce port |
| `ssl_certificate` | le certificat à envoyer aux clients |
| `ssl_certificate_key` | la clé privée qui va avec |
| `X-Forwarded-Proto $scheme` | dire à l'application que le client est venu en `https` |

Active, teste, démarre :

```bash
sudo ln -s /etc/nginx/sites-available/app /etc/nginx/sites-enabled/
sudo nginx -t
sudo nginx
ss -tln
```

```text
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
State      Recv-Q     Send-Q         Local Address:Port           Peer Address:Port     Process
LISTEN     0          1000                 0.0.0.0:22                  0.0.0.0:*
LISTEN     0          511                  0.0.0.0:443                 0.0.0.0:*
LISTEN     0          9                  127.0.0.1:3000                0.0.0.0:*
LISTEN     0          1000                    [::]:22                     [::]:*
```

## Tester HTTPS

Donne d'abord un nom à `labo` (voir [/etc/hosts](/cours/services-web/01-serveur-web/03-hotes-virtuels#le-fichier-etchosts)) :

```bash
echo "192.168.1.10 app.lan" | sudo tee -a /etc/hosts
```

### Avec openssl s_client

Le `wget` du labo ne sait pas parler HTTPS à ce serveur. On utilise `openssl s_client` : il ouvre la connexion TLS, puis envoie ce qu'il lit sur son entrée, comme `nc` mais chiffré. `-servername` envoie le nom demandé (le **SNI**, voir plus bas), `-quiet` n'affiche que l'essentiel :

```bash
printf "GET / HTTP/1.0\r\nHost: app.lan\r\n\r\n" | openssl s_client -quiet -connect app.lan:443 -servername app.lan
```

```text
depth=0 CN = app.lan
verify error:num=18:self-signed certificate
verify return:1
depth=0 CN = app.lan
verify return:1
HTTP/1.1 200 OK
Server: nginx/1.24.0
Date: Sat, 05 Dec 2026 03:09:38 GMT
Content-Type: text/html
Content-Length: 151
Connection: close
Accept-Ranges: bytes
Last-Modified: Fri, 04 Dec 2026 23:34:31 GMT
ETag: "6b134e07-97"

<!doctype html>
<html><head><meta charset="utf-8"><title>Application</title></head>
<body><h1>Réponse de l'application (port 3000)</h1></body></html>
```

La page arrive, chiffrée de bout en bout entre le client et nginx. Mais `openssl` signale `self-signed certificate` : il n'a aucune raison de croire ce certificat. Par défaut, `s_client` continue quand même ; un navigateur, lui, afficherait une page d'avertissement.

### Faire confiance au certificat

Pour qu'un client accepte un certificat auto-signé, on lui donne ce certificat comme autorité de confiance (`-CAfile`). Avec `-verify_return_error`, `s_client` refuse la connexion si la vérification échoue :

```bash
cp /etc/nginx/ssl/app.crt ~/app.crt
printf "GET / HTTP/1.0\r\nHost: app.lan\r\n\r\n" | openssl s_client -quiet -CAfile ~/app.crt -verify_return_error -connect app.lan:443 -servername app.lan 2>&1 | head -4
```

```text
depth=0 CN = app.lan
verify return:1
HTTP/1.1 200 OK
Server: nginx/1.24.0
```

Plus d'erreur. Le client vérifie aussi le **nom** : le certificat couvre `app.lan`, pas `www.app.lan` :

```bash
openssl s_client -CAfile ~/app.crt -verify_hostname www.app.lan -connect app.lan:443 </dev/null 2>/dev/null | grep "Verify return"
openssl s_client -CAfile ~/app.crt -verify_hostname app.lan -connect app.lan:443 </dev/null 2>/dev/null | grep "Verify return"
```

```text
Verify return code: 62 (hostname mismatch)
Verify return code: 0 (ok)
```

:::tip Sur une Debian : curl
| Commande | Résultat |
|---|---|
| `curl https://app.lan/` | `curl: (60) SSL certificate problem: self-signed certificate` |
| `curl --cacert app.crt https://app.lan/` | la page : le certificat est accepté |
| `curl -k https://app.lan/` | la page, **sans aucune vérification** (`-k` = *insecure*) |

`-k` est pratique pour un test rapide, jamais dans un script de production : il accepterait aussi le certificat d'un imposteur.
:::

### Le proxy déchiffre

nginx **termine** TLS : il déchiffre la requête, puis la transmet en HTTP simple à l'application. On peut le voir avec [tcpdump](/cours/securite/03-attaques-defense/02-ecouter-reseau), qui enregistre les paquets. On capture sur `lo` (la boucle locale) pendant 8 secondes, et on envoie un « mot de passe » dans l'URL :

```bash
sudo timeout 8 tcpdump -i lo -w /tmp/cap.pcap 2>/dev/null &
sleep 2
printf "GET /?motdepasse=1234 HTTP/1.0\r\nHost: app.lan\r\n\r\n" | openssl s_client -quiet -connect app.lan:443 >/dev/null 2>&1
wait
```

Cherche le mot de passe dans le trafic HTTPS (port 443), puis dans le trafic entre nginx et l'application (port 3000) :

```bash
tcpdump -r /tmp/cap.pcap -A "tcp port 443" 2>/dev/null | grep -c motdepasse
tcpdump -r /tmp/cap.pcap -A "tcp port 3000" 2>/dev/null | grep -a motdepasse
```

```text
0
..s\	.:.GET /?motdepasse=1234 HTTP/1.0
```

Invisible sur le port 443, en clair sur le port 3000. C'est acceptable ici parce que le trafic en clair ne quitte pas la machine (`127.0.0.1`). Si l'application est sur une **autre** machine, le réseau entre le proxy et elle doit être de confiance (réseau privé), ou chiffré lui aussi.

:::definition Terminaison TLS
On dit que le reverse proxy fait la **terminaison TLS** (*TLS termination*) : le tunnel chiffré s'arrête chez lui. Avantage : un seul endroit gère les certificats, et les applications n'ont pas à s'en occuper.
:::

## Rediriger HTTP vers HTTPS

Un visiteur qui tape `app.lan` dans son navigateur arrive en HTTP, sur le port 80. Il faut le renvoyer vers HTTPS. On ajoute un deuxième bloc `server`, sur le port 80, dans le même fichier :

```nginx
server {
    listen 80;
    server_name app.lan;
    return 301 https://$host$request_uri;
}
```

`return` répond tout de suite, sans chercher de fichier ni contacter l'application. Le code **301** (*Moved Permanently*) dit « cette ressource a déménagé pour toujours », et l'en-tête `Location` donne la nouvelle adresse. `$request_uri` est le chemin demandé, avec ses paramètres : `/page?x=1` est renvoyé vers `https://app.lan/page?x=1`, pas vers l'accueil.

:::warning Dans le labo : pas de return
Le nginx du labo est compilé **sans** le module `rewrite`, qui fournit `return`. `nginx -t` refuse la directive :

```text
nginx: [emerg] "return" directive is not allowed here in /etc/nginx/sites-enabled/app:19
nginx: configuration file /etc/nginx/nginx.conf test failed
```

Dans le labo, écris ce bloc à la place. Il refuse toute requête (`deny all`, code 403), puis transforme l'erreur 403 en redirection 301 :

```nginx
server {
    listen 80;
    server_name app.lan;

    location / {
        deny all;
        error_page 403 =301 https://$host$request_uri;
    }
}
```

Le résultat est le même. Sur un vrai serveur, garde `return 301`, beaucoup plus lisible.
:::

Teste avec `nc`, qui montre la réponse brute :

```bash
printf "GET /page?x=1 HTTP/1.0\r\nHost: app.lan\r\n\r\n" | nc localhost 80
```

```text
HTTP/1.1 301 Moved Permanently
Server: nginx/1.24.0
Date: Sat, 05 Dec 2026 03:09:41 GMT
Content-Type: text/html
Content-Length: 169
Connection: close
Location: https://app.lan/page?x=1

<html>
<head><title>301 Moved Permanently</title></head>
<body>
<center><h1>301 Moved Permanently</h1></center>
<hr><center>nginx/1.24.0</center>
</body>
</html>
```

Le navigateur lit `Location` et refait aussitôt la requête en HTTPS.

:::info HSTS : ne plus jamais passer par HTTP
La redirection laisse une faille : la **première** requête part en clair, et un attaquant sur le chemin peut l'intercepter. L'en-tête **HSTS** (*HTTP Strict Transport Security*) dit au navigateur « pendant un an, viens directement en HTTPS ». Dans le bloc `server` du port 443 : `add_header Strict-Transport-Security "max-age=31536000" always;`
:::

## Plusieurs sites en HTTPS : le SNI

Avec plusieurs [hôtes virtuels](/cours/services-web/01-serveur-web/03-hotes-virtuels) sur le port 443, chacun a son certificat. Mais l'en-tête `Host` voyage **dans** le tunnel chiffré : nginx ne le connaît qu'après avoir choisi le certificat. Pour sortir de ce cercle, le client envoie le nom voulu **en clair**, au tout début de la négociation TLS : c'est le **SNI** (*Server Name Indication*), l'option `-servername` de `s_client`. nginx choisit alors le bloc `server` (et donc le certificat) dont le `server_name` correspond.

## Un vrai certificat : Let's Encrypt

Sur Internet, on utilise un certificat signé par une autorité reconnue. Avec Let's Encrypt, l'outil **certbot** fait tout :

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d exemple.fr -d www.exemple.fr
```

certbot prouve que tu contrôles `exemple.fr` (Let's Encrypt demande un fichier précis par HTTP, sur le port 80), récupère le certificat, modifie la configuration de nginx et programme le renouvellement. Les certificats Let's Encrypt ne durent que 90 jours : le renouvellement automatique est indispensable. (Pas d'accès à Internet dans le labo : ceci est à faire sur un vrai serveur, avec un vrai nom de domaine.)

:::tip Caddy
Le serveur web **Caddy** fait tout cela tout seul : il suffit de lui donner un nom de domaine, il obtient et renouvelle le certificat sans aucune commande. C'est une des raisons de son succès comme reverse proxy (voir l'[étude de cas](/cours/services-web/02-reverse-proxy/04-etude-de-cas)).
:::

## TP

:::labo TP : HTTPS devant l'application
L'application tourne déjà sur `127.0.0.1:3000`, et le nom `app.lan` désigne `labo` (192.168.1.10). Chiffre l'accès avec un certificat auto-signé, puis redirige HTTP vers HTTPS. Rappel : dans le labo, utilise la variante `deny all` + `error_page` au lieu de `return`.

@setup nginx -s stop 2>/dev/null || true
@setup sleep 1
@setup pkill -f '127[.]0[.]0[.]1:300' || true
@setup rm -f /etc/nginx/sites-enabled/*
@setup rm -rf /etc/nginx/ssl
@setup sed -i '/app.lan/d' /etc/hosts
@setup echo '192.168.1.10 app.lan' >> /etc/hosts
@setup httpd -p 127.0.0.1:3000 -h /srv/app
- [ ] Crée la clé `/etc/nginx/ssl/app.key` et le certificat auto-signé `/etc/nginx/ssl/app.crt` pour le nom `app.lan` | openssl x509 -in /etc/nginx/ssl/app.crt -noout -ext subjectAltName | grep -q 'DNS:app.lan' && [ "$(openssl x509 -in /etc/nginx/ssl/app.crt -noout -pubkey)" = "$(openssl pkey -in /etc/nginx/ssl/app.key -pubout)" ]
- [ ] Seul root peut lire la clé privée | [ "$(stat -c %a /etc/nginx/ssl/app.key)" = 600 ] && [ "$(stat -c %U /etc/nginx/ssl/app.key)" = root ]
- [ ] nginx répond en HTTPS pour `app.lan` (certificat valide pour ce nom) et transmet à l'application | printf 'GET / HTTP/1.0\r\nHost: app.lan\r\n\r\n' | openssl s_client -quiet -CAfile /etc/nginx/ssl/app.crt -verify_return_error -verify_hostname app.lan -connect 127.0.0.1:443 -servername app.lan 2>/dev/null | grep -q 'application (port 3000)'
- [ ] `http://app.lan/n/importe?quoi` répond `301` vers `https://app.lan/n/importe?quoi` | r=$(printf 'GET /n/importe?quoi HTTP/1.0\r\nHost: app.lan\r\n\r\n' | nc 127.0.0.1 80) && echo "$r" | head -1 | grep -q ' 301 ' && echo "$r" | grep -q '^Location: https://app.lan/n/importe?quoi'
- [ ] Depuis `serveur`, `openssl s_client -connect 192.168.1.10:443 -servername app.lan` reçoit bien le certificat de `app.lan` | dans serveur openssl s_client -connect 192.168.1.10:443 -servername app.lan </dev/null 2>/dev/null | grep -q 'subject=CN = app.lan'
:::

## QCM

:::quiz Teste-toi
? Quel fichier ne doit **jamais** quitter le serveur ?
- [ ] Le certificat
- [x] La clé privée
- [ ] `nginx.conf`
> Le certificat est public : le serveur l'envoie à chaque client. La clé privée permet de se faire passer pour le site.

? Comment reconnaît-on un certificat auto-signé ?
- [ ] Il est plus court
- [x] Son `issuer` (signataire) est identique à son `subject` (titulaire)
- [ ] Il n'a pas de date d'expiration

? Pourquoi un navigateur affiche-t-il un avertissement pour un certificat auto-signé ?
- [ ] Parce que la connexion n'est pas chiffrée
- [x] Parce qu'aucune autorité de confiance ne garantit que le certificat appartient bien au site
- [ ] Parce que la clé fait moins de 4096 bits
> Le chiffrement fonctionne. Ce qui manque, c'est l'authentification.

? Que fait `return 301 https://$host$request_uri;` ?
- [ ] Il chiffre la réponse
- [x] Il renvoie le client vers la même adresse en HTTPS
- [ ] Il transmet la requête à l'application sur le port 443

? Le reverse proxy fait la terminaison TLS. Comment circule la requête entre nginx et l'application ?
- [ ] Chiffrée avec le même certificat
- [x] En HTTP simple, sauf si on configure autre chose
- [ ] Elle ne circule pas : nginx répond seul

? À quoi sert le SNI ?
- [ ] À chiffrer l'en-tête `Host`
- [x] À annoncer le nom du site au début de la négociation TLS, pour que le serveur choisisse le bon certificat
- [ ] À renouveler les certificats

? Que fait `curl -k` ?
- [ ] Il force HTTPS
- [x] Il désactive la vérification du certificat
- [ ] Il garde la connexion ouverte (*keep-alive*)
> Pratique en test, dangereux en production : il accepte n'importe quel certificat, y compris celui d'un attaquant.
:::

## Exercices

:::exercise
1. Explique la différence entre chiffrer et authentifier. Lequel des deux un certificat auto-signé n'assure-t-il pas pour un visiteur inconnu ?
2. Écris la commande `openssl` qui crée une clé et un certificat auto-signé pour `intranet.lan` et `www.intranet.lan`, valable deux ans.
3. Écris la configuration complète (deux blocs `server`, avec `return`) qui publie l'application `127.0.0.1:8080` en HTTPS sous `notes.lan`, et redirige HTTP vers HTTPS.
4. Pourquoi faut-il `X-Forwarded-Proto` ? Que risque une application qui croit que ses clients arrivent en HTTP alors qu'ils sont en HTTPS ?
5. Dans le labo, que dit `openssl s_client` si tu demandes `-servername inconnu.lan` alors que le seul site HTTPS est `app.lan` ? Pourquoi reçois-tu quand même un certificat ?
6. Un collègue utilise `return 301 https://$host/;`. Un visiteur suit un lien vers `http://app.lan/factures/42`. Où arrive-t-il ? Corrige.
:::

:::details Solutions
1. Chiffrer empêche de **lire** les échanges ; authentifier garantit **à qui** on parle. Un certificat auto-signé chiffre très bien, mais n'authentifie pas : un visiteur ne peut pas savoir si ce certificat vient du vrai serveur ou d'un imposteur qui en aurait fabriqué un autre, avec le même nom.
2. 
```bash
sudo openssl req -x509 -newkey rsa:2048 -nodes -days 730 \
  -keyout /etc/nginx/ssl/intranet.key -out /etc/nginx/ssl/intranet.crt \
  -subj "/CN=intranet.lan" -addext "subjectAltName=DNS:intranet.lan,DNS:www.intranet.lan"
```
(ajoute `-config /dev/null` dans le labo).
3. 
```nginx
server {
    listen 443 ssl;
    server_name notes.lan;

    ssl_certificate     /etc/nginx/ssl/notes.crt;
    ssl_certificate_key /etc/nginx/ssl/notes.key;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name notes.lan;
    return 301 https://$host$request_uri;
}
```
4. L'application reçoit toujours du HTTP (de nginx) : sans `X-Forwarded-Proto`, elle ne sait pas que le visiteur est en HTTPS. Elle risque de fabriquer des liens et des redirections en `http://` (le visiteur repasse en clair, ou tourne en boucle entre HTTP et HTTPS), ou de refuser des cookies marqués `Secure`.
5. Il reçoit le certificat de `app.lan` (`subject=CN = app.lan`). Quand aucun `server_name` ne correspond au SNI, nginx prend le serveur par défaut du port 443, comme pour l'en-tête `Host`. Avec `-verify_hostname inconnu.lan`, la vérification échoue (`hostname mismatch`).
6. Il arrive sur `https://app.lan/` (l'accueil) : le chemin est perdu. Il faut `return 301 https://$host$request_uri;`.
:::
