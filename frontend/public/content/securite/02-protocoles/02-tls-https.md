## Le cadenas du navigateur

Quand tu vas sur `https://…`, ton navigateur affiche un petit cadenas. Derrière ce cadenas, il y a tout ce qu'on a vu dans ce cours, assemblé en un seul protocole :

- un [échange de clés Diffie-Hellman](/cours/securite/01-bases/05-chiffrement-asymetrique#l-echange-de-cles-diffie-hellman) pour fabriquer une clé secrète ;
- un [certificat](/cours/securite/02-protocoles/01-certificats) pour savoir à qui on parle ;
- une [signature](/cours/securite/01-bases/05-chiffrement-asymetrique#signer-prouver-qui-a-ecrit) pour prouver que le serveur possède la clé privée ;
- du [chiffrement symétrique AES](/cours/securite/01-bases/04-chiffrement-symetrique) pour les données.

Ce protocole s'appelle **TLS**. HTTPS, c'est simplement [HTTP](/cours/reseaux/04-services-securite/03-http) transporté dans une connexion TLS, sur le port **443** au lieu de 80.

:::definition TLS
**TLS** (*Transport Layer Security*) est un protocole qui sécurise une connexion TCP : il garantit la **confidentialité** (chiffrement), l'**intégrité** (toute modification est détectée) et l'**authentification** du serveur (certificat). Son ancien nom est **SSL** : on dit encore souvent « certificat SSL ».
:::

| Version | Année | État |
|---|---:|---|
| SSL 2.0 et 3.0 | 1995, 1996 | cassés, interdits |
| TLS 1.0 et 1.1 | 1999, 2006 | obsolètes, refusés par les navigateurs depuis 2020 |
| TLS 1.2 | 2008 | encore très utilisé |
| TLS 1.3 | 2018 | la version actuelle : plus rapide, plus simple, plus sûre |

TLS ne sert pas qu'au web : les mails (IMAPS, SMTPS), les bases de données, les VPN l'utilisent aussi. Tout ce qui est « `xxx` + S » est souvent « `xxx` dans TLS ».

## La poignée de main

Avant d'échanger la moindre page web, le client et le serveur font une **poignée de main** (*handshake*). Voici celle de TLS 1.3, simplifiée :

```text
   navigateur (client)                                       serveur
          │                                                     │
          │── ClientHello ─────────────────────────────────────▶│
          │   versions et algorithmes que je connais            │
          │   le nom du site voulu (SNI) : serveur.lan          │
          │   ma clé publique Diffie-Hellman (X25519)           │
          │                                                     │
          │◀──────────────────────────────────── ServerHello ───│
          │            je choisis TLS 1.3, AES-256-GCM          │
          │            ma clé publique Diffie-Hellman           │
          │                                                     │
          │   ═══ les deux calculent le même secret (DH) ═══    │
          │   ═══ tout ce qui suit est chiffré            ═══   │
          │                                                     │
          │◀────────────────────────────────────  Certificate ──│
          │◀──────────────────────────────  CertificateVerify ──│
          │       signature de la poignée de main               │
          │       avec la clé privée du serveur                 │
          │◀───────────────────────────────────────  Finished ──│
          │── Finished ────────────────────────────────────────▶│
          │                                                     │
          │══ GET / HTTP/1.1  (chiffré avec AES-GCM) ══════════▶│
```

Ce que fait le client à chaque étape :

1. Il envoie sa clé publique Diffie-Hellman, tirée **pour cette connexion seulement**.
2. Il reçoit celle du serveur et calcule le secret commun. Il en dérive les clés AES.
3. Il reçoit le **certificat** et le vérifie : signé par une CA connue ? pas expiré ? le nom demandé est-il dans le SAN ?
4. Il vérifie **CertificateVerify** : le serveur a signé la poignée de main avec la clé privée qui correspond au certificat. Un pirate qui aurait copié le certificat (il est public) ne pourrait pas produire cette signature.
5. Tout va bien : les requêtes HTTP partent, chiffrées.

:::definition SNI
Le **SNI** (*Server Name Indication*) est le nom du site demandé, envoyé par le client dans le ClientHello. Il permet à un même serveur (une seule adresse IP) d'héberger plusieurs sites HTTPS, chacun avec son certificat, comme les [hôtes virtuels](/cours/services-web/01-serveur-web/03-hotes-virtuels) en HTTP. Attention : le SNI part **en clair**, avant le chiffrement. Un espion ne voit pas les pages, mais il voit le **nom** du site.
:::

:::info Confidentialité persistante
Les clés Diffie-Hellman sont **jetables** : nouvelles à chaque connexion, effacées ensuite. Si la clé privée du serveur est volée un jour, l'attaquant ne pourra **pas** déchiffrer les conversations passées qu'il aurait enregistrées : la clé privée sert seulement à **signer**. C'est la **confidentialité persistante** (*forward secrecy*). TLS 1.3 l'impose.
:::

### Lire une suite cryptographique

Une **suite** (*cipher suite*) résume les algorithmes choisis. Par exemple, en TLS 1.3 :

| `TLS_AES_256_GCM_SHA384` | Sens |
|---|---|
| `AES_256` | chiffrement symétrique AES, clé de 256 bits |
| `GCM` | mode qui chiffre et vérifie l'intégrité |
| `SHA384` | fonction de hachage utilisée pour dériver les clés |

En TLS 1.2, la suite nomme aussi l'échange de clés et la signature : `ECDHE-ECDSA-AES256-GCM-SHA384` = Diffie-Hellman éphémère sur courbe elliptique (ECDHE), certificat ECDSA, AES-256-GCM, SHA-384.

## Un serveur HTTPS dans le labo

Passons à la pratique : on va servir le site de la machine `serveur` en HTTPS, avec un certificat signé par la CA du labo. Le serveur web nginx est présenté dans le cours [Services web](/cours/services-web).

### 1. La CA et le certificat

Reprends les commandes de la [leçon sur les certificats](/cours/securite/02-protocoles/01-certificats#creer-une-ca-de-labo) dans `~/pki` : `ca.key`, `ca.crt`, puis `serveur.key` et `serveur.crt` pour `serveur.lan`, avec le SAN `DNS:serveur.lan,DNS:serveur,IP:192.168.1.20`.

### 2. Installer la clé et le certificat

nginx lit ses fichiers en root. On les range dans `/etc/nginx/ssl/`, et on protège la clé privée :

```bash
sudo mkdir -p /etc/nginx/ssl
sudo cp ~/pki/serveur.crt ~/pki/serveur.key /etc/nginx/ssl/
sudo chmod 600 /etc/nginx/ssl/serveur.key
ls -l /etc/nginx/ssl
```

```text
total 8
-rw-r--r--    1 root     root           696 Dec  5 03:12 serveur.crt
-rw-------    1 root     root           241 Dec  5 03:12 serveur.key
```

### 3. Le site HTTPS

On crée le fichier `/etc/nginx/sites-enabled/https` (avec `sudo nano`, ou d'un coup avec `printf … | sudo tee`) :

```text
server {
    listen 443 ssl;
    server_name serveur.lan serveur;
    ssl_certificate     /etc/nginx/ssl/serveur.crt;
    ssl_certificate_key /etc/nginx/ssl/serveur.key;
    root /srv/www;
    index index.html;
}
```

| Directive | Rôle |
|---|---|
| `listen 443 ssl` | écouter sur le port 443, en TLS |
| `ssl_certificate` | le certificat envoyé aux clients (avec les CA intermédiaires s'il y en a) |
| `ssl_certificate_key` | la clé privée qui va avec |

Par défaut, nginx 1.24 accepte TLS 1.2 et 1.3. Sur un vrai serveur, on le précise souvent avec `ssl_protocols TLSv1.2 TLSv1.3;`.

### 4. Démarrer nginx sur serveur

nginx doit tourner sur la machine `serveur` : on s'y rend avec `machine serveur`, on teste la configuration, puis on démarre.

```bash
machine serveur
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
LISTEN     0          9                          *:80                        *:*
LISTEN     0          1                          *:7                         *:*
LISTEN     0          1000                    [::]:22                     [::]:*
```

Le port 443 est en écoute. Le port 80 reste servi par le petit serveur web de BusyBox, déjà présent. Tape `exit` pour revenir sur `labo`.

## Tester avec openssl s_client

`openssl s_client` est un client TLS en ligne de commande : il fait la poignée de main et affiche ce qu'il a vu. On lui donne la CA à qui faire confiance avec `-CAfile`. `-brief` résume :

```bash
openssl s_client -brief -connect serveur:443 -CAfile ~/pki/ca.crt < /dev/null
```

```text
Can't use SSL_get_servername
CONNECTION ESTABLISHED
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_256_GCM_SHA384
Peer certificate: C = FR, O = IUT Labo, CN = serveur.lan
Hash used: SHA256
Signature type: ECDSA
Verification: OK
Server Temp Key: X25519, 253 bits
DONE
```

(`< /dev/null` : on n'envoie rien, s_client ferme la connexion juste après la poignée de main. La première ligne est un message d'information d'openssl 3.0, sans gravité.)

Tu retrouves toute la leçon : TLS 1.3, AES-256-GCM, un certificat signé ECDSA, `Verification: OK`, et une clé Diffie-Hellman temporaire `X25519`.

### Sans la CA

Sans `-CAfile`, s_client ne connaît pas la CA du labo. La connexion se fait quand même (s_client est un outil de test), mais la vérification échoue :

```bash
openssl s_client -brief -connect serveur:443 < /dev/null
```

```text
Can't use SSL_get_servername
depth=0 C = FR, O = IUT Labo, CN = serveur.lan
verify error:num=20:unable to get local issuer certificate
depth=0 C = FR, O = IUT Labo, CN = serveur.lan
verify error:num=21:unable to verify the first certificate
CONNECTION ESTABLISHED
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_256_GCM_SHA384
Peer certificate: C = FR, O = IUT Labo, CN = serveur.lan
Hash used: SHA256
Signature type: ECDSA
Verification error: unable to verify the first certificate
Server Temp Key: X25519, 253 bits
DONE
```

C'est ce que voit un navigateur qui ne connaît pas ta CA : il afficherait « Votre connexion n'est pas privée ». Pour qu'il accepte, il faudrait importer `ca.crt` dans ses autorités de confiance.

### Vérifier le nom

Par défaut, s_client ne vérifie pas que le nom du certificat correspond au site demandé. Un navigateur, si. On l'imite avec `-verify_hostname` :

```bash
openssl s_client -brief -connect serveur:443 -CAfile ~/pki/ca.crt -verify_hostname serveur.lan < /dev/null
```

```text
Can't use SSL_get_servername
CONNECTION ESTABLISHED
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_256_GCM_SHA384
Peer certificate: C = FR, O = IUT Labo, CN = serveur.lan
Hash used: SHA256
Signature type: ECDSA
Verification: OK
Verified peername: serveur.lan
Server Temp Key: X25519, 253 bits
DONE
```

Avec un autre nom, et `-verify_return_error` pour s'arrêter à la première erreur, comme un navigateur :

```bash
openssl s_client -brief -connect serveur:443 -CAfile ~/pki/ca.crt -verify_hostname www.exemple.fr -verify_return_error < /dev/null; echo "code $?"
```

```text
Can't use SSL_get_servername
depth=0 C = FR, O = IUT Labo, CN = serveur.lan
verify error:num=62:hostname mismatch
00000000:error:0A000086:SSL routines:tls_post_process_server_certificate:certificate verify failed:ssl/statem/statem_clnt.c:1889:
code 1
```

### La version longue

Sans `-brief`, s_client affiche tout, dont la chaîne de certificats et le certificat lui-même en PEM. Le début :

```bash
openssl s_client -connect serveur:443 -servername serveur.lan -CAfile ~/pki/ca.crt < /dev/null 2>&1 | head -34
```

```text
depth=1 C = FR, O = IUT Labo, CN = CA du labo
verify return:1
depth=0 C = FR, O = IUT Labo, CN = serveur.lan
verify return:1
CONNECTED(00000003)
---
Certificate chain
 0 s:C = FR, O = IUT Labo, CN = serveur.lan
   i:C = FR, O = IUT Labo, CN = CA du labo
   a:PKEY: id-ecPublicKey, 256 (bit); sigalg: ecdsa-with-SHA256
   v:NotBefore: Dec  5 03:13:20 2026 GMT; NotAfter: Dec  5 03:13:20 2027 GMT
---
Server certificate
-----BEGIN CERTIFICATE-----
MIIB1jCCAXygAwIBAgIUX6uKRQ4EznpMjeTsJHSsiItth58wCgYIKoZIzj0EAwIw
NTELMAkGA1UEBhMCRlIxETAPBgNVBAoMCElVVCBMYWJvMRMwEQYDVQQDDApDQSBk
dSBsYWJvMB4XDTI2MTIwNTAzMTMyMFoXDTI3MTIwNTAzMTMyMFowNjELMAkGA1UE
BhMCRlIxETAPBgNVBAoMCElVVCBMYWJvMRQwEgYDVQQDDAtzZXJ2ZXVyLmxhbjBZ
MBMGByqGSM49AgEGCCqGSM49AwEHA0IABFfxNHvY3fzX9zzKGgMuQsMyJyKkeeye
+5VbgKblIS6TTIj1vwVcu3Gdt/9QMrOVT3P5H1If5Ce0b7vjh+HXkTmjaTBnMCUG
A1UdEQQeMByCC3NlcnZldXIubGFuggdzZXJ2ZXVyhwTAqAEUMB0GA1UdDgQWBBRC
MUwsyc1cfPC7AlWjyG+E9Iy/EDAfBgNVHSMEGDAWgBQOeLIy36hLXnP+24GMlFex
5MMqADAKBggqhkjOPQQDAgNIADBFAiEAncXjLve8W5bUEu4gtfSl6PxD5VHnkksa
Ht+DTPY/4SICIF1NsQItadnXTuoZP4lHwfQ11rjTfa5R7Dq134madquL
-----END CERTIFICATE-----
subject=C = FR, O = IUT Labo, CN = serveur.lan
issuer=C = FR, O = IUT Labo, CN = CA du labo
---
No client certificate CA names sent
Peer signing digest: SHA256
Peer signature type: ECDSA
Server Temp Key: X25519, 253 bits
---
SSL handshake has read 850 bytes and written 397 bytes
```

`depth=1` est la CA, `depth=0` le serveur : s_client a remonté la chaîne, et `verify return:1` signifie « ce maillon est bon ». Toute la poignée de main n'a demandé que 850 + 397 octets.

### Une vraie requête HTTP dans TLS

s_client est un tuyau chiffré : ce que tu lui envoies part dans TLS. Envoyons une requête HTTP à la main (`-quiet` cache les détails de la poignée de main) :

```bash
printf "GET / HTTP/1.1\r\nHost: serveur.lan\r\nConnection: close\r\n\r\n" | openssl s_client -quiet -connect serveur:443 -CAfile ~/pki/ca.crt
```

```text
Can't use SSL_get_servername
depth=1 C = FR, O = IUT Labo, CN = CA du labo
verify return:1
depth=0 C = FR, O = IUT Labo, CN = serveur.lan
verify return:1
HTTP/1.1 200 OK
Server: nginx/1.24.0
Date: Sat, 05 Dec 2026 03:00:49 GMT
Content-Type: text/html
Content-Length: 157
Last-Modified: Fri, 04 Dec 2026 22:05:58 GMT
Connection: close
ETag: "6b133946-9d"
Accept-Ranges: bytes

<!doctype html>
<html><head><meta charset="utf-8"><title>Serveur du labo</title></head>
<body><h1>Bonjour depuis serveur (192.168.1.20) !</h1></body></html>
```

C'est exactement la même conversation HTTP qu'en clair : TLS est une couche **en dessous**, transparente pour HTTP.

### Forcer une version

On peut demander une version précise de TLS. En TLS 1.2, la suite est différente :

```bash
openssl s_client -brief -connect serveur:443 -tls1_2 -CAfile ~/pki/ca.crt < /dev/null
```

```text
Can't use SSL_get_servername
CONNECTION ESTABLISHED
Protocol version: TLSv1.2
Ciphersuite: ECDHE-ECDSA-AES256-GCM-SHA384
Peer certificate: C = FR, O = IUT Labo, CN = serveur.lan
Hash used: SHA256
Signature type: ECDSA
Verification: OK
Supported Elliptic Curve Point Formats: uncompressed:ansiX962_compressed_prime:ansiX962_compressed_char2
Server Temp Key: X25519, 253 bits
DONE
```

Et TLS 1.1 est refusé (`-tls1_1`) :

```text
00000000:error:0A000438:SSL routines:ssl3_read_bytes:tlsv1 alert internal error:ssl/record/rec_layer_s3.c:1590:SSL alert number 80
```

## Les erreurs de certificat dans le navigateur

| Message (Chrome) | Cause | `s_client` dirait |
|---|---|---|
| `NET::ERR_CERT_AUTHORITY_INVALID` | CA inconnue, ou certificat auto-signé | `unable to get local issuer certificate` |
| `NET::ERR_CERT_COMMON_NAME_INVALID` | le nom du site n'est pas dans le SAN | `hostname mismatch` |
| `NET::ERR_CERT_DATE_INVALID` | certificat expiré (ou horloge du PC fausse) | `certificate has expired` |

:::danger Ne clique pas sur « Continuer vers le site »
Ces alertes sont exactement ce qui te protège de l'homme du milieu. Sur un site que tu ne contrôles pas (banque, ENT, messagerie), une alerte de certificat doit t'arrêter. Sur un Wi-Fi public, c'est peut-être une attaque.
:::

## Forcer HTTPS

Avoir HTTPS ne suffit pas : si l'utilisateur tape `serveur.lan` sans `https://`, son navigateur commence en HTTP, en clair. Sur un vrai serveur, on ajoute :

- une **redirection** du port 80 vers HTTPS, dans nginx : un bloc `server { listen 80; server_name serveur.lan; return 301 https://$host$request_uri; }` ;
- l'en-tête **HSTS** (`Strict-Transport-Security`), qui dit au navigateur « pour ce site, n'utilise plus jamais HTTP » : `add_header Strict-Transport-Security "max-age=31536000" always;`.

:::note Pas de redirection dans le labo
Le nginx du labo est compilé sans le module `rewrite`, qui fournit `return`. Si tu essaies, `nginx -t` répond : `"return" directive is not allowed here`. Sur Debian, la configuration ci-dessus fonctionne.
:::

## Récapitulatif

| Notion | À retenir |
|---|---|
| TLS | confidentialité + intégrité + authentification du serveur ; ancien nom SSL |
| HTTPS | HTTP dans TLS, port 443 |
| poignée de main | Diffie-Hellman, certificat, signature de preuve, puis AES-GCM |
| SNI | nom du site, envoyé en clair dans le ClientHello |
| confidentialité persistante | clés DH jetables : voler la clé du serveur ne déchiffre pas le passé |
| nginx | `listen 443 ssl;`, `ssl_certificate`, `ssl_certificate_key` |
| tester | `openssl s_client -brief -connect hôte:443 -CAfile ca.crt` |
| vérifier le nom | `-verify_hostname nom -verify_return_error` |
| versions | TLS 1.2 et 1.3 seulement |

## TP

:::labo TP : HTTPS sur serveur
La CA du labo et le certificat de `serveur.lan` sont prêts dans `~/pki` (`ca.crt`, `serveur.crt`, `serveur.key`). Mets en place le site HTTPS sur la machine `serveur`.

@setup dans serveur nginx -s stop >/dev/null 2>&1 || true
@setup rm -rf /home/etudiant/pki /etc/nginx/ssl /etc/nginx/sites-enabled/https /home/etudiant/tls.txt && mkdir /home/etudiant/pki
@setup cd /home/etudiant/pki && openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out ca.key && openssl req -config /dev/null -x509 -new -key ca.key -days 3650 -subj '/C=FR/O=IUT Labo/CN=CA du labo' -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign,cRLSign -out ca.crt
@setup cd /home/etudiant/pki && openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out serveur.key && openssl req -config /dev/null -new -key serveur.key -subj '/C=FR/O=IUT Labo/CN=serveur.lan' -out serveur.csr && printf 'subjectAltName=DNS:serveur.lan,DNS:serveur,IP:192.168.1.20\n' > serveur.ext
@setup cd /home/etudiant/pki && openssl x509 -req -in serveur.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 365 -extfile serveur.ext -out serveur.crt 2>/dev/null && chown -R etudiant:etudiant /home/etudiant/pki
- [ ] Copie `serveur.crt` et `serveur.key` dans `/etc/nginx/ssl/` ; la clé ne doit être lisible que par root | cmp -s /etc/nginx/ssl/serveur.crt /home/etudiant/pki/serveur.crt && cmp -s /etc/nginx/ssl/serveur.key /home/etudiant/pki/serveur.key && [ "$(stat -c %a:%U /etc/nginx/ssl/serveur.key)" = 600:root ]
- [ ] Crée le site `/etc/nginx/sites-enabled/https`, en HTTPS sur le port 443 avec ce certificat, et vérifie la configuration | grep -qE 'listen +443 +ssl' /etc/nginx/sites-enabled/https && grep -q /etc/nginx/ssl/serveur.crt /etc/nginx/sites-enabled/https && nginx -t
- [ ] Démarre nginx sur la machine `serveur` | dans serveur ss -tln | grep -q ':443 '
- [ ] Depuis `labo`, vérifie la connexion avec `openssl s_client -brief` et la CA du labo, et enregistre toute la sortie dans `~/tls.txt` | grep -q 'Verification: OK' /home/etudiant/tls.txt && echo | timeout 10 openssl s_client -connect 192.168.1.20:443 -CAfile /home/etudiant/pki/ca.crt -verify_hostname serveur.lan -verify_return_error >/dev/null 2>&1
:::

:::details Coup de pouce
- `sudo mkdir /etc/nginx/ssl`, `sudo cp …`, `sudo chmod 600 …`.
- Le site : reprends le bloc `server` de la leçon, avec `sudo nano /etc/nginx/sites-enabled/https`.
- `machine serveur`, `sudo nginx -t`, `sudo nginx`, puis `exit`.
- s_client écrit une partie de ses messages sur la sortie d'erreur : redirige les deux, `> ~/tls.txt 2>&1`.
:::

## QCM

:::quiz Teste-toi
? HTTPS, c'est…
- [ ] un autre protocole qu'HTTP, avec d'autres méthodes
- [x] HTTP transporté dans une connexion TLS
- [ ] HTTP avec un mot de passe
> Les requêtes sont les mêmes (`GET`, `POST`…), mais elles voyagent chiffrées.

? Pendant la poignée de main TLS 1.3, à quoi sert la clé privée du serveur ?
- [ ] À chiffrer les pages web
- [x] À signer la poignée de main, pour prouver qu'il possède la clé du certificat
- [ ] À déchiffrer la clé AES envoyée par le client
> Le secret commun vient de Diffie-Hellman ; la clé privée sert seulement à prouver l'identité.

? Que peut voir un espion sur une connexion HTTPS ? (plusieurs réponses)
- [x] L'adresse IP du serveur
- [x] Le nom du site demandé (SNI)
- [ ] L'URL complète et les cookies
- [ ] Le mot de passe tapé dans un formulaire
> Tout ce qui est HTTP est chiffré ; le SNI et les adresses IP ne le sont pas.

? `s_client` affiche `verify error:num=20:unable to get local issuer certificate`. Que faire ?
- [ ] Changer de version de TLS
- [x] Indiquer la CA qui a signé le certificat avec `-CAfile`
- [ ] Régénérer la clé du serveur
> Le client ne connaît pas l'émetteur du certificat.

? Pourquoi la confidentialité persistante est-elle importante ?
- [x] Le vol futur de la clé privée du serveur ne permet pas de déchiffrer les échanges passés
- [ ] Elle rend les connexions plus rapides
- [ ] Elle évite d'avoir un certificat
> Les clés Diffie-Hellman sont jetables, et elles ne sont jamais envoyées.

? Dans la suite `TLS_AES_256_GCM_SHA384`, quel est l'algorithme de chiffrement des données ?
- [ ] SHA-384
- [x] AES-256 en mode GCM
- [ ] TLS
> SHA-384 sert à dériver les clés.

? Quelles versions faut-il accepter sur un serveur aujourd'hui ?
- [ ] SSL 3.0 et TLS 1.0, pour les vieux navigateurs
- [x] TLS 1.2 et TLS 1.3
- [ ] TLS 1.3 et SSL 2.0
> Les versions plus anciennes ont des failles connues.
:::

## Exercices

:::exercise
1. Remets dans l'ordre : vérification du certificat ; envoi de la requête `GET` ; ClientHello ; calcul du secret Diffie-Hellman ; ServerHello.
2. Que signifie chaque morceau de `ECDHE-ECDSA-AES256-GCM-SHA384` ?
3. Un camarade a configuré son site avec un certificat pour `www.monsite.fr`. Les visiteurs qui tapent `monsite.fr` ont une alerte. Pourquoi ? Comment corriger ?
4. Quelle commande affiche le certificat que renvoie le site `serveur` du labo, sous la forme `subject=…` et `issuer=…` uniquement ? (Indice : un pipe vers `openssl x509`.)
5. Pourquoi le serveur doit-il envoyer ses CA intermédiaires, mais pas la CA racine ?
6. Un Wi-Fi d'hôtel affiche une alerte de certificat sur tous les sites HTTPS. Que se passe-t-il probablement ? Que faire ?
:::

:::details Solutions
1. ClientHello → ServerHello → calcul du secret Diffie-Hellman → vérification du certificat → requête `GET`.
2. **ECDHE** : échange de clés Diffie-Hellman éphémère sur courbe elliptique ; **ECDSA** : type de signature (et donc du certificat) ; **AES256-GCM** : chiffrement des données, clé de 256 bits, mode GCM ; **SHA384** : hachage pour dériver les clés.
3. Le nom `monsite.fr` n'est pas dans le SAN du certificat (seulement `www.monsite.fr`). Il faut un certificat dont le SAN contient les **deux** noms : `DNS:monsite.fr,DNS:www.monsite.fr`.
4. `openssl s_client -connect serveur:443 < /dev/null 2>/dev/null | openssl x509 -noout -subject -issuer`. `openssl x509` lit le bloc PEM du certificat dans la sortie de s_client.
5. Les intermédiaires ne sont pas installés chez les clients : sans eux, la chaîne est incomplète (erreur 20). La racine, elle, est déjà dans le magasin de confiance du client ; l'envoyer ne sert à rien, et le client ne lui ferait pas confiance pour autant.
6. Le réseau intercepte les connexions : soit un portail captif (la page de connexion de l'hôtel) qui détourne les requêtes, soit une attaque de l'homme du milieu. Ne pas accepter l'alerte. Ouvrir d'abord une page en `http://` pour voir apparaître le portail, ou utiliser la connexion de son téléphone ou un VPN.
:::
