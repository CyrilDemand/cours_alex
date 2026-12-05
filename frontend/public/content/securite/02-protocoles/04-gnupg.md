## Chiffrer et signer sans serveur

TLS protège une **connexion** : le serveur web et ton navigateur, pendant qu'ils se parlent. Mais comment envoyer un fichier chiffré par mail, ou publier un logiciel avec une signature que chacun pourra vérifier dans dix ans ? Il faut protéger le **fichier lui-même**.

C'est le rôle d'**OpenPGP**.

:::definition OpenPGP et GnuPG
**OpenPGP** est un standard pour chiffrer et signer des fichiers et des mails avec des paires de clés. Il vient du logiciel **PGP** (*Pretty Good Privacy*), créé par Phil Zimmermann en 1991. **GnuPG** (*GNU Privacy Guard*, commande `gpg`) est l'implémentation libre d'OpenPGP, installée sur presque toutes les distributions Linux.
:::

Tu utilises GnuPG sans le savoir : chaque fois que tu fais `apt update`, `apt` vérifie avec GnuPG que la liste des paquets est bien **signée** par Debian (les clés de confiance sont dans `/usr/share/keyrings/` et `/etc/apt/trusted.gpg.d/`). Un miroir piraté ne peut pas te faire installer un paquet modifié.

:::warning GnuPG n'est pas dans le labo
Le labo n'a pas `gpg`. Les commandes de cette leçon sont à essayer sur une Debian ou une Ubuntu (`sudo apt install gnupg`, souvent déjà installé). On ne recopie pas leurs sorties ici : elles dépendent de tes clés. À la fin, le TP refait la même démarche dans le labo avec `openssl`, que tu connais.
:::

## Le trousseau de clés

GnuPG range tes clés dans un **trousseau** (*keyring*), dans le dossier `~/.gnupg/`. On y trouve ta paire de clés et les clés publiques de tes correspondants.

:::details-open Sur Debian : créer et lister ses clés
```bash
gpg --full-generate-key                              # crée une paire, en posant des questions
gpg --quick-generate-key "Alice Martin <alice@exemple.fr>"   # version rapide, réglages par défaut
gpg --list-keys                                      # les clés publiques du trousseau
gpg --list-secret-keys                               # tes clés privées
gpg --fingerprint alice@exemple.fr                   # l'empreinte d'une clé
```
:::

Ce que GnuPG te demande à la création :

| Question | Réponse conseillée |
|---|---|
| type de clé | celui par défaut (Ed25519 pour signer, Curve25519 pour chiffrer, sur les versions récentes) |
| date d'expiration | 1 ou 2 ans : on la prolonge tant qu'on garde la clé ; une clé perdue finit par expirer |
| identité | ton nom et ton adresse mail : c'est l'**identifiant utilisateur** (*user ID*) |
| phrase de passe | longue : elle chiffre ta clé privée sur le disque |

Une clé OpenPGP est identifiée par son **empreinte** : 40 chiffres hexadécimaux (un SHA-1 de la clé publique). On cite parfois seulement ses 16 derniers chiffres, l'**ID long** de la clé.

:::tip Le certificat de révocation
GnuPG crée automatiquement un **certificat de révocation** dans `~/.gnupg/openpgp-revocs.d/`. Si ta clé privée est volée, ou si tu oublies ta phrase de passe, tu publies ce certificat : tout le monde saura que ta clé n'est plus valable. Garde-en une copie hors de ton ordinateur (clé USB, papier). On peut aussi en créer un avec `gpg --output revocation.asc --gen-revoke alice@exemple.fr`.
:::

## Échanger les clés publiques

Pour t'écrire, Bob a besoin de ta clé **publique**. Tu l'exportes en texte (`--armor` : format ASCII, qu'on peut coller dans un mail), il l'importe :

:::details-open Sur Debian : exporter et importer
```bash
gpg --armor --export alice@exemple.fr > alice.asc    # Alice exporte sa clé publique
gpg --import alice.asc                               # Bob l'importe dans son trousseau
gpg --fingerprint alice@exemple.fr                   # Bob affiche l'empreinte… et la vérifie avec Alice
```
:::

On peut aussi publier sa clé sur un **serveur de clés** (`keys.openpgp.org`) ou sur son propre domaine (WKD).

Le problème de la [leçon sur l'asymétrique](/cours/securite/01-bases/05-chiffrement-asymetrique#le-maillon-faible-a-qui-est-cette-cle) revient : cette clé est-elle **vraiment** celle d'Alice ? N'importe qui peut créer une clé au nom d'« Alice Martin » et la publier. Bob doit **vérifier l'empreinte** avec Alice par un autre canal : de vive voix, au téléphone, sur sa carte de visite.

## Chiffrer un fichier

GnuPG fait du [chiffrement hybride](/cours/securite/01-bases/05-chiffrement-asymetrique#le-chiffrement-hybride) : il tire une clé AES au hasard, chiffre le fichier avec, puis chiffre cette clé avec la clé publique de chaque destinataire.

:::details-open Sur Debian : chiffrer et déchiffrer
```bash
gpg --encrypt --recipient bob@exemple.fr rapport.pdf          # crée rapport.pdf.gpg, pour Bob
gpg --encrypt --recipient bob@exemple.fr --recipient alice@exemple.fr rapport.pdf   # pour Bob et Alice
gpg --decrypt rapport.pdf.gpg > rapport.pdf                   # Bob déchiffre avec sa clé privée
gpg --symmetric notes.txt                                     # chiffrement symétrique, par mot de passe : notes.txt.gpg
```
:::

- Avec `--armor`, le résultat est en texte (`.asc`) au lieu de binaire (`.gpg`).
- Pense à t'ajouter toi-même comme destinataire (`--recipient` avec ton adresse) : sinon, tu ne pourras plus relire ce que tu as envoyé.
- `--symmetric` ne demande aucune clé : c'est l'équivalent de `openssl enc` vu dans la leçon sur le [chiffrement symétrique](/cours/securite/01-bases/04-chiffrement-symetrique).

## Signer un fichier

Pour signer, GnuPG utilise ta clé **privée** ; chacun vérifie avec ta clé **publique**.

| Commande (Debian) | Résultat |
|---|---|
| `gpg --detach-sign --armor programme.tar.gz` | une signature à part, `programme.tar.gz.asc` ; le fichier reste intact |
| `gpg --clearsign message.txt` | `message.txt.asc` : le texte lisible, entouré de sa signature |
| `gpg --sign document.pdf` | `document.pdf.gpg` : document et signature empaquetés ensemble |
| `gpg --verify programme.tar.gz.asc programme.tar.gz` | vérifie une signature détachée |

À la vérification, `gpg` affiche `Good signature from "Alice Martin <alice@exemple.fr>"` si tout va bien, et `BAD signature` si le fichier a été modifié. Il ajoute un avertissement tant que tu n'as pas indiqué que tu fais confiance à cette clé : c'est la toile de confiance.

:::tip Signer et chiffrer
On combine souvent les deux : `gpg --sign --encrypt --recipient bob@exemple.fr contrat.pdf`. Bob sait alors que seul lui peut lire le contrat (chiffré), **et** qu'il vient bien d'Alice (signé).
:::

## La toile de confiance

Les certificats X.509 reposent sur des [autorités de certification](/cours/securite/02-protocoles/01-certificats) : une hiérarchie, avec des racines préinstallées. OpenPGP fait autrement : **chacun** peut certifier la clé d'un autre en la **signant**.

1. Tu rencontres Bob, tu vérifies son identité et l'empreinte de sa clé.
2. Tu signes sa clé : `gpg --sign-key bob@exemple.fr`, puis tu lui renvoies.
3. Quelqu'un qui te fait confiance, et qui reçoit la clé de Bob signée par toi, peut faire confiance à la clé de Bob.

C'est la **toile de confiance** (*web of trust*) : un réseau de signatures croisées, sans autorité centrale. Les développeurs se retrouvent parfois dans des « *key signing parties* » pour vérifier leurs identités et signer leurs clés.

| | X.509 (TLS) | OpenPGP (GnuPG) |
|---|---|---|
| qui certifie ? | une autorité de certification | n'importe quel utilisateur |
| structure | hiérarchie (racine → intermédiaire → site) | toile de signatures croisées |
| point de départ de la confiance | ~150 CA préinstallées | les clés que tu as vérifiées toi-même |
| usage principal | sites web, serveurs | mails, fichiers, paquets logiciels |

:::info Et les mails chiffrés aujourd'hui ?
Chiffrer ses mails avec GnuPG marche (Thunderbird le gère directement), mais reste peu répandu : il faut que ton correspondant ait une clé, et le sujet du mail n'est pas chiffré. Pour discuter, les messageries comme Signal font du chiffrement **de bout en bout** automatiquement. GnuPG reste incontournable pour **signer** des logiciels, des paquets et des commits Git (`git commit -S`).
:::

## Vérifier un logiciel téléchargé

Tu télécharges l'image d'installation de Debian (un fichier `.iso`). Dans la leçon sur le [hachage](/cours/securite/01-bases/02-hachage#verifier-un-telechargement), on a vu qu'il fallait vérifier son empreinte avec le fichier `SHA256SUMS`. Mais si le site a été piraté, `SHA256SUMS` a pu être remplacé lui aussi.

C'est pourquoi Debian publie aussi `SHA256SUMS.sign` : la **signature** GnuPG de `SHA256SUMS`, faite avec la clé de l'équipe Debian. Le pirate ne peut pas la refaire.

:::details-open Sur Debian : vérifier une image ISO
```bash
gpg --verify SHA256SUMS.sign SHA256SUMS      # 1. la liste d'empreintes est-elle signée par Debian ?
sha256sum -c --ignore-missing SHA256SUMS     # 2. mon .iso a-t-il la bonne empreinte ?
```
Avant l'étape 1, il faut avoir importé la clé de signature de Debian, et vérifié son empreinte avec celle publiée sur `debian.org/CD/verify`.
:::

La chaîne de confiance est : **clé Debian** (vérifiée une fois) → signe `SHA256SUMS` → contient l'empreinte de l'**ISO**. Il suffit de faire confiance à une seule clé pour vérifier tous les fichiers.

## Récapitulatif

| Notion | À retenir |
|---|---|
| OpenPGP / GnuPG | standard et outil pour chiffrer et signer des fichiers et des mails |
| trousseau | `~/.gnupg/` ; `gpg --list-keys`, `--list-secret-keys` |
| créer | `gpg --full-generate-key` (expiration, phrase de passe) |
| échanger | `--armor --export`, `--import`, puis vérifier l'**empreinte** |
| chiffrer | `gpg --encrypt --recipient …` (hybride) ; `--symmetric` (mot de passe) |
| signer | `--detach-sign`, `--clearsign` ; vérifier avec `--verify` |
| révocation | certificat à garder à part, pour invalider une clé perdue ou volée |
| toile de confiance | les utilisateurs signent les clés des uns des autres |
| logiciel | signature de `SHA256SUMS`, puis `sha256sum -c` |

## TP

:::labo TP : quel miroir croire ?
Le logiciel que tu veux installer est proposé sur deux **miroirs** (des copies du site de l'éditeur) : `~/telechargement/miroir1` et `~/telechargement/miroir2`. Chacun contient `logiciel.tar.gz`, `SHA256SUMS` et `SHA256SUMS.sig`. L'un des miroirs a été piraté. La clé publique Ed25519 de l'éditeur, que tu as vérifiée auparavant, est `~/telechargement/editeur.pub`. On fait comme GnuPG, mais avec `openssl`.

@setup rm -rf /home/etudiant/telechargement /home/etudiant/miroir.txt /home/etudiant/logiciel.tar.gz
@setup mkdir -p /home/etudiant/telechargement/miroir1 /home/etudiant/telechargement/miroir2 && cd /home/etudiant/telechargement && openssl genpkey -algorithm ed25519 -out /root/editeur.key && openssl pkey -in /root/editeur.key -pubout -out editeur.pub
@setup cd /home/etudiant/telechargement/miroir2 && head -c 3000 /dev/urandom > logiciel.tar.gz && sha256sum logiciel.tar.gz > SHA256SUMS && openssl pkeyutl -sign -inkey /root/editeur.key -rawin -in SHA256SUMS -out SHA256SUMS.sig
@setup cd /home/etudiant/telechargement/miroir1 && cp ../miroir2/SHA256SUMS.sig . && head -c 3000 /dev/urandom > logiciel.tar.gz && sha256sum logiciel.tar.gz > SHA256SUMS && chown -R etudiant:etudiant /home/etudiant/telechargement
- [ ] Vérifie la signature de `SHA256SUMS` sur chaque miroir, et écris dans `~/miroir.txt` le nom du miroir authentique (`miroir1` ou `miroir2`) | [ "$(tr -d ' \n' < /home/etudiant/miroir.txt)" = miroir2 ]
- [ ] Vérifie l'empreinte de `logiciel.tar.gz` sur le bon miroir, puis copie ce fichier dans `~/logiciel.tar.gz` | cmp -s /home/etudiant/logiciel.tar.gz /home/etudiant/telechargement/miroir2/logiciel.tar.gz
:::

:::details Coup de pouce
- Signature : `openssl pkeyutl -verify -pubin -inkey ../editeur.pub -rawin -in SHA256SUMS -sigfile SHA256SUMS.sig`, dans chaque dossier.
- Empreinte : `sha256sum -c SHA256SUMS`, dans le dossier du miroir. Essaie-le aussi sur le miroir piraté : que constates-tu ?
:::

## QCM

:::quiz Teste-toi
? Qu'est-ce que GnuPG ?
- [ ] Un serveur de mail chiffré
- [x] Une implémentation libre du standard OpenPGP, pour chiffrer et signer
- [ ] Une autorité de certification
> La commande est `gpg`.

? Pour chiffrer un fichier pour Bob avec `gpg --encrypt`, il te faut…
- [ ] la clé privée de Bob
- [x] la clé publique de Bob
- [ ] ta clé publique uniquement
> Seul Bob pourra déchiffrer, avec sa clé privée.

? Tu importes une clé « Alice Martin » trouvée sur un serveur de clés. Que dois-tu faire avant de t'y fier ?
- [ ] Rien, le serveur de clés a vérifié son identité
- [x] Vérifier son empreinte avec Alice par un autre moyen
- [ ] La signer immédiatement
> N'importe qui peut publier une clé avec n'importe quel nom.

? Dans la toile de confiance d'OpenPGP, qui certifie les clés ?
- [ ] Uniquement les autorités de certification
- [x] Les utilisateurs eux-mêmes, en signant les clés des autres
- [ ] Le serveur de clés
> C'est la différence principale avec X.509.

? À quoi sert le certificat de révocation ?
- [ ] À renouveler la date d'expiration
- [x] À annoncer publiquement qu'une clé ne doit plus être utilisée (perdue ou volée)
- [ ] À récupérer une phrase de passe oubliée
> À créer dès la génération de la clé et à garder en lieu sûr.

? Un pirate remplace l'ISO **et** le fichier `SHA256SUMS` sur un miroir. Qu'est-ce qui le trahit ?
- [ ] `sha256sum -c`
- [x] La signature GnuPG de `SHA256SUMS`, qu'il ne peut pas refaire sans la clé privée de l'éditeur
- [ ] La taille du fichier
> `sha256sum -c` répond OK : il a recalculé les empreintes de ses fichiers.
:::

## Exercices

:::exercise
1. Quelle commande `gpg` utilises-tu pour : (a) chiffrer `bilan.ods` pour `chef@exemple.fr` ; (b) signer `annonce.txt` en gardant le texte lisible ; (c) vérifier `outil.tar.gz` avec sa signature `outil.tar.gz.asc` ?
2. Tu as chiffré un fichier pour Bob seulement, et tu as effacé l'original. Peux-tu le relire ? Comment l'éviter ?
3. Pourquoi est-il conseillé de mettre une date d'expiration à sa clé ?
4. Dans le TP, `sha256sum -c` répond `logiciel.tar.gz: OK` sur les **deux** miroirs. Pourquoi ? Qu'est-ce que cela montre ?
5. Compare la façon dont ton navigateur fait confiance à `https://www.debian.org` et dont `apt` fait confiance aux paquets Debian.
:::

:::details Solutions
1. (a) `gpg --encrypt --recipient chef@exemple.fr bilan.ods` ; (b) `gpg --clearsign annonce.txt` ; (c) `gpg --verify outil.tar.gz.asc outil.tar.gz`.
2. Non : il est chiffré avec la clé publique de Bob, seule sa clé privée l'ouvre. Il fallait t'ajouter comme destinataire : `--recipient bob@exemple.fr --recipient moi@exemple.fr` (ou régler `encrypt-to` dans `~/.gnupg/gpg.conf`).
3. Si tu perds ta clé privée **et** ton certificat de révocation, la clé resterait valable pour toujours aux yeux des autres. Avec une expiration, elle finit par ne plus être utilisée. Tant que tu as la clé, tu peux repousser la date.
4. Le pirate a placé son propre `logiciel.tar.gz` et recalculé `SHA256SUMS` : les empreintes correspondent à **ses** fichiers. `sha256sum -c` vérifie la cohérence, pas l'origine. Seule la signature, faite avec la clé privée de l'éditeur, prouve l'origine.
5. Le navigateur fait confiance au certificat du site parce qu'il est signé par une CA préinstallée (X.509, TLS) : cela protège la **connexion**. `apt` vérifie la signature GnuPG des listes de paquets avec la clé Debian installée sur ton système : cela protège les **fichiers**, même téléchargés depuis un miroir inconnu ou en HTTP.
:::
