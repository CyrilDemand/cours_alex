## Un serveur, plusieurs sites

Une association loue un seul serveur. Elle veut y héberger son site `alpha.lan` et le blog `beta.lan`. Les deux noms pointent vers **la même adresse IP**, donc arrivent sur le même nginx, au même port 80. Comment nginx sait-il quel site renvoyer ?

Grâce à l'en-tête **`Host`** de la requête HTTP : le navigateur y écrit le nom qu'il a tapé dans l'URL.

```text
GET / HTTP/1.1
Host: beta.lan        ← « c'est le site beta.lan que je veux »
```

:::definition Hôte virtuel
Un **hôte virtuel** (*virtual host*, ou *vhost*) est un site hébergé sur un serveur qui en héberge plusieurs. Avec nginx, chaque hôte virtuel est un bloc `server`, et la directive **`server_name`** dit à quels noms il répond.
:::

## Deux sites, deux blocs server

Crée les deux sites :

```bash
sudo mkdir /srv/alpha /srv/beta
echo '<h1>Site Alpha</h1>' | sudo tee /srv/alpha/index.html
echo '<h1>Site Beta</h1>' | sudo tee /srv/beta/index.html
```

`/etc/nginx/sites-available/alpha` :

```nginx
server {
    listen 80;
    server_name alpha.lan www.alpha.lan;
    root /srv/alpha;
}
```

`/etc/nginx/sites-available/beta` :

```nginx
server {
    listen 80;
    server_name beta.lan;
    root /srv/beta;
}
```

Un bloc peut répondre à plusieurs noms : `alpha.lan` **et** `www.alpha.lan`. Active les deux sites, plus `defaut` (un lien symbolique peut être **relatif** : `../sites-available/alpha` part du dossier du lien) :

```bash
cd /etc/nginx/sites-enabled
sudo ln -s ../sites-available/alpha ../sites-available/beta ../sites-available/defaut .
ls -l
```

```text
total 0
lrwxrwxrwx    1 root     root            24 Dec  4 23:40 alpha -> ../sites-available/alpha
lrwxrwxrwx    1 root     root            23 Dec  4 23:40 beta -> ../sites-available/beta
lrwxrwxrwx    1 root     root            25 Dec  4 23:40 defaut -> ../sites-available/defaut
```

```bash
cd
sudo nginx -t
sudo nginx
```

## Tester sans DNS : l'option --header

Les noms `alpha.lan` et `beta.lan` n'existent encore nulle part. Pas grave : on peut envoyer la requête à `localhost` et **écrire soi-même** l'en-tête `Host` :

```bash
wget -qO- --header 'Host: alpha.lan' http://localhost/
wget -qO- --header 'Host: beta.lan' http://localhost/
wget -qO- --header 'Host: www.alpha.lan' http://localhost/
```

```text
<h1>Site Alpha</h1>
<h1>Site Beta</h1>
<h1>Site Alpha</h1>
```

Même adresse, même port, trois réponses choisies par le seul en-tête `Host`. (Sur Debian, l'équivalent avec `curl` est `curl -H 'Host: beta.lan' http://localhost/`.)

## Le site par défaut

Et si le nom ne correspond à **aucun** `server_name` ? Ou si on tape directement l'adresse IP ?

```bash
wget -qO- --header 'Host: inconnu.lan' http://localhost/
wget -qO- http://192.168.1.10/
```

```text
<h1>Site Alpha</h1>
<h1>Site Alpha</h1>
```

Surprise : c'est `alpha` qui répond, pas `defaut`. Quand aucun nom ne correspond, nginx prend le **serveur par défaut** du port, qui est, faute d'indication, le **premier** bloc lu. Les fichiers de `sites-enabled` sont lus par ordre alphabétique : `alpha` arrive en premier.

`server_name _;` ne veut **pas** dire « par défaut » : `_` est juste un nom qui ne correspond à aucun site réel. Pour désigner le site par défaut, on ajoute **`default_server`** à `listen`. Modifie `sites-available/defaut` :

```nginx
server {
    listen 80 default_server;
    server_name _;
    root /srv/www;
    index index.html;
}
```

```bash
sudo nginx -t
sudo nginx -s reload
wget -qO- http://192.168.1.10/
wget -qO- --header 'Host: beta.lan' http://localhost/
```

```text
<!doctype html>
<html><head><meta charset="utf-8"><title>Serveur du labo</title></head>
<body><h1>Bonjour depuis serveur (192.168.1.20) !</h1></body></html>
<h1>Site Beta</h1>
```

:::tip Bonne pratique
Choisis toujours explicitement ton `default_server`. Sinon, quelqu'un qui tape l'IP de ton serveur, ou un nom qui pointe chez toi par erreur, tombe sur le site qui se trouve être premier dans l'alphabet.
:::

### Comment nginx choisit

| Étape | nginx regarde… |
|---|---|
| 1 | les blocs `server` qui écoutent sur l'adresse et le port de la connexion (`listen`) |
| 2 | parmi eux, celui dont `server_name` correspond à l'en-tête `Host` (nom exact, puis `*.exemple.fr`…) |
| 3 | si aucun ne correspond : le bloc marqué `default_server`, sinon le premier lu |

## Donner un vrai nom aux sites

Pour un navigateur, il faut que `beta.lan` **se résolve** en une adresse IP. Deux solutions.

### Le fichier /etc/hosts

`/etc/hosts` associe des noms à des adresses, sur **une** machine, sans DNS. Ajoute une ligne à la fin (`tee -a` : *append*, ajouter) :

```bash
echo "192.168.1.10 alpha.lan beta.lan" | sudo tee -a /etc/hosts
wget -qO- http://beta.lan/
```

```text
192.168.1.10 alpha.lan beta.lan
<h1>Site Beta</h1>
```

Dans le labo, les machines partagent leurs fichiers : la ligne vaut aussi pour `serveur`. Depuis `serveur` (`machine serveur`) :

```bash
wget -qO- http://alpha.lan/
```

```text
<h1>Site Alpha</h1>
```

Dans le journal de `labo`, la requête vient bien de `serveur` :

```text
192.168.1.20 - - [04/Dec/2026:23:41:41 +0000] "GET / HTTP/1.1" 200 20 "-" "Wget"
```

### Le DNS

`/etc/hosts` ne vaut que pour la machine où il est écrit. Pour que **tous** les postes trouvent le site, on ajoute un enregistrement au serveur [DNS](/cours/reseaux/04-services-securite/01-dns). Le labo a une zone `.lan`, servie par `serveur` :

```bash
nslookup www.lan
```

```text
Server:		192.168.1.20
Address:	192.168.1.20:53

Name:	www.lan
Address: 192.168.1.20

** server can't find www.lan: NOTIMP
```

La dernière ligne concerne la question IPv6 (`AAAA`), que le petit serveur DNS du labo ne sait pas traiter : tu peux l'ignorer, ou taper `nslookup -type=a www.lan` (voir [la leçon DNS](/cours/reseaux/04-services-securite/01-dns)).

Sur Internet, c'est pareil : tu achètes un nom de domaine, puis tu crées un enregistrement `A` (IPv4) ou `AAAA` (IPv6) vers l'IP de ton serveur. Souvent, plusieurs noms pointent vers la même IP, et c'est le `server_name` qui fait le tri.

:::info Et en HTTPS ?
En HTTPS, la connexion est chiffrée **avant** que l'en-tête `Host` soit envoyé. Comment choisir le bon certificat ? Le client annonce le nom au tout début de la négociation TLS : c'est le **SNI** (*Server Name Indication*). Tu le verras dans la leçon [HTTPS](/cours/services-web/02-reverse-proxy/02-https).
:::

## La même chose avec Apache

**Apache** est l'autre grand serveur web libre. Tu le croiseras souvent (hébergeurs, vieilles applications PHP). Les idées sont les mêmes, les mots changent. Sur Debian, un site Apache ressemble à ceci, dans `/etc/apache2/sites-available/beta.conf` :

```text
<VirtualHost *:80>
    ServerName beta.lan
    DocumentRoot /srv/beta
    ErrorLog ${APACHE_LOG_DIR}/beta-error.log
    CustomLog ${APACHE_LOG_DIR}/beta-access.log combined
</VirtualHost>
```

| Notion | nginx | Apache (Debian) |
|---|---|---|
| un site | bloc `server { … }` | bloc `<VirtualHost *:80> … </VirtualHost>` |
| le nom | `server_name` | `ServerName` (et `ServerAlias` pour les autres noms) |
| le dossier | `root` | `DocumentRoot` |
| activer un site | `ln -s` dans `sites-enabled` | `sudo a2ensite beta` (crée le lien pour toi) |
| désactiver | supprimer le lien | `sudo a2dissite beta` |
| tester | `nginx -t` | `apache2ctl configtest` |
| recharger | `nginx -s reload` | `systemctl reload apache2` |
| réglages par dossier | dans la configuration seulement | aussi dans des fichiers `.htaccess` placés dans les dossiers du site |
| site par défaut | `default_server` | le premier `VirtualHost` lu (`000-default.conf`) |

:::note Lequel choisir ?
Les deux sont solides. nginx est plus léger quand il y a beaucoup de connexions simultanées, et c'est le choix habituel pour un reverse proxy. Apache est pratique quand chaque client d'un hébergeur doit régler son site avec des `.htaccess`, sans toucher à la configuration du serveur.
:::

Le labo n'a pas Apache : cette partie est à tester sur une Debian (`sudo apt install apache2`).

## TP

:::labo TP : deux sites, un serveur
Les fichiers des sites sont prêts dans `/srv/boutique` et `/srv/blog`. Crée un site nginx pour chacun, choisis le site par défaut, et donne-leur un nom.

@setup nginx -s stop 2>/dev/null || true
@setup sleep 1
@setup rm -f /etc/nginx/sites-enabled/*
@setup sed -i '/boutique.lan/d; /blog.lan/d' /etc/hosts
@setup mkdir -p /srv/boutique /srv/blog
@setup echo '<h1>Boutique</h1>' > /srv/boutique/index.html
@setup echo '<h1>Blog</h1>' > /srv/blog/index.html
- [ ] Le nom `boutique.lan` affiche la boutique (teste avec `wget --header`) | wget -qO- --header 'Host: boutique.lan' http://127.0.0.1/ | grep -q Boutique
- [ ] Le nom `blog.lan` affiche le blog | wget -qO- --header 'Host: blog.lan' http://127.0.0.1/ | grep -q Blog
- [ ] Un nom inconnu, ou l'adresse IP seule, affiche le site `defaut` (`/srv/www`) | wget -qO- --header 'Host: autre.lan' http://127.0.0.1/ | grep -q 'Serveur du labo' && wget -qO- http://192.168.1.10/ | grep -q 'Serveur du labo'
- [ ] Depuis `serveur`, `wget -qO- http://blog.lan/` affiche le blog de `labo` | dans serveur wget -qO- http://blog.lan/ | grep -q Blog
:::

## QCM

:::quiz Teste-toi
? Comment nginx sait-il quel site renvoyer, quand plusieurs sites partagent la même IP et le même port ?
- [ ] Il regarde l'adresse IP du client
- [x] Il compare l'en-tête `Host` aux `server_name`
- [ ] Il renvoie tous les sites
> Le navigateur écrit le nom tapé dans l'en-tête `Host`.

? Que signifie `server_name _;` ?
- [ ] « Ce bloc est le site par défaut »
- [x] Un nom qui ne correspond à aucun site réel
- [ ] « Tous les noms »
> Pour le site par défaut, il faut `listen 80 default_server;`.

? Aucun `default_server` n'est indiqué. Quel bloc répond pour un nom inconnu ?
- [ ] Aucun : erreur 404
- [x] Le premier bloc lu pour ce port
- [ ] Le dernier bloc lu

? Quelle commande envoie une requête à `localhost` en se faisant passer pour `beta.lan` ?
- [x] `wget -qO- --header 'Host: beta.lan' http://localhost/`
- [ ] `wget -qO- http://localhost/beta.lan`
- [ ] `ping beta.lan`

? Tu ajoutes `192.168.1.10 beta.lan` dans `/etc/hosts` de ton PC. Qui peut maintenant ouvrir `http://beta.lan/` ?
- [x] Seulement ton PC
- [ ] Tout le réseau local
- [ ] Tout Internet
> `/etc/hosts` est local. Pour tout le monde, il faut un enregistrement DNS.

? Quel est l'équivalent Apache de `root` ?
- [ ] `ServerRoot`
- [x] `DocumentRoot`
- [ ] `RootDir`

? Quelle commande Debian active un site Apache ?
- [ ] `apache2 -s enable beta`
- [x] `a2ensite beta`
- [ ] `nginx -t`
:::

## Exercices

:::exercise
1. Écris le bloc `server` d'un site `docs.lan`, aussi joignable par `documentation.lan`, dont les fichiers sont dans `/srv/docs`.
2. Trois sites activés : `cuisine`, `atelier`, `blog`, aucun `default_server`. Quel site voit un visiteur qui tape l'IP du serveur ?
3. Tu ajoutes `default_server` dans deux blocs différents qui écoutent tous les deux sur le port 80. Que dit `nginx -t` ? (Essaie dans le labo.)
4. Écris la requête `printf … | nc` qui demande la page d'accueil de `beta.lan` à `localhost`.
5. Ton site `alpha.lan` marche avec `wget --header`, mais `wget http://alpha.lan/` répond `bad address 'alpha.lan'`. Qu'est-ce qui manque ?
6. Traduis le site `alpha` de la leçon en configuration Apache.
:::

:::details Solutions
1. 
```nginx
server {
    listen 80;
    server_name docs.lan documentation.lan;
    root /srv/docs;
    index index.html;
}
```
2. `atelier` : c'est le premier par ordre alphabétique, donc le premier bloc lu pour le port 80.
3. Une erreur : `nginx: [emerg] a duplicate default server for 0.0.0.0:80 in …`, avec le fichier et la ligne du second. Il ne peut y avoir qu'un site par défaut par adresse et port.
4. `printf 'GET / HTTP/1.0\r\nHost: beta.lan\r\n\r\n' | nc localhost 80`.
5. La **résolution de nom** : aucune ligne de `/etc/hosts` ni aucun enregistrement DNS ne donne l'IP de `alpha.lan`. nginx est bien configuré, mais `wget` ne sait pas à quelle adresse se connecter. Ajouter `192.168.1.10 alpha.lan` dans `/etc/hosts`, ou un enregistrement DNS.
6. 
```text
<VirtualHost *:80>
    ServerName alpha.lan
    ServerAlias www.alpha.lan
    DocumentRoot /srv/alpha
</VirtualHost>
```
dans `/etc/apache2/sites-available/alpha.conf`, puis `sudo a2ensite alpha`, `sudo apache2ctl configtest` et `sudo systemctl reload apache2`.
:::
