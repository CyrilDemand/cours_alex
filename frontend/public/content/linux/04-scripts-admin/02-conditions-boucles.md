## Des scripts qui décident

Les scripts de la [leçon précédente](/cours/linux/04-scripts-admin/01-scripts-bash) exécutaient leurs commandes dans l'ordre, sans réfléchir. Un vrai script doit **réagir** : « si le fichier n'existe pas, afficher une erreur », « pour chaque fichier du dossier, faire ceci ». Ce sont les **conditions** et les **boucles**, comme en [Java](/cours/java), avec une syntaxe à part.

## if : la condition

```bash
#!/bin/bash
# Dit si on est majeur
age=$1
if [ "$age" -ge 18 ]; then
  echo "Majeur"
else
  echo "Mineur"
fi
```

```bash
./age.sh 20
./age.sh 15
```

```text
Majeur
Mineur
```

La structure :

```text
if COMMANDE; then
  ...          ← si COMMANDE a réussi (code 0)
else
  ...          ← sinon
fi             ← « if » à l'envers : fin du bloc
```

:::definition La condition est une commande
En bash, `if` ne teste pas une expression : il **lance une commande** et regarde son [code de retour](/cours/linux/03-processus-filtres/02-redirections-pipes#les-codes-de-retour). Code 0 → on exécute le `then`. Donc n'importe quelle commande peut servir de condition :

```bash
if grep -q café notes.txt; then echo "café trouvé"; fi
```

```text
café trouvé
```
:::

### Plusieurs cas : elif

```bash
#!/bin/bash
# Mention selon une note sur 20
note=$1
if [ "$note" -ge 16 ]; then
  echo "Très bien"
elif [ "$note" -ge 14 ]; then
  echo "Bien"
elif [ "$note" -ge 10 ]; then
  echo "Passable"
else
  echo "Ajourné"
fi
```

`./note.sh 15` affiche `Bien`, `./note.sh 8` affiche `Ajourné`.

## test et [ ]

`[` est une **commande** (un autre nom de `test`), et `]` est son dernier argument. D'où la règle d'or :

:::danger Des espaces partout autour des crochets
`[ "$a" = "b" ]` : un espace après `[`, un avant `]`, et autour de l'opérateur. `["$a"="b"]` cherche une commande nommée `["$a"="b"]`.
:::

### Tester des fichiers

| Test | Vrai si… |
|---|---|
| `[ -e chemin ]` | le chemin **existe** |
| `[ -f chemin ]` | c'est un **fichier** ordinaire |
| `[ -d chemin ]` | c'est un **dossier** |
| `[ -r chemin ]` / `-w` / `-x` | tu peux le lire / l'écrire / l'exécuter |
| `[ -s chemin ]` | le fichier n'est pas vide (*size* > 0) |
| `[ ! -f chemin ]` | `!` inverse : ce n'est **pas** un fichier |

### Comparer des textes et des nombres

| Texte | Nombres | Sens |
|---|---|---|
| `=` | `-eq` | égal (*equal*) |
| `!=` | `-ne` | différent (*not equal*) |
| | `-lt` / `-le` | plus petit / plus petit ou égal (*less than*, *less or equal*) |
| | `-gt` / `-ge` | plus grand / plus grand ou égal (*greater*) |
| `-z "$v"` | | `$v` est vide (*zero length*) |
| `-n "$v"` | | `$v` n'est pas vide |

:::warning = compare des textes, -eq des nombres
`[ 10 -lt 9 ]` est faux (10 n'est pas plus petit que 9). Mais en comparaison de **textes**, « 10 » vient avant « 9 » (comme dans un [tri sans -n](/cours/linux/03-processus-filtres/03-filtres#sort-trier)). Utilise toujours `-eq`, `-lt`… pour des nombres.
:::

### Toujours des guillemets autour des variables

```bash
[ $x -gt 3 ]
```

```text
-bash: [: -gt: unary operator expected
```

`x` n'existe pas : après remplacement, la commande devient `[ -gt 3 ]`, qui n'a pas de sens. Avec `[ "$x" -gt 3 ]`, `[` reçoit au moins une chaîne vide, et le message d'erreur est plus clair.

### Un exemple complet

```bash
#!/bin/bash
# Usage : ./existe.sh CHEMIN
if [ $# -ne 1 ]; then
  echo "Usage : $0 CHEMIN" >&2
  exit 1
fi
if [ -d "$1" ]; then
  echo "$1 est un dossier"
elif [ -f "$1" ]; then
  echo "$1 est un fichier de $(wc -c < "$1") octets"
else
  echo "$1 n'existe pas"
  exit 2
fi
```

```bash
./existe.sh
./existe.sh documents
./existe.sh notes.txt
./existe.sh zzz
```

```text
Usage : ./existe.sh CHEMIN
documents est un dossier
notes.txt est un fichier de 120 octets
zzz n'existe pas
```

`>&2` envoie le message d'usage sur la **sortie d'erreur** : c'est là que vont les messages d'erreur, pour ne pas polluer un éventuel pipe.

:::info [[ ]] : la version bash
bash propose aussi `[[ ... ]]`, plus tolérant (pas besoin de guillemets, `&&` et `||` à l'intérieur, motifs avec `==`). Mais ce n'est pas du shell POSIX : un script en `#!/bin/sh` (lancé par `dash` sur Debian) ne le comprend pas. Dans ce cours, on reste sur `[ ]`, qui marche partout.
:::

## case : choisir selon un motif

Quand on compare une valeur à plusieurs possibilités, `case` est plus lisible qu'une suite de `elif` :

```bash
#!/bin/bash
# Devine le type d'un fichier d'après son extension
case "$1" in
  *.txt|*.md)   echo "texte" ;;
  *.jpg|*.png)  echo "image" ;;
  *.sh)         echo "script" ;;
  *)            echo "inconnu" ;;
esac
```

```bash
for f in a.txt photo.png run.sh data.bin; do ./fichier-type.sh $f; done
```

```text
texte
image
script
inconnu
```

- chaque cas finit par `)` et se termine par `;;` ;
- les motifs sont des [jokers](/cours/linux/01-prise-en-main/03-manipuler-fichiers#les-jokers) (`*`, `?`, `[ ]`), `|` sépare plusieurs motifs ;
- `*)` attrape tout le reste, comme `default` en Java ;
- `esac` = `case` à l'envers.

## for : répéter pour chaque élément

`for` parcourt une **liste** de mots :

```bash
#!/bin/bash
for fruit in pomme poire banane; do
  echo "J'aime la $fruit"
done
for i in $(seq 1 3); do
  echo "Tour $i"
done
for f in ~/documents/*.txt; do
  echo "$(basename "$f") : $(wc -c < "$f") octets"
done
```

```text
J'aime la pomme
J'aime la poire
J'aime la banane
Tour 1
Tour 2
Tour 3
lettre.txt : 21 octets
rapport.txt : 29 octets
```

| Liste | Source |
|---|---|
| `pomme poire banane` | écrite à la main |
| `$(seq 1 3)` | une commande : `seq` affiche les nombres de 1 à 3 |
| `~/documents/*.txt` | un joker : les fichiers qui correspondent |
| `"$@"` | les arguments du script |

C'est l'usage le plus fréquent en administration : appliquer la même action à **tous les fichiers** d'un dossier.

:::tip La forme à la Java
bash connaît aussi `for ((i = 0; i < 3; i++)); do echo $i; done`. Pratique pour compter, mais `$(seq 1 3)` marche aussi dans les autres shells.
:::

## while : répéter tant que

`while` répète tant que sa commande réussit :

```bash
#!/bin/bash
n=3
while [ $n -gt 0 ]; do
  echo "$n..."
  n=$((n - 1))
done
echo "Décollage !"
```

```text
3...
2...
1...
Décollage !
```

`break` sort de la boucle, `continue` passe au tour suivant (dans `for` comme dans `while`). Attention aux boucles infinies : si `n` n'était jamais modifié, le script tournerait sans fin (Ctrl+C pour l'arrêter).

### Lire un fichier ligne par ligne

La forme la plus utile de `while` : `while read`, avec le fichier branché sur l'entrée de la boucle.

```bash
#!/bin/bash
# Lit ventes.csv ligne par ligne
total=0
while IFS=';' read -r date produit categorie quantite prix; do
  [ "$date" = "date" ] && continue      # saute l'en-tête
  if [ "$produit" = "ecran" ]; then
    total=$((total + quantite))
  fi
done < ventes.csv
echo "Écrans vendus : $total"
```

```text
Écrans vendus : 21
```

- `IFS=';'` : le séparateur de champs (*Internal Field Separator*) est le point-virgule ;
- `read -r date produit …` : range chaque champ dans une variable (`-r` garde les `\` tels quels) ;
- `< ventes.csv` après `done` : toute la boucle lit le fichier.

Pour des calculs simples sur un CSV, [awk](/cours/linux/03-processus-filtres/03-filtres#awk-un-petit-langage-pour-les-colonnes) est plus court ; `while read` est utile quand chaque ligne déclenche une **action** (créer un compte, copier un fichier…).

## Les fonctions

Une **fonction** regroupe des commandes sous un nom, pour les réutiliser :

```bash
#!/bin/bash
# Deux fonctions et leurs appels
saluer() {
  echo "Bonjour $1"
}
est_pair() {
  local n=$1
  [ $((n % 2)) -eq 0 ]
}
saluer Alice
saluer Bob
for n in 4 7; do
  if est_pair "$n"; then
    echo "$n est pair"
  else
    echo "$n est impair"
  fi
done
```

```text
Bonjour Alice
Bonjour Bob
4 est pair
7 est impair
```

| Règle | Détail |
|---|---|
| définition | `nom() { commandes; }`, **avant** le premier appel |
| appel | comme une commande : `saluer Alice`, sans parenthèses |
| arguments | `$1`, `$2`, `$#`… **de la fonction** (pas ceux du script) |
| `local` | variable visible seulement dans la fonction |
| résultat | ce qu'elle **affiche** (récupérable avec `$(...)`) |
| `return n` | son code de retour (sinon celui de la dernière commande) |

`est_pair` ne renvoie pas « vrai » ou « faux » : elle se termine par un test, dont le code de retour devient celui de la fonction. On peut donc l'utiliser directement dans un `if`.

## Un script complet : analyser un journal

On rassemble tout : arguments, valeur par défaut, fonctions, conditions, boucle et filtres.

```bash
#!/bin/bash
# Analyse un journal web au format « combined ».
# Usage : ./analyse-log.sh FICHIER [NB_IP]
# Codes de sortie : 0 OK, 1 mauvais usage, 2 fichier illisible

usage() {
  echo "Usage : $0 FICHIER [NB_IP]" >&2
  exit 1
}

compter_code() {
  # $1 = code HTTP, affiche le nombre de requêtes avec ce code
  awk -v c="$1" '$9 == c' "$journal" | wc -l
}

[ $# -ge 1 ] || usage
journal=$1
nb_ip=${2:-3}          # 3 par défaut

if [ ! -r "$journal" ]; then
  echo "Impossible de lire $journal" >&2
  exit 2
fi

echo "== Journal : $journal ($(wc -l < "$journal") requêtes)"
for code in 200 404 500; do
  echo "Code $code : $(compter_code $code)"
done

erreurs=$(compter_code 500)
if [ "$erreurs" -gt 20 ]; then
  echo "ALERTE : $erreurs erreurs serveur !"
fi

echo "== Top $nb_ip des visiteurs"
cut -d' ' -f1 "$journal" | sort | uniq -c | sort -rn | head -n "$nb_ip"
```

```bash
./analyse-log.sh access.log
```

```text
== Journal : access.log (300 requêtes)
Code 200 : 123
Code 404 : 28
Code 500 : 35
ALERTE : 35 erreurs serveur !
== Top 3 des visiteurs
     62 172.16.0.7
     55 192.168.1.10
     54 192.168.1.20
```

```bash
./analyse-log.sh absent.log
echo "code $?"
```

```text
Impossible de lire absent.log
code 2
```

Deux nouveautés :

- `${2:-3}` : la valeur de `$2`, ou `3` si `$2` est vide. C'est un argument **facultatif** avec une valeur par défaut ;
- `awk -v c="$1"` : passe une variable du shell au programme `awk`.

Ce script pourrait tourner chaque nuit et envoyer son rapport : c'est le sujet de la [leçon suivante](/cours/linux/04-scripts-admin/03-cron-journaux).

## Récapitulatif

| Structure | Syntaxe |
|---|---|
| condition | `if [ … ]; then … elif [ … ]; then … else … fi` |
| choix | `case "$v" in motif) … ;; *) … ;; esac` |
| boucle sur une liste | `for x in a b c; do … done` |
| boucle conditionnelle | `while [ … ]; do … done` |
| lire un fichier | `while read -r ligne; do … done < fichier` |
| fonction | `nom() { … }` puis `nom arg1 arg2` |

## TP

:::labo TP : trois commandes utiles
Écris trois scripts dans `~/bin` (déjà créé). Pense au shebang et à `chmod +x`.

@setup rm -rf /home/etudiant/bin /home/etudiant/vrac
@setup mkdir -p /home/etudiant/bin /home/etudiant/vrac
@setup cd /home/etudiant/vrac && touch cours.txt notes.txt vacances.jpg logo.png archive.zip "mon rapport.txt"
@setup chown -R etudiant:etudiant /home/etudiant/bin /home/etudiant/vrac
- [ ] `~/bin/pairimpair N` affiche `pair` ou `impair` | [ "$(su etudiant -c '/home/etudiant/bin/pairimpair 4')" = pair ] && [ "$(su etudiant -c '/home/etudiant/bin/pairimpair 7')" = impair ]
- [ ] `~/bin/table N` affiche la table de multiplication de N, de `N x 1 = N` à `N x 10 = …` (une ligne par produit, exactement ce format) | [ "$(su etudiant -c '/home/etudiant/bin/table 7')" = "$(for i in 1 2 3 4 5 6 7 8 9 10; do echo "7 x $i = $((7 * i))"; done)" ]
- [ ] `~/bin/ranger DOSSIER` : sans argument, affiche un message d'usage et quitte avec le code `1` | su etudiant -c '/home/etudiant/bin/ranger' >/dev/null 2>&1; [ $? = 1 ]
- [ ] `ranger` range les fichiers du dossier dans des sous-dossiers `textes` (`.txt`), `images` (`.jpg`, `.png`) et `autres`. Lance `ranger ~/vrac` (attention au fichier avec un espace !) | d=/home/etudiant/vrac; [ -f $d/textes/cours.txt ] && [ -f "$d/textes/mon rapport.txt" ] && [ -f $d/images/logo.png ] && [ -f $d/images/vacances.jpg ] && [ -f $d/autres/archive.zip ] && [ -z "$(find $d -maxdepth 1 -type f)" ]
:::

## QCM

:::quiz Teste-toi
? Que teste vraiment `if` en bash ?
- [ ] Une expression booléenne, comme en Java
- [x] Le code de retour d'une commande : 0 = vrai
- [ ] Si une variable existe
> `if grep -q …`, `if [ … ]`, `if mkdir …` : n'importe quelle commande. `[` en est une.

? Pourquoi `[$a = 5]` échoue-t-il ?
- [ ] `=` n'existe pas en bash
- [x] Il manque les espaces : `[` est une commande et `]` un argument
- [ ] Il faut écrire `==`
> La bonne forme est `[ "$a" = 5 ]`. Pour des nombres, `[ "$a" -eq 5 ]` est encore mieux.

? Quel test est vrai si `rapport` est un dossier ?
- [ ] `[ -f rapport ]`
- [x] `[ -d rapport ]`
- [ ] `[ -s rapport ]`
> `-d` = *directory*. `-f` est vrai pour un fichier ordinaire.

? Combien de fois `echo` s'exécute-t-il dans `for f in a "b c" d; do echo "$f"; done` ?
- [ ] 4
- [x] 3
- [ ] 1
> `"b c"` entre guillemets est un seul élément de la liste.

? Quelle structure choisir pour « faire une action pour chaque fichier .log d'un dossier » ?
- [x] `for f in dossier/*.log; do … done`
- [ ] `case "$f" in *.log) … esac`
- [ ] `if [ -f *.log ]; then … fi`
> `for` parcourt la liste produite par le joker. `case` sert à choisir selon la forme d'**une** valeur.

? Dans une fonction, que contient `$1` ?
- [ ] Le premier argument du script
- [x] Le premier argument passé à la fonction
- [ ] Le nom de la fonction
> Chaque appel de fonction a ses propres `$1`, `$2`, `$#`.

? Que vaut `${2:-3}` si le script est lancé avec un seul argument ?
- [ ] Une chaîne vide
- [ ] `2`
- [x] `3`
> `$2` est vide, donc la valeur par défaut `3` est utilisée.
:::

## Exercices

:::exercise
1. Écris un script qui reçoit un nombre et affiche s'il est positif, négatif ou nul.
2. Écris un script qui affiche, pour chaque fichier du dossier courant, `NOM : N lignes`. Ignore les dossiers.
3. Écris un script `devine.sh` : il choisit un nombre (fixe, par exemple 42), puis demande des essais avec `read` en répondant « plus grand » ou « plus petit », jusqu'à ce que l'utilisateur trouve.
4. Avec `while read`, affiche le login et le dossier personnel de chaque compte de `/etc/passwd` dont l'UID est supérieur ou égal à 1000.
5. Dans `analyse-log.sh`, ajoute le code `403` à la boucle et une alerte si plus de 50 requêtes ont été refusées. Qu'affiche le script sur `access.log` ?
6. Pourquoi `for f in $(ls)` est-il une mauvaise idée quand un fichier s'appelle `mon rapport.txt` ? Par quoi le remplacer ?
:::

:::details Solutions
1. ```bash
   #!/bin/bash
   if [ "$1" -gt 0 ]; then
     echo "positif"
   elif [ "$1" -lt 0 ]; then
     echo "négatif"
   else
     echo "nul"
   fi
   ```
2. ```bash
   #!/bin/bash
   for f in *; do
     [ -f "$f" ] || continue
     echo "$f : $(wc -l < "$f") lignes"
   done
   ```
3. ```bash
   #!/bin/bash
   secret=42
   essai=-1
   while [ "$essai" -ne "$secret" ]; do
     read -p "Ton essai ? " essai
     if [ "$essai" -lt "$secret" ]; then
       echo "plus grand"
     elif [ "$essai" -gt "$secret" ]; then
       echo "plus petit"
     fi
   done
   echo "Trouvé !"
   ```
4. ```bash
   #!/bin/bash
   while IFS=':' read -r login x uid gid info dossier shell; do
     if [ "$uid" -ge 1000 ]; then
       echo "$login : $dossier"
     fi
   done < /etc/passwd
   ```
   Dans le labo : `nobody : /nonexistent`, `etudiant : /home/etudiant`, `alice : /home/alice`, `bob : /home/bob`.
5. Remplace la liste par `for code in 200 403 404 500` et ajoute :
   ```bash
   refus=$(compter_code 403)
   if [ "$refus" -gt 50 ]; then
     echo "ALERTE : $refus accès refusés !"
   fi
   ```
   Le script affiche en plus `Code 403 : 65` et `ALERTE : 65 accès refusés !`.
6. Le résultat de `$(ls)` est découpé sur les espaces : `mon` et `rapport.txt` deviennent deux éléments, qui n'existent pas. Utilise le joker `for f in *` : chaque nom de fichier reste un seul élément, même avec des espaces.
:::
