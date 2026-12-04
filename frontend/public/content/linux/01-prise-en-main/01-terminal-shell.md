## Pourquoi le terminal ?

Sur un serveur, il n'y a souvent **ni écran ni souris**. On l'administre à distance, en tapant des commandes. Même sur ton PC, le terminal va plus vite que les fenêtres dès qu'il faut répéter une action : renommer 200 photos, chercher une erreur dans un journal de 10 000 lignes, installer un logiciel.

:::definition Terminal et shell
- Le **terminal** est la fenêtre où tu tapes du texte et où s'affichent les réponses.
- Le **shell** est le programme qui lit ce que tu tapes, l'interprète et lance les commandes. Le plus répandu sous Linux s'appelle **bash** (*Bourne Again SHell*).
:::

Le terminal n'est qu'un affichage. C'est le shell qui travaille.

:::tip Un vrai Linux dans ton navigateur
Tout ce cours se pratique sur le [Labo Linux](/outils/labo-linux) : un vrai Linux qui tourne dans ton onglet, sans rien installer. Tu es connecté en tant que `etudiant`. Si tu casses tout, recharge la page : la machine repart de zéro. Les leçons qui contiennent un **TP** démarrent le même labo directement dans la page.
:::

## L'invite de commande

Quand le shell attend une commande, il affiche une **invite** (en anglais *prompt*) :

```text
etudiant@labo:~$
```

| Morceau | Sens |
|---|---|
| `etudiant` | l'utilisateur connecté (toi) |
| `@labo` | le nom de la machine |
| `~` | le dossier où tu te trouves (`~` = ton dossier personnel) |
| `$` | tu es un utilisateur normal |

Si l'invite finit par `#` au lieu de `$`, tu es **root**, l'administrateur qui a tous les droits. On en reparle dans la leçon sur les [utilisateurs](/cours/linux/02-utilisateurs-droits/01-utilisateurs-groupes).

:::note Dans ce cours
Dans les exemples, on n'écrit pas l'invite devant les commandes : tu tapes seulement ce qui est dans le bloc `bash`, puis Entrée. Les sorties affichées sont celles du labo.
:::

## La forme d'une commande

Tape `ls`, puis Entrée. Le shell lance le programme `ls` (*list*), qui affiche le contenu du dossier courant :

```bash
ls
```

```text
access.log  documents   notes.txt   photos      projets     ventes.csv
```

Une commande a toujours la même forme :

```text
commande  [options]  [arguments]
   ls        -l       documents
```

- la **commande** : le nom du programme à lancer ;
- les **options** : elles modifient le comportement, elles commencent par `-` ;
- les **arguments** : ce sur quoi la commande travaille (souvent un fichier ou un dossier).

Les mots sont séparés par des **espaces**. Essayons :

```bash
ls -l documents
```

```text
total 8
-rw-r--r--    1 etudiant etudiant        21 Dec  4 22:06 lettre.txt
-rw-r--r--    1 etudiant etudiant        29 Dec  4 22:06 rapport.txt
```

L'option `-l` (*long*) affiche une ligne détaillée par fichier : droits, propriétaire, taille en octets, date. L'argument `documents` dit **quel dossier** lister.

### Combiner les options

Les options courtes (une lettre) se combinent : `ls -l -a documents` et `ls -la documents` font la même chose.

```bash
ls -la documents
```

```text
total 8
drwxr-xr-x    2 etudiant etudiant        80 Dec  4 22:06 .
drwxr-xr-x    5 etudiant etudiant       160 Dec  4 22:06 ..
-rw-r--r--    1 etudiant etudiant        21 Dec  4 22:06 lettre.txt
-rw-r--r--    1 etudiant etudiant        29 Dec  4 22:06 rapport.txt
```

`-a` (*all*) montre aussi les fichiers **cachés**, ceux dont le nom commence par un point. Ici `.` et `..` : on les explique dans la [leçon suivante](/cours/linux/01-prise-en-main/02-arborescence).

Il existe aussi des options **longues**, avec deux tirets : `--help`, `--color=auto`. Elles ne se combinent pas.

:::warning Majuscules et espaces comptent
Linux distingue les majuscules : `ls -r` (ordre inversé) et `ls -R` (récursif, avec les sous-dossiers) sont deux options différentes, et `Notes.txt` n'est pas `notes.txt`. Et `ls-l` (sans espace) n'est pas `ls -l` : le shell cherche une commande nommée `ls-l`.
:::

## Quand ça ne marche pas

Le shell te répond toujours quelque chose. Apprends à lire ces messages :

```bash
lss
```

```text
-bash: lss: command not found
```

Pas de commande `lss` : faute de frappe.

```bash
ls fichier-absent
```

```text
ls: fichier-absent: No such file or directory
```

Cette fois la commande existe, mais l'argument ne correspond à rien.

:::tip Lis le premier mot du message
Le message commence par **qui** se plaint : `-bash:` (le shell n'a pas trouvé la commande) ou `ls:` (la commande s'est lancée mais a échoué). C'est le premier indice pour corriger.
:::

## Obtenir de l'aide

Personne ne retient toutes les options. Trois réflexes :

| Commande | Pour quoi | Dans le labo |
|---|---|---|
| `commande --help` | résumé des options | oui |
| `man commande` | le manuel complet (*manual*) | non : pas de pages de manuel |
| `help commande` | aide des commandes **internes** de bash (`cd`, `echo`…) | oui |

```bash
ls --help
```

```text
ls: unrecognized option '--help'
BusyBox v1.36.1 (2026-12-04 22:00:33 UTC) multi-call binary.

Usage: ls [-1AaCxdLHRFplinshrSXvctu] [-w WIDTH] [FILE]...

List directory contents

	-1	One column output
	-a	Include names starting with .
	-A	Like -a, but exclude . and ..
	-x	List by lines
	-d	List directory names, not contents
	-L	Follow symlinks
	-H	Follow symlinks on command line
	-R	Recurse
...
```

On a coupé la fin. La première ligne surprend : `ls` du labo ne connaît pas `--help`, mais il affiche quand même son aide.

:::info BusyBox
Le labo utilise **BusyBox** : un seul petit programme qui contient près de 400 commandes (`ls`, `cp`, `grep`…) dans des versions allégées. C'est ce qu'on trouve sur les box internet, les routeurs ou les conteneurs Docker. Sur une Debian ou une Ubuntu « normale », les commandes viennent de **GNU coreutils** : elles ont plus d'options, et `man ls` fonctionne. Les bases de ce cours sont les mêmes partout ; quand une commande diffère, on le signale.
:::

Sur une vraie Debian, `man ls` ouvre le manuel : flèches pour défiler, `/mot` pour chercher, `q` pour quitter.

## Une commande, c'est un programme

La plupart des commandes sont des **fichiers** rangés dans des dossiers comme `/bin` ou `/usr/bin`. La commande `type` dit ce que le shell va lancer :

```bash
type ls cd echo ll
```

```text
ls is aliased to `ls --color=auto'
cd is a shell builtin
echo is a shell builtin
ll is aliased to `ls -l'
```

| Sorte | Exemple | Explication |
|---|---|---|
| **alias** | `ll` | un raccourci : `ll` est remplacé par `ls -l` |
| **commande interne** (*builtin*) | `cd`, `echo` | fournie par bash lui-même |
| **programme** (fichier) | `/bin/ls` | un fichier exécutable sur le disque |

```bash
which ls
```

```text
/bin/ls
```

`which` donne le chemin du programme. Le shell le trouve en cherchant dans la liste de dossiers rangée dans la variable `PATH` :

```bash
echo $PATH
```

```text
/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
```

:::definition Variable d'environnement
Une **variable** est un nom associé à une valeur. Les variables d'**environnement** sont transmises à tous les programmes que tu lances. `echo $NOM` affiche la valeur de `NOM`. Quelques-unes : `$HOME` (ton dossier personnel), `$USER` (ton nom), `$SHELL` (ton shell), `$PATH` (où chercher les commandes).
:::

```bash
echo $SHELL $HOME $USER
```

```text
/bin/bash /home/etudiant etudiant
```

## Quelques commandes pour commencer

| Commande | Rôle | Exemple de sortie dans le labo |
|---|---|---|
| `whoami` | qui suis-je ? | `etudiant` |
| `hostname` | nom de la machine | `labo` |
| `date` | date et heure | `Fri Dec  4 22:32:55 UTC 2026` |
| `uname -r` | version du noyau Linux | `6.8.12` |
| `cal 12 2026` | calendrier du mois | (un calendrier) |
| `echo texte` | affiche le texte | `texte` |
| `clear` | efface l'écran | |

:::definition Noyau
Le **noyau** (*kernel*) est le cœur du système : il gère le processeur, la mémoire, les disques et le réseau. **Linux**, au sens strict, c'est le noyau. Le reste (le shell, `ls`…) vient d'autres projets. Une **distribution** (Debian, Ubuntu, Fedora…) assemble le noyau et ces outils.
:::

## L'historique et la complétion

Deux outils qui font gagner un temps énorme.

### L'historique

Bash garde les commandes que tu as tapées :

- **flèche haut / bas** : remonter dans les commandes précédentes, puis Entrée pour la relancer (ou la modifier avant) ;
- `history` : afficher la liste numérotée ;
- `!!` : relancer la dernière commande ; `!42` : relancer la commande numéro 42 ;
- **Ctrl+R** puis quelques lettres : chercher dans l'historique. Ctrl+R encore pour la correspondance suivante.

```bash
history | tail -3
```

```text
    2  ls -l documents
    3  ls -la documents
    4  history | tail -3
```

(Après avoir tapé `ls`, `ls -l documents` et `ls -la documents` dans un labo tout neuf.)

Le `|` (un *pipe*) envoie le résultat de `history` à `tail -3`, qui garde les 3 dernières lignes. On le verra en détail dans la leçon sur les [redirections et pipes](/cours/linux/03-processus-filtres/02-redirections-pipes).

### La complétion avec Tab

Tape `ls doc` puis la touche **Tab** : bash complète en `ls documents/`. S'il y a plusieurs possibilités, il ne complète rien ; appuie **deux fois** sur Tab pour voir la liste.

:::tip Tab, tout le temps
La complétion évite les fautes de frappe et te dit si le fichier existe : si Tab ne complète pas, c'est souvent que tu n'es pas dans le bon dossier. Elle marche pour les commandes, les fichiers et les dossiers.
:::

### Les raccourcis clavier

| Touches | Effet |
|---|---|
| **Ctrl+C** | interrompre la commande en cours |
| **Ctrl+L** | effacer l'écran (comme `clear`) |
| **Ctrl+D** | fin de saisie ; sur une invite vide : quitter le shell |
| **Ctrl+A** / **Ctrl+E** | aller au début / à la fin de la ligne |
| **Ctrl+U** | effacer du curseur jusqu'au début de la ligne |

:::warning Ctrl+C ne copie pas
Dans un terminal, **Ctrl+C interrompt** la commande. Pour copier, la plupart des terminaux utilisent **Ctrl+Maj+C** et **Ctrl+Maj+V** pour coller.
:::

## TP

:::labo TP : premiers pas
Ouvre le terminal et tape les commandes une par une. Le dossier `bac-a-sable` sera ton terrain de jeu.

@setup rm -rf /home/etudiant/bac-a-sable
- [ ] Crée le dossier `bac-a-sable` dans ton dossier personnel avec `mkdir bac-a-sable` (*make directory*) | test -d /home/etudiant/bac-a-sable
- [ ] Crée `bac-a-sable/a/b/c` en **une seule** commande : `mkdir` avec l'option `-p` (cherche-la dans `mkdir --help`) | test -d /home/etudiant/bac-a-sable/a/b/c
- [ ] Enregistre la date dans un fichier : `date > bac-a-sable/date.txt` (le `>` écrit la sortie dans un fichier au lieu de l'écran) | test -s /home/etudiant/bac-a-sable/date.txt
- [ ] Enregistre la version du noyau dans `bac-a-sable/noyau.txt` | [ "$(cat /home/etudiant/bac-a-sable/noyau.txt)" = "$(uname -r)" ]
- [ ] Enregistre ton historique dans `bac-a-sable/historique.txt` | grep -q "uname -r" /home/etudiant/bac-a-sable/historique.txt
:::

## QCM

:::quiz Teste-toi
? Dans l'invite `etudiant@labo:~$`, que représente `labo` ?
- [ ] Le dossier courant
- [x] Le nom de la machine
- [ ] Le nom du shell
> L'invite suit le modèle `utilisateur@machine:dossier$`. Le `~` est le dossier courant.

? Dans `ls -l documents`, quel est le rôle de `documents` ?
- [ ] Une option
- [x] Un argument
- [ ] Le nom de la commande
> Les options commencent par `-`. `documents` est l'argument : le dossier à lister.

? Quelles commandes sont équivalentes à `ls -la` ? (plusieurs réponses)
- [x] `ls -l -a`
- [x] `ls -al`
- [ ] `ls - la`
- [ ] `ls -LA`
> Les options courtes se combinent dans n'importe quel ordre. Mais `-L` et `-A` sont d'autres options : la casse compte.

? Que signifie `-bash: lss: command not found` ?
- [ ] Le fichier `lss` n'existe pas dans le dossier courant
- [x] Le shell n'a trouvé aucune commande nommée `lss`
- [ ] La commande `ls` a planté
> Le message vient de `-bash` : c'est le shell qui ne trouve pas la commande, dans aucun des dossiers de `$PATH`.

? Une invite qui finit par `#` signifie que…
- [ ] la commande précédente a échoué
- [x] tu es connecté en root, l'administrateur
- [ ] tu es dans un commentaire
> `$` pour un utilisateur normal, `#` pour root. Prudence quand tu vois `#` : root peut tout supprimer.

? Comment chercher dans l'historique une ancienne commande contenant « grep » ?
- [ ] Ctrl+C puis `grep`
- [x] Ctrl+R puis `grep`
- [ ] Tab deux fois
> Ctrl+R lance la recherche inversée dans l'historique. Ctrl+C interrompt, Tab complète.

? `cd` est…
- [ ] un alias de `ls`
- [x] une commande interne de bash
- [ ] un programme dans `/bin`
> `type cd` répond `cd is a shell builtin`. C'est logique : changer de dossier modifie le shell lui-même, un programme externe ne pourrait pas le faire.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux) :

1. Affiche le contenu de `projets` en format long.
2. Que fait `ls -R projets` ? Et `ls -r` ? Vérifie avec `ls --help`.
3. Quelle commande affiche le nom de la machine ? Et ton nom d'utilisateur ?
4. Avec `type`, dis ce que sont `pwd`, `la` et `uname`.
5. Tape `ls pro` puis Tab. Que se passe-t-il ? Et avec `ls p` puis Tab deux fois ?
6. Affiche les variables `HOME` et `PATH`. Dans quel dossier de `PATH` le shell trouve-t-il `ls` ?
:::

:::details Solutions
1. `ls -l projets` : une ligne pour `bonjour.sh` (fichier) et une pour `site` (dossier, la ligne commence par `d`).
2. `-R` liste **récursivement** : `projets`, puis le contenu de `projets/site`. `-r` inverse l'ordre de tri (`ventes.csv` en premier). L'aide dit : `-R Recurse` et `-r Reverse sort order`.
3. `hostname` affiche `labo`, `whoami` affiche `etudiant`.
4. `pwd` et `type` sont des commandes internes (`shell builtin`) ; `la` est un alias de `ls -la` ; `uname` est un programme (`uname is /bin/uname`).
5. `ls pro` + Tab complète en `ls projets/`. Avec `ls p`, deux noms commencent par `p` (`photos` et `projets`) : rien n'est complété au premier Tab, et le second affiche les deux possibilités.
6. `echo $HOME $PATH`. `which ls` répond `/bin/ls` : c'est le dernier dossier de la liste, `/bin`.
:::
