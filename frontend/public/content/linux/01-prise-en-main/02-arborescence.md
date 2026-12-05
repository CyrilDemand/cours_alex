## Un seul arbre

Sous Windows, chaque disque a sa lettre : `C:\`, `D:\`… Sous Linux, il n'y a **qu'un seul arbre**. Tout part d'un dossier unique, la **racine**, notée `/`. Les disques, les clés USB, même les périphériques viennent se « brancher » quelque part dans cet arbre.

```bash
ls /
```

```text
bin      etc      init     mnt      proc     run      srv      tmp      var
dev      home     linuxrc  opt      root     sbin     sys      usr
```

:::definition Arborescence
L'**arborescence** est l'organisation des dossiers en arbre : chaque dossier peut contenir des fichiers et d'autres dossiers. Le dossier tout en haut, qui contient tous les autres, est la **racine** `/`. On dit **répertoire** ou **dossier**, c'est la même chose.
:::

:::warning / et non \
Sous Linux, le séparateur est la barre **oblique** `/` : `/home/etudiant/notes.txt`. Windows utilise la barre inversée `\`. Et sous Linux il n'y a pas d'extension obligatoire : `notes.txt` est un nom comme un autre, le `.txt` n'est qu'une convention.
:::

## Les dossiers importants

Le rangement suit une norme, la **FHS** (*Filesystem Hierarchy Standard*). Tu retrouveras ces dossiers sur toutes les distributions :

| Dossier | Contenu | Exemple dans le labo |
|---|---|---|
| `/` | la racine, le point de départ | |
| `/home` | les dossiers personnels des utilisateurs | `/home/etudiant`, `/home/alice` |
| `/root` | le dossier personnel de root (pas dans `/home`) | interdit à `etudiant` |
| `/bin`, `/usr/bin` | les programmes (*binaries*) de tous | `/bin/ls`, `/usr/bin/sudo` |
| `/sbin`, `/usr/sbin` | les programmes d'administration | `/sbin/fdisk` |
| `/etc` | la **configuration** du système (fichiers texte) | `/etc/passwd`, `/etc/hosts` |
| `/var` | les données **variables** : journaux, files d'attente | `/var/log/messages` |
| `/tmp` | fichiers temporaires, vidé au redémarrage | |
| `/dev` | les périphériques (*devices*) vus comme des fichiers | `/dev/null` |
| `/proc`, `/sys` | des fichiers **virtuels** fabriqués par le noyau | `/proc/meminfo` |
| `/mnt`, `/media` | points de montage (disques, clés USB) | `/mnt` est vide |
| `/opt`, `/srv` | logiciels optionnels, données servies (site web…) | `/srv/www` |

:::tip Pour retenir
- **etc** : « et cetera », tout ce qui se configure.
- **var** : ce qui **var**ie pendant que la machine tourne (journaux, mails, files d'impression).
- **tmp** : **t**e**mp**oraire.
:::

### Tout est fichier

Sous Linux, beaucoup de choses sont présentées **comme des fichiers**, même quand ce n'en sont pas. Par exemple, la mémoire de la machine se lit comme un texte :

```bash
head -5 /proc/meminfo
```

```text
MemTotal:         108552 kB
MemFree:           91416 kB
MemAvailable:      89492 kB
Buffers:               0 kB
Cached:            11448 kB
```

Ce fichier n'existe sur aucun disque : le noyau le fabrique à chaque lecture. De même, `/dev/null` est une « poubelle » : tout ce qu'on y écrit disparaît. On s'en servira dans la leçon sur les [redirections](/cours/linux/03-processus-filtres/02-redirections-pipes).

## Où suis-je ? pwd

À tout moment, le shell a un **répertoire courant** (*working directory*) : le dossier « où tu es ». `pwd` (*print working directory*) l'affiche :

```bash
pwd
```

```text
/home/etudiant
```

À la connexion, tu arrives dans ton **dossier personnel** (*home directory*). C'est là que tu as le droit de ranger tes fichiers.

## Se déplacer : cd

`cd` (*change directory*) change le répertoire courant :

```bash
cd /etc
pwd
```

```text
/etc
```

| Commande | Effet |
|---|---|
| `cd /etc` | aller dans `/etc` |
| `cd ..` | remonter d'un niveau (au dossier parent) |
| `cd` ou `cd ~` | revenir dans ton dossier personnel |
| `cd -` | revenir au dossier précédent (affiche où tu arrives) |

```bash
cd projets/site
pwd
ls
```

```text
/home/etudiant/projets/site
index.html  style.css
```

```bash
cd ../..
pwd
cd -
```

```text
/home/etudiant
/home/etudiant/projets/site
```

`cd -` est pratique pour faire des allers-retours entre deux dossiers.

Les deux erreurs classiques :

```bash
cd /dossier/inexistant
cd notes.txt
```

```text
-bash: cd: /dossier/inexistant: No such file or directory
-bash: cd: notes.txt: Not a directory
```

## Chemins absolus et relatifs

Pour désigner un fichier, on donne son **chemin**. Il y a deux façons de l'écrire.

:::definition Chemin absolu
Un chemin **absolu** commence par `/`. Il part de la racine et marche **quel que soit** le répertoire courant : `/home/etudiant/projets/site/style.css`.
:::

:::definition Chemin relatif
Un chemin **relatif** ne commence pas par `/`. Il part du **répertoire courant** : depuis `/home/etudiant`, `projets/site/style.css` désigne le même fichier.
:::

Comparaison, en étant dans `/home/etudiant` :

| But | Chemin absolu | Chemin relatif |
|---|---|---|
| `notes.txt` | `/home/etudiant/notes.txt` | `notes.txt` |
| le site web | `/home/etudiant/projets/site` | `projets/site` |
| les fichiers d'alice | `/home/alice` | `../alice` |
| la configuration | `/etc` | `../../etc` |

:::tip realpath
`realpath` transforme un chemin relatif en chemin absolu :

```bash
realpath projets/site/style.css
```

```text
/home/etudiant/projets/site/style.css
```
:::

### Les raccourcis . .. et ~

| Symbole | Sens | Exemple |
|---|---|---|
| `.` | le dossier courant | `./bonjour.sh` : le fichier `bonjour.sh` d'ici |
| `..` | le dossier parent | `cat ../notes.txt` |
| `~` | ton dossier personnel | `~/documents` = `/home/etudiant/documents` |
| `~alice` | le dossier personnel d'alice | `/home/alice` |

```bash
echo ~ ~alice
```

```text
/home/etudiant /home/alice
```

Chaque dossier contient deux entrées spéciales, `.` et `..`. Tu les vois avec `ls -a`. On peut même les enchaîner :

```bash
cd /var/log/../../home/./etudiant
pwd
```

```text
/home/etudiant
```

`/var/log/..` = `/var`, puis `..` = `/`, puis `home`, puis `.` (sur place), puis `etudiant`.

:::warning ~ est développé par le shell
C'est **bash** qui remplace `~` par `/home/etudiant` avant de lancer la commande. Entre guillemets, il ne le fait pas : `ls "~"` cherche un dossier nommé littéralement `~`.
:::

## Les fichiers cachés

Un fichier dont le nom commence par un **point** est **caché** : `ls` ne l'affiche pas, `ls -a` oui.

```bash
echo secret > .cache-tp
ls
ls -a
```

```text
access.log  documents   notes.txt   photos      projets     ventes.csv
.           .cache-tp   documents   photos      ventes.csv
..          access.log  notes.txt   projets
```

Ce n'est pas une protection : n'importe qui voit le fichier avec `-a`. C'est juste pour ne pas encombrer l'affichage. Les fichiers de configuration personnels sont cachés : `~/.bashrc` (configuration de bash), `~/.ssh/` (clés SSH, voir la [leçon SSH](/cours/linux/04-scripts-admin/04-ssh)).

## Voir l'arbre : tree

`tree` dessine l'arborescence d'un dossier :

```bash
tree
```

```text
.
├── access.log
├── documents
│   ├── lettre.txt
│   └── rapport.txt
├── notes.txt
├── photos
│   └── vacances.jpg
├── projets
│   ├── bonjour.sh
│   └── site
│       ├── index.html
│       └── style.css
└── ventes.csv

4 directories, 9 files
```

:::info tree selon la distribution
Le `tree` du labo n'a pas d'options. Sur Debian, il faut l'installer (`sudo apt install tree`) et il en a beaucoup, comme `tree -L 2` pour limiter la profondeur à 2 niveaux.
:::

## TP

:::labo TP : se repérer dans l'arbre
Entraîne-toi à te déplacer et à écrire des chemins.

@setup rm -f /home/etudiant/ici.txt /home/etudiant/etc.txt /home/etudiant/chemin.txt /home/etudiant/.cache-tp
- [ ] Va dans `/var/log`, puis écris le répertoire courant dans un fichier avec `pwd > ~/ici.txt` | [ "$(cat /home/etudiant/ici.txt)" = /var/log ]
- [ ] Toujours depuis `/var/log`, enregistre la liste de `/etc` avec un chemin **relatif** : `ls <chemin relatif> > ~/etc.txt` | grep -qx passwd /home/etudiant/etc.txt
- [ ] Reviens dans ton dossier personnel en une commande courte, puis crée un fichier caché `.cache-tp` (par exemple avec `echo x > .cache-tp`) | test -f /home/etudiant/.cache-tp
- [ ] Écris le chemin absolu de `style.css` (dans `projets/site`) dans `~/chemin.txt` | [ "$(cat /home/etudiant/chemin.txt)" = /home/etudiant/projets/site/style.css ]
:::

## QCM

:::quiz Teste-toi
? Quel chemin est **absolu** ?
- [ ] `projets/site`
- [ ] `../etc`
- [x] `/home/etudiant/projets`
- [ ] `./notes.txt`
> Un chemin absolu commence par `/`, la racine.

? Dans quel dossier trouve-t-on la configuration du système ?
- [ ] `/var`
- [x] `/etc`
- [ ] `/bin`
- [ ] `/home`
> `/etc` contient les fichiers de configuration, par exemple `/etc/passwd` ou `/etc/hosts`.

? Tu es dans `/home/etudiant/projets/site`. Où t'emmène `cd ../..` ?
- [ ] `/home`
- [x] `/home/etudiant`
- [ ] `/`
> Premier `..` : `/home/etudiant/projets`, second : `/home/etudiant`.

? Où sont rangés les journaux (logs) ?
- [ ] `/tmp`
- [ ] `/etc/log`
- [x] `/var/log`
> `/var` contient les données qui varient pendant le fonctionnement, dont les journaux.

? Quelles commandes te ramènent dans ton dossier personnel ? (plusieurs réponses)
- [x] `cd`
- [x] `cd ~`
- [ ] `cd /`
- [x] `cd /home/etudiant`
> `cd /` t'emmène à la racine, pas dans ton dossier personnel.

? Pourquoi `ls` n'affiche-t-il pas `.cache-tp` ?
- [ ] Le fichier est protégé par un mot de passe
- [x] Son nom commence par un point, c'est un fichier caché
- [ ] Il est vide
> `ls -a` l'affiche. Un fichier caché n'est pas protégé, il est juste discret.

? Le fichier `/proc/meminfo`…
- [ ] est stocké sur le disque dur
- [x] est fabriqué par le noyau au moment où on le lit
- [ ] contient le mot de passe de root
> `/proc` est un système de fichiers virtuel : le noyau y présente des informations sur le système.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux), depuis ton dossier personnel :

1. Donne le chemin absolu et un chemin relatif de `lettre.txt`.
2. Va dans `/home/etudiant/photos`. Quel chemin relatif mène à `rapport.txt` ?
3. Depuis `/etc`, écris un chemin relatif vers `/var/log/messages`.
4. Que fait `cd ..` quand tu es déjà dans `/` ? Essaie.
5. `ls /home/alice` fonctionne-t-il ? Et `ls /home/alice/..` ? Explique.
6. Affiche le modèle de processeur de la machine en lisant un fichier de `/proc`. Indice : `cat /proc/cpuinfo`.
:::

:::details Solutions
1. Absolu : `/home/etudiant/documents/lettre.txt`. Relatif : `documents/lettre.txt` (ou `./documents/lettre.txt`, ou `~/documents/lettre.txt`, qui est en fait développé en absolu par le shell).
2. `../documents/rapport.txt`.
3. `../var/log/messages` : depuis `/etc`, `..` remonte à `/`.
4. Rien : le parent de `/` est `/` lui-même. `pwd` affiche toujours `/`.
5. Aucun des deux. `ls /home/alice` répond `ls: can't open '/home/alice': Permission denied` : le dossier d'alice est privé (droits `drwx------`, voir la [leçon sur les droits](/cours/linux/02-utilisateurs-droits/02-droits-rwx)). Et `ls /home/alice/..` répond aussi `Permission denied` : le noyau suit le chemin **morceau par morceau**, il doit donc **entrer** dans `alice` avant d'utiliser son `..`. Pour lister `/home`, écris simplement `ls /home`.
6. `grep "model name" /proc/cpuinfo` donne `model name	: Pentium III (Katmai)` : le labo émule un vieux processeur 32 bits.
:::
