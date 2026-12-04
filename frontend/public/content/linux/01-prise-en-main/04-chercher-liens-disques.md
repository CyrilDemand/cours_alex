## Retrouver un fichier perdu

« J'ai enregistré mon rapport quelque part dans mon dossier, mais où ? » `ls` ne regarde qu'un dossier à la fois. Pour fouiller toute une arborescence, il y a `find`.

## Chercher avec find

La forme générale :

```text
find  <où chercher>  <critères>
```

`find` parcourt le dossier donné **et tous ses sous-dossiers**, et affiche chaque fichier qui remplit les critères.

```bash
find . -name "*.txt"
```

```text
./documents/lettre.txt
./documents/rapport.txt
./notes.txt
```

:::warning Mets le motif entre guillemets
Sans guillemets, le shell développerait `*.txt` **avant** de lancer `find` (voir les [jokers](/cours/linux/01-prise-en-main/03-manipuler-fichiers#les-jokers)) : `find . -name notes.txt` ne chercherait plus que `notes.txt`. Avec `"*.txt"`, c'est `find` qui reçoit le motif.
:::

### Les critères courants

| Critère | Sens | Exemple |
|---|---|---|
| `-name "motif"` | nom (avec jokers), sensible à la casse | `-name "*.log"` |
| `-iname "motif"` | idem, sans tenir compte de la casse | `-iname "*.JPG"` |
| `-type f` / `-type d` | fichier ordinaire / dossier | `-type d` |
| `-size +1k` | plus de 1 Kio (`-size -1k` : moins de) | `-size +10M` |
| `-mtime -7` | modifié il y a moins de 7 jours | `-mtime +30` : plus de 30 jours |
| `-user alice` | appartenant à `alice` | |

Les critères se cumulent (ils doivent tous être vrais) :

```bash
find . -type d
find . -size +1k
```

```text
.
./documents
./photos
./projets
./projets/site
./photos/vacances.jpg
./access.log
./ventes.csv
```

Les trois fichiers de plus de 1 Kio sont la photo (2048 octets), le journal web et le fichier de ventes.

### Les dossiers interdits

Chercher dans tout `/home` fait apparaître des erreurs :

```bash
find /home
```

```text
/home
/home/alice
find: /home/alice: Permission denied
/home/bob
find: /home/bob: Permission denied
/home/etudiant
...
```

Tu n'as pas le droit d'entrer chez alice et bob. Pour cacher ces messages, on ajoute `2>/dev/null` : on verra pourquoi dans la leçon sur les [redirections](/cours/linux/03-processus-filtres/02-redirections-pipes).

```bash
find / -name "*.conf" 2>/dev/null
```

```text
/etc/dnsd.conf
/etc/nsswitch.conf
/etc/resolv.conf
```

### Agir sur chaque résultat : -exec

`-exec commande {} \;` lance une commande sur chaque fichier trouvé ; `{}` est remplacé par le nom du fichier :

```bash
find . -name "*.txt" -exec wc -l {} \;
```

```text
1 ./documents/lettre.txt
1 ./documents/rapport.txt
6 ./notes.txt
```

`wc -l` compte les lignes. Le `\;` marque la fin de la commande.

:::danger find … -delete
`find . -name "*.tmp" -delete` supprime tout ce qui correspond, dans tous les sous-dossiers, sans confirmation. Lance toujours la commande **sans** `-delete` d'abord, pour voir la liste.
:::

## Les inodes

Pour comprendre les liens, il faut savoir comment Linux range un fichier.

:::definition Inode
Un **inode** (*index node*) est la fiche d'identité d'un fichier sur le disque : sa taille, son propriétaire, ses droits, ses dates et l'emplacement de ses données. Chaque inode a un **numéro**. Le **nom** du fichier, lui, n'est **pas** dans l'inode : il est rangé dans le dossier, qui n'est qu'une table « nom → numéro d'inode ».
:::

`ls -i` affiche le numéro d'inode :

```bash
ls -i notes.txt
```

```text
    301 notes.txt
```

`stat` affiche toute la fiche :

```bash
stat notes.txt
```

```text
  File: notes.txt
  Size: 120       	Blocks: 8          IO Block: 4096   regular file
Device: 2h/2d	Inode: 301         Links: 1
Access: (0644/-rw-r--r--)  Uid: ( 1000/etudiant)   Gid: ( 1000/etudiant)
Access: 2026-12-04 22:06:11.000000000 +0000
Modify: 2026-12-04 22:06:11.000000000 +0000
Change: 2026-12-04 22:30:58.692000000 +0000
```

| Ligne | Sens |
|---|---|
| `Size: 120` | 120 octets |
| `Inode: 301` | le numéro de la fiche |
| `Links: 1` | nombre de noms qui pointent vers cet inode |
| `Access: (0644/-rw-r--r--)` | les droits (voir la [leçon sur les droits](/cours/linux/02-utilisateurs-droits/02-droits-rwx)) |
| `Access` / `Modify` / `Change` | dernière lecture, dernière modification du contenu, dernière modification de la fiche |

## Les liens physiques

Un **lien physique** (*hard link*) est un **deuxième nom** pour le même inode. On le crée avec `ln` (*link*) :

```bash
ln notes.txt copie-dure.txt
ls -li notes.txt copie-dure.txt
```

```text
    301 -rw-r--r--    2 etudiant etudiant       120 Dec  4 22:06 copie-dure.txt
    301 -rw-r--r--    2 etudiant etudiant       120 Dec  4 22:06 notes.txt
```

Même inode `301`, et le compteur de liens (la colonne après les droits) passe à `2`. Ce n'est **pas** une copie : c'est le même fichier avec deux noms. Modifier l'un modifie l'autre :

```bash
echo "- beurre" >> copie-dure.txt
tail -1 notes.txt
```

```text
- beurre
```

(`>>` ajoute une ligne à la fin du fichier.) Et si on supprime un nom, l'autre reste :

```bash
rm notes.txt
ls -li copie-dure.txt
```

```text
    301 -rw-r--r--    1 etudiant etudiant       129 Dec  4 22:39 copie-dure.txt
```

Le compteur redescend à `1`. Les données ne sont effacées que quand le **dernier** nom disparaît. C'est pour ça que `rm` s'appelle aussi « unlink » en interne : il retire un nom.

:::note Limites des liens physiques
Un lien physique ne peut pas pointer vers un **dossier**, ni vers un fichier d'un **autre système de fichiers** (un autre disque) : les numéros d'inode ne valent que sur leur disque.
:::

## Les liens symboliques

Un **lien symbolique** (*symlink*) est un petit fichier qui contient un **chemin** vers une cible. C'est l'équivalent d'un raccourci Windows. On le crée avec `ln -s cible nom-du-lien` :

```bash
ln -s projets/site/index.html accueil.html
ls -l accueil.html
cat accueil.html
```

```text
lrwxrwxrwx    1 etudiant etudiant        23 Dec  4 22:39 accueil.html -> projets/site/index.html
<h1>Mon site</h1>
```

- la ligne commence par `l` (*link*) ;
- la flèche `->` montre la cible ;
- la taille `23` est la longueur du chemin `projets/site/index.html` (23 caractères), pas celle de la page ;
- `cat` suit le lien et affiche le contenu de la cible.

Si la cible disparaît, le lien est **cassé** :

```bash
ln -s fantome.txt lien-casse
cat lien-casse
```

```text
cat: can't open 'lien-casse': No such file or directory
```

Tu en as déjà croisé : dans le labo, presque toutes les commandes de `/bin` sont des liens symboliques vers BusyBox.

```bash
ls -l /bin/ls
```

```text
lrwxrwxrwx    1 root     root            12 Dec  4 22:29 /bin/ls -> /bin/busybox
```

### Physique ou symbolique ?

| | Lien physique (`ln`) | Lien symbolique (`ln -s`) |
|---|---|---|
| Ce que c'est | un 2e nom pour le même inode | un fichier qui contient un chemin |
| Inode | le même que la cible | un inode à lui |
| Vers un dossier | non | oui |
| Vers un autre disque | non | oui |
| Si on supprime la cible | le fichier existe toujours | le lien est cassé |
| Usage courant | rare (sauvegardes) | très fréquent (raccourcis, versions de logiciels) |

:::warning Chemin relatif dans un lien symbolique
Le chemin stocké dans un lien relatif part **du dossier du lien**, pas du dossier où tu étais en le créant. `ln -s notes.txt docs/lien` crée un lien qui cherche `docs/notes.txt`. Dans le doute, utilise un chemin absolu : `ln -s ~/notes.txt docs/lien`.
:::

## Disques, partitions et montage

### Partitions et systèmes de fichiers

:::definition Partition
Un disque peut être découpé en **partitions** : des zones indépendantes, comme si on avait plusieurs disques. Sous Linux, les disques s'appellent `/dev/sda`, `/dev/sdb` (ou `/dev/nvme0n1` pour un SSD NVMe), et leurs partitions `/dev/sda1`, `/dev/sda2`…
:::

:::definition Système de fichiers
Une partition brute n'est qu'une suite d'octets. Un **système de fichiers** (*filesystem*) l'organise en inodes, dossiers et fichiers. Sous Linux, le plus courant est **ext4** ; une clé USB est souvent en **FAT32** ou **exFAT**, un disque Windows en **NTFS**. On crée un système de fichiers avec `mkfs` (c'est le « formatage »).
:::

Un PC sous Debian a typiquement ce découpage :

| Partition | Taille (exemple) | Système de fichiers | Monté sur |
|---|---|---|---|
| `/dev/sda1` | 512 Mo | FAT32 | `/boot/efi` (démarrage) |
| `/dev/sda2` | 100 Go | ext4 | `/` |
| `/dev/sda3` | 4 Go | swap | (mémoire d'échange) |

Sur une vraie Debian, `lsblk` affiche les disques et partitions sous forme d'arbre, et `sudo fdisk -l` donne le détail. **Le labo n'a pas de disque** : tout le système est chargé en mémoire vive, et `lsblk` n'existe pas (`-bash: lsblk: command not found`).

### Le montage

:::definition Monter
**Monter** un système de fichiers, c'est le rattacher à un dossier de l'arbre, appelé **point de montage**. Après `mount /dev/sdb1 /mnt/cle`, le contenu de la clé USB apparaît dans `/mnt/cle`. `umount /mnt/cle` (sans *n*) le détache.
:::

C'est ainsi que Linux garde **un seul arbre** : au lieu d'une lettre `D:`, la clé devient un dossier. On peut le voir dans le labo avec un système de fichiers en mémoire (**tmpfs**), qui joue le rôle d'une petite clé de 1 Mo :

```bash
sudo mkdir /mnt/cle
sudo mount -t tmpfs -o size=1m tmpfs /mnt/cle
df -h /mnt/cle
```

```text
Filesystem                Size      Used Available Use% Mounted on
tmpfs                     1.0M         0      1.0M   0% /mnt/cle
```

```bash
sudo cp notes.txt /mnt/cle/
ls /mnt/cle
sudo umount /mnt/cle
ls /mnt/cle
```

```text
notes.txt
```

Après `umount`, `/mnt/cle` redevient un dossier vide : le fichier n'était pas « dans » `/mnt/cle`, il était dans le système de fichiers monté là. (`sudo` lance une commande en administrateur : monter est réservé à root.)

Pour voir tout ce qui est monté : `mount`, ou le fichier `/proc/mounts`.

```bash
cat /proc/mounts
```

```text
rootfs / rootfs rw,size=51520k,nr_inodes=12880 0 0
proc /proc proc rw,relatime 0 0
sysfs /sys sysfs rw,relatime 0 0
dev /dev devtmpfs rw,relatime,size=51520k,nr_inodes=12880,mode=755 0 0
devpts /dev/pts devpts rw,relatime,mode=600,ptmxmode=000 0 0
tmpfs /run tmpfs rw,relatime 0 0
tmpfs /dev/shm tmpfs rw,relatime 0 0
```

Chaque ligne : **quoi** (le périphérique), **où** (le point de montage), **le type**, puis les options (`rw` = lecture et écriture). Dans le labo, `/` est un `rootfs` (en mémoire) ; sur une Debian, tu verrais `/dev/sda2 / ext4 rw,…`. Les montages automatiques au démarrage sont décrits dans `/etc/fstab`.

### Place libre et place occupée : df et du

| Commande | Question | Option utile |
|---|---|---|
| `df` (*disk free*) | combien reste-t-il de place **sur chaque système de fichiers** ? | `-h` : tailles lisibles |
| `du` (*disk usage*) | combien de place prend **ce dossier** ? | `-s` : total seulement, `-h` |

```bash
df -h
```

```text
Filesystem                Size      Used Available Use% Mounted on
dev                      50.3M         0     50.3M   0% /dev
tmpfs                    53.0M     24.0K     53.0M   0% /run
tmpfs                    53.0M         0     53.0M   0% /dev/shm
```

Le `df` de BusyBox n'affiche pas la racine `rootfs` du labo ; sur Debian, la ligne de `/` est la plus importante.

```bash
du -sh ~ /bin /etc
du -h -d 1 ~
```

```text
56.0K	/home/etudiant
4.2M	/bin
68.0K	/etc
8.0K	/home/etudiant/documents
4.0K	/home/etudiant/photos
12.0K	/home/etudiant/projets
56.0K	/home/etudiant
```

`-d 1` limite la profondeur à un niveau (sur Debian, on écrit aussi `--max-depth=1`).

:::tip Disque plein ?
Quand un serveur affiche « No space left on device » : `df -h` pour savoir **quel** système de fichiers est plein, puis `du -sh /var/*` (par exemple) pour trouver **quel dossier** grossit. Ce sont souvent les journaux de `/var/log`.
:::

## TP

:::labo TP : l'enquête
Le dossier `~/enquete` cache des fichiers dans plusieurs sous-dossiers. Utilise `find`, `ln` et `du`.

@setup rm -rf /home/etudiant/enquete /home/etudiant/raccourci /home/etudiant/trouve.txt /home/etudiant/taille.txt
@setup mkdir -p /home/etudiant/enquete/a /home/etudiant/enquete/b/c /home/etudiant/enquete/d
@setup echo "Rapport d'enquete" > /home/etudiant/enquete/a/rapport.txt
@setup echo "cle-1234" > /home/etudiant/enquete/b/c/secret.key
@setup dd if=/dev/zero of=/home/etudiant/enquete/d/donnees.bin bs=1024 count=50 2>/dev/null
@setup dd if=/dev/zero of=/home/etudiant/enquete/d/petit.bin bs=1024 count=2 2>/dev/null
@setup chown -R etudiant:etudiant /home/etudiant/enquete
- [ ] Trouve où se cache `secret.key` dans `~/enquete`, et enregistre le résultat de ton `find` dans `~/trouve.txt` | grep -q "enquete/b/c/secret.key$" /home/etudiant/trouve.txt
- [ ] Crée un lien **symbolique** `~/raccourci` vers le dossier qui contient `secret.key` | [ -L /home/etudiant/raccourci ] && [ "$(readlink -f /home/etudiant/raccourci)" = /home/etudiant/enquete/b/c ]
- [ ] Crée un lien **physique** `~/enquete/copie.txt` vers `~/enquete/a/rapport.txt` | [ "$(stat -c %i /home/etudiant/enquete/copie.txt)" = "$(stat -c %i /home/etudiant/enquete/a/rapport.txt)" ]
- [ ] Avec `find`, repère le fichier de plus de 40 Kio dans `~/enquete` et supprime-le (lui seul) | ! test -e /home/etudiant/enquete/d/donnees.bin && test -e /home/etudiant/enquete/d/petit.bin
- [ ] Enregistre la taille totale de `~/enquete` (`du -sh`) dans `~/taille.txt` | grep -q "enquete" /home/etudiant/taille.txt
:::

## QCM

:::quiz Teste-toi
? Quelle commande liste tous les dossiers sous `/home/etudiant` ?
- [ ] `ls -d /home/etudiant`
- [x] `find /home/etudiant -type d`
- [ ] `find /home/etudiant -name d`
> `-type d` sélectionne les dossiers (*directories*), `-type f` les fichiers ordinaires.

? Où est rangé le **nom** d'un fichier ?
- [ ] Dans son inode
- [x] Dans le dossier qui le contient
- [ ] Dans `/etc/fstab`
> Un dossier est une table « nom → numéro d'inode ». C'est ce qui permet d'avoir plusieurs noms (liens physiques) pour un même inode.

? Après `ln notes.txt n2.txt` puis `rm notes.txt`, que devient `n2.txt` ?
- [x] Il existe toujours, avec le même contenu
- [ ] Il devient un lien cassé
- [ ] Il est supprimé aussi
> C'est un lien physique : un second nom pour le même inode. Les données restent tant qu'il reste un nom.

? Après `ln -s notes.txt raccourci` puis `rm notes.txt`, que devient `raccourci` ?
- [ ] Il contient toujours le texte
- [x] C'est un lien cassé
- [ ] Il est supprimé aussi
> Un lien symbolique ne contient qu'un chemin. Si la cible disparaît, le chemin ne mène plus nulle part.

? Que signifie « monter une clé USB sur `/mnt/cle` » ?
- [ ] Copier la clé dans `/mnt/cle`
- [x] Rattacher le système de fichiers de la clé à l'arbre, au dossier `/mnt/cle`
- [ ] Formater la clé
> Après le montage, le contenu de la clé est visible dans `/mnt/cle`. Rien n'est copié.

? Le serveur est plein. Quelle commande dit **quel système de fichiers** est saturé ?
- [x] `df -h`
- [ ] `du -sh`
- [ ] `ls -lh /`
> `df` donne la place libre par système de fichiers. `du` mesure ensuite ce que prennent les dossiers.

? Pourquoi écrire `find . -name "*.txt"` avec des guillemets ?
- [ ] Parce que `find` l'exige toujours
- [x] Pour que ce soit `find` et non le shell qui interprète l'étoile
- [ ] Pour chercher aussi les fichiers cachés
> Sans guillemets, bash remplace `*.txt` par les fichiers du dossier courant avant de lancer `find`.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux) :

1. Trouve tous les fichiers `.html` et `.css` sous ton dossier personnel (deux commandes, ou une avec `-o`, qui veut dire « ou »).
2. Trouve dans `/etc` les fichiers de moins de 100 octets (`-size -100c` : `c` = octets).
3. Crée un lien symbolique `site` dans ton dossier personnel vers `projets/site`. Que montre `ls -l site` ? Et `ls site/` ?
4. Pourquoi `ls -l /bin/ls` affiche-t-il une taille de 12 ?
5. Que vaut le compteur de liens d'un fichier tout juste créé ? Et après deux `ln` ?
6. Quel dossier de ton dossier personnel prend le plus de place ? Quel fichier ?
:::

:::details Solutions
1. `find ~ -name "*.html"` puis `find ~ -name "*.css"`, ou en une fois : `find ~ -name "*.html" -o -name "*.css"`. Résultat : `projets/site/index.html` et `projets/site/style.css`.
2. `find /etc -type f -size -100c`. La liste contient par exemple `/etc/shells` et `/etc/resolv.conf`.
3. `ln -s projets/site site`. `ls -l site` affiche la ligne du lien (`site -> projets/site`), `ls site/` (avec la barre) suit le lien et liste `index.html  style.css`.
4. Parce que `/bin/ls` est un lien symbolique vers `/bin/busybox` : sa taille est la longueur du chemin `/bin/busybox`, soit 12 caractères.
5. `1` (un seul nom). Après deux `ln`, il vaut `3`.
6. `du -h -d 1 ~` : c'est `projets` (12.0K) parmi les dossiers. Pour les fichiers, `ls -lS ~` met `access.log` (23286 octets) en tête.
:::
