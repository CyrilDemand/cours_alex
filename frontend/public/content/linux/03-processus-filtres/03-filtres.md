## Interroger un fichier de 300 lignes

Ton dossier contient `access.log`, le **journal** d'un serveur web : une ligne par page demandée.

```bash
head -3 access.log
```

```text
192.168.1.10 - - [01/Dec/2026:08:05:32 +0100] "GET / HTTP/1.1" 304 0
192.168.1.20 - - [01/Dec/2026:08:07:42 +0100] "GET /cours.html HTTP/1.1" 200 1624
172.16.0.7 - - [01/Dec/2026:08:12:49 +0100] "GET / HTTP/1.1" 200 1735
```

| Champ (séparé par des espaces) | N° | Exemple |
|---|---:|---|
| adresse IP du visiteur | 1 | `192.168.1.10` |
| date et heure | 4 | `[01/Dec/2026:08:05:32` |
| méthode HTTP | 6 | `"GET` |
| page demandée | 7 | `/cours.html` |
| code de réponse | 9 | `200` (OK), `404` (introuvable), `500` (erreur serveur)… |
| taille de la réponse en octets | 10 | `1624` |

Questions : quelle IP visite le plus ? Combien d'erreurs ? Pas besoin de tableur : quelques **filtres** reliés par des [pipes](/cours/linux/03-processus-filtres/02-redirections-pipes#le-pipe) suffisent.

:::definition Filtre
Un **filtre** est une commande qui lit du texte (dans un fichier ou sur son entrée standard), le transforme, et écrit le résultat sur sa sortie standard. `grep`, `cut`, `sort`, `uniq`, `wc`, `tr`, `sed` et `awk` sont des filtres. Ils ne modifient jamais le fichier d'origine (sauf `sed -i`).
:::

## grep : garder des lignes

`grep motif fichier` affiche les lignes qui **contiennent** le motif.

| Option | Effet |
|---|---|
| `-i` | ignorer la casse (majuscules = minuscules) |
| `-v` | in**v**erser : les lignes qui ne contiennent **pas** le motif |
| `-c` | **c**ompter les lignes au lieu de les afficher |
| `-n` | afficher le **n**uméro de ligne |
| `-w` | motif en **mot** entier (`403` mais pas `4031`) |
| `-o` | n'afficher que la partie qui correspond |
| `-r` | chercher dans tous les fichiers d'un dossier |

```bash
grep -n café notes.txt
grep -i "a faire" notes.txt
```

```text
4:- café
A faire : réviser les droits Linux (chmod, chown)
A faire : finir le TP réseau
```

```bash
grep -c GET access.log
grep -c POST access.log
```

```text
259
41
```

259 + 41 = 300 : toutes les requêtes sont des `GET` ou des `POST`.

:::tip -w contre le piège du 4048
Dans la leçon précédente, `grep 404` comptait aussi une ligne de taille `4048`. `grep -w 404` ou `grep " 404 "` règlent le problème.
:::

## cut : garder des colonnes

`cut` découpe chaque ligne selon un **délimiteur** (`-d`) et garde certains **champs** (`-f`, *fields*) :

```bash
cut -d" " -f1 access.log | head -3
```

```text
192.168.1.10
192.168.1.20
172.16.0.7
```

Le fichier `ventes.csv` utilise des points-virgules :

```bash
head -3 ventes.csv
cut -d";" -f2,4 ventes.csv | head -4
```

```text
date;produit;categorie;quantite;prix_unitaire
2026-11-02;chaise;mobilier;5;75
2026-11-03;souris;info;1;15
produit;quantite
chaise;5
souris;1
ecran;5
```

| Forme | Champs gardés |
|---|---|
| `-f2` | le 2e |
| `-f2,4` | le 2e et le 4e |
| `-f2-4` | du 2e au 4e |
| `-c1-10` | les caractères 1 à 10 (sans délimiteur) |

:::definition CSV
Un fichier **CSV** (*Comma-Separated Values*) est un tableau en texte : une ligne par enregistrement, les colonnes séparées par une virgule ou un point-virgule. La première ligne contient souvent les **en-têtes**. Les tableurs et les bases de données savent l'importer : c'est le format d'échange le plus simple.
:::

:::warning cut et les espaces multiples
`cut -d" "` coupe à **chaque** espace : deux espaces de suite font un champ vide. Pour des colonnes alignées par plusieurs espaces (la sortie de `ls -l`, par exemple), utilise `awk` (plus bas), ou `tr -s " "` d'abord.
:::

## sort : trier

`sort` trie les lignes par ordre **alphabétique**. Attention aux nombres :

```bash
printf "10\n9\n100\n" | sort
printf "10\n9\n100\n" | sort -n
```

```text
10
100
9
9
10
100
```

Par ordre alphabétique, « 100 » vient avant « 9 » (comme « ba » avant « c »). `-n` trie par valeur **numérique**.

| Option | Effet |
|---|---|
| `-n` | tri numérique |
| `-r` | ordre inverse (décroissant) |
| `-u` | supprimer les doublons |
| `-t";"` | délimiteur des champs |
| `-k5` | trier selon le 5e champ |

Les trois ventes au prix unitaire le plus élevé :

```bash
sort -t";" -k5 -nr ventes.csv | head -3
```

```text
2026-11-09;bureau;mobilier;5;220
2026-11-09;bureau;mobilier;5;220
2026-11-09;bureau;mobilier;3;220
```

## uniq : compter les répétitions

`uniq` fusionne les lignes identiques **consécutives**. Avec `-c`, il préfixe chaque ligne par son nombre d'occurrences.

:::warning uniq ne voit que les voisins
`uniq` ne compare une ligne qu'à la **précédente**. Il faut presque toujours **trier d'abord** : `sort | uniq`.
:::

Combien d'IP différentes ?

```bash
cut -d" " -f1 access.log | sort | uniq | wc -l
```

```text
6
```

Le classement des visiteurs, la recette la plus célèbre du shell :

```bash
cut -d" " -f1 access.log | sort | uniq -c | sort -rn | head -5
```

```text
     62 172.16.0.7
     55 192.168.1.10
     54 192.168.1.20
     47 198.51.100.3
     42 203.0.113.42
```

Décomposons :

| Étape | Résultat |
|---|---|
| `cut -d" " -f1 access.log` | les 300 IP, une par ligne |
| `sort` | triées : les identiques deviennent voisines |
| `uniq -c` | `62 172.16.0.7`, `40 10.0.0.5`… une ligne par IP, avec son compte |
| `sort -rn` | triées par compte décroissant |
| `head -5` | les 5 premières |

Même recette sur le champ 9, les codes de réponse :

```bash
cut -d" " -f9 access.log | sort | uniq -c | sort -rn
```

```text
    123 200
     65 403
     36 304
     35 500
     28 404
     13 401
```

65 accès refusés (`403`) et 35 erreurs serveur (`500`) : de quoi alerter un administrateur.

## wc : compter

`wc` (*word count*) compte les lignes, les mots et les octets :

```bash
wc notes.txt
```

```text
        6        25       120 notes.txt
```

6 lignes, 25 mots, 120 octets. `-l` (lignes), `-w` (mots) ou `-c` (octets) pour un seul nombre. Attention, `-c` compte des **octets**, pas des caractères : `é` en compte 2 en [UTF-8](/cours/architecture-ordinateurs/02-texte/02-unicode-utf8).

## tr : remplacer des caractères

`tr` (*translate*) remplace ou supprime des **caractères** (un par un, pas des mots). Il ne lit que l'entrée standard.

```bash
echo "Bonjour le monde" | tr " " "\n"
echo "a   b    c" | tr -s " "
echo "06.12.34.56.78" | tr -d "."
```

```text
Bonjour
le
monde
a b c
0612345678
```

| Forme | Effet |
|---|---|
| `tr a-z A-Z` | minuscules → majuscules (ASCII) |
| `tr " " "\n"` | chaque espace devient un saut de ligne |
| `tr -s " "` | réduit les espaces répétés (*squeeze*) |
| `tr -d "."` | supprime (*delete*) les points |

## sed : rechercher et remplacer

`sed` (*stream editor*) modifie le texte ligne par ligne. Sa commande la plus utilisée est la **substitution** `s/ancien/nouveau/` :

```bash
sed "s/A faire/TODO/" notes.txt
```

```text
Liste de courses
- pain
- lait
- café
TODO : réviser les droits Linux (chmod, chown)
TODO : finir le TP réseau
```

Sans option, `s` ne remplace que la **première** occurrence de chaque ligne ; `g` (*global*) les remplace toutes :

```bash
echo "chat chat chat" | sed "s/chat/chien/"
echo "chat chat chat" | sed "s/chat/chien/g"
```

```text
chien chat chat
chien chien chien
```

D'autres commandes utiles :

| Commande | Effet |
|---|---|
| `sed "s/;/,/g" ventes.csv` | remplace tous les `;` par des `,` |
| `sed "1d" ventes.csv` | supprime (*delete*) la ligne 1 (l'en-tête) |
| `sed -n "2,4p" notes.txt` | n'affiche (*print*) que les lignes 2 à 4 |
| `sed -i "s/pain/baguette/" n2.txt` | modifie **le fichier lui-même** (*in place*) |

:::danger sed -i écrit dans le fichier
Sans `-i`, `sed` affiche le résultat et ne touche pas au fichier. Avec `-i`, le fichier est réécrit, sans copie de sécurité. Teste toujours sans `-i` d'abord.
:::

## awk : un petit langage pour les colonnes

`awk` découpe chaque ligne en **champs** numérotés `$1`, `$2`… (séparés par des espaces, ou par le délimiteur donné avec `-F`) et exécute un petit programme. Sa forme :

```text
awk -F';' 'condition { action }' fichier
```

Afficher des colonnes, dans l'ordre qu'on veut :

```bash
awk -F';' '{print $2, $4}' ventes.csv | head -3
```

```text
produit quantite
chaise 5
souris 1
```

Contrairement à `cut`, `awk` **calcule**. Le montant de chaque vente, en sautant l'en-tête (`NR` = numéro de la ligne) :

```bash
awk -F';' 'NR>1 {print $2, $4*$5}' ventes.csv | head -3
```

```text
chaise 375
souris 15
ecran 900
```

Un total, affiché à la fin (`END`) :

```bash
awk -F';' 'NR>1 {total += $4*$5} END {print "CA total :", total}' ventes.csv
```

```text
CA total : 12695
```

Un total **par catégorie**, avec un tableau indexé par le nom :

```bash
awk -F';' 'NR>1 {ca[$3] += $4*$5} END {for (c in ca) print c, ca[c]}' ventes.csv
```

```text
info 4405
mobilier 8235
papeterie 55
```

C'est l'équivalent d'un `SELECT categorie, SUM(quantite * prix_unitaire) … GROUP BY categorie` en SQL (voir les [agrégats](/cours/bases-de-donnees/02-sql/05-agregats)).

Une condition seule affiche les lignes qui la vérifient :

```bash
awk '$9 >= 500 {print $1, $7}' access.log | head -3
awk -F: '$3 >= 1000 {print $1}' /etc/passwd
```

```text
192.168.1.20 /index.html
198.51.100.3 /contact.html
192.168.1.20 /cours.html
nobody
etudiant
alice
bob
```

La seconde liste les comptes d'UID ≥ 1000 dans [/etc/passwd](/cours/linux/02-utilisateurs-droits/01-utilisateurs-groupes#les-comptes-etc-passwd) : `nobody` (65534) s'est glissé parmi les humains.

:::info awk selon les systèmes
Le labo utilise le `awk` de BusyBox ; Debian installe `mawk` par défaut, et `gawk` (GNU awk) est souvent ajouté. Pour ce qui est montré ici (`-F`, `$n`, `NR`, `END`, tableaux), ils se comportent pareil.
:::

## Récapitulatif

| Besoin | Outil | Exemple |
|---|---|---|
| garder des lignes | `grep` | `grep -v GET access.log` |
| garder des colonnes | `cut` | `cut -d";" -f2 ventes.csv` |
| trier | `sort` | `sort -t";" -k4 -n` |
| compter les doublons | `sort \| uniq -c` | `… \| sort \| uniq -c \| sort -rn` |
| compter lignes, mots, octets | `wc` | `wc -l` |
| remplacer des caractères | `tr` | `tr -d "."` |
| remplacer du texte | `sed` | `sed "s/a/b/g"` |
| calculer sur des colonnes | `awk` | `awk -F';' '{s+=$4} END {print s}'` |

## TP

:::labo TP : analyser le journal et les ventes
Chaque réponse s'obtient avec un pipeline. Écris le résultat dans le fichier demandé avec `>`.

@setup rm -f /home/etudiant/ips.txt /home/etudiant/top-ip.txt /home/etudiant/ca.txt /home/etudiant/ventes.tsv /home/etudiant/bureaux.txt
- [ ] Dans `~/ips.txt` : la liste des IP **distinctes** de `access.log`, triées, une par ligne | [ "$(cat /home/etudiant/ips.txt)" = "$(cut -d' ' -f1 /home/etudiant/access.log | sort -u)" ]
- [ ] Dans `~/top-ip.txt` : **seulement** l'IP qui a fait le plus de requêtes (sans le nombre) | [ "$(tr -d ' \n' < /home/etudiant/top-ip.txt)" = 172.16.0.7 ]
- [ ] Dans `~/ca.txt` : le chiffre d'affaires total de `ventes.csv` (quantité × prix), juste le nombre | [ "$(tr -d ' \n' < /home/etudiant/ca.txt)" = 12695 ]
- [ ] Dans `~/ventes.tsv` : `ventes.csv` avec une tabulation (`\t`) à la place de chaque `;` | [ "$(cat /home/etudiant/ventes.tsv)" = "$(tr ';' '\t' < /home/etudiant/ventes.csv)" ]
- [ ] Dans `~/bureaux.txt` : le nombre total de **bureaux** vendus (somme des quantités) | [ "$(tr -d ' \n' < /home/etudiant/bureaux.txt)" = 33 ]
:::

## QCM

:::quiz Teste-toi
? Quelle commande affiche les lignes de `access.log` qui ne contiennent **pas** `GET` ?
- [ ] `grep -c GET access.log`
- [x] `grep -v GET access.log`
- [ ] `grep -i GET access.log`
> `-v` inverse la sélection. `-c` compte, `-i` ignore la casse.

? Pourquoi faut-il `sort` avant `uniq -c` ?
- [ ] Pour que le résultat soit joli
- [x] Parce que `uniq` ne fusionne que les lignes identiques **voisines**
- [ ] Parce que `uniq` refuse un fichier non trié
> Sans tri, `uniq -c` compterait des séries : la même IP apparaîtrait plusieurs fois.

? Dans quel ordre `sort` (sans option) range-t-il `10`, `9`, `100` ?
- [ ] 9, 10, 100
- [x] 10, 100, 9
- [ ] 100, 10, 9
> Tri alphabétique : on compare le premier caractère, « 1 » < « 9 ». Il faut `sort -n` pour un tri numérique.

? Que donne `echo "a-b-c" | sed "s/-/+/"` ?
- [x] `a+b-c`
- [ ] `a+b+c`
- [ ] `a-b-c`
> Sans `g`, seule la première occurrence de chaque ligne est remplacée.

? Quelle commande affiche le 2e champ de chaque ligne de `ventes.csv` ? (plusieurs réponses)
- [x] `cut -d";" -f2 ventes.csv`
- [x] `awk -F';' '{print $2}' ventes.csv`
- [ ] `cut -f2 ventes.csv`
- [ ] `awk '{print $2}' ventes.csv`
> Il faut préciser le délimiteur `;`. Par défaut, `cut` coupe sur les tabulations et `awk` sur les espaces.

? `wc -c` sur un fichier contenant `café` et un saut de ligne affiche…
- [ ] 5
- [x] 6
- [ ] 4
> `-c` compte les octets : c, a, f (3), é (2 octets en UTF-8), `\n` (1). Total 6.

? Que fait `awk -F';' 'NR>1 {s += $4} END {print s}' ventes.csv` ?
- [ ] Affiche la 4e ligne
- [x] Affiche la somme de la 4e colonne, sans l'en-tête
- [ ] Compte les lignes
> `NR>1` saute la ligne 1, `s += $4` cumule, `END` affiche le total après la dernière ligne.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux) :

1. Combien de requêtes ont eu une erreur serveur (code `500`) ?
2. Quelles sont les 3 pages (champ 7) les plus demandées ?
3. Quelle IP a fait le **moins** de requêtes ?
4. Combien d'unités de chaque produit ont été vendues ? Classe du plus vendu au moins vendu.
5. Affiche les ventes de la catégorie `info` dont la quantité est d'au moins 5.
6. Transforme `ventes.csv` en un fichier `ventes-virgules.csv` séparé par des virgules, **sans** la ligne d'en-tête.
7. Quel est le login de l'utilisateur dont l'UID vaut `1002` ? Réponds avec `awk`.
:::

:::details Solutions
1. `grep -c " 500 " access.log` (ou `awk '$9 == 500' access.log | wc -l`) : **35**.
2. `cut -d" " -f7 access.log | sort | uniq -c | sort -rn | head -3` : `/admin` (47), `/images/logo.png` (43), `/login` (41). Les tentatives sur `/admin` sont suspectes.
3. `cut -d" " -f1 access.log | sort | uniq -c | sort -n | head -1` : `40 10.0.0.5`.
4. `awk -F';' 'NR>1 {q[$2] += $4} END {for (p in q) print q[p], p}' ventes.csv | sort -rn`. En tête : `33 bureau`, puis `21 ecran`, `20 cable-hdmi`.
5. `awk -F';' '$3 == "info" && $4 >= 5' ventes.csv`.
6. `sed "1d" ventes.csv | tr ";" "," > ventes-virgules.csv` (ou `sed "1d; s/;/,/g" ventes.csv > ventes-virgules.csv`).
7. `awk -F: '$3 == 1002 {print $1}' /etc/passwd` affiche `bob`.
:::
