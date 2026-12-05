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

Sur une Debian, `lsblk` affiche les disques et partitions sous forme d'arbre. Le labo n'a pas `lsblk`, mais il a un **disque vide de 32 Mo**, `/dev/sda`, rien que pour t'entraîner. (Le système du labo, lui, est chargé en mémoire vive : il n'est sur aucun disque.)

### Voir les disques : /proc/partitions et fdisk -l

Le noyau tient la liste des disques et partitions qu'il connaît dans `/proc/partitions` :

```bash
cat /proc/partitions
```

```text
major minor  #blocks  name

   8        0      32768 sda
```

Un seul disque, `sda`, de 32 768 blocs de 1 Kio, soit 32 Mio. Aucune partition pour l'instant. `fdisk -l` (*list*) donne le détail. Il lit le disque directement, donc il faut `sudo` (`sudo` lance une commande en administrateur) :

```bash
sudo fdisk -l /dev/sda
```

```text
Disk /dev/sda: 32 MB, 33554432 bytes, 65536 sectors
4 cylinders, 255 heads, 63 sectors/track
Units: sectors of 1 * 512 = 512 bytes

Disk /dev/sda doesn't contain a valid partition table
```

Le disque fait 33 554 432 octets, découpés en 65 536 **secteurs** de 512 octets (le secteur est la plus petite unité qu'un disque sait lire ou écrire). Et il n'a pas encore de **table des partitions** : la petite zone, au début du disque, qui dit où commence et où finit chaque partition.

### Partitionner avec fdisk

`fdisk` est interactif : il attend des commandes d'une lettre. Pour créer une partition qui occupe tout le disque, on tape :

| Touche | Sens |
|---|---|
| `n` | nouvelle partition (*new*) |
| `p` | primaire (*primary*) |
| `1` | numéro 1 |
| Entrée | premier secteur : la valeur proposée |
| Entrée | dernier secteur : la valeur proposée (la fin du disque) |
| `w` | écrire la table sur le disque et quitter (*write*) |

Au lieu de taper ces réponses une par une, on peut les envoyer d'un coup avec `printf` et un pipe (`\n` = touche Entrée) :

```bash
printf 'n\np\n1\n\n\nw\n' | sudo fdisk /dev/sda
```

```text
Device contains neither a valid DOS partition table, nor Sun, SGI, OSF or GPT disklabel
Building a new DOS disklabel. Changes will remain in memory only,
until you decide to write them. After that the previous content
won't be recoverable.


Command (m for help): Partition type
   p   primary partition (1-4)
   e   extended
Partition number (1-4): First sector (63-65535, default 63): Using default value 63
Last sector or +size{,K,M,G,T} (63-65535, default 65535): Using default value 65535

Command (m for help): The partition table has been altered.
Calling ioctl() to re-read partition table
```

:::danger fdisk efface sans prévenir
Changer la table des partitions d'un disque qui contient des données, c'est perdre l'accès à ces données. Vérifie **trois fois** le nom du disque (`/dev/sda`, `/dev/sdb`…) avant de taper `w`. Sans `w` (touche `q`), fdisk quitte sans rien écrire.
:::

La partition apparaît :

```bash
sudo fdisk -l /dev/sda
cat /proc/partitions
```

```text
Disk /dev/sda: 32 MB, 33554432 bytes, 65536 sectors
195 cylinders, 21 heads, 16 sectors/track
Units: sectors of 1 * 512 = 512 bytes

Device  Boot StartCHS    EndCHS        StartLBA     EndLBA    Sectors  Size Id Type
/dev/sda1    0,1,1       4,20,16             63      65535      65473 31.9M 83 Linux
Partition 1 has different physical/logical start (non-Linux?):
     phys=(0,1,1) logical=(0,3,16)
Partition 1 has different physical/logical end:
     phys=(4,20,16) logical=(195,0,16)
major minor  #blocks  name

   8        0      32768 sda
   8        1      32736 sda1
```

`/dev/sda1` va du secteur 63 au secteur 65535 ; le type `83` signifie « Linux ». Les colonnes `CHS` et les avertissements qui suivent sont un héritage des vieux disques : tu peux les ignorer.

:::note GPT ou MBR ?
fdisk a créé une table au format **MBR** (aussi appelé *DOS*), l'ancien format : 4 partitions primaires au maximum, disques de 2 To au plus. Les PC récents utilisent **GPT**, sans ces limites. Sur Debian, `fdisk` sait faire les deux (touche `g` pour une table GPT).
:::

### Formater avec mkfs

La partition existe, mais elle est vide : pas d'inodes, pas de dossiers. On y crée un système de fichiers **ext2** (l'ancêtre d'ext4, le seul que le labo sait fabriquer) :

```bash
sudo mkfs.ext2 /dev/sda1
```

```text
Filesystem label=
OS type: Linux
Block size=1024 (log=0)
Fragment size=1024 (log=0)
8192 inodes, 32736 blocks
1636 blocks (5%) reserved for the super user
First data block=1
Maximum filesystem blocks=262144
4 block groups
8192 blocks per group, 8192 fragments per group
2048 inodes per group
Superblock backups stored on blocks:
	8193, 24577
```

Tu retrouves les [inodes](#les-inodes) : 8 192 fiches, donc 8 192 fichiers au plus sur ce disque. Et 5 % des blocs sont réservés à root, pour qu'il puisse encore travailler quand le disque est plein. `blkid` affiche le type et l'identifiant unique (**UUID**) du système de fichiers :

```bash
sudo blkid /dev/sda1
```

```text
/dev/sda1: UUID="1d08781e-cb7b-4d55-b199-4788081335d5" TYPE="ext2"
```

L'UUID change à chaque formatage : chez toi, il sera différent. Sur Debian, on crée un système ext4 avec `sudo mkfs.ext4 /dev/sdb1`.

### Le montage

:::definition Monter
**Monter** un système de fichiers, c'est le rattacher à un dossier de l'arbre, appelé **point de montage**. Après `mount /dev/sdb1 /mnt/cle`, le contenu de la clé USB apparaît dans `/mnt/cle`. `umount /mnt/cle` (sans *n*) le détache.
:::

C'est ainsi que Linux garde **un seul arbre** : au lieu d'une lettre `D:`, le disque devient un dossier. Monte la partition sur `/mnt/disque` (monter est réservé à root) :

```bash
sudo mkdir /mnt/disque
sudo mount /dev/sda1 /mnt/disque
ls -l /mnt/disque
```

```text
total 12
drwxr-xr-x    2 root     root         12288 Dec  5 02:59 lost+found
```

`lost+found` est créé par `mkfs` : c'est là que l'outil de réparation (`fsck`) range les fichiers retrouvés sans nom après une panne. Copie un fichier sur le disque, puis démonte-le :

```bash
sudo cp notes.txt /mnt/disque/
ls /mnt/disque
sudo umount /mnt/disque
ls /mnt/disque
```

```text
lost+found  notes.txt
```

Après `umount`, `/mnt/disque` redevient un dossier vide : le fichier n'était pas « dans » `/mnt/disque`, il était sur le disque monté là. Remonte-le : `notes.txt` est toujours sur le disque.

```bash
sudo mount /dev/sda1 /mnt/disque
ls /mnt/disque
```

```text
lost+found  notes.txt
```

:::warning Device or resource busy
On ne peut pas démonter un système de fichiers en cours d'utilisation. Si ton shell est **dans** le dossier :

```bash
cd /mnt/disque
sudo umount /mnt/disque
```

```text
umount: can't unmount /mnt/disque: Device or resource busy
```

Sors du dossier (`cd`), puis recommence. Et ne retire jamais une clé USB avant `umount` : les dernières écritures peuvent encore être en mémoire.
:::

Pour voir tout ce qui est monté : `mount`, ou le fichier `/proc/mounts`.

```bash
cat /proc/mounts
```

```text
rootfs / rootfs rw,size=51072k,nr_inodes=12768 0 0
proc /proc proc rw,relatime 0 0
sysfs /sys sysfs rw,relatime 0 0
dev /dev devtmpfs rw,relatime,size=51072k,nr_inodes=12768,mode=755 0 0
devpts /dev/pts devpts rw,relatime,mode=600,ptmxmode=000 0 0
tmpfs /run tmpfs rw,relatime 0 0
tmpfs /dev/shm tmpfs rw,relatime 0 0
/dev/sda1 /mnt/disque ext2 rw,relatime,errors=continue 0 0
```

Chaque ligne : **quoi** (le périphérique), **où** (le point de montage), **le type**, puis les options (`rw` = lecture et écriture). La dernière ligne est ton disque. Dans le labo, `/` est un `rootfs` (en mémoire) ; sur une Debian, tu verrais `/dev/sda2 / ext4 rw,…`. Les lignes `tmpfs` sont des systèmes de fichiers **en mémoire vive**, effacés à l'arrêt.

:::info Monter au démarrage : /etc/fstab
Un `mount` tapé à la main est oublié au redémarrage. Les montages automatiques sont décrits dans `/etc/fstab`, une ligne par système de fichiers, de préférence avec l'UUID (qui ne change pas si le disque change de nom) :

```text
UUID=1d08781e-cb7b-4d55-b199-4788081335d5  /mnt/disque  ext2  defaults  0  2
```
:::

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
dev                      49.9M         0     49.9M   0% /dev
tmpfs                    52.6M     24.0K     52.6M   0% /run
tmpfs                    52.6M         0     52.6M   0% /dev/shm
/dev/sda1                31.0M     14.0K     29.3M   0% /mnt/disque
```

Ton disque apparaît sur la dernière ligne : 31 Mio au total, 29,3 Mio disponibles. La différence, ce sont les inodes et les blocs réservés à root. Le `df` de BusyBox n'affiche pas la racine `rootfs` du labo ; sur Debian, la ligne de `/` est la plus importante.

```bash
du -sh ~ /bin /etc
du -h -d 1 ~
```

```text
56.0K	/home/etudiant
4.2M	/bin
84.0K	/etc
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
Le dossier `~/enquete` cache des fichiers dans plusieurs sous-dossiers. Utilise `find`, `ln` et `du`. Puis range le rapport sur le disque vide `/dev/sda` : partitionne-le, formate-le, monte-le.

@setup rm -rf /home/etudiant/enquete /home/etudiant/raccourci /home/etudiant/trouve.txt /home/etudiant/taille.txt
@setup mkdir -p /home/etudiant/enquete/a /home/etudiant/enquete/b/c /home/etudiant/enquete/d
@setup echo "Rapport d'enquete" > /home/etudiant/enquete/a/rapport.txt
@setup echo "cle-1234" > /home/etudiant/enquete/b/c/secret.key
@setup dd if=/dev/zero of=/home/etudiant/enquete/d/donnees.bin bs=1024 count=50 2>/dev/null
@setup dd if=/dev/zero of=/home/etudiant/enquete/d/petit.bin bs=1024 count=2 2>/dev/null
@setup chown -R etudiant:etudiant /home/etudiant/enquete
@setup umount /mnt/disque 2>/dev/null || true
@setup rm -rf /mnt/disque
@setup dd if=/dev/zero of=/dev/sda bs=1k count=64 2>/dev/null
@setup blockdev --rereadpt /dev/sda
- [ ] Trouve où se cache `secret.key` dans `~/enquete`, et enregistre le résultat de ton `find` dans `~/trouve.txt` | grep -q "enquete/b/c/secret.key$" /home/etudiant/trouve.txt
- [ ] Crée un lien **symbolique** `~/raccourci` vers le dossier qui contient `secret.key` | [ -L /home/etudiant/raccourci ] && [ "$(readlink -f /home/etudiant/raccourci)" = /home/etudiant/enquete/b/c ]
- [ ] Crée un lien **physique** `~/enquete/copie.txt` vers `~/enquete/a/rapport.txt` | [ "$(stat -c %i /home/etudiant/enquete/copie.txt)" = "$(stat -c %i /home/etudiant/enquete/a/rapport.txt)" ]
- [ ] Avec `find`, repère le fichier de plus de 40 Kio dans `~/enquete` et supprime-le (lui seul) | ! test -e /home/etudiant/enquete/d/donnees.bin && test -e /home/etudiant/enquete/d/petit.bin
- [ ] Enregistre la taille totale de `~/enquete` (`du -sh`) dans `~/taille.txt` | grep -q "enquete" /home/etudiant/taille.txt
- [ ] Crée sur `/dev/sda` une partition primaire qui occupe tout le disque | grep -q ' sda1$' /proc/partitions
- [ ] Formate `/dev/sda1` en ext2 | blkid /dev/sda1 | grep -q 'TYPE="ext2"'
- [ ] Monte-la sur `/mnt/disque` | grep -q '^/dev/sda1 /mnt/disque ext2 ' /proc/mounts
- [ ] Copie `~/enquete/a/rapport.txt` sur le disque monté | grep -q '^/dev/sda1 /mnt/disque ' /proc/mounts && cmp -s /mnt/disque/rapport.txt /home/etudiant/enquete/a/rapport.txt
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

? Dans quel ordre prépares-tu un disque neuf ?
- [ ] `mount`, puis `mkfs`, puis `fdisk`
- [x] `fdisk`, puis `mkfs`, puis `mount`
- [ ] `mkfs`, puis `fdisk`, puis `mount`
> D'abord découper le disque en partitions, puis créer un système de fichiers sur la partition, enfin la rattacher à l'arbre.

? `umount /mnt/disque` répond `Device or resource busy`. Pourquoi ?
- [ ] Le disque est plein
- [x] Un programme utilise encore le dossier, par exemple ton shell qui est dedans
- [ ] Il faut d'abord formater le disque
> Sors du dossier (`cd`) et ferme les programmes qui y lisent ou écrivent, puis recommence.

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
7. Dans `/proc/partitions`, la ligne `8 1 32736 sda1` donne la taille en blocs de 1 Kio. Combien d'octets fait la partition ? Retrouve ce nombre à partir des secteurs affichés par `fdisk -l`.
8. Tu as monté `/dev/sda1` sur `/mnt/disque` et copié un fichier dedans. Que montre `ls /mnt/disque` après `sudo umount /mnt/disque` ? Le fichier est-il perdu ?
:::

:::details Solutions
1. `find ~ -name "*.html"` puis `find ~ -name "*.css"`, ou en une fois : `find ~ -name "*.html" -o -name "*.css"`. Résultat : `projets/site/index.html` et `projets/site/style.css`.
2. `find /etc -type f -size -100c`. La liste contient par exemple `/etc/shells` et `/etc/resolv.conf`.
3. `ln -s projets/site site`. `ls -l site` affiche la ligne du lien (`site -> projets/site`), `ls site/` (avec la barre) suit le lien et liste `index.html  style.css`.
4. Parce que `/bin/ls` est un lien symbolique vers `/bin/busybox` : sa taille est la longueur du chemin `/bin/busybox`, soit 12 caractères.
5. `1` (un seul nom). Après deux `ln`, il vaut `3`.
6. `du -h -d 1 ~` : c'est `projets` (12.0K) parmi les dossiers. Pour les fichiers, `ls -lS ~` met `access.log` (23286 octets) en tête.
7. 32 736 × 1 024 = 33 521 664 octets. Avec `fdisk -l` : la partition a 65 473 secteurs de 512 octets, soit 33 522 176 octets. Le noyau arrondit à un nombre entier de Kio : 33 522 176 / 1 024 = 32 736,5, d'où 32 736.
8. Un dossier vide (pas même `lost+found`). Le fichier n'est pas perdu : il est sur le disque, qui n'est simplement plus rattaché à l'arbre. Un nouveau `sudo mount /dev/sda1 /mnt/disque` le fait réapparaître.
:::
