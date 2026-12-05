## Ne plus taper deux fois la même chose

Chaque soir, tu sauvegardes ton dossier `documents` dans une archive datée. Ça fait trois commandes à retaper, avec la date à ne pas oublier. Un **script** les enregistre une fois pour toutes.

:::definition Script shell
Un **script** est un fichier texte qui contient des commandes, exactement comme tu les taperais. Le shell les exécute l'une après l'autre. Tout ce que tu sais faire dans le terminal (pipes, redirections, `&&`…) marche dans un script.
:::

Dans le dossier `projets`, il y a déjà un petit script :

```bash
cat projets/bonjour.sh
```

```text
#!/bin/bash
echo "Bonjour $USER"
```

## Lancer un script

Trois façons, trois résultats :

```bash
cd projets
bonjour.sh
./bonjour.sh
bash bonjour.sh
```

```text
-bash: bonjour.sh: command not found
-bash: ./bonjour.sh: Permission denied
Bonjour etudiant
```

| Commande | Ce qui se passe |
|---|---|
| `bonjour.sh` | le shell cherche dans les dossiers du `PATH`, pas dans le dossier courant : introuvable |
| `./bonjour.sh` | chemin explicite (« ici ») ; mais le fichier n'a pas le droit `x` |
| `bash bonjour.sh` | on lance `bash` en lui donnant le fichier à lire : pas besoin de `x` |

La façon normale : rendre le script exécutable une fois pour toutes (voir [chmod](/cours/linux/02-utilisateurs-droits/02-droits-rwx#chmod-avec-des-lettres)), puis le lancer avec `./` :

```bash
chmod u+x bonjour.sh
./bonjour.sh
```

```text
Bonjour etudiant
```

:::note Pourquoi le dossier courant n'est-il pas dans le PATH ?
Par sécurité. Si `.` était dans le `PATH`, un fichier piégé nommé `ls` posé dans `/tmp` serait lancé à ta place quand tu tapes `ls` dans ce dossier. Le `./` t'oblige à dire « celui d'ici ».
:::

### Le shebang

La première ligne `#!/bin/bash` s'appelle le **shebang** (de *hash* `#` et *bang* `!`). Elle dit au noyau **quel programme** doit lire le fichier. Sans elle, le script serait lu par le shell courant, ce qui marche… jusqu'au jour où un autre shell l'interprète différemment.

| Shebang | Interpréteur |
|---|---|
| `#!/bin/bash` | bash |
| `#!/bin/sh` | le shell POSIX minimal (sur Debian, `dash`, plus limité que bash) |
| `#!/usr/bin/env python3` | Python, cherché dans le `PATH` |

Toutes les autres lignes qui commencent par `#` sont des **commentaires** : le shell les ignore. Écris-en pour expliquer à quoi sert le script.

:::warning Fins de ligne Windows
Un script écrit sous Windows et copié sur Linux peut échouer avec `/bin/bash^M: bad interpreter`. Windows termine les lignes par `\r\n` (CR LF), Linux par `\n` seul : le `\r` invisible (le `^M`) colle au nom de l'interpréteur. La commande `dos2unix script.sh` corrige le fichier. Le pourquoi de ces octets est dans le cours d'architecture : [la table ASCII](/cours/architecture-ordinateurs/02-texte/01-ascii).
:::

## Les variables

On crée une variable avec `nom=valeur`, on lit sa valeur avec `$nom` :

```bash
nom="Alice"
echo "Bonjour $nom"
```

```text
Bonjour Alice
```

:::danger Pas d'espace autour du =
```bash
nom = "Alice"
```

```text
-bash: nom: command not found
```

Avec des espaces, bash comprend « lance la commande `nom` avec les arguments `=` et `Alice` ». C'est l'erreur numéro 1 des débutants en bash.
:::

### Guillemets doubles, guillemets simples

```bash
echo "Bonjour $nom"
echo 'Bonjour $nom'
```

```text
Bonjour Alice
Bonjour $nom
```

| Guillemets | `$variable` remplacée ? | Usage |
|---|---|---|
| `"..."` (doubles) | **oui** | presque toujours |
| `'...'` (simples) | non, tout est littéral | texte fixe, regex, programmes `awk` |

:::tip Mets tes variables entre guillemets
Écris `"$fichier"` plutôt que `$fichier`. Sans guillemets, un nom de fichier avec un espace (`mon rapport.txt`) serait coupé en deux arguments, comme on l'a vu pour [les noms avec des espaces](/cours/linux/01-prise-en-main/03-manipuler-fichiers#les-noms-avec-des-espaces).
:::

### Les accolades

```bash
fichier=rapport
echo "$fichier_2026.txt"
echo "${fichier}_2026.txt"
```

```text
.txt
rapport_2026.txt
```

Dans le premier cas, bash cherche une variable nommée `fichier_2026`, qui n'existe pas (elle vaut donc la chaîne vide). Les accolades `${...}` délimitent le nom.

### Récupérer le résultat d'une commande : $( )

`$(commande)` est remplacé par ce que la commande affiche. C'est la **substitution de commande** :

```bash
aujourdhui=$(date +%Y-%m-%d)
echo "Nous sommes le $aujourdhui"
nb=$(ls ~ | wc -l)
echo "$nb éléments"
```

```text
Nous sommes le 2026-12-04
6 éléments
```

### Calculer : $(( ))

Le shell ne calcule qu'avec des **entiers**, entre `$((` et `))` :

```bash
echo $(( 3 + 4 * 2 ))
echo $(( 17 / 5 ))
echo $(( 17 % 5 ))
x=5
x=$((x + 1))
echo $x
```

```text
11
3
2
6
```

`/` est une division **entière** (17 / 5 = 3, comme entre deux `int` en [Java](/cours/java)), `%` donne le reste. Pour des nombres à virgule, on passe par `awk` ou `bc`.

## Les arguments d'un script

Comme une commande, un script reçoit des **arguments**. Des variables spéciales permettent de les lire :

| Variable | Contenu |
|---|---|
| `$0` | le nom du script |
| `$1`, `$2`… | le 1er, le 2e… argument |
| `$#` | le **nombre** d'arguments |
| `$@` | **tous** les arguments |
| `$?` | le code de retour de la dernière commande |

Le script `args.sh` :

```bash
#!/bin/bash
echo "Nom du script : $0"
echo "Premier argument : $1"
echo "Deuxième argument : $2"
echo "Nombre d arguments : $#"
echo "Tous les arguments : $@"
```

```bash
./args.sh pomme poire "fruit de la passion"
```

```text
Nom du script : ./args.sh
Premier argument : pomme
Deuxième argument : poire
Nombre d arguments : 3
Tous les arguments : pomme poire fruit de la passion
```

`"fruit de la passion"`, entre guillemets, compte pour **un seul** argument.

:::warning "$@" avec des guillemets
Pour parcourir les arguments, écris `"$@"` (avec les guillemets) : chaque argument reste entier. Le script `guillemets.sh` montre la différence (la boucle `for` est expliquée dans la [leçon suivante](/cours/linux/04-scripts-admin/02-conditions-boucles)) :

```bash
#!/bin/bash
echo "Avec \$@ entre guillemets :"
for a in "$@"; do echo "  [$a]"; done
echo "Sans guillemets :"
for a in $@; do echo "  [$a]"; done
```

```bash
./guillemets.sh un "deux mots"
```

```text
Avec $@ entre guillemets :
  [un]
  [deux mots]
Sans guillemets :
  [un]
  [deux]
  [mots]
```
:::

## Lire au clavier : read

`read variable` attend que l'utilisateur tape une ligne et la range dans la variable. `-p` affiche une question avant :

```bash
#!/bin/bash
# Pose une question et répond
read -p "Ton prénom ? " prenom
echo "Salut $prenom, il est $(date +%H:%M)."
```

```text
Ton prénom ? Léa
Salut Léa, il est 23:03.
```

`read` lit l'**entrée standard** : on peut donc aussi lui envoyer la réponse par un pipe, `echo "Léa" | ./presentation.sh`, pratique pour tester (la question ne s'affiche alors pas, car l'entrée n'est pas un clavier).

## Le code de sortie d'un script

Un script renvoie un [code de retour](/cours/linux/03-processus-filtres/02-redirections-pipes#les-codes-de-retour), comme toute commande. `exit n` arrête le script avec le code `n`. Sans `exit`, c'est le code de la dernière commande.

```bash
#!/bin/bash
# Quitte avec le code 2 si le fichier donné n'existe pas
ls "$1" > /dev/null 2>&1 || exit 2
echo "$1 existe"
exit 0
```

```bash
./verifie.sh notes.txt
echo "code $?"
./verifie.sh absent.txt
echo "code $?"
```

```text
notes.txt existe
code 0
code 2
```

:::tip Des codes qui ont un sens
`0` pour « tout va bien », autre chose pour une erreur. Choisis des codes différents pour des erreurs différentes et note-les en commentaire : un autre script (ou [cron](/cours/linux/04-scripts-admin/03-cron-journaux)) pourra réagir selon le cas.
:::

## Un vrai script : la sauvegarde

```bash
#!/bin/bash
# Sauvegarde un dossier dans une archive datée.
# Usage : ./sauvegarde.sh DOSSIER
dossier=$1
archive="sauvegarde-$(basename "$dossier")-$(date +%Y-%m-%d).tar.gz"
tar czf "$archive" "$dossier"
echo "Archive créée : $archive ($(wc -c < "$archive") octets)"
```

```bash
./sauvegarde.sh documents
```

```text
Archive créée : sauvegarde-documents-2026-12-04.tar.gz (212 octets)
```

- `basename` garde le dernier morceau d'un chemin (`/home/etudiant/documents` → `documents`) ;
- `tar czf archive dossier` crée (`c`) une archive compressée en gzip (`z`) dans le fichier (`f`) donné ; `tar tzf archive` en liste le contenu (`t`).

### Déboguer : bash -x

`bash -x script` affiche chaque commande **avant** de l'exécuter, avec les variables remplacées (lignes `+`) :

```bash
bash -x ./sauvegarde.sh projets
```

```text
+ dossier=projets
++ basename projets
++ date +%Y-%m-%d
+ archive=sauvegarde-projets-2026-12-04.tar.gz
+ tar czf sauvegarde-projets-2026-12-04.tar.gz projets
++ wc -c
+ echo 'Archive créée : sauvegarde-projets-2026-12-04.tar.gz (288 octets)'
Archive créée : sauvegarde-projets-2026-12-04.tar.gz (288 octets)
```

Les `++` sont les commandes lancées par une substitution `$( )`. C'est le premier réflexe quand un script ne fait pas ce que tu crois.

## Ranger ses scripts : ~/bin

Pour lancer tes scripts de n'importe où, sans `./`, range-les dans un dossier `~/bin` et ajoute ce dossier au `PATH` :

```bash
mkdir -p ~/bin
cp verifie.sh ~/bin/verifie
echo 'export PATH="$HOME/bin:$PATH"' >> ~/.bashrc
source ~/.bashrc
verifie notes.txt
```

```text
notes.txt existe
```

- `~/.bashrc` est lu à chaque ouverture d'un shell bash : la modification du `PATH` sera permanente ;
- `source ~/.bashrc` le relit tout de suite dans le shell actuel ;
- `export` transmet la variable aux programmes lancés ensuite.

:::info Sur Debian
Le fichier `~/.profile` créé par défaut ajoute déjà `~/bin` au `PATH` s'il existe, à la connexion suivante. L'extension `.sh` n'est pas obligatoire : pour une commande perso, `verifie` se tape plus vite que `verifie.sh`.
:::

## TP

:::labo TP : tes premières commandes
Écris trois scripts dans `~/bin` (dossier à créer). Utilise `vi` pour les écrire (`i` pour taper, Échap puis `:wq` pour enregistrer), ou `cat > fichier << FIN` (voir le [here-document](/cours/linux/03-processus-filtres/02-redirections-pipes#lire-depuis-un-fichier)). N'oublie pas le shebang ni le droit d'exécution.

@setup rm -rf /home/etudiant/bin
@setup sed -i '/HOME\/bin/d' /home/etudiant/.bashrc 2>/dev/null || true
- [ ] `~/bin/salut` : affiche `Salut X !`, où X est le premier argument (`salut Léa` affiche `Salut Léa !`) | [ "$(su etudiant -c '/home/etudiant/bin/salut Léa')" = "Salut Léa !" ]
- [ ] `~/bin/compte` : affiche le nombre d'arguments reçus (`compte a b "c d"` affiche `3`) | [ "$(su etudiant -c '/home/etudiant/bin/compte a b "c d"')" = 3 ]
- [ ] `~/bin/lignes FICHIER` : affiche **seulement** le nombre de lignes du fichier (`300` pour `access.log`) | [ "$(su etudiant -c '/home/etudiant/bin/lignes /home/etudiant/access.log')" = 300 ] && [ "$(su etudiant -c '/home/etudiant/bin/lignes /home/etudiant/ventes.csv')" = 41 ]
- [ ] `lignes` doit quitter avec le code `3` si le fichier n'est pas lisible | su etudiant -c '/home/etudiant/bin/lignes /fichier/absent' >/dev/null 2>&1; [ $? = 3 ]
- [ ] Ajoute `~/bin` à ton `PATH` dans `~/.bashrc`, pour que `salut toi` marche dans un nouveau shell | [ "$(su etudiant -c 'bash -lc "salut toi"' 2>/dev/null)" = "Salut toi !" ]
:::

## QCM

:::quiz Teste-toi
? À quoi sert la ligne `#!/bin/bash` en tête d'un script ?
- [ ] C'est un commentaire décoratif
- [x] Elle indique au système quel interpréteur doit exécuter le fichier
- [ ] Elle rend le fichier exécutable
> C'est le shebang. Le droit d'exécution, lui, se donne avec `chmod +x`.

? `./script.sh` répond `Permission denied`. Que faire ?
- [ ] `sudo ./script.sh`
- [x] `chmod u+x script.sh`
- [ ] Renommer le fichier sans `.sh`
> Il manque le droit `x`. `sudo` est inutile et dangereux pour ça.

? Que fait `nom = "Léa"` dans bash ?
- [ ] Crée la variable `nom`
- [x] Cherche une commande nommée `nom`
- [ ] Compare `nom` et `Léa`
> Pas d'espace autour du `=` pour une affectation.

? Avec `x=3`, qu'affiche `echo '$x vaut' "$x"` ?
- [x] `$x vaut 3`
- [ ] `3 vaut 3`
- [ ] `$x vaut $x`
> Les guillemets simples empêchent le remplacement, les doubles le permettent.

? Le script est lancé par `./s.sh a "b c" d`. Que vaut `$#` ?
- [ ] 4
- [x] 3
- [ ] 2
> `"b c"` est un seul argument : `a`, `b c` et `d`.

? Qu'affiche `echo $(( 7 / 2 ))` ?
- [ ] 3.5
- [x] 3
- [ ] 4
> Le shell ne calcule qu'en entiers : la division est tronquée.

? Comment voir chaque commande d'un script au moment où elle s'exécute ?
- [ ] `bash -v script.sh`
- [x] `bash -x script.sh`
- [ ] `cat script.sh`
> `-x` (*xtrace*) affiche chaque commande, variables remplacées, précédée de `+`.
:::

## Exercices

:::exercise
1. Écris un script `infos.sh` qui affiche ton nom d'utilisateur, le nom de la machine, la date et le nombre de fichiers de ton dossier personnel.
2. Écris un script `aire.sh` qui reçoit la largeur et la longueur d'un rectangle en arguments, et affiche son aire. Exemple : `./aire.sh 4 7` affiche `Aire : 28`.
3. Écris un script qui demande (avec `read`) un nom de fichier, puis affiche ses 3 premières lignes.
4. Que fait ce script lancé avec `./s.sh notes.txt` ? Et sans argument ?
   ```bash
   #!/bin/bash
   wc -l < "$1" > /dev/null 2>&1 && echo "lisible" || echo "illisible"
   ```
5. Pourquoi `$fichier_2026` n'affiche rien alors que `fichier` vaut `rapport` ? Corrige.
6. Modifie `sauvegarde.sh` pour que l'archive soit rangée dans `~/sauvegardes/` (à créer si besoin).
:::

:::details Solutions
1. ```bash
   #!/bin/bash
   echo "Utilisateur : $(whoami)"
   echo "Machine : $(hostname)"
   echo "Date : $(date)"
   echo "Fichiers : $(ls ~ | wc -l)"
   ```
2. ```bash
   #!/bin/bash
   echo "Aire : $(( $1 * $2 ))"
   ```
3. ```bash
   #!/bin/bash
   read -p "Quel fichier ? " f
   head -n 3 "$f"
   ```
4. Avec `notes.txt`, `wc` réussit : le script affiche `lisible`. Sans argument, `"$1"` est vide et la redirection `< ""` échoue. On voit d'abord `./s.sh: line 2: : No such file or directory`, puis `illisible`. Le message n'est pas masqué par `2>&1` : les redirections sont traitées de gauche à droite, et `<` échoue avant que `2>` soit installé.
5. bash lit le nom de variable le plus long possible : `fichier_2026`, qui n'existe pas. Il faut `${fichier}_2026`.
6. Ajoute `mkdir -p ~/sauvegardes` avant `tar`, et préfixe le nom : `archive="$HOME/sauvegardes/sauvegarde-$(basename "$dossier")-$(date +%Y-%m-%d).tar.gz"`. (`~` n'est pas développé entre guillemets : on utilise `$HOME`.)
:::
