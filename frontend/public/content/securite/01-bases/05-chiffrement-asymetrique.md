## Deux clés au lieu d'une

Avec le [chiffrement symétrique](/cours/securite/01-bases/04-chiffrement-symetrique), Alice et Bob doivent partager une clé secrète **avant** de se parler. Sur Internet, c'est impossible : ton navigateur n'a jamais rencontré le serveur de ta banque.

L'idée du **chiffrement asymétrique** : un **cadenas** et sa **clé**.

- Bob achète un cadenas et sa clé. Il distribue des cadenas **ouverts** à tout le monde : ce n'est pas un secret.
- Alice met son message dans une boîte et la ferme avec un cadenas de Bob. Fermer, tout le monde sait faire.
- Seul Bob, qui a gardé la clé, peut **ouvrir** la boîte. Même Alice ne peut plus l'ouvrir.

:::definition Clé publique, clé privée
En **cryptographie asymétrique**, chaque personne a une **paire de clés** liées mathématiquement :

- la **clé publique** (le cadenas) est distribuée à tout le monde ;
- la **clé privée** (la clé du cadenas) ne quitte **jamais** son propriétaire.

On ne peut pas retrouver la clé privée à partir de la clé publique.
:::

Tu as déjà utilisé une paire de clés pour [te connecter en SSH sans mot de passe](/cours/linux/04-scripts-admin/04-ssh#l-authentification-par-cle). Voyons ce qu'on peut en faire d'autre.

## RSA : générer une paire de clés

**RSA** (Rivest, Shamir, Adleman, 1977) est le plus ancien algorithme asymétrique encore utilisé. Sa sécurité repose sur un problème difficile : retrouver deux grands nombres premiers à partir de leur produit. Une clé RSA fait aujourd'hui **2048 bits** au minimum (3072 ou 4096 pour une clé qui doit durer).

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out alice.key
```

Pendant le calcul, openssl affiche des lignes de `.` et de `+` : il tire des nombres au hasard et teste s'ils sont premiers. Dans le labo, la VM est lente : compte une vingtaine de secondes (`time` a mesuré `real 0m21.402s`). Sur un vrai PC, c'est moins d'une seconde.

Le fichier `alice.key` contient la clé **privée**, codée en base64 entre deux lignes de repère (c'est le format **PEM**) :

```bash
head -3 alice.key
```

```text
-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCt0ua0S2s2cW7K
tYCK6B5i+7vpZo/HADijyrgmGsZ3EjWAwAb1AzvZXnBWSLeoVE50KznJUoPDOM9j
```

On en **extrait** la clé publique avec `openssl pkey -pubout` :

```bash
openssl pkey -in alice.key -pubout -out alice.pub
cat alice.pub
```

```text
-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEArdLmtEtrNnFuyrWAiuge
Yvu76WaPxwA4o8q4JhrGdxI1gMAG9QM72V5wVki3qFROdCs5yVKDwzjPY2sdrJSx
mw/IXlNA28RNNSfwTBsnvlun9WZOiwzgwsQpqbqyvxgfEVRr5b/ly8buiOxdc2Om
OxUIK9cnN0LkLGCFKrGj4gcucH8DCcwB6okV5Su8TMMSUQqHm+r9InHbQirzvHm5
cR3Ocwbd1pmCHhaVWi/IINp2LfgZ9U0ciKvsfAGXnp5D9Qc58RUG/3e7prra96ga
hVntZv6v5W0PgRDx6DANpjr73mYmbNBETyvZVy+XEm6ObdFv+13bwLjxP9ygoXIU
MwIDAQAB
-----END PUBLIC KEY-----
```

Tes clés seront différentes : elles sont tirées au hasard. Regarde les droits :

```bash
ls -l alice.key alice.pub
```

```text
-rw-------    1 etudiant etudiant      1704 Dec  5 02:58 alice.key
-rw-r--r--    1 etudiant etudiant       451 Dec  5 02:58 alice.pub
```

openssl a créé la clé privée en `rw-------` (600) : toi seul peux la lire (voir [les droits](/cours/linux/02-utilisateurs-droits/02-droits-rwx)). La clé publique, elle, peut être lue par tous.

`openssl pkey -text` affiche le contenu mathématique de la clé. Pour la clé publique, ce sont deux nombres : le **module** (le produit des deux nombres premiers, 2048 bits) et l'**exposant** :

```bash
openssl pkey -pubin -in alice.pub -text -noout | head -2
openssl pkey -pubin -in alice.pub -text -noout | tail -1
```

```text
Public-Key: (2048 bit)
Modulus:
Exponent: 65537 (0x10001)
```

## Chiffrer pour quelqu'un

Bob veut envoyer un secret à Alice. Il prend la clé **publique** d'Alice (`-pubin` : la clé donnée est publique) :

```bash
printf "Le code est 4812\n" > secret.txt
openssl pkeyutl -encrypt -pubin -inkey alice.pub -in secret.txt -out secret.enc
ls -l secret.enc
```

```text
-rw-r--r--    1 etudiant etudiant       256 Dec  5 02:58 secret.enc
```

Le chiffré fait **256 octets**, soit 2048 bits : la taille de la clé, quel que soit le message. Seule Alice, avec sa clé **privée**, peut le déchiffrer :

```bash
openssl pkeyutl -decrypt -inkey alice.key -in secret.enc
```

```text
Le code est 4812
```

Avec une autre clé privée, c'est un échec. Crée une seconde paire, `bob.key`, et essaie :

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out bob.key
openssl pkeyutl -decrypt -inkey bob.key -in secret.enc
```

```text
Public Key operation error
00000000:error:0200009F:rsa routines:RSA_padding_check_PKCS1_type_2:pkcs decoding error:crypto/rsa/rsa_pk1.c:269:
00000000:error:02000072:rsa routines:rsa_ossl_private_decrypt:padding check failed:crypto/rsa/rsa_ossl.c:499:
```

:::note Pourquoi chiffrer deux fois ne donne pas le même résultat
RSA ajoute des octets **aléatoires** au message avant de le chiffrer (le *padding*). Chiffrer deux fois le même secret donne deux résultats différents (`cmp` répond `differ: char 1`). Sans cela, un espion pourrait chiffrer « oui » et « non » avec la clé publique et comparer avec ce qu'il a intercepté.
:::

RSA ne chiffre que des messages **plus petits que la clé** : environ 245 octets pour une clé de 2048 bits. Avec un fichier de 300 octets :

```bash
head -c 300 /dev/zero > gros.bin
openssl pkeyutl -encrypt -pubin -inkey alice.pub -in gros.bin -out gros.enc
```

```text
Public Key operation error
00000000:error:0200006E:rsa routines:ossl_rsa_padding_add_PKCS1_type_2_ex:data too large for key size:crypto/rsa/rsa_pk1.c:129:
```

Et il est des centaines de fois plus lent qu'AES. On verra plus bas comment on contourne ces deux limites.

## Signer : prouver qui a écrit

Retournons les rôles des clés. Alice veut prouver qu'elle est bien l'auteure d'un contrat :

1. Elle calcule l'[empreinte](/cours/securite/01-bases/02-hachage) du contrat.
2. Elle chiffre cette empreinte avec sa clé **privée** : c'est la **signature**.
3. N'importe qui vérifie avec la clé **publique** d'Alice que la signature correspond bien à l'empreinte du contrat.

:::definition Signature numérique
Une **signature numérique** est calculée à partir d'un document et d'une **clé privée**. Tout le monde peut la vérifier avec la **clé publique** correspondante. Elle garantit :

- l'**intégrité** : le document n'a pas changé depuis la signature ;
- l'**authenticité** : il a été signé par le détenteur de la clé privée ;
- la **non-répudiation** : le signataire ne peut pas nier, lui seul a la clé privée.
:::

Avec RSA, `openssl dgst` fait le hachage et la signature en une commande :

```bash
printf "Je dois 50 euros a Bob.\n" > contrat.txt
openssl dgst -sha256 -sign alice.key -out contrat.sig contrat.txt
openssl dgst -sha256 -verify alice.pub -signature contrat.sig contrat.txt
```

```text
Verified OK
```

Bob modifie le contrat à son avantage :

```bash
sed -i s/50/500/ contrat.txt
openssl dgst -sha256 -verify alice.pub -signature contrat.sig contrat.txt; echo "code $?"
```

```text
Verification failure
00000000:error:02000068:rsa routines:ossl_rsa_verify:bad signature:crypto/rsa/rsa_sign.c:430:
00000000:error:1C880004:Provider routines:rsa_verify:RSA lib:providers/implementations/signature/rsa_sig.c:774:
code 1
```

Un seul caractère a changé : l'empreinte n'est plus la même, la signature ne correspond plus. Et Bob ne peut pas refaire une signature valide : il n'a pas la clé privée d'Alice.

:::warning Chiffrer et signer, ce n'est pas la même clé
| Je veux… | J'utilise la clé… | de qui ? |
|---|---|---|
| **chiffrer** un message pour Alice | **publique** | d'Alice (le destinataire) |
| **déchiffrer** un message reçu | **privée** | la mienne |
| **signer** un document | **privée** | la mienne |
| **vérifier** une signature d'Alice | **publique** | d'Alice (l'auteure) |

Moyen mnémotechnique : ce que **tout le monde** doit pouvoir faire (chiffrer pour quelqu'un, vérifier) se fait avec la clé publique.
:::

## Ed25519 : des clés modernes et courtes

Les clés RSA sont longues et lentes à créer. Les algorithmes à **courbes elliptiques** offrent la même sécurité avec des clés bien plus courtes. Le plus utilisé pour signer est **Ed25519** (c'est aussi le type des clés SSH du labo).

```bash
time openssl genpkey -algorithm ed25519 -out alice-ed.key
```

```text
real	0m0.547s
user	0m0.493s
sys	0m0.047s
```

Une demi-seconde, au lieu de vingt. Et la clé tient sur une ligne :

```bash
cat alice-ed.key
openssl pkey -in alice-ed.key -pubout -out alice-ed.pub
cat alice-ed.pub
```

```text
-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIPQ6Bi7DBJclxThMwpL9oJcnyNPxFUX0s8gplNvphNy7
-----END PRIVATE KEY-----
-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAuklilsqppsMc8HQWHdyRZhhyfdxVW6VeiDlcub+B7Zo=
-----END PUBLIC KEY-----
```

Avec Ed25519, on signe avec `openssl pkeyutl` et l'option `-rawin` (l'algorithme hache lui-même le fichier entier) :

```bash
printf "Je dois 50 euros a Bob.\n" > contrat.txt
openssl pkeyutl -sign -inkey alice-ed.key -rawin -in contrat.txt -out contrat.sig
ls -l contrat.sig
openssl pkeyutl -verify -pubin -inkey alice-ed.pub -rawin -in contrat.txt -sigfile contrat.sig
```

```text
-rw-r--r--    1 etudiant etudiant        64 Dec  5 02:58 contrat.sig
Signature Verified Successfully
```

La signature fait 64 octets (contre 256 pour RSA-2048). Après modification du contrat :

```bash
sed -i s/50/500/ contrat.txt
openssl pkeyutl -verify -pubin -inkey alice-ed.pub -rawin -in contrat.txt -sigfile contrat.sig
echo $?
```

```text
Signature Verification Failure
1
```

| | RSA 2048 | Ed25519 |
|---|---|---|
| taille de la clé publique | 2048 bits | 256 bits |
| taille d'une signature | 256 octets | 64 octets |
| création de la clé dans le labo | environ 20 s | moins d'1 s |
| chiffrer avec `pkeyutl -encrypt` | oui | non (signature seulement) |

## L'échange de clés Diffie-Hellman

Il existe une autre façon de résoudre le partage de clé : la **fabriquer à deux**, en public, sans jamais l'envoyer. C'est l'échange de clés de **Diffie et Hellman** (1976).

L'image classique, avec des pots de peinture (mélanger est facile, « dé-mélanger » est impossible) :

```text
          Alice                     en public                     Bob
  couleur secrète : rouge                                 couleur secrète : bleu
           │                 couleur commune : jaune                 │
  jaune + rouge = orange   ───────── orange ─────────▶               │
           │               ◀──────── vert ────────────   jaune + bleu = vert
  vert + rouge                                             orange + bleu
     = jaune+bleu+rouge                                       = jaune+rouge+bleu
           └──────────────── même couleur finale ─────────────────────┘
```

L'espion voit passer le jaune, l'orange et le vert. Il ne peut pas en tirer le rouge ou le bleu, donc pas la couleur finale.

En vrai, les couleurs sont des nombres et le mélange une opération mathématique (sur une courbe elliptique, pour **X25519**, le cousin d'Ed25519). Essayons dans le labo. Chacun crée sa paire et publie sa clé publique :

```bash
openssl genpkey -algorithm X25519 -out a-dh.key
openssl genpkey -algorithm X25519 -out b-dh.key
openssl pkey -in a-dh.key -pubout -out a-dh.pub
openssl pkey -in b-dh.key -pubout -out b-dh.pub
```

Alice combine **sa** clé privée avec la clé **publique** de Bob, et Bob fait l'inverse (`-derive` : calculer le secret commun) :

```bash
openssl pkeyutl -derive -inkey a-dh.key -peerkey b-dh.pub | xxd -p
openssl pkeyutl -derive -inkey b-dh.key -peerkey a-dh.pub | xxd -p
```

```text
edb9e17b732574bc36e795eecdb601463cfae1ec20badc7a10bd7da5253c
2e0e
edb9e17b732574bc36e795eecdb601463cfae1ec20badc7a10bd7da5253c
2e0e
```

Le même secret de 32 octets des deux côtés (le tien sera différent) : une clé AES-256 toute trouvée. Seules les clés **publiques** ont circulé. C'est exactement ce que fait ton navigateur au début de chaque connexion [HTTPS](/cours/securite/02-protocoles/02-tls-https).

## Le chiffrement hybride

En pratique, on combine les deux familles :

- l'**asymétrique** (RSA, ou Diffie-Hellman) pour se mettre d'accord sur une clé, une fois ;
- le **symétrique** (AES), rapide et sans limite de taille, pour chiffrer les données.

Exemple : Bob envoie un gros fichier (`video.bin`, 100 000 octets) à Alice.

```bash
openssl rand -base64 32 > cle.txt                                               # 1. une clé AES au hasard
openssl enc -aes-256-cbc -pbkdf2 -in video.bin -out video.enc -pass file:cle.txt # 2. AES sur le fichier
openssl pkeyutl -encrypt -pubin -inkey alice.pub -in cle.txt -out cle.enc        # 3. RSA sur la clé
rm cle.txt
ls -l video.bin video.enc cle.enc
```

```text
-rw-r--r--    1 etudiant etudiant       256 Dec  5 03:06 cle.enc
-rw-r--r--    1 etudiant etudiant    100000 Dec  5 03:06 video.bin
-rw-r--r--    1 etudiant etudiant    100032 Dec  5 03:06 video.enc
```

Bob envoie `video.enc` et `cle.enc`. Alice récupère la clé avec sa clé privée, puis déchiffre le fichier :

```bash
openssl pkeyutl -decrypt -inkey alice.key -in cle.enc -out cle.txt
openssl enc -d -aes-256-cbc -pbkdf2 -in video.enc -pass file:cle.txt | cmp - video.bin && echo identique
```

```text
identique
```

C'est le principe de GnuPG pour les mails, et de TLS pour le web.

## Le maillon faible : à qui est cette clé ?

Tout repose sur une question : la clé publique « d'Alice » que tu as reçue est-elle **vraiment** celle d'Alice ?

Si un attaquant, Mallory, se place entre vous deux et te donne **sa** clé publique en disant « c'est celle d'Alice », tu chiffreras pour Mallory. Il déchiffre, lit, rechiffre avec la vraie clé d'Alice, et personne ne remarque rien. C'est l'attaque de l'**homme du milieu** (*man-in-the-middle*, MITM).

:::warning Une clé publique doit être authentifiée
Le chiffrement asymétrique ne sert à rien si tu ne sais pas **à qui** appartient la clé publique. Les solutions :

- vérifier l'**empreinte** de la clé par un autre canal (de vive voix, au téléphone) : c'est ce que fait SSH avec `known_hosts` ;
- faire signer la clé par un tiers de confiance : c'est le [certificat](/cours/securite/02-protocoles/01-certificats).
:::

## Récapitulatif

| Notion | À retenir |
|---|---|
| paire de clés | publique (à distribuer) + privée (à garder, droits 600) |
| créer une paire | `openssl genpkey -algorithm RSA` ou `ed25519`, puis `openssl pkey -pubout` |
| chiffrer pour X | clé **publique** de X : `pkeyutl -encrypt -pubin` |
| signer | ma clé **privée** : `dgst -sha256 -sign` (RSA) ou `pkeyutl -sign -rawin` (Ed25519) |
| vérifier | clé **publique** de l'auteur : `-verify` |
| RSA | lent, messages courts, clé de 2048 bits minimum |
| Ed25519 / X25519 | courbes elliptiques : clés courtes, rapides |
| Diffie-Hellman | fabriquer un secret commun en n'échangeant que des clés publiques |
| hybride | asymétrique pour la clé, AES pour les données |
| MITM | il faut authentifier les clés publiques : empreintes, certificats |

## TP

:::labo TP : signer et vérifier
Tu vas créer tes propres clés, signer un rendu de TP et démasquer une note falsifiée.

@setup rm -rf /home/etudiant/cles /home/etudiant/notes-tp /home/etudiant/rendu.txt /home/etudiant/rendu.sig /home/etudiant/rendu.rsa /home/etudiant/authentique.txt
@setup mkdir /home/etudiant/notes-tp && cd /home/etudiant/notes-tp && openssl genpkey -algorithm ed25519 -out /root/prof.key && openssl pkey -in /root/prof.key -pubout -out prof.pub
@setup cd /home/etudiant/notes-tp && printf 'Note de TP de etudiant : 14/20\n' > note-a.txt && printf 'Note de TP de etudiant : 19/20\n' > note-b.txt && openssl pkeyutl -sign -inkey /root/prof.key -rawin -in note-a.txt -out note.sig
@setup printf 'Je rends mon TP de securite.\n' > /home/etudiant/rendu.txt && chown -R etudiant:etudiant /home/etudiant/notes-tp /home/etudiant/rendu.txt
- [ ] Crée une paire Ed25519 : clé privée `~/cles/moi.key`, clé publique `~/cles/moi.pub` | openssl pkey -in /home/etudiant/cles/moi.key -text -noout 2>/dev/null | grep -q ED25519 && openssl pkey -in /home/etudiant/cles/moi.key -pubout 2>/dev/null | cmp -s - /home/etudiant/cles/moi.pub
- [ ] Signe `~/rendu.txt` avec ta clé privée ; la signature va dans `~/rendu.sig` | openssl pkeyutl -verify -pubin -inkey /home/etudiant/cles/moi.pub -rawin -in /home/etudiant/rendu.txt -sigfile /home/etudiant/rendu.sig
- [ ] Dans `~/notes-tp`, `note.sig` est la signature du prof (clé publique `prof.pub`) pour **une seule** des deux notes. Écris le nom du fichier authentique dans `~/authentique.txt` | [ "$(tr -d ' \n' < /home/etudiant/authentique.txt)" = note-a.txt ]
- [ ] Crée une paire RSA de 2048 bits, `~/cles/rsa.key` et `~/cles/rsa.pub` (patience : une vingtaine de secondes) | openssl pkey -pubin -in /home/etudiant/cles/rsa.pub -text -noout 2>/dev/null | grep -q '(2048 bit)' && openssl pkey -in /home/etudiant/cles/rsa.key -pubout 2>/dev/null | cmp -s - /home/etudiant/cles/rsa.pub
- [ ] Chiffre `~/rendu.txt` avec ta clé RSA **publique** dans `~/rendu.rsa` | openssl pkeyutl -decrypt -inkey /home/etudiant/cles/rsa.key -in /home/etudiant/rendu.rsa 2>/dev/null | cmp -s - /home/etudiant/rendu.txt
:::

:::details Coup de pouce
- `mkdir ~/cles`, puis `openssl genpkey -algorithm ed25519 -out …` et `openssl pkey -in … -pubout -out …`.
- Pour vérifier une note : `openssl pkeyutl -verify -pubin -inkey prof.pub -rawin -in note-a.txt -sigfile note.sig`, puis la même chose avec `note-b.txt`.
:::

## QCM

:::quiz Teste-toi
? Bob veut envoyer un message secret à Alice. Avec quelle clé le chiffre-t-il ?
- [ ] La clé privée de Bob
- [ ] La clé publique de Bob
- [x] La clé publique d'Alice
- [ ] La clé privée d'Alice
> Seule Alice, avec sa clé privée, pourra le déchiffrer.

? Alice signe un document. Avec quelle clé ?
- [x] Sa clé privée
- [ ] Sa clé publique
- [ ] La clé publique du destinataire
> Seule la détentrice de la clé privée peut signer ; tout le monde vérifie avec la clé publique.

? Qu'est-ce que la signature numérique garantit ? (plusieurs réponses)
- [x] Le document n'a pas été modifié
- [x] Il vient du détenteur de la clé privée
- [ ] Le document est confidentiel
> Une signature ne chiffre pas le document : tout le monde peut encore le lire.

? Pourquoi ne chiffre-t-on pas un fichier de 1 Go directement avec RSA ?
- [ ] RSA ne sait chiffrer que du texte
- [x] RSA ne chiffre que des messages plus petits que la clé, et il est très lent
- [ ] La clé publique serait trop longue à envoyer
> On chiffre une clé AES avec RSA, et le fichier avec AES : c'est le chiffrement hybride.

? Lors d'un échange Diffie-Hellman, que voit passer un espion ?
- [ ] Le secret commun
- [x] Les deux clés publiques, qui ne suffisent pas à calculer le secret
- [ ] Les deux clés privées
> Chacun combine sa clé privée avec la clé publique de l'autre ; les clés privées ne circulent pas.

? Quel est le principal danger d'une clé publique reçue par mail sans vérification ?
- [ ] Elle peut être trop courte
- [x] Elle peut appartenir à un attaquant placé au milieu (MITM)
- [ ] Elle peut contenir un virus
> D'où l'importance des empreintes et des certificats.

? Quel avantage a Ed25519 sur RSA ?
- [ ] Il permet de chiffrer des fichiers plus gros
- [x] Des clés et des signatures beaucoup plus courtes, et une création quasi instantanée
- [ ] Il n'a pas besoin de clé privée
> Même niveau de sécurité qu'un RSA de 3072 bits, avec une clé publique de 32 octets.
:::

## Exercices

:::exercise
1. Combien d'octets fait un chiffré RSA avec une clé de 4096 bits ?
2. Dans un groupe de 100 personnes, combien de clés faut-il en tout pour que chacun puisse écrire en secret à chacun : en symétrique (une clé par paire) ? En asymétrique ?
3. Alice signe `contrat.txt`, puis l'envoie à Bob avec la signature. Bob peut-il lire le contrat sans aucune clé ? Pourquoi ?
4. Tu reçois `logiciel.tar.gz`, `logiciel.sig` et `editeur.pub`, le tout téléchargé depuis le même site. Écris la commande pour vérifier la signature (Ed25519). Puis explique pourquoi cette vérification ne prouve rien si le site a été piraté.
5. Dans le chiffrement hybride de la leçon, pourquoi Bob supprime-t-il `cle.txt` après l'avoir chiffré ?
6. Explique avec tes mots pourquoi l'espion d'un échange Diffie-Hellman ne peut pas calculer le secret commun.
:::

:::details Solutions
1. 4096 bits ÷ 8 = **512 octets**. Le chiffré a toujours la taille de la clé.
2. Symétrique : une clé par paire, 100 × 99 ÷ 2 = **4 950 clés**, à échanger chacune en secret. Asymétrique : une paire par personne, **100 paires** (200 clés), et seules les clés publiques circulent.
3. Oui : la signature ne chiffre pas le document, elle l'accompagne. Pour qu'il soit aussi confidentiel, Alice doit **en plus** le chiffrer avec la clé publique de Bob.
4. `openssl pkeyutl -verify -pubin -inkey editeur.pub -rawin -in logiciel.tar.gz -sigfile logiciel.sig`. Si le pirate a remplacé les trois fichiers, il a signé son logiciel piégé avec **sa** clé et mis **sa** clé publique : la vérification réussit. La clé publique doit venir d'une source sûre (déjà installée sur ton système, vérifiée par son empreinte, ou certifiée).
5. Pour qu'il ne reste que la version chiffrée. Quiconque lirait `cle.txt` pourrait déchiffrer `video.enc`. La clé n'est utile qu'une fois : on en tire une nouvelle à chaque envoi.
6. Le secret se calcule en combinant **une clé privée** avec la clé publique de l'autre. L'espion n'a que les deux clés publiques. Retrouver une clé privée à partir de la clé publique est un problème mathématique qu'on ne sait pas résoudre en un temps raisonnable (comme « dé-mélanger » la peinture).
:::
