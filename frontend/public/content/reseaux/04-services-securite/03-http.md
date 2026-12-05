## Ce que fait ton navigateur

Quand tu ouvres une page web, ton navigateur ouvre une connexion TCP vers le serveur, envoie quelques lignes de **texte** pour demander la page, et le serveur répond avec quelques lignes de texte suivies du contenu de la page. Ce dialogue suit le protocole **HTTP**.

```bash
wget -qO- http://serveur/
```

```text
<!doctype html>
<html><head><meta charset="utf-8"><title>Serveur du labo</title></head>
<body><h1>Bonjour depuis serveur (192.168.1.20) !</h1></body></html>
```

(`-q` : silencieux ; `-O-` : écrire la page sur la sortie standard au lieu d'un fichier.)

:::definition HTTP
**HTTP** (*HyperText Transfer Protocol*) est le protocole du web. Le **client** (navigateur, `wget`, une application) envoie une **requête**, le **serveur** renvoie une **réponse**. Il fonctionne au-dessus de **TCP**, port **80** par défaut. **HTTPS** est le même protocole, chiffré par **TLS**, sur le port **443**.
:::

## Anatomie d'une URL

```text
http://serveur:8080/docs/page.html?lang=fr
└┬─┘   └──┬──┘ └┬─┘└──────┬──────┘└──┬───┘
schéma   hôte  port    chemin     paramètres
```

| Morceau | Rôle | Par défaut |
|---|---|---|
| schéma | le protocole : `http` ou `https` | — |
| hôte | le nom (résolu par [DNS](/cours/reseaux/04-services-securite/01-dns)) ou l'adresse du serveur | — |
| port | le port TCP | 80 pour `http`, 443 pour `https` |
| chemin | la ressource demandée sur le serveur | `/` |
| paramètres | des données en plus, après `?` | aucun |

Dans le labo, le web de `distant` est sur le port 8080 : il faut l'écrire, `http://distant:8080/`.

## Parler HTTP à la main

HTTP/1 est un protocole **texte** : on peut le taper soi-même avec `nc`. Chaque ligne se termine par `\r\n` (retour chariot + saut de ligne, voir [la table ASCII](/cours/architecture-ordinateurs/02-texte/01-ascii)), et une **ligne vide** termine la requête.

```bash
printf 'GET / HTTP/1.0\r\nHost: serveur\r\n\r\n' | nc serveur 80
```

```text
HTTP/1.1 200 OK
Date: Fri, 04 Dec 2026 22:30:57 GMT
Connection: close
Content-type: text/html
Accept-Ranges: bytes
Last-Modified: Fri, 04 Dec 2026 22:05:58 GMT
ETag: "6b133946-9d"
Content-Length: 157

<!doctype html>
<html><head><meta charset="utf-8"><title>Serveur du labo</title></head>
<body><h1>Bonjour depuis serveur (192.168.1.20) !</h1></body></html>
```

### La requête

```text
GET / HTTP/1.0          ← ligne de requête : méthode, chemin, version
Host: serveur           ← en-têtes, un par ligne
                        ← ligne vide : fin de la requête
```

L'en-tête `Host` indique le nom demandé : un même serveur (une même IP) peut héberger plusieurs sites, et c'est grâce à lui qu'il sait lequel servir.

### La réponse

| Partie | Dans l'exemple | Rôle |
|---|---|---|
| ligne de statut | `HTTP/1.1 200 OK` | version, **code de statut**, message |
| en-têtes | `Content-type: text/html` | type du contenu (ici une page HTML) |
| | `Content-Length: 157` | taille du corps, en octets |
| | `Last-Modified`, `ETag` | date et « empreinte » de la page, pour les caches |
| ligne vide | | fin des en-têtes |
| corps | `<!doctype html>…` | le contenu demandé |

`Content-Length: 157` : la page `index.html` fait bien 157 octets (`ls -l /srv/www` le confirme).

:::tip Voir seulement les en-têtes
`wget -S -O /dev/null http://serveur/` affiche les en-têtes de la réponse (`-S`) et jette le corps. Sur Debian, `curl -I http://serveur/` ou `curl -v` font la même chose ; le labo n'a pas `curl`.
:::

## Les méthodes

| Méthode | Usage | Exemple |
|---|---|---|
| `GET` | lire une ressource | afficher une page, `GET /api/produits` |
| `POST` | envoyer des données, créer | envoyer un formulaire, `POST /api/produits` |
| `PUT` | remplacer une ressource | `PUT /api/produits/3` |
| `DELETE` | supprimer | `DELETE /api/produits/3` |
| `HEAD` | comme `GET`, mais seulement les en-têtes | vérifier qu'une page existe |

Ces méthodes sont la base des API REST que tu écris dans le cours [Spring Boot](/cours/spring-boot).

## Les codes de statut

Le premier chiffre donne la famille :

| Code | Signification | Quand |
|---|---|---|
| **2xx** | succès | |
| `200 OK` | tout va bien | |
| `201 Created` | ressource créée | après un `POST` réussi |
| **3xx** | redirection | |
| `301 Moved Permanently` | la page a déménagé (en-tête `Location`) | passage de `http` à `https` |
| `304 Not Modified` | ta copie en cache est encore bonne | |
| **4xx** | erreur **du client** | |
| `400 Bad Request` | requête mal formée | |
| `401 Unauthorized` | il faut s'identifier | |
| `403 Forbidden` | identifié, mais pas le droit | |
| `404 Not Found` | la ressource n'existe pas | |
| **5xx** | erreur **du serveur** | |
| `500 Internal Server Error` | le programme du serveur a planté | exception non gérée |
| `503 Service Unavailable` | serveur surchargé ou en maintenance | |

Demande une page qui n'existe pas :

```bash
printf 'GET /absent.html HTTP/1.0\r\n\r\n' | nc serveur 80
```

```text
HTTP/1.1 404 Not Found
Date: Fri, 04 Dec 2026 22:36:48 GMT
Connection: close
Content-type: text/html

<HTML><HEAD><TITLE>404 Not Found</TITLE></HEAD>
<BODY><H1>404 Not Found</H1>
The requested URL was not found
</BODY></HTML>
```

:::warning Erreur réseau ou erreur HTTP ?
Une réponse `404` ou `500` prouve que **le réseau marche** : la connexion TCP a eu lieu et le serveur a répondu. Un problème réseau donne une erreur **avant** toute réponse : `Connection refused` (rien n'écoute sur le port), `download timed out` (paquets perdus ou bloqués), `bad address` (nom introuvable).
:::

## Le serveur web du labo

Sur `serveur`, c'est `httpd` (le serveur web de BusyBox) qui écoute sur le port 80. Il sert les fichiers du dossier `/srv/www` :

```bash
ls -l /srv/www
```

```text
total 4
-rw-r--r--    1 root     root           157 Dec  4 22:05 index.html
```

Le chemin `/` de l'URL correspond à `index.html`. Pour publier une nouvelle page, il suffit d'y créer un fichier (en root, le dossier appartient à `root`) :

```bash
echo "<h1>Ma page</h1>" | sudo tee /srv/www/tp.html
wget -qO- http://serveur/tp.html
```

```text
<h1>Ma page</h1>
<h1>Ma page</h1>
```

(La première ligne est l'écho de `tee`, la seconde la réponse du serveur.)

:::note Sur une vraie Debian
Les serveurs web courants sont **Apache** (`apache2`, pages dans `/var/www/html`) et **Nginx** (`nginx`). Pour une application Java, c'est souvent le serveur intégré de Spring Boot (Tomcat), sur le port 8080, derrière un Nginx qui reçoit le trafic sur 80 et 443.
:::

## HTTPS : HTTP chiffré

En HTTP, tout circule **en clair** : n'importe quel équipement sur le chemin (le Wi-Fi du café, un routeur) peut lire et modifier les pages, les mots de passe, les cookies. **HTTPS** ajoute une couche **TLS** (*Transport Layer Security*) entre TCP et HTTP :

- **chiffrement** : personne sur le chemin ne peut lire les échanges ;
- **intégrité** : personne ne peut les modifier sans que ça se voie ;
- **authentification** : le serveur présente un **certificat**, signé par une autorité reconnue, qui prouve qu'il est bien `www.exemple.fr`.

Avec `nc`, on ne peut pas parler HTTPS à la main : il faudrait chiffrer soi-même. Sur Debian, `openssl s_client -connect www.exemple.fr:443` ouvre une session TLS dans laquelle on peut taper sa requête.

:::info HTTP/2 et HTTP/3
HTTP/1.1 est en texte. **HTTP/2** (2015) garde les mêmes méthodes et codes, mais les envoie en binaire et fait passer plusieurs requêtes en parallèle sur une seule connexion. **HTTP/3** (2022) remplace TCP par **QUIC**, sur UDP. Pour toi, développeur, rien ne change : mêmes URL, mêmes méthodes, mêmes codes.
:::

## TP

:::labo TP : HTTP à la main
@setup rm -f /srv/www/moi.html
- [ ] Avec `nc`, envoie une requête `GET /` au serveur web de `serveur` et enregistre **toute** la réponse (en-têtes compris) dans `/home/etudiant/reponse.txt` | grep -q '^HTTP/1.1 200 OK' /home/etudiant/reponse.txt
- [ ] Écris dans `/home/etudiant/taille.txt` la taille de la page d'accueil donnée par l'en-tête `Content-Length` | [ "$(tr -d ' \n' < /home/etudiant/taille.txt)" = 157 ]
- [ ] Provoque une erreur 404 et enregistre la réponse dans `/home/etudiant/absent.txt` | grep -q '^HTTP/1.1 404' /home/etudiant/absent.txt
- [ ] Publie sur `serveur` une page `moi.html` contenant ton prénom, accessible à l'adresse `http://serveur/moi.html` | wget -qO- http://serveur/moi.html | grep -q .
:::

## QCM

:::quiz Teste-toi
? Quel est le port par défaut de HTTPS ?
- [ ] 80
- [x] 443
- [ ] 8080

? Que signifie le code `404` ?
- [ ] Le serveur a planté
- [x] La ressource demandée n'existe pas
- [ ] Il faut s'authentifier
> 500 : le serveur a planté. 401 : il faut s'authentifier.

? Quelle famille de codes indique une erreur du **serveur** ?
- [ ] 3xx
- [ ] 4xx
- [x] 5xx

? Quelle méthode HTTP utilise-t-on pour envoyer un formulaire de création ?
- [ ] GET
- [x] POST
- [ ] HEAD

? Qu'est-ce qui sépare les en-têtes du corps dans une réponse HTTP ?
- [ ] Un point-virgule
- [x] Une ligne vide
- [ ] L'en-tête `Content-Length`

? À quoi sert l'en-tête `Host` dans une requête ?
- [ ] À donner l'adresse IP du client
- [x] À indiquer le nom du site demandé, pour un serveur qui en héberge plusieurs
- [ ] À choisir le port

? Que garantit HTTPS par rapport à HTTP ? (plusieurs réponses)
- [x] Les échanges ne peuvent pas être lus sur le chemin
- [x] Le serveur prouve son identité avec un certificat
- [ ] Le site ne contient pas de virus
- [ ] Les pages se chargent plus vite
> HTTPS protège le transport, pas le contenu : un site malveillant peut très bien être en HTTPS.
:::

## Exercices

:::exercise
1. Découpe l'URL `https://api.exemple.fr:8443/v1/produits?page=2` : schéma, hôte, port, chemin, paramètres. Quel port serait utilisé sans le `:8443` ?
2. Écris la requête HTTP (avec `printf` et `nc`) qui demande la page de `distant`. Attention au port.
3. Quel code de statut attends-tu dans chaque cas ? a. la page existe ; b. tu demandes `/admin` sans être connecté ; c. tu es connecté mais pas administrateur ; d. le serveur Spring Boot lance une `NullPointerException` ; e. le site a déménagé définitivement.
4. `wget http://serveur:8080/` affiche `Connection refused`. Est-ce une erreur HTTP ? Que faut-il vérifier ?
5. Dans le labo, avec `wget -S -O /dev/null http://serveur/`, relève le type de contenu et la taille de la page. Recommence pour `http://distant:8080/`.
6. Pourquoi ne faut-il jamais saisir un mot de passe sur un site en `http://` depuis un Wi-Fi public ?
:::

:::details Solutions
1. Schéma `https`, hôte `api.exemple.fr`, port `8443`, chemin `/v1/produits`, paramètres `page=2`. Sans `:8443`, le port par défaut de `https` : **443**.
2. `printf 'GET / HTTP/1.0\r\nHost: distant\r\n\r\n' | nc distant 8080`.
3. a. `200` ; b. `401` ; c. `403` ; d. `500` ; e. `301`.
4. Non : aucune réponse HTTP n'a été reçue. La connexion TCP a été refusée : aucun programme n'écoute sur le port 8080 de `serveur`. Vérifier le port (`ss -tln` sur `serveur` : le web est sur 80).
5. `serveur` : `Content-type: text/html` et `Content-Length: 157`. `distant` : `text/html` aussi, et 173 octets (la taille affichée par `wget` lors du téléchargement de `distant.html`).
6. En HTTP, le mot de passe circule en clair : n'importe qui sur le même Wi-Fi, ou l'équipement qui le gère, peut le lire.
:::
