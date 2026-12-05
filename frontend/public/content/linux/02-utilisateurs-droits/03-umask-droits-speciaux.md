## D'où viennent les droits d'un nouveau fichier ?

Crée un fichier et un dossier, sans rien préciser :

```bash
touch nouveau.txt
mkdir nouveau-dossier
ls -ld nouveau.txt nouveau-dossier
```

```text
drwxr-xr-x    2 etudiant etudiant        40 Dec  4 22:48 nouveau-dossier
-rw-r--r--    1 etudiant etudiant         0 Dec  4 22:48 nouveau.txt
```

`644` pour le fichier, `755` pour le dossier. Qui a choisi ? Le **umask**.

## Le umask

:::definition umask
Le **umask** (*user file-creation mode mask*) est un **masque** : la liste des droits à **retirer** à chaque création de fichier ou de dossier. Il est propre à chaque shell, et s'écrit en octal.
:::

```bash
umask
```

```text
0022
```

Les programmes demandent au départ :

- `666` (`rw-rw-rw-`) pour un **fichier** : jamais `x` d'office, un fichier n'est pas un programme par défaut ;
- `777` (`rwxrwxrwx`) pour un **dossier**.

Puis le système **retire** les droits du masque :

| | Fichier | Dossier |
|---|---|---|
| Demandé | `666` = `rw-rw-rw-` | `777` = `rwxrwxrwx` |
| Masque `022` | retire `w` au groupe et aux autres | idem |
| Résultat | `644` = `rw-r--r--` | `755` = `rwxr-xr-x` |

:::warning Ce n'est pas une soustraction
On **retire des bits**, on ne soustrait pas des nombres. Avec un umask `033`, un fichier donne `644` (on ne peut pas retirer un `x` qui n'y était pas), alors que `666 - 033` ferait `633`. Raisonne droit par droit : le résultat, ce sont les droits demandés **et pas** ceux du masque.
:::

### Changer son umask

```bash
umask 077
touch secret.txt
mkdir secret-dossier
ls -ld secret.txt secret-dossier
```

```text
drwx------    2 etudiant etudiant        40 Dec  4 22:48 secret-dossier
-rw-------    1 etudiant etudiant         0 Dec  4 22:48 secret.txt
```

Avec `077`, tout ce que tu crées est privé. Les valeurs courantes :

| umask | Fichier | Dossier | Usage |
|---:|---|---|---|
| `022` | `644` | `755` | défaut sur Debian : tout le monde lit |
| `027` | `640` | `750` | serveurs : le groupe lit, les autres rien |
| `077` | `600` | `700` | confidentialité maximale |
| `002` | `664` | `775` | travail en équipe : le groupe peut modifier |

`umask 077` ne vaut que pour le shell en cours. Pour le garder, ajoute la ligne dans ton fichier `~/.bashrc`, lu au démarrage de chaque shell bash. `umask -S` l'affiche en lettres : `u=rwx,g=rx,o=rx` pour `022`, c'est-à-dire les droits **conservés**.

:::note Les fichiers existants ne changent pas
Le umask ne s'applique qu'à la **création**. Pour modifier des fichiers existants, c'est `chmod`.
:::

## Les droits spéciaux

Les droits `rwx` ne suffisent pas pour trois situations réelles. Linux ajoute trois bits spéciaux, placés **avant** les trois chiffres habituels :

| Bit | Valeur | Sur un fichier | Sur un dossier |
|---|---:|---|---|
| **setuid** | 4 | s'exécute avec l'identité du **propriétaire** du fichier | (sans effet sous Linux) |
| **setgid** | 2 | s'exécute avec le **groupe** du fichier | les fichiers créés dedans **héritent du groupe** du dossier |
| **sticky** | 1 | (sans effet sous Linux) | seul le propriétaire d'un fichier peut le supprimer |

## setuid : emprunter l'identité du propriétaire

**Le problème.** Pour changer ton mot de passe, `passwd` doit écrire dans `/etc/shadow`. Or ce fichier n'est modifiable que par root. Comment un utilisateur normal y arrive-t-il ?

**La solution.** Le programme porte le bit **setuid** (*set user ID*) : quand quelqu'un le lance, le processus prend l'identité du **propriétaire du fichier** (root), et non celle de la personne qui l'a lancé. Le programme lui-même s'assure qu'on ne modifie que **son** mot de passe.

Dans le labo, deux programmes sont setuid :

```bash
ls -l /usr/bin/sudo /bin/busybox
```

```text
-rwsr-xr-x    1 root     root       2344268 Dec  4 22:29 /bin/busybox
-rwsr-xr-x    1 root     root        865164 Dec  4 22:29 /usr/bin/sudo
```

Le `s` à la place du `x` du propriétaire signale le setuid. C'est ainsi que `sudo` peut te donner les droits de root : il **démarre** en root grâce au bit setuid, vérifie que tu es dans le groupe `sudo`, puis lance ta commande. Sans ce bit, `sudo` tournerait sous ton identité et ne pourrait rien faire.

`busybox` est setuid parce qu'il contient `passwd` et `su` (des liens vers lui) : il garde les droits de root uniquement pour ces commandes-là.

```bash
which passwd
ls -l $(which passwd)
```

```text
/usr/bin/passwd
lrwxrwxrwx    1 root     root            12 Dec  4 22:29 /usr/bin/passwd -> /bin/busybox
```

Sur une Debian, `ls -l /usr/bin/passwd` montre directement `-rwsr-xr-x 1 root root … /usr/bin/passwd`.

### Trouver les programmes setuid

```bash
find / -perm -4000 2>/dev/null
```

```text
/bin/busybox
/usr/bin/sudo
```

`-perm -4000` : « au moins le bit 4000 (setuid) ». Sur une Debian, la liste est plus longue (`passwd`, `su`, `mount`, `chsh`…).

:::danger Un programme setuid root est une cible
Un bug dans un programme setuid root permet à un utilisateur ordinaire de devenir root : c'est une **élévation de privilèges**. Les administrateurs surveillent cette liste ; un programme setuid inconnu est un signal d'alarme. Ne mets jamais le setuid sur un script ou un programme que tu as écrit.
:::

## setgid sur un dossier : un dossier d'équipe

**Le problème.** alice et bob travaillent dans `/srv/projet`. Quand alice crée un fichier, il appartient au groupe `alice` (son groupe principal) : bob ne peut pas le modifier.

**La solution.** Le bit **setgid** (*set group ID*) sur le dossier : tout fichier créé dedans prend le **groupe du dossier**.

```bash
sudo mkdir /srv/projet
sudo chgrp projet /srv/projet
sudo chmod 2775 /srv/projet
ls -ld /srv/projet
```

```text
drwxrwsr-x    2 root     projet          40 Dec  4 22:48 /srv/projet
```

Le `s` est à la place du `x` du **groupe**. Le `2` devant `775` est le bit setgid. Un fichier créé dedans, même par root :

```bash
sudo touch /srv/projet/a.txt
ls -l /srv/projet
```

```text
total 0
-rw-r--r--    1 root     projet           0 Dec  4 22:48 a.txt
```

Groupe `projet`, et non `root`. Combiné avec un umask `002`, toute l'équipe peut modifier les fichiers des autres.

## Sticky bit : /tmp

**Le problème.** `/tmp` doit être ouvert en écriture à tous : n'importe qui doit pouvoir y créer des fichiers. Mais avec `w` sur un dossier, on peut **supprimer** n'importe quel fichier dedans (voir les [droits sur un dossier](/cours/linux/02-utilisateurs-droits/02-droits-rwx#les-droits-sur-un-dossier)) : bob pourrait effacer les fichiers d'alice.

**La solution.** Le **sticky bit** : dans un dossier qui le porte, on ne peut supprimer ou renommer **que ses propres fichiers**.

```bash
ls -ld /tmp
```

```text
drwxrwxrwt    2 root     root            40 Dec  4 22:29 /tmp
```

Le `t` à la place du dernier `x` est le sticky bit : `1777`. Démonstration, avec un fichier créé par alice :

```bash
ls -l /tmp/alice.txt
rm -f /tmp/alice.txt
```

```text
-rw-r--r--    1 alice    alice            6 Dec  4 22:48 /tmp/alice.txt
rm: can't remove '/tmp/alice.txt': Operation not permitted
```

Tu as le droit `w` sur `/tmp`, mais le sticky bit protège le fichier d'alice.

## En octal et en lettres

Le 4e chiffre (en tête) additionne les bits spéciaux, comme `rwx` :

| Commande | Résultat | Sens |
|---|---|---|
| `chmod 4755 prog` | `-rwsr-xr-x` | setuid |
| `chmod 2775 dossier` | `drwxrwsr-x` | setgid |
| `chmod 1777 dossier` | `drwxrwxrwt` | sticky |
| `chmod u+s prog` | | ajoute setuid |
| `chmod g+s dossier` | | ajoute setgid |
| `chmod +t dossier` | | ajoute sticky |

`stat -c %a` affiche les 4 chiffres :

```bash
stat -c "%a %A %n" /usr/bin/sudo /tmp
```

```text
4755 -rwsr-xr-x /usr/bin/sudo
1777 drwxrwxrwt /tmp
```

:::tip s ou S, t ou T ?
La lettre minuscule (`s`, `t`) veut dire « bit spécial **et** `x` ». La **majuscule** (`S`, `T`) veut dire « bit spécial **sans** `x` », ce qui est presque toujours une erreur :

```text
-rwSr--r--    1 etudiant etudiant         0 Dec  4 22:48 x
```

C'est le résultat de `chmod 4644 x` : setuid sur un fichier non exécutable, ça n'a aucun sens.
:::

## TP

:::labo TP : droits par défaut et dossiers partagés
Mets en place un dossier d'équipe et un dossier de dépôt, comme un administrateur.

@setup rm -rf /srv/equipe /home/etudiant/depot /home/etudiant/prive.txt /home/etudiant/setuid.txt
- [ ] Change ton umask pour que tes nouveaux fichiers soient en `rw-------`, puis crée `~/prive.txt` avec `touch` (pas de `chmod` !) | [ "$(stat -c %a /home/etudiant/prive.txt)" = 600 ]
- [ ] Crée `/srv/equipe` (avec `sudo`), donne-le au groupe `projet`, en `rwxrwx---` **avec** le bit setgid. Un fichier créé dedans par alice doit appartenir au groupe `projet` | [ "$(stat -c "%G %a" /srv/equipe)" = "projet 2770" ] && su alice -c "touch /srv/equipe/test-alice" && [ "$(stat -c %G /srv/equipe/test-alice)" = projet ] && rm -f /srv/equipe/test-alice
- [ ] Crée `~/depot`, où tout le monde peut déposer des fichiers mais où personne ne peut supprimer ceux des autres | [ "$(stat -c %a /home/etudiant/depot)" = 1777 ] && su alice -c "touch /home/etudiant/depot/test-alice" && ! su bob -c "rm -f /home/etudiant/depot/test-alice" 2>/dev/null && rm -f /home/etudiant/depot/test-alice
- [ ] Enregistre dans `~/setuid.txt` la liste des programmes setuid de la machine (une recherche sur tout `/`) | grep -qx /usr/bin/sudo /home/etudiant/setuid.txt && grep -qx /bin/busybox /home/etudiant/setuid.txt
:::

## QCM

:::quiz Teste-toi
? Avec un umask `027`, quels droits a un nouveau fichier ?
- [ ] `rwxr-x---`
- [x] `rw-r-----`
- [ ] `rw-r--r--`
> Un fichier part de `rw-rw-rw-`. Le masque retire `w` au groupe (2) et tout aux autres (7) : il reste `rw-r-----` (640).

? Avec un umask `027`, quels droits a un nouveau dossier ?
- [x] `rwxr-x---`
- [ ] `rw-r-----`
- [ ] `rwxrwx---`
> Un dossier part de `rwxrwxrwx` : on obtient `750`.

? Pourquoi `/usr/bin/sudo` a-t-il le bit setuid ?
- [ ] Pour que seul root puisse le lancer
- [x] Pour qu'il démarre avec l'identité de root, son propriétaire, quel que soit l'utilisateur qui le lance
- [ ] Pour qu'il ne puisse pas être supprimé
> C'est ce qui lui permet ensuite de lancer ta commande en root, après avoir vérifié que tu en as le droit.

? Que garantit le `t` de `drwxrwxrwt` sur `/tmp` ?
- [ ] Les fichiers sont supprimés au redémarrage
- [x] Chacun ne peut supprimer que ses propres fichiers
- [ ] Les fichiers sont temporaires et chiffrés
> C'est le sticky bit. Le vidage au redémarrage est un autre mécanisme.

? Quel est l'effet du bit setgid sur un **dossier** ?
- [ ] Les fichiers créés dedans sont exécutables
- [x] Les fichiers créés dedans prennent le groupe du dossier
- [ ] Seul le groupe peut lister le dossier
> C'est la base des dossiers d'équipe : tout le monde travaille avec le même groupe.

? `ls -l` affiche `-rwSr--r--`. Que signifie le `S` majuscule ?
- [ ] Le fichier est un lien symbolique
- [x] Le setuid est posé mais le propriétaire n'a pas le droit `x`
- [ ] Le fichier est un socket
> Majuscule = bit spécial sans `x`. Sur un fichier non exécutable, le setuid ne sert à rien.

? Quelle commande pose le sticky bit avec `rwxrwxrwx` ?
- [ ] `chmod 4777`
- [ ] `chmod 2777`
- [x] `chmod 1777`
> setuid = 4, setgid = 2, sticky = 1.
:::

## Exercices

:::exercise
1. Quel umask faut-il pour que les nouveaux fichiers soient en `rw-rw-r--` et les dossiers en `rwxrwxr-x` ?
2. Avec un umask `077`, `touch f` puis `chmod +x f` : quels droits obtiens-tu ? Vérifie dans le [Labo Linux](/outils/labo-linux).
3. Traduis en lettres : `4755`, `2750`, `1777`, `0640`.
4. Dans le labo, crée en tant qu'etudiant un fichier dans `/tmp`, puis deviens bob (`su bob`, mot de passe `bob`) et essaie de le supprimer. Puis essaie de le **modifier** (`echo x >> fichier`). Explique les deux résultats.
5. Pourquoi est-ce dangereux de poser le setuid sur une copie de `bash` appartenant à root ?
:::

:::details Solutions
1. `002` : on retire seulement `w` aux autres. Fichiers `664`, dossiers `775`.
2. `touch f` donne `rw-------`. `chmod +x` sans `qui` ajoute `x` **sauf** ce que masque le umask : avec `077`, seul le propriétaire le reçoit, d'où `rwx------` (700). Avec `chmod a+x f`, tout le monde l'aurait reçu.
3. `rwsr-xr-x`, `rwxr-s---`, `rwxrwxrwt`, `rw-r-----`.
4. `rm` répond `Operation not permitted` : le sticky bit de `/tmp` interdit de supprimer le fichier d'un autre. La modification aussi échoue (`Permission denied`), mais pour une autre raison : le fichier est en `rw-r--r--`, bob est dans « autres », qui n'ont pas `w`. Le sticky bit protège contre la suppression ; les droits du fichier protègent son contenu.
5. N'importe quel utilisateur qui lance cette copie obtiendrait un shell root : c'est une porte dérobée classique laissée par les pirates. D'où la surveillance de `find / -perm -4000`.
:::
