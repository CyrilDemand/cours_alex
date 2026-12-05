## Ce que fait un serveur web

Tu tapes une adresse dans ton navigateur. Le navigateur envoie une **requête HTTP** à une machine, qui renvoie une page. Le programme qui répond, sur cette machine, est un **serveur web**.

:::definition Serveur web
Un **serveur web** est un programme qui écoute sur un port TCP (80 pour HTTP, 443 pour HTTPS), reçoit des requêtes HTTP et renvoie des réponses : le contenu d'un fichier, une page d'erreur, ou la réponse d'une application qu'il a interrogée.
:::

Si tu as besoin de revoir les requêtes, les réponses et les codes de statut (`200`, `404`…), relis la leçon [HTTP](/cours/reseaux/04-services-securite/03-http) du cours Réseaux.

Les serveurs web les plus répandus :

| Serveur | En deux mots |
|---|---|
| **nginx** (prononcé « engine-x ») | léger et rapide, très utilisé comme serveur web **et** comme reverse proxy |
| **Apache** (`apache2` sur Debian) | le plus ancien, très souple, des modules pour tout |
| **Caddy** | récent, active HTTPS tout seul |
| `httpd` de BusyBox | minuscule ; c'est lui qui sert le site de la machine `serveur` du labo |

Dans ce cours, on travaille avec **nginx**, déjà installé dans le [Labo Linux](/outils/labo-linux).

## Installer nginx

:::note Sur une Debian ou une Ubuntu
```bash
sudo apt update
sudo apt install nginx
systemctl status nginx
```
Le paquet démarre nginx tout de suite, et à chaque démarrage de la machine (service **systemd**). La page d'accueil par défaut est dans `/var/www/html`.
:::

Dans le labo, nginx est installé mais **pas lancé**. Vérifie sa version :

```bash
nginx -v
```

```text
nginx version: nginx/1.24.0
```

## Où est la configuration ?

Toute la configuration de nginx est dans `/etc/nginx` :

```bash
ls /etc/nginx
```

```text
mime.types       nginx.conf       sites-available  sites-enabled
```

| Élément | Rôle |
|---|---|
| `nginx.conf` | le fichier principal |
| `mime.types` | la table « extension → type de contenu » (`.html` → `text/html`) |
| `sites-available/` | un fichier par site, **disponible** |
| `sites-enabled/` | les sites **activés** : des liens vers `sites-available` |

### Le fichier principal

```bash
cat /etc/nginx/nginx.conf
```

```text
# Configuration minimale de nginx pour le labo.
# Lancer : sudo nginx      Recharger : sudo nginx -s reload      Tester : sudo nginx -t
user www-data;
worker_processes 1;
error_log /var/log/nginx/error.log;
pid /run/nginx.pid;

events {
    worker_connections 64;
}

http {
    include mime.types;
    default_type application/octet-stream;
    access_log /var/log/nginx/access.log;

    # Un fichier par site, comme sur Debian
    include /etc/nginx/sites-enabled/*;
}
```

La syntaxe est simple :

- une **directive** par ligne : un nom, des valeurs, et un **point-virgule** `;` à la fin ;
- des **blocs** entre accolades `{ }` qui regroupent des directives (`events`, `http`, et plus tard `server` et `location`) ;
- `#` commence un commentaire.

| Directive | Sens |
|---|---|
| `user www-data;` | les processus qui traitent les requêtes tournent sous l'utilisateur `www-data`, pas en root |
| `worker_processes 1;` | nombre de processus « ouvriers » |
| `error_log …;` | où écrire les erreurs |
| `include mime.types;` | recopie ici le contenu de `mime.types` |
| `include /etc/nginx/sites-enabled/*;` | recopie ici **tous** les fichiers de `sites-enabled` |

### sites-available et sites-enabled

Un site est décrit par un bloc `server`. Le labo en fournit un, `defaut` :

```bash
cat /etc/nginx/sites-available/defaut
```

```text
server {
    listen 80;
    server_name _;
    root /srv/www;
    index index.html;
}
```

| Directive | Sens |
|---|---|
| `listen 80;` | écouter sur le port 80 |
| `server_name _;` | le nom du site (`_` : n'importe quel nom, on y revient dans la leçon sur les [hôtes virtuels](/cours/services-web/01-serveur-web/03-hotes-virtuels)) |
| `root /srv/www;` | le dossier où chercher les fichiers demandés |
| `index index.html;` | le fichier à renvoyer quand on demande un dossier (`/`) |

Mais `sites-enabled` est vide : ce site n'est pas activé.

```bash
ls -l /etc/nginx/sites-available /etc/nginx/sites-enabled
```

```text
/etc/nginx/sites-available:
total 4
-rw-r--r--    1 root     root            86 Dec  4 23:34 defaut

/etc/nginx/sites-enabled:
total 0
```

Pour l'activer, on crée un [lien symbolique](/cours/linux/01-prise-en-main/04-chercher-liens-disques#les-liens-symboliques) dans `sites-enabled` :

```bash
sudo ln -s /etc/nginx/sites-available/defaut /etc/nginx/sites-enabled/defaut
ls -l /etc/nginx/sites-enabled
```

```text
lrwxrwxrwx    1 root     root            33 Dec  4 23:39 defaut -> /etc/nginx/sites-available/defaut
```

:::tip Pourquoi deux dossiers ?
Pour désactiver un site, on supprime le **lien** (`sudo rm /etc/nginx/sites-enabled/defaut`) : le fichier de configuration reste dans `sites-available`, prêt à être réactivé. C'est la convention de Debian et d'Ubuntu (d'autres distributions utilisent un seul dossier, `conf.d/`).
:::

## Tester, démarrer, recharger

### nginx -t : tester avant tout

`nginx -t` lit toute la configuration et dit si elle est correcte, **sans** rien démarrer :

```bash
sudo nginx -t
```

```text
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

Voici ce qu'il répond si on oublie le `;` après `root /srv/www` :

```text
nginx: [emerg] invalid number of arguments in "root" directive in /etc/nginx/sites-enabled/defaut:5
nginx: configuration file /etc/nginx/nginx.conf test failed
```

Sans `;`, nginx lit la directive jusqu'au `;` suivant, ligne 5 : `root /srv/www index index.html`, trois valeurs au lieu d'une. Et pour une faute de frappe (`rooot`) :

```text
nginx: [emerg] unknown directive "rooot" in /etc/nginx/sites-enabled/defaut:4
nginx: configuration file /etc/nginx/nginx.conf test failed
```

Le message donne toujours le **fichier** et le **numéro de ligne**.

:::warning Toujours nginx -t avant de recharger
Une seule erreur dans un seul site empêche nginx de démarrer : **tous** les sites sont alors en panne. Prends le réflexe : modifier, `nginx -t`, puis recharger.
:::

### Démarrer et vérifier

```bash
sudo nginx
ss -tln
```

```text
State      Recv-Q     Send-Q         Local Address:Port           Peer Address:Port     Process
LISTEN     0          1000                 0.0.0.0:22                  0.0.0.0:*
LISTEN     0          511                  0.0.0.0:80                  0.0.0.0:*
LISTEN     0          1000                    [::]:22                     [::]:*
```

Le port 80 est en écoute (voir [ports et sockets](/cours/reseaux/02-transport/02-ports-sockets)). Deux processus nginx tournent :

```bash
ps | grep [n]ginx
```

```text
  255 root      0:00 nginx: master process nginx
  256 www-data  0:00 nginx: worker process
```

:::definition Processus maître et workers
Le **maître** (*master*) tourne en root : il lit la configuration et ouvre le port 80 (un port inférieur à 1024 demande les droits root). Il lance des **workers** sous l'utilisateur `www-data`, qui traitent les requêtes. Si un worker est piraté, l'attaquant n'a que les droits de `www-data`.
:::

Demande la page :

```bash
wget -qO- http://localhost/
```

```text
<!doctype html>
<html><head><meta charset="utf-8"><title>Serveur du labo</title></head>
<body><h1>Bonjour depuis serveur (192.168.1.20) !</h1></body></html>
```

C'est le fichier `/srv/www/index.html` (le même dossier que le site de la machine `serveur` : dans le labo, les machines partagent leurs fichiers). Les en-têtes montrent que c'est bien nginx qui répond :

```bash
wget -S -O /dev/null http://localhost/
```

```text
Connecting to localhost (127.0.0.1:80)
  HTTP/1.1 200 OK
  Server: nginx/1.24.0
  Date: Fri, 04 Dec 2026 23:39:10 GMT
  Content-Type: text/html
  Content-Length: 157
  Last-Modified: Fri, 04 Dec 2026 22:05:58 GMT
  Connection: close
  ETag: "6b133946-9d"
  Accept-Ranges: bytes
```

### Recharger et arrêter

| Action | Dans le labo | Sur Debian (systemd) |
|---|---|---|
| tester la configuration | `sudo nginx -t` | `sudo nginx -t` |
| démarrer | `sudo nginx` | `sudo systemctl start nginx` |
| relire la configuration | `sudo nginx -s reload` | `sudo systemctl reload nginx` |
| arrêter | `sudo nginx -s stop` | `sudo systemctl stop nginx` |
| état | `ps \| grep nginx`, `ss -tln` | `systemctl status nginx` |

**Recharger** (*reload*) applique la nouvelle configuration **sans couper** le service : le maître lance de nouveaux workers, et les anciens finissent les requêtes en cours. Et si la nouvelle configuration est fausse, le rechargement est refusé et l'ancienne reste en place :

```bash
sudo nginx -s reload; echo "code $?"
```

```text
nginx: [emerg] unknown directive "rooot" in /etc/nginx/sites-enabled/defaut:4
code 1
```

Le site continue de répondre avec l'ancienne configuration.

Lancer `sudo nginx` une deuxième fois donne une erreur, car le port 80 est déjà pris (par le premier nginx) :

```text
nginx: [emerg] bind() to 0.0.0.0:80 failed (98: Address already in use)
```

## Les journaux

nginx écrit deux journaux (*logs*), dans `/var/log/nginx` :

| Fichier | Contenu |
|---|---|
| `access.log` | **une ligne par requête** reçue |
| `error.log` | les erreurs : fichier introuvable, accès refusé, configuration fausse… |

Demande une page qui n'existe pas, puis regarde les deux journaux :

```bash
wget -qO- http://localhost/absent.html
sudo cat /var/log/nginx/access.log
```

```text
wget: server returned error: HTTP/1.1 404 Not Found
127.0.0.1 - - [04/Dec/2026:23:39:10 +0000] "GET / HTTP/1.1" 200 157 "-" "Wget"
127.0.0.1 - - [04/Dec/2026:23:39:10 +0000] "GET / HTTP/1.1" 200 157 "-" "Wget"
127.0.0.1 - - [04/Dec/2026:23:39:10 +0000] "GET /absent.html HTTP/1.1" 404 153 "-" "Wget"
```

| Morceau | Sens |
|---|---|
| `127.0.0.1` | l'adresse IP du client |
| `[04/Dec/2026:23:39:10 +0000]` | date et heure |
| `"GET /absent.html HTTP/1.1"` | la ligne de requête |
| `404` | le code de statut renvoyé |
| `153` | la taille du corps de la réponse, en octets |
| `"-"` | la page d'où vient le client (*Referer*), ici aucune |
| `"Wget"` | le programme client (*User-Agent*) |

```bash
sudo cat /var/log/nginx/error.log
```

```text
2026/12/04 23:39:10 [error] 256#0: *3 open() "/srv/www/absent.html" failed (2: No such file or directory), client: 127.0.0.1, server: _, request: "GET /absent.html HTTP/1.1", host: "localhost"
```

Le journal d'erreurs dit **pourquoi** : nginx a cherché le fichier `/srv/www/absent.html` (le `root` suivi du chemin demandé) et ne l'a pas trouvé.

:::tip Suivre les requêtes en direct
`sudo tail -f /var/log/nginx/access.log` affiche chaque nouvelle ligne au moment où elle arrive (Ctrl+C pour quitter). Pour compter les codes de statut, ou trouver l'IP la plus active, reprends les filtres de la leçon [cron et journaux](/cours/linux/04-scripts-admin/03-cron-journaux).
:::

## TP

:::labo TP : ton premier nginx
Active le site `defaut`, démarre nginx sur `labo`, puis observe-le depuis une autre machine.

@setup nginx -s stop 2>/dev/null || true
@setup sleep 1
@setup rm -f /etc/nginx/sites-enabled/* /var/log/nginx/access.log /var/log/nginx/error.log /home/etudiant/version.txt
- [ ] Active le site `defaut` avec un lien symbolique dans `/etc/nginx/sites-enabled` | [ "$(readlink -f /etc/nginx/sites-enabled/defaut)" = /etc/nginx/sites-available/defaut ]
- [ ] Teste la configuration, puis démarre nginx | ss -tln | grep -q ':80 ' && nginx -t
- [ ] Depuis la machine `serveur` (`machine serveur`), demande la page d'accueil de `labo` | grep -q '^192.168.1.20 .*"GET / HTTP' /var/log/nginx/access.log
- [ ] Enregistre dans `/home/etudiant/version.txt` la version de nginx annoncée par l'en-tête `Server` | grep -q 'nginx/1.24.0' /home/etudiant/version.txt
- [ ] Demande la page `/introuvable.html` et retrouve l'erreur dans `error.log` | grep -q 'introuvable.html' /var/log/nginx/error.log
:::

## QCM

:::quiz Teste-toi
? Quelle commande vérifie la configuration de nginx sans rien démarrer ?
- [ ] `nginx -s reload`
- [x] `nginx -t`
- [ ] `nginx -v`
> `-t` comme *test*. `-v` affiche la version, `-s reload` recharge.

? Comment active-t-on un site décrit dans `sites-available/blog` ?
- [ ] On le copie dans `nginx.conf`
- [x] On crée un lien symbolique vers lui dans `sites-enabled`
- [ ] On le renomme en `blog.enabled`
> `nginx.conf` inclut tout ce qui est dans `sites-enabled` : `sudo ln -s /etc/nginx/sites-available/blog /etc/nginx/sites-enabled/`.

? Que se passe-t-il si tu lances `nginx -s reload` avec une configuration fausse ?
- [ ] nginx s'arrête et tous les sites tombent
- [x] Le rechargement est refusé, l'ancienne configuration continue de servir
- [ ] nginx ignore la ligne fausse
> Le rechargement est refusé. Mais au prochain **démarrage** (redémarrage de la machine), nginx ne démarrerait pas : il faut corriger.

? Pourquoi les workers de nginx tournent-ils sous `www-data` ?
- [ ] Parce que root ne peut pas lire les fichiers web
- [x] Pour limiter les dégâts si un worker est piraté
- [ ] Parce que le port 80 l'exige
> Seul le maître est root, pour ouvrir le port 80. Les workers, exposés à Internet, ont le moins de droits possible.

? Dans quel fichier trouves-tu **pourquoi** une page a renvoyé une erreur 404 ?
- [ ] `access.log`
- [x] `error.log`
- [ ] `mime.types`
> `access.log` montre le code 404 ; `error.log` donne le chemin du fichier cherché.

? Dans la ligne `127.0.0.1 - - [...] "GET / HTTP/1.1" 200 157 "-" "Wget"`, que vaut `157` ?
- [ ] Le numéro du processus
- [x] La taille du corps de la réponse, en octets
- [ ] Le temps de réponse en millisecondes

? Quel caractère termine chaque directive nginx ?
- [ ] Un retour à la ligne
- [ ] Une virgule
- [x] Un point-virgule
:::

## Exercices

:::exercise
1. Explique la différence entre « arrêter puis démarrer » nginx et le « recharger ».
2. Un collègue a modifié un site et lancé `sudo nginx -s reload`. Il voit `nginx: [emerg] unknown directive "server_nmae" in /etc/nginx/sites-enabled/blog:3`. Le site est-il en panne ? Que doit-il faire ?
3. Dans le labo, désactive le site `defaut` **sans supprimer** sa configuration, recharge nginx et vérifie avec `ss -tln` et `wget`. Que se passe-t-il ?
4. Lis cette ligne d'`access.log` : `192.168.1.20 - - [04/Dec/2026:23:41:41 +0000] "GET /contact.html HTTP/1.1" 404 153 "-" "Wget"`. Qui a demandé quoi, et qu'a-t-il obtenu ?
5. Quelle commande affiche les 5 dernières requêtes reçues ? Et le nombre de requêtes ayant reçu un code `404` ?
6. Pourquoi faut-il `sudo` pour lancer nginx sur le port 80, mais pas pour lancer un serveur sur le port 3000 ?
:::

:::details Solutions
1. Arrêter puis démarrer coupe le service : pendant quelques instants, plus rien ne répond, et les requêtes en cours sont perdues. Recharger (`nginx -s reload`) garde le maître et le port ouverts, lance de nouveaux workers avec la nouvelle configuration et laisse les anciens finir leur travail : aucune coupure.
2. Non : le rechargement a été refusé, l'ancienne configuration continue de servir. Il doit corriger la faute ligne 3 (`server_name`), lancer `sudo nginx -t`, puis recharger.
3. `sudo rm /etc/nginx/sites-enabled/defaut`, `sudo nginx -t`, `sudo nginx -s reload`. Plus aucun bloc `server` n'écoute sur le port 80 : `ss -tln` ne montre plus `:80` et `wget http://localhost/` répond `Connection refused`. Le fichier `sites-available/defaut` est intact.
4. La machine `192.168.1.20` (`serveur`) a demandé `/contact.html` avec `wget` ; elle a reçu une erreur `404` (page introuvable), avec un corps de 153 octets (la page d'erreur de nginx).
5. `sudo tail -n 5 /var/log/nginx/access.log`. Pour les 404 : `sudo awk '$9 == 404' /var/log/nginx/access.log | wc -l` (le code est le 9e champ quand on découpe la ligne aux espaces).
6. Sous Linux, ouvrir un port **inférieur à 1024** est réservé à root. Les ports à partir de 1024 sont ouverts à tous les utilisateurs.
:::
