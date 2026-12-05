## Une empreinte pour chaque fichier

Dans le [labo](/outils/labo-linux), tape :

```bash
sha256sum notes.txt
```

```text
abd546582c54584f32e9b0a73bf47c9609c9c8701955a1bf0ee2bd5ecc24a8cb  notes.txt
```

Ces 64 caractères hexadécimaux sont l'**empreinte** de `notes.txt`. Ajoute une seule ligne au fichier et l'empreinte n'a plus rien à voir. Sur n'importe quel ordinateur du monde, le même fichier donne la même empreinte. C'est comme une empreinte digitale : petite, mais elle identifie le fichier.

:::definition Fonction de hachage
Une **fonction de hachage** (*hash function*) prend des données de **n'importe quelle taille** (un mot, un fichier de 4 Go) et calcule une valeur de **taille fixe**, appelée **empreinte**, **condensat** ou **hash**. On ne peut pas revenir en arrière : l'empreinte ne permet pas de retrouver les données.
:::

L'empreinte est écrite en [hexadécimal](/cours/architecture-ordinateurs/01-representation/02-hexadecimal) : chaque caractère vaut 4 bits. 64 caractères × 4 = 256 bits, d'où le nom **SHA-256**.

## Les commandes

| Commande | Algorithme | Taille | Caractères hexa | État |
|---|---|---:|---:|---|
| `md5sum` | MD5 | 128 bits | 32 | **cassé** : à ne plus utiliser pour la sécurité |
| `sha1sum` | SHA-1 | 160 bits | 40 | **cassé** (collision en 2017) |
| `sha256sum` | SHA-256 (famille SHA-2) | 256 bits | 64 | sûr, le plus utilisé |
| `sha512sum` | SHA-512 (famille SHA-2) | 512 bits | 128 | sûr |

```bash
md5sum notes.txt
sha1sum notes.txt
```

```text
373626693bf58ec5b6e0ef72838a8bf7  notes.txt
a254d5358372c6715d8502bb12a661da94b97d25  notes.txt
```

`openssl dgst` (*digest*, condensat) fait la même chose, avec plus d'algorithmes :

```bash
openssl dgst -sha256 notes.txt
openssl dgst -md5 ventes.csv
```

```text
SHA2-256(notes.txt)= abd546582c54584f32e9b0a73bf47c9609c9c8701955a1bf0ee2bd5ecc24a8cb
MD5(ventes.csv)= faedc3d473ef66820104e914f43d5cd6
```

Même empreinte que `sha256sum`, présentée autrement. `openssl dgst -sha3-256` donne aussi **SHA-3**, la famille la plus récente. `openssl list -digest-algorithms` liste tout ce qu'il connaît.

:::info shasum sur macOS
Sur macOS (et dans certaines distributions), on utilise `shasum -a 256 fichier`, qui donne le même résultat que `sha256sum fichier`.
:::

On peut aussi hacher un texte, envoyé par un pipe. Le nom de fichier est alors remplacé par `-` (l'entrée standard) :

```bash
printf bonjour | sha256sum
```

```text
2cb4b1431b84ec15d35ed83bb927e27e8967d75f4bcd9cc4b25c8d879ae23e18  -
```

:::warning echo ajoute un retour à la ligne
```bash
echo bonjour | sha256sum
```

```text
9cec0af545144159bac85c7b908d5e0b9b0ef961497401c5ad8da26f065ad926  -
```

Ce n'est pas la même empreinte ! `echo` ajoute un caractère « fin de ligne » (`0a` en hexa), que `printf` n'ajoute pas :

```bash
echo bonjour | xxd
printf bonjour | xxd
```

```text
00000000: 626f 6e6a 6f75 720a                      bonjour.
00000000: 626f 6e6a 6f75 72                        bonjour
```

On hache des **octets**, pas du « texte » : un seul octet de plus change tout. Utilise `printf` (ou `echo -n`) quand tu dois hacher exactement un mot.
:::

## Les propriétés d'une bonne fonction de hachage

### Déterministe, taille fixe, rapide

- **Déterministe** : les mêmes octets donnent toujours la même empreinte.
- **Taille fixe** : 256 bits pour SHA-256, que l'entrée fasse 7 octets ou 4 Go.
- **Rapide** à calculer (on verra que c'est un défaut pour les [mots de passe](/cours/securite/01-bases/03-mots-de-passe)).

### L'effet avalanche

Change une seule lettre :

```bash
echo bonjour | sha256sum
echo Bonjour | sha256sum
```

```text
9cec0af545144159bac85c7b908d5e0b9b0ef961497401c5ad8da26f065ad926  -
8dc2a6966f1be1644ec6b1f7223f47e53de5ad05e1c976736d948e7977a13dd3  -
```

`b` (`62` en hexa, `0110 0010`) et `B` (`42`, `0100 0010`) ne diffèrent que d'**un bit** (voir la [table ASCII](/cours/architecture-ordinateurs/02-texte/01-ascii)). Pourtant, les deux empreintes diffèrent sur **130 bits sur 256**, environ la moitié. C'est l'**effet avalanche** : une toute petite modification de l'entrée bouleverse toute l'empreinte. Impossible de deviner « à peu près » l'entrée en regardant l'empreinte.

### À sens unique

À partir de l'empreinte `2cb4b143…`, il est **impossible** de calculer `bonjour`. La seule méthode est d'essayer des entrées jusqu'à retomber sur la même empreinte. Pour un fichier quelconque, c'est hors de portée.

:::warning Sauf pour les entrées faciles à deviner
Si l'entrée est un mot courant (`bonjour`, `123456`), l'attaquant peut hacher des millions de mots et comparer. C'est exactement ce qui se passe avec les mots de passe : voir la [leçon suivante](/cours/securite/01-bases/03-mots-de-passe).
:::

### Résistante aux collisions

:::definition Collision
Une **collision**, c'est deux entrées **différentes** qui ont la **même** empreinte.
:::

Il y a forcément des collisions : il existe une infinité de fichiers possibles, mais « seulement » 2²⁵⁶ empreintes. Ce qui compte, c'est qu'on ne sache pas **en fabriquer** une. Pour SHA-256, personne n'en a jamais trouvé.

| Propriété | En une phrase |
|---|---|
| déterministe | même entrée, même empreinte |
| taille fixe | 256 bits pour SHA-256, quelle que soit l'entrée |
| avalanche | un bit changé en entrée change environ la moitié de l'empreinte |
| sens unique | impossible de remonter de l'empreinte aux données |
| résistance aux collisions | impossible de fabriquer deux entrées de même empreinte |

## Vérifier un téléchargement

Tu télécharges l'image d'installation de Debian (un fichier `.iso` de 600 Mo). Comment savoir qu'elle n'a pas été abîmée pendant le transfert, ou remplacée par un pirate sur un site miroir ? L'éditeur publie à côté un fichier `SHA256SUMS` qui contient les empreintes officielles.

Dans le labo, on fabrique ce genre de fichier :

```bash
sha256sum notes.txt ventes.csv > SHA256SUMS
cat SHA256SUMS
```

```text
abd546582c54584f32e9b0a73bf47c9609c9c8701955a1bf0ee2bd5ecc24a8cb  notes.txt
12c471a688fd0547cfad9d27609f80ceaee51c9937ddc850e81edb1f3c5edaf7  ventes.csv
```

L'option `-c` (*check*) recalcule les empreintes et les compare à la liste :

```bash
sha256sum -c SHA256SUMS
```

```text
notes.txt: OK
ventes.csv: OK
```

Modifie `notes.txt`, puis revérifie :

```bash
echo "- beurre" >> notes.txt
sha256sum -c SHA256SUMS; echo $?
```

```text
notes.txt: FAILED
ventes.csv: OK
sha256sum: WARNING: 1 of 2 computed checksums did NOT match
1
```

Le code de retour vaut 1 : un script peut s'en servir pour refuser un fichier abîmé (voir les [conditions en bash](/cours/linux/04-scripts-admin/02-conditions-boucles)).

:::danger L'empreinte doit venir d'une source sûre
Si le pirate a remplacé l'ISO **et** le fichier `SHA256SUMS` sur le même site, la vérification dira « OK ». Le hachage protège contre les **erreurs** de transfert ; contre un **attaquant**, il faut aussi être sûr de l'empreinte elle-même. Pour cela, l'éditeur **signe** le fichier `SHA256SUMS` (`SHA256SUMS.sign` chez Debian) avec sa clé GnuPG : voir [GnuPG](/cours/securite/02-protocoles/04-gnupg). À défaut, récupère l'empreinte sur le site officiel, en HTTPS.
:::

Autres usages du hachage que tu croiseras :

- **Git** identifie chaque commit par une empreinte SHA-1 (`git log` affiche `a3f9c2e…`), voir le cours [Git](/cours/git) ;
- les **mots de passe** sont stockés hachés ([leçon suivante](/cours/securite/01-bases/03-mots-de-passe)) ;
- les **signatures numériques** signent l'empreinte d'un document plutôt que le document entier ([asymétrique](/cours/securite/01-bases/05-chiffrement-asymetrique)) ;
- l'**empreinte d'une clé SSH** (`SHA256:SEspRa…`) est le hachage de la clé ([SSH](/cours/securite/02-protocoles/03-ssh)).

## Pourquoi MD5 est cassé

En 2004, des chercheurs chinois (Wang et ses collègues) ont publié une méthode pour **fabriquer** des collisions MD5. Voici deux fichiers de 128 octets, presque identiques : ils diffèrent sur 6 octets.

```bash
echo d131dd02c5e6eec4693d9a0698aff95c2fcab58712467eab4004583eb8fb7f8955ad340609f4b30283e488832571415a085125e8f7cdc99fd91dbdf280373c5bd8823e3156348f5bae6dacd436c919c6dd53e2b487da03fd02396306d248cda0e99f33420f577ee8ce54b67080a80d1ec69821bcb6a8839396f9652b6ff72a70 | xxd -r -p > a.bin
echo d131dd02c5e6eec4693d9a0698aff95c2fcab50712467eab4004583eb8fb7f8955ad340609f4b30283e4888325f1415a085125e8f7cdc99fd91dbd7280373c5bd8823e3156348f5bae6dacd436c919c6dd53e23487da03fd02396306d248cda0e99f33420f577ee8ce54b67080280d1ec69821bcb6a8839396f965ab6ff72a70 | xxd -r -p > b.bin
```

(`xxd -r -p` fait l'inverse de `xxd -p` : il transforme une suite de chiffres hexadécimaux en octets.)

```bash
cmp a.bin b.bin
md5sum a.bin b.bin
sha256sum a.bin b.bin
```

```text
a.bin b.bin differ: char 20, line 1
79054025255fb1a26e4bc422aef54eb4  a.bin
79054025255fb1a26e4bc422aef54eb4  b.bin
8d12236e5c4ed9f4e790db4d868fd5c399df267e18ff65c1107c328228cffc98  a.bin
b9fef2a8fc93b05e7701e97196fda6c4fbeea25ff8e64fdfee7015eca8fa617d  b.bin
```

Deux fichiers différents, **même MD5**. SHA-256, lui, les distingue. Aujourd'hui, un ordinateur portable fabrique une collision MD5 en quelques secondes. Un attaquant peut donc préparer un document honnête et un document piégé de même MD5 : une signature posée sur l'un vaut pour l'autre. C'est arrivé : en 2008, des chercheurs ont créé un faux certificat d'autorité grâce à une collision MD5, et en 2012 le logiciel espion *Flame* s'est fait passer pour une mise à jour Windows de la même façon.

SHA-1 a suivi : en 2017, Google a publié deux PDF différents de même SHA-1 (projet *SHAttered*).

| Usage | MD5 / SHA-1 | SHA-256 et plus |
|---|---|---|
| détecter une erreur de transfert (sans attaquant) | acceptable | oui |
| signature, certificat, sécurité | **non** | oui |
| mots de passe | **non** | non plus seul : voir la [leçon suivante](/cours/securite/01-bases/03-mots-de-passe) |

## Le HMAC : une empreinte avec une clé

Le hachage seul ne prouve pas **qui** a écrit le message : un attaquant qui modifie `ordre.txt` peut recalculer son SHA-256. Pour l'en empêcher, on mélange au calcul une **clé secrète**, connue seulement de l'expéditeur et du destinataire. C'est un **HMAC** (*Hash-based Message Authentication Code*).

```bash
echo "Paye 100 euros a Bob" > ordre.txt
sha256sum ordre.txt
openssl dgst -sha256 -hmac "cle-secrete-partagee" ordre.txt
```

```text
bba24ce300b9b18c9755aac9cbbdc082d51e421d2b7f98ecc1acbd3a7aea49b7  ordre.txt
HMAC-SHA2-256(ordre.txt)= 733b15fceda30bf7b965c7c52e39920ce338e4b8bf1912dabf6997230c32702d
```

Sans la clé, impossible de produire le bon HMAC d'un message modifié. Le destinataire recalcule le HMAC avec la clé et compare : s'il est identique, le message est **intègre** et vient bien de quelqu'un qui a la clé. TLS et SSH ajoutent un code de ce genre à chaque paquet ; les jetons de connexion web (JWT) en utilisent souvent un aussi.

## Récapitulatif

| Je veux… | Commande |
|---|---|
| l'empreinte SHA-256 d'un fichier | `sha256sum fichier` ou `openssl dgst -sha256 fichier` |
| l'empreinte d'un mot exact | `printf 'mot' \| sha256sum` |
| enregistrer des empreintes | `sha256sum f1 f2 > SHA256SUMS` |
| vérifier des fichiers | `sha256sum -c SHA256SUMS` |
| un HMAC | `openssl dgst -sha256 -hmac 'clé' fichier` |
| lister les algorithmes | `openssl list -digest-algorithms` |

## TP

:::labo TP : un téléchargement abîmé
Le dossier `~/telechargements` contient trois fichiers et la liste officielle de leurs empreintes, `SHA256SUMS`. L'un des fichiers a été modifié après la publication.

@setup rm -rf /home/etudiant/telechargements /home/etudiant/corrompu.txt /home/etudiant/empreinte.txt /home/etudiant/documents.sha256
@setup mkdir /home/etudiant/telechargements && cd /home/etudiant/telechargements && head -c 4096 /dev/urandom > debian.iso && head -c 2048 /dev/urandom > outil.tar.gz && head -c 1024 /dev/urandom > photo.png
@setup cd /home/etudiant/telechargements && sha256sum debian.iso outil.tar.gz photo.png > SHA256SUMS && printf 'x' >> outil.tar.gz && chown -R etudiant:etudiant /home/etudiant/telechargements
- [ ] Trouve le fichier modifié et écris son nom (par exemple `photo.png`) dans `~/corrompu.txt` | [ "$(tr -d ' \n' < /home/etudiant/corrompu.txt)" = outil.tar.gz ]
- [ ] Écris dans `~/empreinte.txt` **uniquement** l'empreinte SHA-256 de `~/notes.txt` (les 64 caractères, sans le nom du fichier) | [ "$(tr -d ' \n' < /home/etudiant/empreinte.txt)" = "$(sha256sum < /home/etudiant/notes.txt | cut -d' ' -f1)" ]
- [ ] Depuis ton dossier personnel, crée `~/documents.sha256` avec les empreintes SHA-256 des deux fichiers de `documents/`, de sorte que `sha256sum -c documents.sha256` réponde OK deux fois | cd /home/etudiant && [ "$(sha256sum -c documents.sha256 2>/dev/null | grep -c ': OK$')" = 2 ]
:::

## QCM

:::quiz Teste-toi
? Combien de caractères hexadécimaux compte une empreinte SHA-256 ?
- [ ] 32
- [x] 64
- [ ] 256
> 256 bits ÷ 4 bits par caractère hexa = 64 caractères.

? Tu hashes un fichier de 1 octet puis un fichier de 1 Go avec SHA-256. Les empreintes…
- [ ] ont des tailles proportionnelles aux fichiers
- [x] font toutes les deux 256 bits
- [ ] font 1 octet et 1 Go
> Une fonction de hachage produit toujours une empreinte de taille fixe.

? Pourquoi `echo bonjour | sha256sum` et `printf bonjour | sha256sum` donnent-ils des résultats différents ?
- [ ] `printf` utilise un autre algorithme
- [x] `echo` ajoute un retour à la ligne, donc un octet de plus
- [ ] Le résultat de SHA-256 est aléatoire
> On hache des octets : `bonjour\n` n'est pas `bonjour`.

? Qu'appelle-t-on une collision ?
- [ ] Deux empreintes différentes pour le même fichier
- [x] Deux entrées différentes qui ont la même empreinte
- [ ] Une empreinte qui contient des zéros
> Une bonne fonction de hachage rend impossible la fabrication d'une collision. Pour MD5, on sait le faire.

? Le site d'un logiciel a été piraté : l'installeur **et** son fichier `SHA256SUMS` ont été remplacés. `sha256sum -c` affiche OK. Pourquoi ?
- [ ] SHA-256 est cassé
- [x] Le pirate a recalculé les empreintes de ses fichiers piégés
- [ ] `sha256sum -c` ne vérifie que le nom des fichiers
> L'empreinte doit venir d'une source sûre, idéalement signée (GnuPG).

? Quel algorithme faut-il éviter pour une signature numérique ? (plusieurs réponses)
- [x] MD5
- [x] SHA-1
- [ ] SHA-256
- [ ] SHA-512
> On sait fabriquer des collisions pour MD5 (2004) et SHA-1 (2017).

? Qu'ajoute un HMAC par rapport à une simple empreinte ?
- [ ] Il est plus court
- [x] Une clé secrète : sans elle, on ne peut pas produire le bon code
- [ ] Il permet de retrouver le message
> Il garantit l'intégrité **et** l'origine du message (quelqu'un qui possède la clé).
:::

## Exercices

:::exercise
1. Combien de caractères hexadécimaux compte une empreinte SHA-512 ? Vérifie avec `sha512sum ventes.csv | cut -d' ' -f1 | tr -d '\n' | wc -c`.
2. Calcule les empreintes SHA-256 de `photos/vacances.jpg` avec `sha256sum` puis avec `openssl dgst`. Sont-elles identiques ?
3. Un fichier `SHA256SUMS` contient la ligne `ff9662f883f4075ebc08c158ae3ceb1e6926248adff4e46e1d5cff1505c74755  documents/lettre.txt`. Comment vérifier ta copie de `lettre.txt` en une commande ?
4. Ton collègue dit : « J'ai l'empreinte SHA-256 d'un fichier, donc je peux retrouver le fichier. » Vrai ou faux ? Et si le « fichier » est un code PIN à 4 chiffres ?
5. Explique pourquoi une collision MD5 permet de tromper une signature numérique.
6. Pourquoi un attaquant qui intercepte `ordre.txt` et son HMAC ne peut-il pas remplacer `100` par `1000` sans se faire repérer ?
:::

:::details Solutions
1. 512 ÷ 4 = **128** caractères. La commande affiche `128`.
2. Oui : `807bd6b169e7f92722b39b3dd95c842d8e9ff7d31152746a11204750d4bfb831` dans les deux cas. C'est le même algorithme ; seul l'affichage change (`SHA2-256(photos/vacances.jpg)= …` pour openssl).
3. Depuis ton dossier personnel : `sha256sum -c SHA256SUMS` (ou `echo "ff96…4755  documents/lettre.txt" | sha256sum -c`). Réponse attendue : `documents/lettre.txt: OK`.
4. Faux en général : le hachage est à sens unique. Mais pour un PIN, il n'y a que 10 000 possibilités : on les hache toutes et on compare. Le sens unique ne protège pas les entrées faciles à deviner.
5. On signe l'**empreinte** du document. Si un document honnête et un document piégé ont la même empreinte MD5, la signature de l'un est aussi valide pour l'autre : la victime signe le premier, l'attaquant présente le second.
6. Pour fabriquer le HMAC du nouveau message, il faut la clé secrète, qu'il n'a pas. Le destinataire recalcule le HMAC avec la clé : il ne correspond pas, la modification est détectée.
:::
