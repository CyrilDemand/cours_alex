## Un secret à deux

Alice veut envoyer à Bob : « Rendez-vous à 14h devant la BU ». Le message passe par le Wi-Fi de l'IUT, des routeurs, des serveurs. N'importe qui sur le chemin peut le lire. Alice et Bob se sont mis d'accord, la veille, sur un **mot secret**. Alice brouille le message avec ce secret ; Bob, qui a le même secret, le remet en clair.

C'est le **chiffrement symétrique** : la même clé sert à chiffrer et à déchiffrer.

:::definition Chiffrement symétrique
Un algorithme de **chiffrement symétrique** transforme un **texte clair** en **texte chiffré** à l'aide d'une **clé**. La **même** clé permet de revenir au texte clair. Sans la clé, le texte chiffré ne doit rien révéler du message.
:::

Le chiffre de César, vu dans [l'introduction](/cours/securite/01-bases/01-introduction#un-premier-chiffre-cesar), est déjà symétrique : la clé est le décalage. Mais il n'y a que 25 clés : on les essaie toutes en une seconde. Il nous faut beaucoup mieux.

## Le XOR, pour comprendre

Presque tous les chiffrements modernes utilisent une opération sur les bits : le **OU exclusif**, noté **XOR** (symbole `^` en bash, en C ou en Java).

:::definition XOR (OU exclusif)
Le XOR de deux bits vaut 1 s'ils sont **différents**, 0 s'ils sont **égaux**.
:::

| a | b | a XOR b |
|:---:|:---:|:---:|
| 0 | 0 | 0 |
| 0 | 1 | 1 |
| 1 | 0 | 1 |
| 1 | 1 | 0 |

Sa propriété magique : **appliquer deux fois la même clé redonne le départ**. `(m XOR k) XOR k = m`.

Prenons la lettre `R` (code ASCII `0x52`, voir [la table ASCII](/cours/architecture-ordinateurs/02-texte/01-ascii)) et la clé `0x2A` :

```text
  R     0x52   0101 0010
  clé   0x2A   0010 1010
  XOR   0x78   0111 1000   ← « x » : le texte chiffré
  clé   0x2A   0010 1010
  XOR   0x52   0101 0010   ← « R » : on retrouve le texte clair
```

Bash fait le calcul avec `$(( a ^ b ))` :

```bash
printf "%02X\n" $(( 0x52 ^ 0x2A ))
printf "%02X\n" $(( 0x78 ^ 0x2A ))
```

```text
78
52
```

:::info Le masque jetable
Si la clé est **aussi longue** que le message, **vraiment aléatoire** et **jamais réutilisée**, le XOR est un chiffrement parfait : c'est le **masque jetable** (*one-time pad*). On a prouvé qu'il est incassable. Mais il faut une clé de 1 Go pour chiffrer 1 Go, et la transmettre en secret… Il est donc réservé à des cas extrêmes (le « téléphone rouge » entre Washington et Moscou). Dans la vie courante, on veut une **petite** clé (32 octets) qui chiffre des données de n'importe quelle taille.
:::

## AES, le standard

:::definition AES
**AES** (*Advanced Encryption Standard*) est l'algorithme de chiffrement symétrique standard depuis 2001. Il chiffre les données par **blocs de 16 octets** (128 bits), avec une clé de **128, 192 ou 256 bits**. À l'intérieur, il enchaîne des XOR avec la clé, des substitutions d'octets et des mélanges, sur 10 à 14 tours.
:::

AES est partout : HTTPS, Wi-Fi (WPA2, WPA3), chiffrement des disques (BitLocker, LUKS sous Linux), messageries, archives ZIP chiffrées. Les processeurs récents ont même des instructions dédiées (AES-NI) pour le calculer très vite.

Personne ne sait casser AES. La seule attaque connue est la force brute : avec une clé de 256 bits, il y a 2²⁵⁶ clés, environ 10⁷⁷. Même avec toutes les machines du monde, l'Univers s'éteindrait avant la fin. Rappelle-toi le [principe de Kerckhoffs](/cours/securite/01-bases/01-introduction#la-cryptographie) : l'algorithme est public, seule la clé est secrète.

## Chiffrer un fichier avec openssl enc

Dans le labo, écris le message dans un fichier, puis chiffre-le :

```bash
printf "Rendez-vous a 14h devant la BU\n" > message.txt
openssl enc -aes-256-cbc -pbkdf2 -in message.txt -out message.enc -pass pass:Tournesol
ls -l message.txt message.enc
```

```text
-rw-r--r--    1 etudiant etudiant        48 Dec  5 02:56 message.enc
-rw-r--r--    1 etudiant etudiant        31 Dec  5 02:56 message.txt
```

| Morceau | Sens |
|---|---|
| `enc` | la sous-commande de chiffrement symétrique d'openssl |
| `-aes-256-cbc` | l'algorithme : AES, clé de 256 bits, mode CBC (expliqué plus bas) |
| `-pbkdf2` | fabriquer la clé à partir du mot de passe avec PBKDF2 (expliqué plus bas) |
| `-in` / `-out` | fichier d'entrée / de sortie |
| `-pass pass:Tournesol` | le mot de passe, donné dans la commande |
| `-d` | **déchiffrer** (*decrypt*) au lieu de chiffrer |
| `-a` | écrire (ou lire) le chiffré en base64, pour le coller dans un mail |

Regarde le fichier chiffré avec `xxd` (tes octets seront différents, on va voir pourquoi) :

```bash
xxd message.enc
```

```text
00000000: 5361 6c74 6564 5f5f 30ee a0d5 1166 e2fb  Salted__0....f..
00000010: 623d 705b 2063 9007 1dc3 6056 44d8 9c8a  b=p[ c....`VD...
00000020: c93c 46fb a617 b3e4 a61d 8f9e 0cac 1c8e  .<F.............
```

On reconnaît :

- les 8 octets `Salted__` : une étiquette qui dit « un sel suit » ;
- 8 octets de **sel** (`30ee a0d5 1166 e2fb`), tirés au hasard ;
- 32 octets de données chiffrées : 2 blocs AES de 16 octets. Le message fait 31 octets ; AES complète le dernier bloc (c'est le **remplissage**, *padding*).

8 + 8 + 32 = 48 octets, la taille donnée par `ls`.

Pour déchiffrer, on ajoute `-d` :

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -in message.enc -pass pass:Tournesol
```

```text
Rendez-vous a 14h devant la BU
```

Avec un mauvais mot de passe, openssl ne trouve pas un remplissage correct à la fin et s'arrête :

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -in message.enc -out essai.txt -pass pass:mauvais; echo "code $?"
```

```text
bad decrypt
00000000:error:1C800064:Provider routines:ossl_cipher_unpadblock:bad decrypt:providers/implementations/ciphers/ciphercommon_block.c:124:
code 1
```

:::warning Le mot de passe dans la commande
`-pass pass:Tournesol` est pratique pour apprendre, mais le mot de passe reste dans l'historique du shell (`history`) et est visible par les autres utilisateurs dans `ps` pendant l'exécution. Sans l'option `-pass`, openssl le demande au clavier, sans l'afficher : c'est ce qu'il faut faire en vrai. On peut aussi le lire dans un fichier protégé avec `-pass file:chemin`.
:::

:::warning N'oublie pas -pbkdf2
Sans `-pbkdf2`, openssl utilise une vieille méthode, trop rapide, pour transformer le mot de passe en clé. Il le signale :

```text
*** WARNING : deprecated key derivation used.
Using -iter or -pbkdf2 would be better.
```

Et pour déchiffrer, il faut redonner **exactement** les mêmes options qu'au chiffrement (`-aes-256-cbc -pbkdf2`) : elles ne sont pas écrites dans le fichier.
:::

## Du mot de passe à la clé

AES-256 veut une clé de **256 bits** exactement (32 octets), pas un mot comme `Tournesol`. openssl la **dérive** du mot de passe avec **PBKDF2**.

:::definition Dérivation de clé (PBKDF2)
**PBKDF2** (*Password-Based Key Derivation Function 2*) fabrique une clé de la bonne taille à partir d'un mot de passe et d'un **sel**. Il applique une fonction de hachage des milliers de fois (10 000 par défaut dans openssl) : c'est **lent exprès**, comme pour [les mots de passe de /etc/shadow](/cours/securite/01-bases/03-mots-de-passe#lent-expres), pour freiner la force brute.
:::

L'option `-P` affiche ce que openssl a dérivé, sans rien chiffrer. Avec un sel fixé (`-S`, en hexadécimal), le résultat est toujours le même : tu dois obtenir exactement ceci.

```bash
openssl enc -aes-256-cbc -pbkdf2 -P -pass pass:Tournesol -S 0102030405060708
```

```text
salt=0102030405060708
key=C5E144D68F759FBCCF1F92BAEC8EF0370390D851ABA8F032ED0E3CBA3AA2DC65
iv =C2AF3ECB3E5A33D0747626630D51A9FF
```

- `key` : 64 chiffres hexa = 32 octets = **256 bits**, la clé AES.
- `iv` : 32 chiffres hexa = 16 octets = **128 bits**, la taille d'un bloc.

Sans `-S`, openssl tire un sel au hasard à chaque fois : même mot de passe, clé différente. C'est pour cela que tes octets de `message.enc` ne sont pas les miens, et que deux chiffrements du même fichier donnent deux résultats différents :

```bash
openssl enc -aes-256-cbc -pbkdf2 -in message.txt -out message2.enc -pass pass:Tournesol
cmp message.enc message2.enc
```

```text
message.enc message2.enc differ: char 9, line 1
```

Ils diffèrent dès le 9ᵉ octet : juste après `Salted__`, là où commence le sel.

:::definition Vecteur d'initialisation (IV)
L'**IV** (*Initialization Vector*) est une valeur de la taille d'un bloc, utilisée pour démarrer le chiffrement du premier bloc. Il n'est **pas secret**, mais il doit être **différent** à chaque chiffrement avec la même clé. Ainsi, chiffrer deux fois le même message ne donne pas deux fois le même chiffré.
:::

:::tip Donner la clé directement
Un programme qui a déjà une vraie clé aléatoire n'a pas besoin de mot de passe : on donne la clé et l'IV en hexadécimal avec `-K` et `-iv` (majuscule à `-K`). `openssl rand -hex 32` tire une clé de 256 bits au hasard, `openssl rand -hex 16` un IV.
:::

## Les modes : ECB et CBC

AES chiffre **un bloc de 16 octets**. Pour un fichier plus long, il faut décider comment enchaîner les blocs : c'est le **mode** de chiffrement.

Fabriquons un fichier de 3 blocs identiques, `ABCDEFGHIJKLMNOP` répété 3 fois (48 octets), et chiffrons-le avec la même clé dans deux modes. (`-nopad` : pas de remplissage, le fichier fait déjà un nombre entier de blocs.)

```bash
printf "ABCDEFGHIJKLMNOP%.0s" 1 2 3 > blocs.txt
openssl enc -aes-128-ecb -K 000102030405060708090a0b0c0d0e0f -nopad -in blocs.txt | xxd
```

```text
00000000: 9cdd 85de 85b4 8bed 892f 02d8 a5cb dacb  ........./......
00000010: 9cdd 85de 85b4 8bed 892f 02d8 a5cb dacb  ........./......
00000020: 9cdd 85de 85b4 8bed 892f 02d8 a5cb dacb  ........./......
```

En mode **ECB** (*Electronic Code Book*), chaque bloc est chiffré seul. Trois blocs clairs identiques donnent **trois blocs chiffrés identiques**. L'espion ne lit pas le message, mais il voit sa **structure** : où ça se répète.

```bash
openssl enc -aes-128-cbc -K 000102030405060708090a0b0c0d0e0f -iv 00000000000000000000000000000000 -nopad -in blocs.txt | xxd
```

```text
00000000: 9cdd 85de 85b4 8bed 892f 02d8 a5cb dacb  ........./......
00000010: 44cb 7116 6b09 57df 7f9c 45c0 d771 3638  D.q.k.W...E..q68
00000020: 7ce1 eb5b 98e1 57fe b59d 0b2b 3135 a433  |..[..W....+15.3
```

En mode **CBC** (*Cipher Block Chaining*), chaque bloc clair est d'abord combiné par **XOR** avec le bloc chiffré **précédent**, puis chiffré. Le premier bloc, qui n'a pas de précédent, est combiné avec l'**IV**. Les trois blocs chiffrés sont maintenant tous différents.

```text
        bloc 1          bloc 2          bloc 3
          │               │               │
 IV ───▶ XOR    ┌──────▶ XOR    ┌──────▶ XOR
          │     │         │     │         │
         AES    │        AES    │        AES
          │     │         │     │         │
       chiffré 1┘      chiffré 2┘      chiffré 3
```

(Ici, l'IV vaut zéro et XOR avec zéro ne change rien : le premier bloc CBC est donc égal au premier bloc ECB. C'est pour la démonstration ; en vrai, l'IV est aléatoire.)

:::info Le pingouin d'ECB
L'exemple célèbre : une image de Tux, la mascotte de Linux, chiffrée en ECB. Les zones de même couleur donnent des blocs identiques, et on **reconnaît encore le pingouin** dans l'image chiffrée. En CBC, on ne voit que du bruit. Retiens : **jamais d'ECB**.
:::

:::note Et AES-GCM ?
HTTPS utilise surtout **AES-GCM**, un mode qui chiffre **et** ajoute un code d'intégrité (comme le [HMAC](/cours/securite/01-bases/02-hachage#le-hmac-une-empreinte-avec-une-cle)) : si un attaquant modifie un seul bit du chiffré, le déchiffrement est refusé. CBC seul ne détecte pas les modifications. `openssl enc` ne sait pas faire de GCM (`enc: AEAD ciphers not supported`) : c'est réservé aux protocoles comme [TLS](/cours/securite/02-protocoles/02-tls-https).
:::

## Le vrai problème : partager la clé

Le chiffrement symétrique est **rapide** et **solide**. Mais il a un point faible : Alice et Bob doivent connaître la même clé **avant** de communiquer.

- Comment ton navigateur, qui n'a jamais vu le site de ta banque, partagerait-il une clé secrète avec lui ?
- Envoyer la clé par le réseau ? L'espion la lirait au passage.
- Et avec 1 000 personnes, il faudrait une clé par paire : près de 500 000 clés.

La solution, découverte dans les années 1970, est le [chiffrement asymétrique](/cours/securite/01-bases/05-chiffrement-asymetrique) : une clé pour chiffrer, une autre pour déchiffrer.

## Récapitulatif

| Notion | À retenir |
|---|---|
| chiffrement symétrique | une seule clé, pour chiffrer et déchiffrer |
| XOR | 1 si les bits diffèrent ; `(m ^ k) ^ k = m` |
| AES | standard, blocs de 16 octets, clé de 128, 192 ou 256 bits |
| chiffrer | `openssl enc -aes-256-cbc -pbkdf2 -in clair -out chiffré` |
| déchiffrer | les mêmes options, plus `-d` |
| PBKDF2 | transforme un mot de passe et un sel en clé, lentement |
| sel / IV | aléatoires, pas secrets ; même message ≠ même chiffré |
| ECB | blocs chiffrés séparément : la structure se voit, à proscrire |
| CBC | chaque bloc dépend du précédent (XOR), le premier de l'IV |
| limite | il faut partager la clé à l'avance |

## TP

:::labo TP : le coffre chiffré
Le fichier `~/coffre.enc` a été chiffré avec `openssl enc`, en AES-256-CBC avec PBKDF2, et le mot de passe `Gaston`.

@setup rm -f /home/etudiant/coffre.enc /home/etudiant/coffre.txt /home/etudiant/notes.enc /home/etudiant/notes.b64 /home/etudiant/cle.txt
@setup printf 'Le code du coffre est 4812\n' > /tmp/coffre.txt && openssl enc -aes-256-cbc -pbkdf2 -in /tmp/coffre.txt -out /home/etudiant/coffre.enc -pass pass:Gaston && rm /tmp/coffre.txt && chown etudiant:etudiant /home/etudiant/coffre.enc
- [ ] Déchiffre `~/coffre.enc` dans le fichier `~/coffre.txt` | grep -q 4812 /home/etudiant/coffre.txt
- [ ] Chiffre `~/notes.txt` dans `~/notes.enc` (AES-256-CBC, PBKDF2, mot de passe `Lagaffe`) | openssl enc -d -aes-256-cbc -pbkdf2 -in /home/etudiant/notes.enc -pass pass:Lagaffe 2>/dev/null | cmp -s - /home/etudiant/notes.txt
- [ ] Chiffre encore `~/notes.txt`, avec les mêmes réglages, mais en **base64** dans `~/notes.b64` | grep -q '^U2FsdGVkX1' /home/etudiant/notes.b64 && openssl enc -d -a -aes-256-cbc -pbkdf2 -in /home/etudiant/notes.b64 -pass pass:Lagaffe 2>/dev/null | cmp -s - /home/etudiant/notes.txt
- [ ] Écris dans `~/cle.txt` la clé AES (les 64 chiffres hexa, sans `key=`) que PBKDF2 dérive du mot de passe `Lagaffe` avec le sel `0011223344556677` | [ "$(tr -d ' \n' < /home/etudiant/cle.txt | tr a-f A-F)" = "$(openssl enc -aes-256-cbc -pbkdf2 -P -pass pass:Lagaffe -S 0011223344556677 | sed -n 's/^key=//p')" ]
:::

:::details Coup de pouce
- Déchiffrer : `-d`, et les **mêmes** options qu'au chiffrement.
- Base64 : option `-a`. Un chiffré openssl en base64 commence toujours par `U2FsdGVkX1` : c'est `Salted__` encodé.
- La clé : option `-P` et option `-S` pour imposer le sel. `sed -n 's/^key=//p'` ne garde que la valeur.
:::

## QCM

:::quiz Teste-toi
? Dans un chiffrement symétrique…
- [x] la même clé sert à chiffrer et à déchiffrer
- [ ] la clé de chiffrement est publique
- [ ] on ne peut pas revenir au texte clair
> C'est le hachage qui est à sens unique. Le chiffrement, lui, se déchiffre avec la clé.

? Combien vaut `0x52 XOR 0x2A XOR 0x2A` ?
- [ ] `0x2A`
- [x] `0x52`
- [ ] `0x00`
> Appliquer deux fois la même clé avec XOR annule son effet.

? AES chiffre les données par blocs de…
- [ ] 8 octets
- [x] 16 octets
- [ ] 256 octets
> 128 bits = 16 octets, quelle que soit la taille de la clé.

? Tu chiffres deux fois le même fichier avec le même mot de passe (`openssl enc -aes-256-cbc -pbkdf2`). Les deux fichiers chiffrés…
- [ ] sont identiques
- [x] sont différents, car le sel est tiré au hasard
- [ ] ne peuvent pas être déchiffrés
> Sel différent → clé et IV différents → chiffré différent. Les deux se déchiffrent avec le mot de passe.

? Pourquoi le mode ECB est-il dangereux ?
- [ ] Il est trop lent
- [x] Deux blocs clairs identiques donnent deux blocs chiffrés identiques
- [ ] Il n'utilise pas de clé
> On voit la structure du message (le pingouin d'ECB), même sans le déchiffrer.

? Quel est le rôle de l'option `-pbkdf2` ?
- [ ] Chiffrer plus vite
- [ ] Compresser le fichier
- [x] Dériver une clé à partir du mot de passe, lentement, pour freiner la force brute
> Sans elle, openssl utilise une ancienne dérivation trop rapide et affiche un avertissement.

? Quel est le principal problème du chiffrement symétrique ?
- [ ] Il est facile à casser
- [x] Les deux personnes doivent partager la clé à l'avance, en secret
- [ ] Il ne marche que sur du texte
> C'est ce que résout le chiffrement asymétrique.
:::

## Exercices

:::exercise
1. Calcule à la main `0x41 XOR 0x20` en binaire. Quel caractère ASCII obtiens-tu à partir de `A` ? Vérifie avec `printf "%02X\n" $(( 0x41 ^ 0x20 ))`.
2. Un fichier fait exactement 16 octets. Quelle taille aura-t-il une fois chiffré avec `openssl enc -aes-256-cbc -pbkdf2` ? Vérifie dans le labo.
3. Un camarade t'envoie ce message chiffré en base64, avec le mot de passe `Tournesol` (AES-256-CBC, PBKDF2) : `U2FsdGVkX1/ThLzPVGVqFrRDoDs/Uc95xl0OSRK8huQFjTndSaWHjB2wxnvzd6AQ`. Déchiffre-le en une commande.
4. Pourquoi le sel et l'IV peuvent-ils être écrits en clair dans le fichier chiffré ?
5. Une entreprise chiffre les fiches de paie en AES-ECB. Chaque fiche commence par le même en-tête de 64 octets. Que peut apprendre un espion qui intercepte les fichiers chiffrés ?
6. Ton collègue propose : « Pour chiffrer nos fichiers, je fais un XOR avec le mot `secret` répété. » Pourquoi est-ce une mauvaise idée ?
:::

:::details Solutions
1. `0100 0001` XOR `0010 0000` = `0110 0001` = `0x61`, soit `a`. Le bit 5 (valeur 32) sépare majuscules et minuscules en ASCII : XOR avec `0x20` change la casse. La commande affiche `61`.
2. **48 octets** : 16 (`Salted__` + sel) + 32. Quand le fichier fait déjà un nombre entier de blocs, le remplissage ajoute un bloc **entier** (sinon on ne saurait pas, au déchiffrement, s'il y a du remplissage). `wc -c` affiche `16 seize.txt` et `48 seize.enc`.
3. `echo U2FsdGVkX1/ThLzPVGVqFrRDoDs/Uc95xl0OSRK8huQFjTndSaWHjB2wxnvzd6AQ | openssl enc -d -a -aes-256-cbc -pbkdf2 -pass pass:Tournesol` affiche `Rendez-vous a 14h devant la BU`.
4. Ils ne sont pas secrets : leur rôle est de rendre chaque chiffrement **différent**, pas de cacher quelque chose. Sans le mot de passe (ou la clé), connaître le sel et l'IV ne permet pas de déchiffrer. Et il faut les connaître pour déchiffrer.
5. Les 4 premiers blocs (64 octets) sont identiques dans tous les fichiers : il voit que ce sont des documents du même type. Plus grave, deux salariés qui ont un même montant au même endroit auront le même bloc chiffré : il apprend qui gagne autant que qui, sans rien déchiffrer.
6. La clé est courte et répétée : c'est un chiffre de Vigenère. Les parties connues du fichier (un en-tête PDF commence toujours par `%PDF-`) donnent directement la clé par XOR : clair XOR chiffré = clé. Utilise AES.
:::
