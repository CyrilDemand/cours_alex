## Où ranger les mots de passe ?

Un site web doit vérifier ton mot de passe à chaque connexion. Il doit donc garder **quelque chose** dans sa base de données. Mais quoi ?

En 2009, le site RockYou s'est fait voler sa base : 32 millions de mots de passe, stockés **en clair**. Les pirates n'ont rien eu à casser. Pire : comme beaucoup de gens utilisent le même mot de passe partout, leurs mails et leurs comptes bancaires étaient menacés aussi. Cette liste, `rockyou.txt`, sert encore aujourd'hui de dictionnaire aux attaquants.

| Stockage | Si la base fuit… |
|---|---|
| en clair | tous les mots de passe sont lus immédiatement |
| chiffré | la clé est sur le même serveur : le pirate la vole aussi et déchiffre tout |
| **haché** | le pirate n'a que des empreintes ; il doit **deviner** chaque mot de passe |

La bonne réponse est donc le [hachage](/cours/securite/01-bases/02-hachage) : il est à sens unique, et on n'a pas besoin de retrouver le mot de passe, seulement de le **vérifier**.

## Vérifier sans connaître

À l'inscription, le site calcule l'empreinte du mot de passe et ne garde qu'elle. À la connexion, il hache ce que tu tapes et compare :

```text
inscription : "azerty" ──hachage──▶ f2d81a26…  (stocké)
connexion   : "azerty" ──hachage──▶ f2d81a26…  = stocké ? oui ▶ accès autorisé
              "azertx" ──hachage──▶ 6f1c…      = stocké ? non ▶ refusé
```

```bash
printf azerty | sha256sum
```

```text
f2d81a260dea8a100dd517984e53c56a7523d96942a834b9cdc249bd4e8c7aa9  -
```

Le site n'a jamais besoin de connaître `azerty`. Si on te propose de « renvoyer ton mot de passe par mail », c'est que le site le stocke en clair ou chiffré : mauvais signe.

## Le problème : les mots de passe se devinent

Le hachage est à sens unique… mais les humains choisissent des mots de passe **prévisibles**. L'attaquant n'essaie pas d'inverser SHA-256 : il **hache un dictionnaire** de mots de passe courants et compare.

```bash
printf "123456\npassword\nazerty\nsoleil\n" > mini-dico.txt
while read -r m; do echo "$(printf %s "$m" | sha256sum | cut -d" " -f1) $m"; done < mini-dico.txt
```

```text
8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92 123456
5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8 password
f2d81a260dea8a100dd517984e53c56a7523d96942a834b9cdc249bd4e8c7aa9 azerty
e93e24c1b877a15df5e4a8cbb20f351b891b750779cf5e8fb99119a7142d89cf soleil
```

(`while read -r m` lit le fichier ligne par ligne, voir les [boucles en bash](/cours/linux/04-scripts-admin/02-conditions-boucles).)

Une empreinte `f2d81a26…` dans la base volée ? C'est `azerty`. On appelle cela une **attaque par dictionnaire**.

:::definition Table précalculée (rainbow table)
Une **table précalculée** associe d'avance des milliards de mots de passe probables à leur empreinte. L'attaquant la calcule **une fois**, puis casse n'importe quelle base qui utilise le même hachage en cherchant simplement les empreintes dans la table. Les *rainbow tables* sont une version compressée de ces tables.
:::

Autre fuite d'information : deux utilisateurs qui ont le **même** mot de passe ont la **même** empreinte. Casser l'un, c'est casser l'autre.

## Le sel

La parade : avant de hacher, on ajoute au mot de passe une valeur **aléatoire**, différente pour chaque utilisateur, appelée **sel** (*salt*).

:::definition Sel
Le **sel** est une chaîne aléatoire, tirée à la création du mot de passe, ajoutée au mot de passe avant le hachage. Il est stocké **en clair** à côté de l'empreinte : ce n'est pas un secret. Son rôle est de rendre chaque empreinte unique.
:::

`openssl passwd -6` hache un mot de passe comme le fait Linux. Avec deux sels différents, le même mot de passe donne deux résultats sans rapport :

```bash
openssl passwd -6 -salt sel1 azerty
openssl passwd -6 -salt sel2 azerty
```

```text
$6$sel1$dgplq6cfDIR7ZqETJCM7a11W5XKn4WWkowAc2Er3czYXsueOsDbDpnd8i5YGnJ4BpmAphpVxQigJcCvCvRMmw/
$6$sel2$jGxEVf329mF1KqZIpNSGCKCxIXyr751ywz1fyTQAIhWVx7u0EjooJ/ZrcFqqH7CONY2Ph.MJ6eghXD5SC.XH.0
```

Sans `-salt`, openssl tire un sel au hasard : lance deux fois `openssl passwd -6 etudiant`, tu obtiens deux lignes différentes (et différentes des miennes) :

```text
$6$8ci.pR0sXtNLoQRH$qhBdETndoDu.136GFZSISr2LOysYdc9yfQM2VxTj8zhtD1raZeDIhAfFiGdJz2S6oebdB/u7pf3j9.XPGVLi71
$6$xCwdyxIPoJu4EGbv$EKe.p0TCaLuzmB5RpPEGrXP8ro4VSUmgDg9QhPcq4QwyAqHQs6zdmXyFnKIT/DLghVGplSl.NE1VwAnDaUDVf.
```

Ce que le sel change pour l'attaquant :

- les **tables précalculées** ne servent plus : il faudrait une table par sel ;
- deux utilisateurs avec le même mot de passe ont des empreintes **différentes** ;
- il doit attaquer chaque compte **séparément**, en refaisant tout le travail.

:::warning Le sel ne protège pas un mot de passe faible
Le sel est public. Si ton mot de passe est `azerty`, l'attaquant hache son dictionnaire avec **ton** sel et le trouve quand même, juste un peu plus tard. Le sel empêche le travail en gros, pas le travail ciblé.
:::

## Le format de /etc/shadow

Tu as vu dans la leçon sur les [utilisateurs](/cours/linux/02-utilisateurs-droits/01-utilisateurs-groupes#les-mots-de-passe-etc-shadow) que Linux range les mots de passe hachés dans `/etc/shadow`, lisible seulement par root :

```bash
sudo grep etudiant /etc/shadow
```

```text
etudiant:$6$laboetudiant$T1iu8eqNNA4j8lVLEf7e2Xeh8gIoMU2lkjw41Y1O/WxPxRktnwHhJRUw5H7xb4T0GtdQQmLtpPxGHOHyD2Hk0/:20000:0:99999:7:::
```

Le deuxième champ se lit `$id$sel$empreinte` :

| Morceau | Ici | Sens |
|---|---|---|
| `$6$` | identifiant de l'algorithme | 6 = **SHA-512 crypt** |
| `laboetudiant` | le sel | en clair |
| `T1iu8eq…Hk0/` | l'empreinte | codée en base64 (variante de crypt) |

Avec le sel, tu peux recalculer cette ligne toi-même, si tu connais le mot de passe :

```bash
openssl passwd -6 -salt laboetudiant etudiant
```

```text
$6$laboetudiant$T1iu8eqNNA4j8lVLEf7e2Xeh8gIoMU2lkjw41Y1O/WxPxRktnwHhJRUw5H7xb4T0GtdQQmLtpPxGHOHyD2Hk0/
```

C'est exactement ce que fait `login` (ou `ssh`) quand tu te connectes : il recalcule et compare.

:::note Un sel pas très aléatoire
Dans le labo, les sels (`laboetudiant`, `labobob`…) ont été choisis à la main pour que les empreintes soient les mêmes à chaque démarrage. Sur un vrai système, `passwd` tire un sel aléatoire de 16 caractères, comme `8ci.pR0sXtNLoQRH` plus haut.
:::

| Identifiant | Algorithme | Où |
|---|---|---|
| `$1$` | MD5 crypt | très ancien, **à proscrire** |
| `$5$` | SHA-256 crypt | rare |
| `$6$` | SHA-512 crypt | Debian jusqu'à la version 10, le labo |
| `$y$` | yescrypt | Debian 11 et plus, Ubuntu 22.04 et plus |
| `$2b$` | bcrypt | BSD, beaucoup d'applications web |
| `*` ou `!` | (pas d'empreinte) | compte sans connexion par mot de passe |

## Lent exprès

Pour un fichier, on veut un hachage **rapide**. Pour un mot de passe, c'est l'inverse : chaque essai doit **coûter cher** à l'attaquant. SHA-512 crypt applique SHA-512 **5 000 fois** de suite. Dans le labo :

```bash
time openssl passwd -6 -salt labobob bob
```

```text
$6$labobob$P0C4oOVMvP2xET/urKKFPK21ql29Zp98ORGz8rfRiUYGYouTr1LK/eyalqRZP5MFj89qUBm2xvPG93Ogkje2p0

real	0m0.185s
user	0m0.167s
sys	0m0.017s
```

Pour l'utilisateur légitime, 0,2 seconde à la connexion, ça ne se voit pas. Pour l'attaquant qui teste des milliards de mots de passe, c'est des milliers de fois plus lent qu'un simple SHA-256. Les algorithmes modernes vont plus loin : **bcrypt**, **scrypt**, **yescrypt** et **Argon2** sont lents **et** gourmands en mémoire, ce qui gêne les cartes graphiques que les attaquants utilisent.

:::danger Pour un développeur
Ne stocke **jamais** un mot de passe avec `MD5(mdp)` ou `SHA256(mdp)`, même avec un sel. Utilise une fonction faite pour ça : Argon2 ou bcrypt. En Java avec Spring Security, c'est `BCryptPasswordEncoder` (voir le cours [Spring Boot](/cours/spring-boot)). Et ne code pas ta propre méthode.
:::

## La force brute et la longueur

Quand le dictionnaire échoue, l'attaquant essaie **toutes** les combinaisons : c'est la **force brute**. Le nombre de combinaisons vaut (nombre de caractères possibles) puissance (longueur). Avec 10 milliards d'essais par seconde, l'ordre de grandeur pour une carte graphique sur un hachage rapide et sans sel :

| Mot de passe | Combinaisons | Temps pour tout essayer |
|---|---:|---|
| 4 chiffres (code PIN) | 10⁴ = 10 000 | instantané |
| 8 minuscules | 26⁸ ≈ 2,1 × 10¹¹ | environ 21 secondes |
| 8 caractères : minuscules, majuscules, chiffres | 62⁸ ≈ 2,2 × 10¹⁴ | environ 6 heures |
| 8 caractères parmi les 94 du clavier | 94⁸ ≈ 6,1 × 10¹⁵ | environ 7 jours |
| 12 caractères : minuscules, majuscules, chiffres | 62¹² ≈ 3,2 × 10²¹ | environ 10 000 ans |
| 6 mots tirés au hasard dans une liste de 7 776 | 7776⁶ ≈ 2,2 × 10²³ | environ 700 000 ans |

La **longueur** compte plus que la complexité : chaque caractère en plus multiplie le travail. Une phrase de passe faite de mots **tirés au hasard** (`cheval-agrafe-pile-correct-mardi-lune`) est longue, solide et facile à retenir. Attention : une phrase célèbre ou une citation est dans les dictionnaires.

## Les bonnes pratiques

| Pour toi | Pourquoi |
|---|---|
| un mot de passe **différent** par site | une fuite sur un site ne doit pas ouvrir les autres (*credential stuffing* : réessayer les couples volés ailleurs) |
| un **gestionnaire de mots de passe** (KeePassXC, Bitwarden) | il génère et retient des mots de passe longs et aléatoires |
| la **double authentification** (2FA) | même avec ton mot de passe, il manque à l'attaquant le code de ton téléphone ou ta clé physique |
| des clés plutôt que des mots de passe pour SSH | voir [SSH en profondeur](/cours/securite/02-protocoles/03-ssh) |

:::definition Authentification multifacteur (MFA, 2FA)
Prouver son identité avec au moins **deux** éléments de natures différentes : ce que je **sais** (un mot de passe), ce que je **possède** (un téléphone, une clé USB de sécurité), ce que je **suis** (une empreinte digitale).
:::

## Récapitulatif

| Notion | À retenir |
|---|---|
| stockage | jamais en clair ni chiffré : haché avec un algorithme lent et un sel |
| attaque par dictionnaire | hacher une liste de mots de passe courants et comparer |
| table précalculée | empreintes calculées d'avance ; rendue inutile par le sel |
| sel | aléatoire, unique par compte, stocké en clair |
| `$6$sel$empreinte` | format de `/etc/shadow` (6 = SHA-512 crypt, `$y$` = yescrypt) |
| recalculer | `openssl passwd -6 -salt SEL motdepasse` |
| force brute | la longueur fait exploser le nombre de combinaisons |

## TP

:::labo TP : une base de données qui a fuité
Le fichier `~/fuite.txt` vient d'un site mal programmé : il stockait `utilisateur:SHA-256(mot de passe)`, **sans sel**. Tu as aussi un dictionnaire de mots de passe courants, `~/dico.txt`. Rappel : `sudo` te donne accès à `/etc/shadow`.

@setup rm -f /home/etudiant/memes.txt /home/etudiant/nina.txt /home/etudiant/bob.txt
@setup printf '%s\n' 123456 password azerty soleil bonjour marseille chocolat motdepasse loulou doudou iloveyou football bob alice admin qwerty > /home/etudiant/dico.txt
@setup h() { printf %s "$1" | sha256sum | cut -d' ' -f1; }; { echo "kevin:$(h azerty)"; echo "lea:$(h 'Tr0ub4dor&3')"; echo "marc:$(h azerty)"; echo "nina:$(h chocolat)"; echo "sam:$(h 'c4f3-v3lo-p1ano')"; } > /home/etudiant/fuite.txt
- [ ] Sans rien casser, repère les deux utilisateurs qui ont le **même** mot de passe et écris leurs noms dans `~/memes.txt`, un par ligne | f=/home/etudiant/memes.txt; grep -qx kevin $f && grep -qx marc $f && [ "$(grep -c . $f)" = 2 ]
- [ ] Avec une attaque par dictionnaire, retrouve le mot de passe de `nina` et écris-le dans `~/nina.txt` | [ "$(tr -d ' \n' < /home/etudiant/nina.txt)" = chocolat ]
- [ ] Retrouve le mot de passe de `bob` à partir de sa ligne de `/etc/shadow` (pense au sel !) et écris-le dans `~/bob.txt` | [ "$(tr -d ' \n' < /home/etudiant/bob.txt)" = bob ]
:::

:::details Coup de pouce
- Même mot de passe sans sel = même empreinte : `cut -d: -f2 fuite.txt | sort | uniq -d` affiche l'empreinte en double, puis `grep` la retrouve.
- Pour `nina`, inspire-toi de la boucle `while read -r m` de la leçon et compare chaque empreinte à la sienne.
- Pour `bob`, récupère le sel dans `/etc/shadow`, puis compare `openssl passwd -6 -salt SEL "$m"` à toute la ligne `$6$…`.
:::

## QCM

:::quiz Teste-toi
? Pourquoi un site ne doit-il pas stocker les mots de passe chiffrés ?
- [ ] Le chiffrement est trop lent
- [x] La clé de déchiffrement est sur le même serveur et peut être volée avec la base
- [ ] On ne peut pas chiffrer du texte
> Un hachage, lui, ne se « déchiffre » pas : il n'y a pas de clé à voler.

? Deux comptes ont la même empreinte dans une base **sans sel**. Qu'en conclut l'attaquant ?
- [x] Ils ont le même mot de passe
- [ ] Il y a une collision SHA-256
- [ ] Les comptes sont désactivés
> Sans sel, même mot de passe = même empreinte.

? Le sel est stocké…
- [ ] chiffré, dans un fichier séparé
- [x] en clair, à côté de l'empreinte
- [ ] nulle part : on l'oublie après le hachage
> Il faut le connaître pour recalculer l'empreinte à la connexion. Ce n'est pas un secret.

? Dans `$6$labobob$P0C4oO…`, que représente `labobob` ?
- [ ] Le nom de l'utilisateur
- [x] Le sel
- [ ] Le mot de passe
> Format `$id$sel$empreinte`. `$6$` désigne SHA-512 crypt.

? Contre quoi le sel protège-t-il **le plus** ?
- [x] Les tables précalculées
- [ ] Un mot de passe trop court
- [ ] Le vol de la base de données
> Chaque compte doit être attaqué séparément. Mais un mot de passe faible reste trouvable.

? Pourquoi utilise-t-on des fonctions de hachage **lentes** pour les mots de passe ?
- [ ] Pour économiser le processeur du serveur
- [x] Pour que chaque essai coûte cher à l'attaquant
- [ ] Parce que les fonctions rapides font des collisions
> 0,2 s ne gêne pas l'utilisateur, mais ralentit énormément une attaque qui teste des milliards de mots.

? Lequel est le plus résistant à la force brute ?
- [ ] `P@ss1!`
- [ ] `Azerty2024`
- [x] `vélo-orage-lampe-cactus-jeudi` (mots tirés au hasard)
> La longueur fait exploser le nombre de combinaisons. `Azerty2024` est en plus dans tous les dictionnaires.
:::

## Exercices

:::exercise
1. Lance deux fois `openssl passwd -6 etudiant`. Pourquoi les résultats sont-ils différents ? Comment Linux peut-il vérifier ton mot de passe s'il change à chaque fois ?
2. La ligne de `alice` dans `/etc/shadow` commence par `$6$laboalice$`. Vérifie avec `openssl passwd` que son mot de passe est bien `alice`.
3. Combien de combinaisons pour un mot de passe de 10 caractères pris parmi les 26 minuscules ? Combien de temps à 10 milliards d'essais par seconde ?
4. Un site affiche : « Mot de passe oublié ? Nous vous l'envoyons par mail. » Que peux-tu en déduire sur la façon dont il stocke les mots de passe ?
5. Un développeur stocke `sha256(sel + motdepasse)` avec un sel aléatoire par utilisateur. Qu'a-t-il bien fait ? Que lui manque-t-il ?
6. Pourquoi réutiliser le même mot de passe sur plusieurs sites est-il dangereux, même s'il est long ?
:::

:::details Solutions
1. Sans `-salt`, openssl tire un **sel** aléatoire à chaque fois, donc l'empreinte change. Linux, lui, lit le sel dans `/etc/shadow` et recalcule avec **ce** sel : le résultat est alors toujours le même pour le bon mot de passe.
2. `openssl passwd -6 -salt laboalice alice` affiche `$6$laboalice$Crvb1vYS0VCrn7II2knDEXjI19ZPBI1ovB/eigMGjQ8oiq9MvgBoyELKvEF9vBEXyuivVgTjxLZW/1WQ9qpqC1`, identique à la ligne de `sudo grep alice /etc/shadow`.
3. 26¹⁰ = 141 167 095 653 376 ≈ 1,4 × 10¹⁴ combinaisons, soit environ 14 116 secondes, à peine **4 heures**.
4. Il stocke les mots de passe en clair, ou chiffrés de façon réversible. En cas de fuite, ils seront lus directement. Utilise un mot de passe unique pour ce site.
5. Bien : un sel aléatoire par utilisateur (pas de table précalculée, pas d'empreintes identiques). Il manque la **lenteur** : SHA-256 est très rapide, l'attaquant teste des milliards de mots par seconde. Il faut bcrypt, scrypt ou Argon2.
6. Si un seul site se fait voler sa base (ou stocke mal ses mots de passe), l'attaquant réessaie le couple e-mail / mot de passe sur tous les autres sites (*credential stuffing*). La solidité du mot de passe n'y change rien.
:::
