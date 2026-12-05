## À qui appartient cette clé ?

Tu tapes `https://www.ma-banque.fr`. Le serveur t'envoie sa clé publique pour chiffrer la connexion. Mais comment savoir que c'est bien la clé de ta banque, et pas celle d'un pirate assis sur le même Wi-Fi ? On l'a vu à la fin de la leçon sur le [chiffrement asymétrique](/cours/securite/01-bases/05-chiffrement-asymetrique#le-maillon-faible-a-qui-est-cette-cle) : sans réponse à cette question, l'attaque de l'homme du milieu est facile.

Dans la vie réelle, on règle ce problème avec la **carte d'identité** : un document qui associe ta photo à ton nom, et qui est **signé** par une autorité en qui tout le monde a confiance (l'État). Le guichetier ne te connaît pas, mais il fait confiance à la préfecture.

Sur Internet, c'est pareil, avec le **certificat**.

## Le certificat X.509

:::definition Certificat
Un **certificat** est un fichier qui associe une **clé publique** à une **identité** (un nom de domaine, une personne, une entreprise), et qui est **signé** par une **autorité de certification**. Le format standard s'appelle **X.509**.
:::

:::definition Autorité de certification (CA)
Une **autorité de certification** (*Certificate Authority*, **CA**) est un organisme qui vérifie l'identité des demandeurs puis **signe** leurs certificats avec sa clé privée. Exemples : Let's Encrypt (gratuite), DigiCert, Sectigo, GlobalSign.
:::

Un certificat contient :

| Champ | Exemple | Rôle |
|---|---|---|
| sujet (*Subject*) | `CN = serveur.lan` | à qui appartient la clé (`CN` = *Common Name*) |
| noms alternatifs (*SAN*) | `DNS:serveur.lan, DNS:serveur` | tous les noms pour lesquels le certificat est valable |
| clé publique | 256 bits, courbe P-256 | la clé du serveur |
| émetteur (*Issuer*) | `CN = CA du labo` | la CA qui a signé |
| validité | du 5 déc. 2026 au 5 déc. 2027 | en dehors de ces dates, il est refusé |
| numéro de série | `58:bc:41:…` | unique chez cette CA |
| signature | `30:45:02:21:…` | la signature de la CA sur tout le reste |

Le navigateur vérifie la **signature** de la CA avec la clé publique de la CA. Si quelqu'un modifie un seul octet du certificat (par exemple pour y mettre sa propre clé publique), la signature ne correspond plus.

## La chaîne de confiance

Mais alors, comment le navigateur connaît-il la clé publique de la CA ? Elle est **déjà installée** sur ton ordinateur : ton système et ton navigateur sont livrés avec une liste d'environ 150 **CA racines** (*root CA*). Sur Debian, elles sont dans `/etc/ssl/certs/` (paquet `ca-certificates`).

En pratique, les CA racines ne signent pas directement les sites : elles signent des **CA intermédiaires**, qui signent les sites. La clé de la racine reste ainsi au coffre, hors ligne.

```text
  CA racine (ex. ISRG Root X1)        ← installée dans ton système : on lui fait confiance
        │ signe
        ▼
  CA intermédiaire (ex. Let's Encrypt R11)   ← envoyée par le serveur
        │ signe
        ▼
  certificat du site (www.exemple.fr)        ← envoyé par le serveur
```

Pour valider le certificat d'un site, le navigateur remonte la **chaîne** : chaque certificat est signé par le suivant, jusqu'à une racine qu'il connaît. Si un maillon manque, ou si une signature est fausse, il affiche une alerte.

:::definition Certificat auto-signé
Un certificat **auto-signé** est signé par sa **propre** clé : le sujet et l'émetteur sont identiques. C'est le cas de toutes les CA racines. Pour un site web, un certificat auto-signé déclenche une alerte : rien ne prouve qu'il n'a pas été fabriqué par un pirate.
:::

On appelle **PKI** (*Public Key Infrastructure*, infrastructure à clés publiques) tout l'ensemble : les CA, les certificats, les règles pour les délivrer et les révoquer.

## Créer une CA de labo

Pour comprendre, on va jouer les deux rôles : l'autorité de certification et le serveur. On travaille dans un dossier `~/pki`.

On utilise des clés à **courbe elliptique** P-256 (l'algorithme ECDSA) : elles sont rapides à créer, même dans le labo, et tous les navigateurs les acceptent.

```bash
mkdir ~/pki && cd ~/pki
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out ca.key
```

`ca.key` est la clé privée de la CA : **le** secret de toute la PKI. Qui la vole peut fabriquer des certificats pour n'importe quel site.

On crée ensuite le certificat **auto-signé** de la CA avec `openssl req -x509` :

```bash
openssl req -config /dev/null -x509 -new -key ca.key -days 3650 \
  -subj "/C=FR/O=IUT Labo/CN=CA du labo" \
  -addext basicConstraints=critical,CA:TRUE \
  -addext keyUsage=critical,keyCertSign,cRLSign \
  -out ca.crt
```

(Le `\` en fin de ligne permet de continuer la commande à la ligne suivante.)

| Option | Sens |
|---|---|
| `-x509 -new` | fabriquer directement un certificat (et non une demande) |
| `-key ca.key` | la clé à certifier, qui sert aussi à signer : auto-signé |
| `-days 3650` | valable 10 ans |
| `-subj "/C=FR/O=IUT Labo/CN=CA du labo"` | l'identité : pays (`C`), organisation (`O`), nom (`CN`) |
| `basicConstraints=critical,CA:TRUE` | « ce certificat est celui d'une CA » : il peut signer d'autres certificats |
| `keyUsage=…keyCertSign,cRLSign` | la clé sert à signer des certificats et des listes de révocation |
| `-config /dev/null` | dans le labo seulement : openssl n'y a pas de fichier de configuration |

:::note -config /dev/null
Sans cette option, le labo répond `Can't open "/tmp/vmbuild/ossl/ssl/openssl.cnf"` : openssl y a été compilé sans son fichier de configuration par défaut. Sur Debian, ce fichier existe (`/etc/ssl/openssl.cnf`) et l'option est inutile.
:::

Vérifions :

```bash
openssl x509 -in ca.crt -noout -subject -issuer -dates
```

```text
subject=C = FR, O = IUT Labo, CN = CA du labo
issuer=C = FR, O = IUT Labo, CN = CA du labo
notBefore=Dec  5 03:00:01 2026 GMT
notAfter=Dec  2 03:00:01 2036 GMT
```

Sujet et émetteur identiques : c'est bien un certificat auto-signé. Il est valable 10 ans (3650 jours, avec les années bissextiles on tombe le 2 décembre).

## Le certificat du serveur

### La demande de signature (CSR)

Le serveur crée **sa propre** clé. Elle ne quittera jamais le serveur : la CA n'en a pas besoin.

```bash
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out serveur.key
openssl req -config /dev/null -new -key serveur.key -subj "/C=FR/O=IUT Labo/CN=serveur.lan" -out serveur.csr
```

:::definition CSR
Une **demande de signature de certificat** (*Certificate Signing Request*, **CSR**) contient l'identité demandée et la clé **publique** du serveur, le tout signé par sa clé privée (pour prouver qu'il la possède). C'est ce fichier qu'on envoie à la CA.
:::

```bash
openssl req -config /dev/null -in serveur.csr -noout -subject -verify
```

```text
Certificate request self-signature verify OK
subject=C = FR, O = IUT Labo, CN = serveur.lan
```

### La CA signe

Les navigateurs modernes ne regardent plus le `CN` : ils exigent que le nom du site figure dans l'extension **SAN** (*Subject Alternative Name*). On l'écrit dans un petit fichier :

```bash
printf "subjectAltName=DNS:serveur.lan,DNS:serveur,IP:192.168.1.20\n" > serveur.ext
```

Puis la CA vérifie la demande et signe avec **sa** clé privée (`-CA`, `-CAkey`) :

```bash
openssl x509 -req -in serveur.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 365 -extfile serveur.ext -out serveur.crt
```

```text
Certificate request self-signature ok
subject=C = FR, O = IUT Labo, CN = serveur.lan
```

`-CAcreateserial` crée le fichier `ca.srl`, où la CA note le dernier numéro de série utilisé. On a maintenant :

```bash
ls
```

```text
ca.crt       ca.key       ca.srl       serveur.crt  serveur.csr  serveur.ext  serveur.key
```

| Fichier | Qui le garde | Secret ? |
|---|---|---|
| `ca.key` | la CA, au coffre | **oui, absolument** |
| `ca.crt` | tout le monde (installé dans les navigateurs) | non |
| `serveur.key` | le serveur | **oui** |
| `serveur.csr` | envoyé à la CA, puis inutile | non |
| `serveur.crt` | le serveur, qui l'envoie à chaque client | non |

## Lire un certificat : openssl x509 -text

```bash
openssl x509 -in serveur.crt -noout -text
```

```text
Certificate:
    Data:
        Version: 3 (0x2)
        Serial Number:
            58:bc:41:11:5d:b4:85:e7:81:d5:6f:85:b4:b9:8c:5e:3c:65:6b:b4
        Signature Algorithm: ecdsa-with-SHA256
        Issuer: C = FR, O = IUT Labo, CN = CA du labo
        Validity
            Not Before: Dec  5 03:00:03 2026 GMT
            Not After : Dec  5 03:00:03 2027 GMT
        Subject: C = FR, O = IUT Labo, CN = serveur.lan
        Subject Public Key Info:
            Public Key Algorithm: id-ecPublicKey
                Public-Key: (256 bit)
                pub:
                    04:28:1a:30:74:34:cb:4b:67:0d:e6:45:d2:be:03:
                    72:ed:44:a3:84:ec:ea:55:50:98:36:2e:0e:51:64:
                    05:f4:b7:48:e9:dc:79:5a:89:b4:90:cf:d2:e8:83:
                    3b:bd:b3:f3:7c:5e:56:5a:bd:fc:a1:6e:12:24:4a:
                    fb:94:5c:25:f8
                ASN1 OID: prime256v1
                NIST CURVE: P-256
        X509v3 extensions:
            X509v3 Subject Alternative Name:
                DNS:serveur.lan, DNS:serveur, IP Address:192.168.1.20
            X509v3 Subject Key Identifier:
                AC:D5:A4:38:2D:B9:01:BB:75:6A:70:D2:2E:7F:AD:09:5D:6A:18:EF
            X509v3 Authority Key Identifier:
                22:5B:3A:2C:7E:97:64:02:86:57:E2:9F:A0:3B:C0:2F:F8:39:24:32
    Signature Algorithm: ecdsa-with-SHA256
    Signature Value:
        30:45:02:21:00:89:cc:81:58:27:1b:c6:f8:4c:6f:08:49:f5:
        70:24:ec:aa:88:c5:b7:00:4d:6a:be:85:66:f9:c2:54:38:f5:
        a9:02:20:06:29:ba:91:1d:65:18:ee:88:3d:4b:b9:2b:00:8a:
        fb:90:3c:16:ca:f0:29:a0:13:eb:e9:38:e1:d7:48:23:a2
```

Tu retrouves tous les champs du tableau du début. Deux détails :

- `Version: 3` : X.509 version 3, celle qui permet les **extensions** (SAN, `CA:TRUE`…).
- `Authority Key Identifier` vaut `22:5B:3A:…`, l'identifiant de la clé de la CA : il désigne **quelle** clé a signé. Dans `ca.crt`, le `Subject Key Identifier` a la même valeur.

Les numéros, clés et signatures seront différents chez toi : tout est tiré au hasard.

## Vérifier un certificat

`openssl verify` remonte la chaîne. On lui indique la CA de confiance avec `-CAfile` :

```bash
openssl verify -CAfile ca.crt serveur.crt
```

```text
serveur.crt: OK
```

Sans la CA, openssl ne sait pas qui a signé, et refuse (suivent quelques lignes techniques sur le magasin de certificats vide du labo) :

```bash
openssl verify serveur.crt
```

```text
C = FR, O = IUT Labo, CN = serveur.lan
error 20 at 0 depth lookup: unable to get local issuer certificate
error serveur.crt: verification failed
```

L'erreur 20, « *unable to get local issuer certificate* », est celle qu'on rencontre le plus souvent en vrai : le serveur n'envoie pas sa CA intermédiaire, ou la CA n'est pas installée sur le client.

### L'empreinte d'un certificat

Comme pour un fichier, on peut calculer l'[empreinte](/cours/securite/01-bases/02-hachage) d'un certificat. C'est elle que les navigateurs affichent dans « Afficher le certificat » :

```bash
openssl x509 -in serveur.crt -noout -fingerprint -sha256
```

```text
sha256 Fingerprint=64:DB:BA:EC:3F:27:91:DA:17:B0:C9:67:C5:C9:7E:73:97:06:DF:DE:7B:9E:F3:63:AA:65:1E:FF:56:4D:A5:D3
```

## Expiration et révocation

Un certificat a une **date de fin**. Les CA publiques limitent leur durée à 200 jours au plus depuis mars 2026 (et cette limite doit descendre à 47 jours d'ici 2029). Let's Encrypt délivre des certificats de 90 jours, renouvelés automatiquement par un outil comme `certbot`. Un certificat expiré est l'une des pannes les plus courantes en production : le site est inaccessible pour tous les navigateurs du jour au lendemain.

:::tip Tester l'expiration
`openssl x509 -in serveur.crt -noout -checkend 2592000` répond `Certificate will not expire` (code 0) si le certificat est encore valable dans 30 jours (2 592 000 secondes), et `Certificate will expire` (code 1) sinon. Parfait pour un script lancé par [cron](/cours/linux/04-scripts-admin/03-cron-journaux).
:::

Et si la clé privée d'un serveur est volée avant la date de fin ? La CA **révoque** le certificat : elle le met sur une liste noire publique, la **CRL** (*Certificate Revocation List*), ou le signale via le protocole **OCSP**, que le navigateur peut interroger.

## Récapitulatif

| Notion | À retenir |
|---|---|
| certificat X.509 | clé publique + identité + validité, signés par une CA |
| CA racine | auto-signée, préinstallée dans le système et les navigateurs |
| chaîne de confiance | site ← intermédiaire ← racine connue |
| SAN | les noms pour lesquels le certificat est valable (obligatoire) |
| CSR | la demande : identité + clé publique, envoyée à la CA |
| créer une CA | `openssl req -x509 -new -key ca.key … -addext basicConstraints=critical,CA:TRUE` |
| signer | `openssl x509 -req -in x.csr -CA ca.crt -CAkey ca.key -extfile x.ext -out x.crt` |
| lire | `openssl x509 -in x.crt -noout -text` (ou `-subject -issuer -dates`) |
| vérifier | `openssl verify -CAfile ca.crt x.crt` |
| révocation | CRL ou OCSP, quand une clé privée est compromise |

## TP

:::labo TP : ta propre autorité de certification
Tu vas créer une CA à ton nom, puis certifier un site `www.labo.lan`. Travaille dans `~/pki`. Pense à `-config /dev/null` pour `openssl req`.

@setup rm -rf /home/etudiant/pki
- [ ] Dans `~/pki`, crée la clé `ca.key` (P-256) et le certificat **auto-signé** `ca.crt` d'une CA nommée `CN=CA de etudiant`, avec l'extension `CA:TRUE` | f=/home/etudiant/pki/ca.crt; openssl x509 -in $f -noout -subject | grep -q 'CN = CA de etudiant' && openssl x509 -in $f -noout -text | grep -q 'CA:TRUE' && openssl verify -CAfile $f $f
- [ ] Crée la clé `web.key` et la demande `web.csr` pour le nom `CN=www.labo.lan` | openssl req -config /dev/null -in /home/etudiant/pki/web.csr -noout -subject -verify 2>&1 | grep -q 'CN = www.labo.lan'
- [ ] Signe la demande avec ta CA : `web.crt`, valable **90 jours**, avec le nom alternatif `DNS:www.labo.lan` | cd /home/etudiant/pki && openssl verify -CAfile ca.crt web.crt && openssl x509 -in web.crt -noout -text | grep -q 'DNS:www.labo.lan' && openssl x509 -in web.crt -noout -checkend $((89*86400)) && ! openssl x509 -in web.crt -noout -checkend $((91*86400))
- [ ] Écris dans `~/pki/empreinte.txt` l'empreinte SHA-256 de `web.crt` | grep -qF "$(openssl x509 -in /home/etudiant/pki/web.crt -noout -fingerprint -sha256 | cut -d= -f2)" /home/etudiant/pki/empreinte.txt
:::

:::details Coup de pouce
Reprends les commandes de la leçon dans l'ordre : `genpkey` pour la CA, `req -x509 -new` pour son certificat, `genpkey` et `req -new` pour le site, un fichier `.ext` pour le SAN, puis `x509 -req … -days 90`.
:::

## QCM

:::quiz Teste-toi
? Que contient un certificat ? (plusieurs réponses)
- [x] Une clé publique
- [x] L'identité du propriétaire (sujet)
- [x] La signature d'une autorité de certification
- [ ] La clé privée du serveur
> La clé privée ne quitte jamais le serveur ; le certificat, lui, est public.

? Comment ton navigateur connaît-il la clé publique des CA racines ?
- [ ] Il la télécharge sur le site visité
- [x] Elle est préinstallée dans le système ou le navigateur
- [ ] Il la demande au DNS
> Si elle venait du site visité, un pirate pourrait envoyer la sienne.

? Dans un certificat auto-signé…
- [ ] il n'y a pas de signature
- [x] le sujet et l'émetteur sont identiques
- [ ] la date de validité est infinie
> La clé du certificat a servi à le signer. C'est normal pour une racine, suspect pour un site.

? Qu'envoie-t-on à la CA pour obtenir un certificat ?
- [ ] La clé privée du serveur
- [x] Une CSR : l'identité et la clé publique, signées par la clé privée
- [ ] Le fichier `ca.key`
> La CA n'a jamais besoin de la clé privée du serveur.

? `openssl verify serveur.crt` répond `unable to get local issuer certificate`. Que manque-t-il ?
- [ ] La clé privée du serveur
- [x] Le certificat de la CA qui a signé (option `-CAfile`)
- [ ] Le fichier `.csr`
> openssl ne trouve pas l'émetteur dans les CA qu'il connaît.

? Quel fichier faut-il protéger à tout prix ?
- [ ] `ca.crt`
- [x] `ca.key`
- [ ] `serveur.csr`
> Avec la clé privée de la CA, on peut fabriquer un certificat valide pour n'importe quel nom.

? Un navigateur moderne cherche le nom du site…
- [ ] uniquement dans le `CN`
- [x] dans l'extension SAN (*Subject Alternative Name*)
- [ ] dans le numéro de série
> Un certificat sans SAN est refusé par Chrome et Firefox.
:::

## Exercices

:::exercise
1. Dans le certificat de la leçon, quelles sont les dates de début et de fin de validité ? Pour quels noms est-il valable ?
2. Pourquoi la CA signe-t-elle avec `ca.key` et non avec `serveur.key` ?
3. Tu ouvres `https://192.168.1.20` avec le certificat de la leçon. Le nom est-il accepté ? Et `https://www.serveur.lan` ?
4. Un pirate récupère `serveur.crt` (il est public). Peut-il se faire passer pour `serveur.lan` ? Et s'il récupère `serveur.key` ?
5. Écris la commande qui affiche uniquement l'émetteur et la date de fin de `serveur.crt`.
6. Ton entreprise installe sa propre CA racine sur tous les postes. Quel pouvoir cela lui donne-t-il sur les connexions HTTPS des employés ?
:::

:::details Solutions
1. Du 5 décembre 2026 au 5 décembre 2027 (`-days 365`). Il est valable pour `serveur.lan`, `serveur` et l'adresse IP `192.168.1.20` (extension SAN).
2. C'est la **CA** qui atteste. Les clients vérifient la signature avec la clé publique de la CA (dans `ca.crt`), qu'ils connaissent. Une signature faite avec `serveur.key` ne prouverait rien : n'importe qui peut signer avec sa propre clé.
3. `192.168.1.20` : oui, l'IP est dans le SAN. `www.serveur.lan` : non, ce nom n'y est pas ; le navigateur affiche une erreur de nom (il faudrait `DNS:www.serveur.lan` ou `DNS:*.serveur.lan`).
4. Avec `serveur.crt` seul : non, il ne peut pas prouver qu'il possède la clé privée correspondante (la poignée de main TLS l'exige). Avec `serveur.key` : oui, il peut usurper le serveur. Il faut alors **révoquer** le certificat et en refaire un avec une nouvelle clé.
5. `openssl x509 -in serveur.crt -noout -issuer -enddate` (`-dates` affiche les deux dates).
6. Elle peut fabriquer un certificat valide pour **n'importe quel** site (google.com, ta banque…). Un boîtier sur le réseau peut alors déchiffrer, inspecter et rechiffrer tout le trafic HTTPS sans alerte : c'est l'« inspection TLS » de certains pare-feu d'entreprise. C'est légal sur un poste professionnel, mais cela montre que la confiance repose entièrement sur la liste des CA installées.
:::
