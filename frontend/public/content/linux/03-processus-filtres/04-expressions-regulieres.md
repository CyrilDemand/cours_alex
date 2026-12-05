## Chercher une forme, pas un mot

`grep 404` cherche le texte exact « 404 ». Mais comment trouver :

- toutes les **adresses IP** qui commencent par `192.168.` ?
- toutes les **dates** au format `2026-11-02` ?
- les adresses e-mail **mal formées** dans une liste ?

On ne connaît pas le texte exact, seulement sa **forme**. C'est le rôle des expressions régulières.

:::definition Expression régulière
Une **expression régulière** (*regular expression*, **regex**) est un motif qui décrit un ensemble de textes. Par exemple `^[0-9]{4}-[0-9]{2}-[0-9]{2}$` décrit « 4 chiffres, un tiret, 2 chiffres, un tiret, 2 chiffres ». On les utilise avec `grep`, `sed`, `awk`, mais aussi en Java, en Python, en JavaScript, dans les éditeurs de code…
:::

:::tip Mets toujours la regex entre guillemets
Beaucoup de symboles des regex (`*`, `?`, `[`, `|`, `$`) ont aussi un sens pour le shell. Entre guillemets (simples de préférence), le shell les laisse passer tels quels jusqu'à `grep`.
:::

Dans cette leçon, on utilise `grep -E` (*extended*, regex **étendues**), la syntaxe la plus lisible. On verra à la fin ce qui change sans `-E`.

## Les caractères ordinaires et le point

La plupart des caractères se représentent eux-mêmes : la regex `chat` trouve « chat ». Le **point** `.` remplace **n'importe quel caractère** (exactement un) :

```bash
printf "cat\ncot\ncut\nct\ncoat\nc.t\n" > mots.txt
grep "c.t" mots.txt
```

```text
cat
cot
cut
c.t
```

`ct` n'a rien entre `c` et `t`, `coat` en a deux : ils ne correspondent pas. Pour chercher un **vrai point**, on le protège avec un antislash : `\.`.

```bash
grep "c\.t" mots.txt
```

```text
c.t
```

:::warning Le point dans une adresse IP
`grep "192.168.1.1"` trouve aussi `192x168y1z1`, et `192.168.1.10` (qui contient `192.168.1.1`). Pour une IP, protège les points (`192\.168\.1\.1`) et pense à la fin du motif (ancres et `-w`, plus bas).
:::

## Les ancres : ^ et $

| Symbole | Sens |
|---|---|
| `^` | **début** de ligne |
| `$` | **fin** de ligne |

```bash
grep "^A" notes.txt
grep "é$" notes.txt
grep -c "^192\.168\." access.log
```

```text
A faire : réviser les droits Linux (chmod, chown)
A faire : finir le TP réseau
- café
109
```

109 requêtes viennent du réseau local `192.168.x.x`. Sans `^`, on compterait aussi une ligne qui contiendrait `192.168.` ailleurs.

`^$` décrit une **ligne vide** : `grep -v "^$"` les supprime. Et `grep -vE "^#|^$" fichier` affiche un fichier de configuration sans ses commentaires ni ses lignes vides :

```bash
grep -vE "^#|^$" /etc/inputrc | head -3
```

```text
set input-meta on
set output-meta on
set convert-meta off
```

## Les classes : [ ]

Des crochets décrivent **un** caractère parmi une liste :

| Classe | Correspond à |
|---|---|
| `[aeiouy]` | une voyelle |
| `[0-9]` | un chiffre |
| `[a-z]` | une lettre minuscule (sans accent) |
| `[A-Za-z0-9_]` | une lettre, un chiffre ou `_` |
| `[^0-9]` | un caractère qui n'est **pas** un chiffre (`^` en **tête** de crochets = négation) |

Il existe aussi des classes nommées, qui s'écrivent **entre doubles crochets** :

| Classe nommée | Équivaut à |
|---|---|
| `[[:digit:]]` | `[0-9]` |
| `[[:alpha:]]` | une lettre |
| `[[:alnum:]]` | une lettre ou un chiffre |
| `[[:space:]]` | un espace, une tabulation… |
| `[[:upper:]]` / `[[:lower:]]` | une majuscule / une minuscule |

```bash
grep -E "^[[:alpha:]]+:x:[[:digit:]]{4}:" /etc/passwd
```

```text
etudiant:x:1000:1000:Etudiant:/home/etudiant:/bin/bash
alice:x:1001:1001:Alice:/home/alice:/bin/bash
bob:x:1002:1002:Bob:/home/bob:/bin/bash
```

Les comptes dont l'UID a exactement 4 chiffres. Le `{4}` est un quantificateur : section suivante.

## Les quantificateurs

Un **quantificateur** dit combien de fois l'élément **qui le précède** peut se répéter :

| Quantificateur | Nombre de répétitions |
|---|---|
| `*` | 0 ou plus |
| `+` | 1 ou plus |
| `?` | 0 ou 1 (facultatif) |
| `{3}` | exactement 3 |
| `{2,4}` | de 2 à 4 |
| `{2,}` | 2 ou plus |

Sur un petit fichier :

```bash
printf "ct\ncat\ncaat\ncaaat\n" > c.txt
grep -E "ca*t" c.txt      # ct cat caat caaat
grep -E "ca+t" c.txt      # cat caat caaat
grep -E "ca?t" c.txt      # ct cat
grep -E "ca{2,3}t" c.txt  # caat caaat
```

(Les commentaires résument les sorties obtenues, une ligne par mot.)

:::warning * ne veut pas dire la même chose que dans le shell
Dans les [jokers du shell](/cours/linux/01-prise-en-main/03-manipuler-fichiers#les-jokers), `*.txt` veut dire « n'importe quoi suivi de `.txt` ». En regex, `*` répète **l'élément précédent** : « n'importe quoi » s'écrit `.*` (n'importe quel caractère, 0 fois ou plus). La regex équivalente à `*.txt` est `\.txt$`.
:::

Combinés aux classes, les quantificateurs décrivent des formats :

```bash
echo "2026-11-02" | grep -E "^[0-9]{4}-[0-9]{2}-[0-9]{2}$"
```

```text
2026-11-02
```

### Extraire avec grep -o

`grep -o` n'affiche que le **morceau** qui correspond, un par ligne :

```bash
echo "ab12cd345" | grep -oE "[0-9]+"
```

```text
12
345
```

`+` est **gourmand** : il prend le plus de caractères possible (`345` et pas `3`).

:::example Le piège de l'heure
On veut extraire l'heure `08:05:32` de chaque ligne du journal :

```bash
grep -oE "[0-9]{2}:[0-9]{2}:[0-9]{2}" access.log | head -3
```

```text
26:08:05
26:08:07
26:08:12
```

Raté ! La date s'écrit `01/Dec/2026:08:05:32` : la regex trouve la **première** position qui marche, à partir de `26` (la fin de `2026`). Il faut un repère : l'heure est suivie d'un espace.

```bash
grep -oE "[0-9]{2}:[0-9]{2}:[0-9]{2} " access.log | head -3
```

```text
08:05:32
08:07:42
08:12:49
```

Moralité : teste toujours ta regex sur les vraies données, et regarde ce qu'elle attrape.
:::

## Les groupes et l'alternative

| Syntaxe | Sens |
|---|---|
| `a\|b` | `a` **ou** `b` |
| `( )` | un **groupe** : on peut lui appliquer un quantificateur, ou y mettre une alternative |

```bash
grep -E "^[^;]+;(ecran|clavier);" ventes.csv | head -3
```

```text
2026-11-03;ecran;info;5;180
2026-11-06;clavier;info;2;25
2026-11-06;clavier;info;4;25
```

Lecture : en début de ligne, des caractères qui ne sont pas des `;` (la date), un `;`, puis `ecran` **ou** `clavier`, puis `;`.

Les adresses des réseaux privés (on les retrouve dans le cours [Réseaux](/cours/reseaux)) :

```bash
grep -E "^(10|172\.16|192\.168)\." access.log | cut -d" " -f1 | sort -u
```

```text
10.0.0.5
172.16.0.7
192.168.1.10
192.168.1.20
```

Un groupe peut être répété : `[0-9]+(\.[0-9]+){3}` décrit un nombre suivi de 3 fois « un point et un nombre », la forme d'une adresse IPv4.

```bash
grep -cE "^[0-9]+(\.[0-9]+){3} " access.log
```

```text
300
```

:::warning Les parenthèses ne sont pas facultatives
`^10|172` veut dire « `^10` **ou** `172` n'importe où » : l'alternative `|` a la priorité la plus faible et coupe toute la regex en deux. Pour limiter sa portée, mets-la dans un groupe : `^(10|172)`.
:::

## Un exemple complet : valider des e-mails

```bash
printf "lea.martin@mail.fr\npas-un-email\nhugo@iut.fr\nbob@@mail.fr\n@mail.fr\n" > emails.txt
grep -E "^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}$" emails.txt
```

```text
lea.martin@mail.fr
hugo@iut.fr
```

| Morceau | Sens |
|---|---|
| `^` | début de ligne |
| `[a-z0-9._-]+` | au moins un caractère parmi lettres, chiffres, `.`, `_`, `-` (le `-` en dernier, sinon il définit un intervalle) |
| `@` | une arobase, une seule |
| `[a-z0-9.-]+` | le nom de domaine |
| `\.[a-z]{2,}` | un point, puis au moins 2 lettres (`fr`, `com`…) |
| `$` | fin de ligne : rien après |

:::info Une regex parfaite pour les e-mails n'existe pas
La norme des adresses e-mail est très permissive. Cette regex est une **vérification raisonnable**, pas une preuve. La seule vraie vérification : envoyer un e-mail de confirmation.
:::

## Remplacer avec sed -E

Avec `sed -E`, les groupes servent aussi à **réutiliser** ce qu'ils ont capturé : `\1` est le texte du 1er groupe, `\2` celui du 2e… On convertit les dates `AAAA-MM-JJ` en `JJ/MM/AAAA` :

```bash
sed -E "s/^([0-9]{4})-([0-9]{2})-([0-9]{2})/\3\/\2\/\1/" ventes.csv | head -3
```

```text
date;produit;categorie;quantite;prix_unitaire
02/11/2026;chaise;mobilier;5;75
03/11/2026;souris;info;1;15
```

- `([0-9]{4})` capture l'année dans `\1`, puis le mois dans `\2`, le jour dans `\3` ;
- le remplacement `\3\/\2\/\1` les remet dans l'autre ordre ; les `/` sont protégés par `\` car `/` sépare les parties de la commande `s`.

:::tip Un autre séparateur
`sed` accepte n'importe quel caractère après `s` comme séparateur. Avec `#`, plus besoin de protéger les `/` : `sed -E "s#^([0-9]{4})-([0-9]{2})-([0-9]{2})#\3/\2/\1#"`.
:::

Masquer un numéro de téléphone :

```bash
echo "Tel : 06 12 34 56 78" | sed -E "s/[0-9]{2}( |$)/XX\1/g"
```

```text
Tel : XX XX XX XX XX
```

## Regex de base et regex étendues

Sans `-E`, `grep` et `sed` utilisent les regex **de base** (BRE, *Basic Regular Expressions*). Les symboles `+ ? { } ( ) |` y sont des caractères **ordinaires**, et il faut un antislash pour leur donner leur sens spécial :

```bash
grep "ca+t" c.txt
echo "code $?"
grep "ca\+t" c.txt
```

```text
code 1
cat
caat
caaat
```

Sans `-E`, `ca+t` cherche littéralement « ca+t » : rien trouvé (code 1).

| Étendue (`grep -E`, `sed -E`) | De base (`grep`, `sed`) |
|---|---|
| `a+` | `a\+` |
| `a?` | `a\?` |
| `a{2,3}` | `a\{2,3\}` |
| `(ab)` | `\(ab\)` |

Pour l'alternative, les regex de base écrivent `GET\|POST` (avec un antislash devant la barre). `. * [ ] ^ $` s'écrivent pareil dans les deux. Conseil : utilise **toujours** `-E`, c'est la syntaxe de Java, Python ou JavaScript (`egrep` est un ancien nom de `grep -E`).

## Récapitulatif

| Symbole | Sens | Exemple |
|---|---|---|
| `.` | un caractère quelconque | `c.t` |
| `\.` | un vrai point | `192\.168` |
| `^` / `$` | début / fin de ligne | `^#`, `\.txt$` |
| `[abc]` / `[^abc]` | un caractère de la liste / hors liste | `[0-9]`, `[^;]` |
| `[[:digit:]]` | classe nommée | `[[:space:]]` |
| `*` `+` `?` | 0+, 1+, 0 ou 1 fois | `a*`, `[0-9]+`, `s?` |
| `{n}` `{n,m}` | n fois, de n à m fois | `[0-9]{4}` |
| `( )` | groupe | `(\.[0-9]+){3}` |
| `\|` | alternative | `GET\|POST` |
| `\1` (sed) | texte capturé par le groupe 1 | `s/(a)(b)/\2\1/` |

## TP

:::labo TP : chasse aux motifs
Le fichier `~/regex/contacts.txt` contient des contacts au format `nom;téléphone;e-mail`, avec des erreurs. Utilise `grep -E`, `grep -oE` et `sed -E`. Les fichiers à produire vont dans `~/regex/`.

@setup rm -rf /home/etudiant/regex
@setup mkdir -p /home/etudiant/regex
@setup printf 'Lea Martin;06 12 34 56 78;lea.martin@mail.fr\nHugo Bernard;0712345678;hugo@iut.fr\nChloe Dubois;07 98 76 54 32;chloe.dubois@mail\nNathan Thomas;01 23 45 67 89;nathan@@mail.fr\nInes Robert;06 11 22 33 4;ines.robert@example.com\n' > /home/etudiant/regex/contacts.txt
@setup chown -R etudiant:etudiant /home/etudiant/regex
- [ ] Dans `~/regex/prive.txt` : les lignes de `~/access.log` dont l'IP commence par `10.`, `172.16.` ou `192.168.` | [ "$(cat /home/etudiant/regex/prive.txt)" = "$(grep -E '^(10|172\.16|192\.168)\.' /home/etudiant/access.log)" ]
- [ ] Dans `~/regex/mobiles.txt` : les lignes de `contacts.txt` dont le téléphone est un mobile **bien écrit** : `06` ou `07`, puis 4 fois un espace et 2 chiffres | [ "$(cat /home/etudiant/regex/mobiles.txt)" = "$(printf 'Lea Martin;06 12 34 56 78;lea.martin@mail.fr\nChloe Dubois;07 98 76 54 32;chloe.dubois@mail')" ]
- [ ] Dans `~/regex/emails.txt` : **seulement les adresses** e-mail valides de `contacts.txt` (une par ligne, sans le reste de la ligne) | [ "$(cat /home/etudiant/regex/emails.txt)" = "$(printf 'lea.martin@mail.fr\nhugo@iut.fr\nines.robert@example.com')" ]
- [ ] Dans `~/regex/heures.txt` : l'heure (2 chiffres, par exemple `08`) de chacune des 300 requêtes de `access.log`, une par ligne | [ "$(wc -l < /home/etudiant/regex/heures.txt)" = 300 ] && [ "$(head -1 /home/etudiant/regex/heures.txt)" = 08 ] && ! grep -qvE '^[0-9]{2}$' /home/etudiant/regex/heures.txt
- [ ] Dans `~/regex/ventes-fr.csv` : `ventes.csv` avec les dates au format `JJ/MM/AAAA` | [ "$(cat /home/etudiant/regex/ventes-fr.csv)" = "$(sed -E 's#^([0-9]{4})-([0-9]{2})-([0-9]{2})#\3/\2/\1#' /home/etudiant/ventes.csv)" ]
:::

## QCM

:::quiz Teste-toi
? Quels mots correspondent à la regex `^b.n$` ? (plusieurs réponses)
- [x] `bon`
- [x] `ban`
- [ ] `bien`
- [ ] `bn`
> `.` vaut exactement un caractère, et les ancres interdisent tout autre caractère avant ou après.

? Que décrit `[^0-9]` ?
- [ ] Une ligne qui commence par un chiffre
- [x] Un caractère qui n'est pas un chiffre
- [ ] Un chiffre en début de ligne
> `^` **à l'intérieur** des crochets, en premier, signifie « sauf ». En dehors, c'est le début de ligne.

? Quelle regex correspond à « un ou plusieurs chiffres » ?
- [ ] `[0-9]*`
- [x] `[0-9]+`
- [ ] `[0-9]?`
> `*` accepte zéro chiffre, `?` au plus un. `+` exige au moins un.

? Quelle commande trouve les lignes qui finissent par `.sh` ?
- [ ] `grep "*.sh" fichier`
- [ ] `grep ".sh^" fichier`
- [x] `grep "\.sh$" fichier`
> Le point est protégé, `$` ancre en fin de ligne. `*.sh` est une syntaxe de joker du shell, pas de regex.

? Que donne `echo "2026-11-02" | sed -E "s/([0-9]+)-([0-9]+)-([0-9]+)/\3.\2.\1/"` ?
- [x] `02.11.2026`
- [ ] `2026.11.02`
- [ ] `\3.\2.\1`
> Les groupes capturent 2026, 11 et 02 ; le remplacement les remet dans l'ordre 3, 2, 1.

? Pourquoi `grep "ca+t"` (sans `-E`) ne trouve-t-il pas « caat » ?
- [ ] Parce que `+` n'existe pas en regex
- [x] Parce qu'en regex de base, `+` est un caractère ordinaire
- [ ] Parce que grep ignore les doublons
> Sans `-E`, il faut écrire `ca\+t`. Avec `grep -E`, `ca+t` marche.

? Que trouve `grep -E "^10|172" access.log` ?
- [ ] Les lignes qui commencent par 10 ou par 172
- [x] Les lignes qui commencent par 10, ou qui contiennent 172 n'importe où
> `|` coupe toute la regex en deux. Pour « commence par 10 ou 172 » : `^(10|172)`.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux) :

1. Écris une regex pour un code postal français (5 chiffres) et teste-la sur `75001`, `7500`, `750011`.
2. Affiche les lignes de `/etc/services` qui concernent `ssh`, `http`, `https` ou `domain` (le nom est en début de ligne, suivi d'un espace ou d'une tabulation).
3. Combien de requêtes du journal ont été faites entre 12 h 00 et 13 h 59 ?
4. À quelle heure de la journée le site reçoit-il le plus de requêtes ? Indice : extrais l'heure, puis `sort | uniq -c`.
5. Avec `sed -E`, transforme `Martin, Léa` en `Léa Martin` (prénom puis nom).
6. Que décrit `^[A-Z][a-z]+ [A-Z]+$` ? Donne un texte qui correspond.
:::

:::details Solutions
1. `^[0-9]{5}$`. Test : `printf "75001\n7500\n750011\n" | grep -E "^[0-9]{5}$"` n'affiche que `75001`. Sans les ancres, `750011` serait accepté (il contient 5 chiffres consécutifs).
2. `grep -E "^(ssh|http|https|domain)[[:space:]]" /etc/services` affiche `ssh 22/tcp`, `domain 53/tcp`, `domain 53/udp`, `http 80/tcp`, `https 443/tcp`. Ces numéros de **ports** sont expliqués dans le cours [Réseaux](/cours/reseaux).
3. `grep -cE ":1[2-3]:[0-9]{2}:[0-9]{2} " access.log` : **36**.
4. `grep -oE "[0-9]{4}:[0-9]{2}" access.log | cut -d: -f2 | sort | uniq -c | sort -rn | head -1` : `22 12`, c'est-à-dire 12 h (22 requêtes). On remarque aussi qu'il n'y a aucune requête entre 2 h et 7 h.
5. `echo "Martin, Léa" | sed -E "s/^([^,]+), (.+)$/\2 \1/"`.
6. Un mot qui commence par une majuscule suivie de minuscules, un espace, puis un mot tout en majuscules : un « Prénom NOM », par exemple `Alice DUPONT`.
:::
