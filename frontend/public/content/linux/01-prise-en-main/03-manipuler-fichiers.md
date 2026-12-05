## Ranger ses fichiers en ligne de commande

Dans un explorateur de fichiers, tu fais clic droit, « Nouveau dossier », glisser-déposer, « Supprimer ». Dans le terminal, chacune de ces actions est une commande courte. Cette leçon les passe en revue, dans un dossier d'essai `tp` :

```bash
mkdir tp
cd tp
```

:::tip Suis dans le labo
Ouvre le [Labo Linux](/outils/labo-linux) et tape les commandes en même temps que tu lis. Rien de ce que tu fais là-bas ne peut abîmer ton ordinateur.
:::

## Lister : ls

Tu connais déjà `ls`. Ses options les plus utiles :

| Option | Effet |
|---|---|
| `-l` | format long : droits, propriétaire, taille, date |
| `-a` | montre aussi les fichiers cachés |
| `-h` | tailles lisibles (`22.7K` au lieu de `23286`), avec `-l` |
| `-t` | trie par date de modification, le plus récent d'abord |
| `-S` | trie par taille, le plus gros d'abord |
| `-r` | inverse l'ordre de tri |
| `-R` | descend dans les sous-dossiers |
| `-d` | affiche le dossier lui-même, pas son contenu |

`ls -lt` (les plus récents d'abord) et `ls -lhS` (les plus gros d'abord) sont deux combinaisons à connaître.

## Créer : mkdir et touch

`mkdir` (*make directory*) crée un dossier. Avec `-p` (*parents*), il crée aussi les dossiers intermédiaires, et ne se plaint pas si le dossier existe déjà :

```bash
mkdir -p archives/2026/novembre
```

`touch` crée un fichier **vide** (ou met à jour la date d'un fichier existant) :

```bash
touch a.txt b.txt
ls -l
```

```text
total 0
-rw-r--r--    1 etudiant etudiant         0 Dec  4 22:37 a.txt
-rw-r--r--    1 etudiant etudiant         0 Dec  4 22:37 b.txt
```

Taille `0` : les fichiers sont vides. Pour y mettre du texte rapidement, `echo` et une redirection `>` :

```bash
echo "ancien" > a.txt
```

## Copier : cp

`cp source destination` (*copy*) :

```bash
cp ../notes.txt .
cp notes.txt copie.txt
ls
```

```text
a.txt      archives   b.txt      copie.txt  notes.txt
```

- `cp ../notes.txt .` copie `notes.txt` du dossier parent **ici** (`.`), sous le même nom ;
- `cp notes.txt copie.txt` crée une copie sous un autre nom.

Pour copier un **dossier**, il faut `-r` (*recursive*) :

```bash
cp ../projets/site archives/
```

```text
cp: omitting directory '../projets/site'
```

```bash
cp -r ../projets/site archives/
tree archives
```

```text
archives
├── 2026
│   └── novembre
└── site
    ├── index.html
    └── style.css

3 directories, 2 files
```

:::danger cp écrase sans prévenir
Si la destination existe, elle est **remplacée sans question** :

```bash
echo "ancien" > a.txt
echo "nouveau" > b.txt
cp b.txt a.txt
cat a.txt
```

```text
nouveau
```

Le contenu « ancien » est perdu. L'option `-i` (*interactive*) demande confirmation : `cp: overwrite 'notes.txt'?` ; réponds `y` (oui) ou `n` (non).
:::

## Déplacer et renommer : mv

`mv` (*move*) sert à **deux choses** :

| Commande | Effet |
|---|---|
| `mv copie.txt courses.txt` | **renomme** `copie.txt` en `courses.txt` |
| `mv a.txt b.txt archives/` | **déplace** les deux fichiers dans `archives` |

Si le dernier argument est un dossier existant, on déplace dedans ; sinon, on renomme. Il n'y a pas de commande « rename » séparée.

```bash
mv copie.txt courses.txt
mv a.txt b.txt archives/
ls
ls archives
```

```text
archives     courses.txt  notes.txt
2026   a.txt  b.txt  site
```

Contrairement à `cp`, `mv` déplace les dossiers sans option `-r`. Comme `cp`, il **écrase** une destination existante (sauf avec `-i`).

## Supprimer : rm et rmdir

`rm` (*remove*) supprime des fichiers :

```bash
rm courses.txt
```

Pour les dossiers :

```bash
rmdir archives
rm archives
rm -r archives
```

```text
rmdir: 'archives': Directory not empty
rm: 'archives' is a directory
```

- `rmdir` ne supprime qu'un dossier **vide** ;
- `rm` refuse un dossier ;
- `rm -r` supprime le dossier **et tout son contenu**.

:::danger Pas de corbeille
`rm` ne passe **pas** par une corbeille : le fichier est perdu, définitivement. Et `rm -rf` (`-f` = *force*, sans question ni erreur) sur le mauvais dossier peut détruire un système entier. Avant de taper `rm -r`, relis le chemin. Sur un fichier important, utilise `rm -i`, qui demande `rm: remove 'notes.txt'?`.
:::

## Les noms avec des espaces

Le shell coupe la ligne sur les espaces. Un nom avec un espace doit être **entre guillemets** :

```bash
touch "mon fichier.txt"
ls -l mon fichier.txt
```

```text
ls: mon: No such file or directory
ls: fichier.txt: No such file or directory
```

Sans guillemets, `ls` reçoit **deux** arguments, `mon` et `fichier.txt`. Il fallait écrire `ls -l "mon fichier.txt"` (ou `mon\ fichier.txt`, l'antislash protège l'espace). La complétion avec Tab ajoute ces protections pour toi.

:::tip Une habitude simple
Pour tes propres fichiers, évite les espaces et les accents : `rapport-final.txt` plutôt que `Rapport final.txt`. Tu t'épargneras beaucoup de guillemets.
:::

## Les jokers

Les **jokers** (en anglais *wildcards* ou *globs*) désignent plusieurs fichiers d'un coup :

| Joker | Remplace | Exemple | Correspond à |
|---|---|---|---|
| `*` | n'importe quelle suite de caractères (même vide) | `*.txt` | `notes.txt`, `a.txt`… |
| `?` | exactement un caractère | `?????.txt` | `notes.txt` (5 lettres) |
| `[abc]` | un caractère parmi la liste | `[an]*` | ce qui commence par `a` ou `n` |

Dans ton dossier personnel :

```bash
ls documents/*.txt
ls -d p*
echo [an]*
```

```text
documents/lettre.txt   documents/rapport.txt
photos   projets
access.log notes.txt
```

:::definition Développement des jokers
C'est le **shell** qui remplace `*.txt` par la liste des fichiers, **avant** de lancer la commande. `ls` reçoit directement `documents/lettre.txt documents/rapport.txt`. C'est pourquoi `echo *` affiche la liste des fichiers : `echo` ne fait qu'afficher ce que le shell lui donne.
:::

Si aucun fichier ne correspond, bash laisse le motif tel quel :

```bash
ls *.pdf
```

```text
ls: *.pdf: No such file or directory
```

:::warning rm et les jokers
`rm *` supprime tout le dossier courant. `rm * .tmp` (avec un espace en trop) supprime **tout**, puis cherche un fichier `.tmp`. Avant un `rm` avec joker, teste le motif avec `echo` ou `ls` : `echo *.tmp` te montre exactement ce qui sera supprimé.
:::

## Lire un fichier

| Commande | Usage |
|---|---|
| `cat fichier` | affiche tout le fichier d'un coup (*concatenate*) |
| `cat -n fichier` | idem, avec les numéros de ligne |
| `less fichier` | affiche page par page ; `q` pour quitter |
| `head -n 5 fichier` | les 5 premières lignes (10 par défaut) |
| `tail -n 5 fichier` | les 5 dernières lignes (10 par défaut) |
| `tail -f fichier` | suit le fichier : affiche les lignes au fur et à mesure qu'elles arrivent |

```bash
cat -n notes.txt
```

```text
     1	Liste de courses
     2	- pain
     3	- lait
     4	- café
     5	A faire : réviser les droits Linux (chmod, chown)
     6	A faire : finir le TP réseau
```

```bash
head -n 3 access.log
tail -n 2 ventes.csv
```

```text
192.168.1.10 - - [01/Dec/2026:08:05:32 +0100] "GET / HTTP/1.1" 304 0
192.168.1.20 - - [01/Dec/2026:08:07:42 +0100] "GET /cours.html HTTP/1.1" 200 1624
172.16.0.7 - - [01/Dec/2026:08:12:49 +0100] "GET / HTTP/1.1" 200 1735
2026-11-13;cable-hdmi;info;4;9
2026-11-14;cable-hdmi;info;6;9
```

`access.log` fait 300 lignes : `cat` le ferait défiler trop vite. Utilise `less access.log` :

| Touche dans `less` | Effet |
|---|---|
| Espace / `b` | page suivante / précédente |
| flèches | ligne par ligne |
| `/mot` puis Entrée | chercher `mot` ; `n` pour l'occurrence suivante |
| `G` / `g` | aller à la fin / au début |
| `q` | quitter |

:::tip tail -f pour surveiller
Sur un serveur, `tail -f /var/log/messages` affiche les nouvelles lignes du journal en direct. Ctrl+C pour arrêter. On y revient dans la leçon sur les [journaux](/cours/linux/04-scripts-admin/03-cron-journaux).
:::

:::info Et pour voir les octets ?
`cat` interprète les octets comme du texte. Pour voir les octets eux-mêmes (en hexadécimal), utilise `xxd` ou `hexdump`, présentés dans le cours d'architecture : [inspecter des fichiers sous Linux](/cours/architecture-ordinateurs/03-linux/01-inspecter-fichiers).
:::

## Modifier un fichier : un éditeur

Pour écrire plus qu'une ligne, il faut un **éditeur de texte** en mode terminal. Sur Debian, le plus simple est **nano** (raccourcis affichés en bas de l'écran, Ctrl+O pour enregistrer, Ctrl+X pour quitter). Le labo n'a pas nano, mais **vi**, présent sur tous les Unix :

| Dans `vi` | Effet |
|---|---|
| `i` | passer en mode **insertion** : tu peux taper du texte |
| Échap | revenir en mode **commande** |
| `:w` puis Entrée | enregistrer (*write*) |
| `:q` puis Entrée | quitter ; `:wq` enregistrer et quitter |
| `:q!` puis Entrée | quitter **sans** enregistrer |
| `dd` | supprimer la ligne (en mode commande) |

:::warning Coincé dans vi ?
Si tu ne sais plus où tu en es : Échap, puis `:q!`, puis Entrée. Tu ressors sans rien modifier.
:::

## Récapitulatif

| Je veux… | Commande |
|---|---|
| créer un dossier (et ses parents) | `mkdir -p a/b/c` |
| créer un fichier vide | `touch f.txt` |
| copier un fichier / un dossier | `cp src dest` / `cp -r src dest` |
| renommer ou déplacer | `mv ancien nouveau` / `mv f.txt dossier/` |
| supprimer un fichier / un dossier | `rm f.txt` / `rm -r dossier` |
| voir un fichier | `cat`, `less`, `head`, `tail` |

## TP

:::labo TP : faire le ménage
Le dossier `~/rangement` est en désordre : des factures, des photos, des fichiers temporaires et un journal. Range-le. Utilise les jokers : chaque étape tient en **une** commande.

@setup rm -rf /home/etudiant/rangement
@setup mkdir -p /home/etudiant/rangement
@setup cd /home/etudiant/rangement && touch facture-01.pdf facture-02.pdf photo1.jpg photo2.jpg brouillon.tmp notes.tmp
@setup for i in $(seq 1 10); do echo "ligne $i"; done > /home/etudiant/rangement/journal.txt
@setup chown -R etudiant:etudiant /home/etudiant/rangement
- [ ] Va dans `~/rangement` et crée les dossiers `factures` et `images` | test -d /home/etudiant/rangement/factures && test -d /home/etudiant/rangement/images
- [ ] **Déplace** les fichiers `.pdf` dans `factures` | [ "$(ls /home/etudiant/rangement/factures | wc -l)" = 2 ] && ! ls /home/etudiant/rangement/*.pdf >/dev/null 2>&1
- [ ] **Copie** les photos `.jpg` dans `images` (elles restent aussi à leur place) | test -f /home/etudiant/rangement/images/photo1.jpg && test -f /home/etudiant/rangement/images/photo2.jpg && test -f /home/etudiant/rangement/photo1.jpg
- [ ] Supprime les fichiers `.tmp` (vérifie d'abord avec `echo *.tmp`) | ! ls /home/etudiant/rangement/*.tmp >/dev/null 2>&1
- [ ] Enregistre les 3 dernières lignes de `journal.txt` dans `fin.txt` (avec `> fin.txt`) | [ "$(cat /home/etudiant/rangement/fin.txt)" = "$(printf 'ligne 8\nligne 9\nligne 10')" ]
- [ ] Renomme `journal.txt` en `journal-2026.txt` | test -f /home/etudiant/rangement/journal-2026.txt && ! test -e /home/etudiant/rangement/journal.txt
:::

## QCM

:::quiz Teste-toi
? Quelle commande renomme `brouillon.txt` en `final.txt` ?
- [ ] `rename brouillon.txt final.txt`
- [ ] `cp brouillon.txt final.txt`
- [x] `mv brouillon.txt final.txt`
> `mv` renomme (ou déplace). `cp` ferait une copie : `brouillon.txt` existerait toujours.

? Pourquoi `cp projets sauvegarde` échoue-t-il alors que `projets` existe ?
- [ ] Il faut être root
- [x] `projets` est un dossier : il faut `cp -r`
- [ ] La destination doit exister
> Sans `-r`, `cp` refuse les dossiers : `cp: omitting directory`.

? Tu tapes `rm notes.txt`. Comment récupérer le fichier ?
- [ ] Dans la corbeille, `~/.Trash`
- [ ] Avec `undo`
- [x] On ne peut pas (sauf sauvegarde)
> `rm` supprime définitivement. D'où l'intérêt de `rm -i` et des sauvegardes.

? Dans ton dossier personnel, que donne `echo [an]*` ?
- [ ] `[an]*`
- [x] `access.log notes.txt`
- [ ] `access.log documents notes.txt`
> `[an]*` : un premier caractère `a` ou `n`, puis n'importe quoi. `documents` commence par `d`.

? Qui remplace `*.txt` par la liste des fichiers ?
- [ ] La commande `ls`
- [x] Le shell, avant de lancer la commande
- [ ] Le noyau
> Le développement des jokers est fait par bash. La commande reçoit la liste déjà prête.

? Quelle commande affiche les 20 dernières lignes de `access.log` ?
- [ ] `head -n 20 access.log`
- [x] `tail -n 20 access.log`
- [ ] `less -20 access.log`
> `head` = début, `tail` = fin (la « queue »).

? Que fait `touch rapport.txt` si le fichier existe déjà ?
- [ ] Il l'efface
- [ ] Il affiche une erreur
- [x] Il met à jour sa date de modification, sans toucher au contenu
> `touch` crée le fichier s'il n'existe pas, sinon il change seulement ses dates.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux), depuis ton dossier personnel :

1. Crée en une commande l'arborescence `cours/linux/tp1` et `cours/linux/tp2`. Indice : `mkdir -p` accepte plusieurs arguments.
2. Copie tout le dossier `projets` dans `cours/` sous le nom `projets-sauvegarde`.
3. Déplace `notes.txt` dans `cours/`, puis remets-le à sa place.
4. Affiche les lignes 1 à 5 de `ventes.csv`, puis seulement la dernière ligne.
5. Que fait `cp documents/*.txt cours/linux/tp1/` ? Vérifie avec `ls`.
6. Supprime tout le dossier `cours` en une commande.
7. Explique la différence entre `rm *.tmp` et `rm * .tmp`.
:::

:::details Solutions
1. `mkdir -p cours/linux/tp1 cours/linux/tp2`. `-p` crée `cours` et `cours/linux` au passage.
2. `cp -r projets cours/projets-sauvegarde`. Comme `cours/projets-sauvegarde` n'existe pas encore, la copie prend ce nom.
3. `mv notes.txt cours/`, puis `mv cours/notes.txt .` (ou `mv cours/notes.txt ~`).
4. `head -n 5 ventes.csv` (la ligne d'en-tête `date;produit;categorie;quantite;prix_unitaire` et 4 ventes), puis `tail -n 1 ventes.csv`, qui affiche `2026-11-14;cable-hdmi;info;6;9`.
5. Le shell remplace `documents/*.txt` par `documents/lettre.txt documents/rapport.txt` : les deux fichiers sont copiés dans `tp1`. `ls cours/linux/tp1` affiche `lettre.txt   rapport.txt`.
6. `rm -r cours`.
7. `rm *.tmp` supprime les fichiers qui finissent par `.tmp`. `rm * .tmp` reçoit **deux** arguments : `*` (tous les fichiers du dossier) et `.tmp`. Il supprime donc **tous les fichiers** du dossier (les dossiers survivent, faute de `-r` : `rm: 'documents' is a directory`), puis signale `rm: can't remove '.tmp': No such file or directory`.
:::
