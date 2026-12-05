## Un conteneur est un processus

Sur une machine où Docker est installé, lance un serveur web nginx dans un conteneur, puis compare ce que voit le conteneur et ce que voit l'hôte :

```bash
docker run -d --name web nginx:alpine
docker exec web ps -o pid,comm | head -3    # vu de l'intérieur
docker top web -o pid,comm | head -3        # vu de l'hôte
```

```text
PID   COMMAND
    1 nginx
   20 nginx
PID                 COMMAND
8171                nginx
8200                nginx
```

C'est **le même processus** `nginx`. Dans le conteneur, il croit être le numéro 1, le premier processus du système. Sur l'hôte, c'est un processus ordinaire, le numéro 8171, visible dans `ps` comme les autres.

Autre test, le noyau :

```bash
uname -r                              # sur l'hôte
docker run --rm alpine:3.20 uname -r  # dans un conteneur Alpine
```

```text
6.18.44-fc-v1252
6.18.44-fc-v1252
```

Même version : le conteneur n'a **pas** de noyau à lui. Il utilise celui de l'hôte. C'est la grande différence avec une [machine virtuelle](/cours/conteneurs/01-virtualisation/01-machines-virtuelles).

:::definition Conteneur
Un **conteneur** est un groupe de processus ordinaires de l'hôte, auxquels le noyau Linux donne une **vue isolée** du système (leurs propres PID, réseau, nom de machine, fichiers) et des **limites** de ressources. Il partage le noyau de l'hôte.
:::

Trois fonctions du noyau Linux font tout le travail :

| Brique | Rôle | Question à laquelle elle répond |
|---|---|---|
| **namespaces** | isoler | « qu'est-ce que le processus peut **voir** ? » |
| **cgroups** | limiter | « combien peut-il **consommer** ? » |
| **système de fichiers en couches** | fournir les fichiers | « sur quels **fichiers** travaille-t-il ? » |

Docker ne fait qu'assembler ces trois briques (et les rendre faciles à utiliser). Le labo a les mêmes : tu vas fabriquer un conteneur à la main.

:::note Les sorties Docker de ce cours
Docker ne tourne pas dans le labo (la VM est trop petite, et en 32 bits). Les sorties Docker du cours ont été obtenues sur un vrai Linux avec Docker 29 ; tu auras d'autres identifiants, numéros et dates. Les sorties du labo, elles, sont celles que tu verras.
:::

## Les namespaces : isoler la vue

Rappel : un processus a un PID, un parent, un propriétaire (voir [les processus](/cours/linux/03-processus-filtres/01-processus)). Il voit aussi un nom de machine, des interfaces réseau, des points de montage… Normalement, tous les processus voient **les mêmes**.

:::definition Namespace (espace de noms)
Un **namespace** est une « bulle » du noyau autour d'une ressource. Les processus dans la bulle voient leur propre version de la ressource (leurs PID, leur réseau, leur nom de machine), sans voir celle des autres.
:::

Linux a plusieurs types de namespaces, un par ressource :

| Namespace | Ce qui est isolé | Option de `unshare` |
|---|---|---|
| `pid` | les numéros de processus : le premier processus de la bulle a le PID 1 | `-p` |
| `net` | les interfaces réseau, adresses IP, routes, ports | `-n` |
| `uts` | le nom de la machine (`hostname`) | `-u` |
| `mnt` | les points de montage (ce qui est monté où) | `-m` |
| `ipc` | les files de messages et mémoires partagées entre processus | `-i` |
| `user` | les numéros d'utilisateurs (root dedans, simple utilisateur dehors) | `-U` |
| `cgroup` | la vue sur les cgroups | `-C` (pas dans le `unshare` du labo) |

Chaque processus a ses namespaces listés dans `/proc/<PID>/ns`. Dans le labo, pour ton shell (`$$` est son PID) :

```bash
ls -l /proc/$$/ns | grep -E "uts|net|pid "
```

```text
lrwxrwxrwx    1 etudiant etudiant         0 Dec  4 23:47 net -> net:[4026531840]
lrwxrwxrwx    1 etudiant etudiant         0 Dec  4 23:47 pid -> pid:[4026531836]
lrwxrwxrwx    1 etudiant etudiant         0 Dec  4 23:47 uts -> uts:[4026531838]
```

Le nombre entre crochets identifie le namespace. Deux processus avec le même nombre sont dans la même bulle.

### Créer des namespaces avec unshare

La commande `unshare` (« ne plus partager ») lance un programme dans de **nouveaux** namespaces. Il faut être root pour la plupart d'entre eux, d'où `sudo` :

```bash
sudo unshare -n -u -p -f --mount-proc bash
```

| Option | Sens |
|---|---|
| `-n` | nouveau namespace réseau |
| `-u` | nouveau namespace UTS (nom de machine) |
| `-p` | nouveau namespace PID |
| `-f` | *fork* : lancer `bash` comme **enfant**, pour qu'il soit le PID 1 de la bulle |
| `--mount-proc` | crée aussi un namespace de montage et y remonte `/proc`, pour que `ps` ne montre que la bulle |

L'invite change (`bash-5.2#`) : tu es root, dans la bulle. Les identifiants ont changé :

```bash
ls -l /proc/$$/ns | grep -E "uts|net|pid "
```

```text
lrwxrwxrwx    1 root     root             0 Dec  4 23:47 net -> net:[4026532210]
lrwxrwxrwx    1 root     root             0 Dec  4 23:47 pid -> pid:[4026532209]
lrwxrwxrwx    1 root     root             0 Dec  4 23:47 uts -> uts:[4026532208]
```

**Les processus.** `ps` ne voit plus que la bulle, et bash est le numéro 1 :

```bash
ps
```

```text
PID   USER     TIME  COMMAND
    1 root      0:00 bash
    4 root      0:00 ps
```

**Le nom de machine.** Change-le : seule la bulle est touchée.

```bash
hostname boite
hostname
```

```text
boite
```

**Le réseau.** La bulle n'a qu'une interface de bouclage (`lo`), même pas allumée. Plus aucun accès au réseau du labo :

```bash
ip -br a
ping -c1 -W1 192.168.1.20
```

```text
lo               DOWN
PING 192.168.1.20 (192.168.1.20): 56 data bytes
ping: sendto: Network is unreachable
```

Tape `exit` pour sortir de la bulle. Dehors, rien n'a changé :

```bash
hostname
```

```text
labo
```

:::info Et Docker ?
Docker fait exactement ça à chaque `docker run`, avec tous les namespaces à la fois. Pour le réseau, il ne laisse pas la bulle vide : il crée une paire d'interfaces virtuelles (*veth*), un bout dans le conteneur (`eth0`), l'autre branché sur un pont (*bridge*) de l'hôte, `docker0`. C'est comme brancher un câble entre le conteneur et un switch virtuel. Voir le [modèle en couches](/cours/reseaux/01-bases/01-introduction) et [Ethernet](/cours/reseaux/01-bases/02-ethernet-mac) dans le cours Réseaux.
:::

### Les machines du labo sont des conteneurs

Le réseau du labo a quatre machines dans une seule VM. Regarde l'arbre des processus :

```bash
pstree -p | head -12
```

```text
init(1)-+-bash(239)-+-head(258)
        |           `-pstree(257)
        |-crond(47)
        |-dropbear(238)
        |-syslogd(45)
        |-tp-agent(240)
        |-unshare(50)---machine-init(53)
        |-unshare(58)---machine-init(61)-+-dnsd(224)
        |                                |-dropbear(216)
        |                                |-httpd(212)
        |                                `-nc(220)
        |-unshare(66)---machine-init(68)---dropbear(236)
```

Chaque `unshare` a lancé une « machine » : la deuxième, avec son serveur web (`httpd`) et son DNS (`dnsd`), est `serveur`. Le script de démarrage du labo la crée avec `unshare -n -u -p -m -f --mount-proc`, les options que tu viens d'utiliser. Et la commande `machine serveur` n'est qu'un `nsenter` : elle **entre** dans les namespaces d'un processus existant.

```bash
sudo readlink /proc/$(cat /run/machines/serveur.pid)/ns/uts
```

```text
uts:[4026532048]
```

Un autre numéro que le tien : `serveur` a bien son propre nom de machine.

## Les cgroups : limiter les ressources

Les namespaces cachent, mais ne limitent pas. Un processus dans une bulle peut encore remplir toute la mémoire ou lancer des milliers de processus, et faire tomber l'hôte.

:::definition cgroup (groupe de contrôle)
Un **cgroup** (*control group*) est un groupe de processus auquel le noyau applique des **limites** et des **compteurs** : mémoire maximale, nombre de processus, part du processeur, débit disque. Les enfants d'un processus restent dans son cgroup.
:::

Les cgroups se manipulent comme des fichiers, dans un système de fichiers spécial monté sur `/sys/fs/cgroup`. Dans le labo, il n'est pas monté au démarrage :

```bash
sudo mount -t cgroup2 none /sys/fs/cgroup
cat /sys/fs/cgroup/cgroup.controllers
```

```text
memory pids
```

Le noyau du labo propose deux **contrôleurs** : `memory` (la mémoire) et `pids` (le nombre de processus). On les active pour les sous-groupes, puis on crée un cgroup : c'est un simple `mkdir`.

```bash
sudo sh -c "echo +pids +memory > /sys/fs/cgroup/cgroup.subtree_control"
sudo mkdir /sys/fs/cgroup/boite
ls /sys/fs/cgroup/boite
```

```text
cgroup.controllers      cgroup.threads          memory.max              memory.swap.max
cgroup.events           cgroup.type             memory.min              memory.swap.peak
cgroup.freeze           cpu.stat                memory.oom.group        pids.current
cgroup.kill             cpu.stat.local          memory.peak             pids.events
cgroup.max.depth        memory.current          memory.reclaim          pids.max
cgroup.max.descendants  memory.events           memory.stat             pids.peak
cgroup.procs            memory.events.local     memory.swap.current
cgroup.stat             memory.high             memory.swap.events
cgroup.subtree_control  memory.low              memory.swap.high
```

Le noyau a rempli le dossier tout seul. Les fichiers importants :

| Fichier | Rôle |
|---|---|
| `cgroup.procs` | les PID des processus du groupe ; y écrire un PID l'y range |
| `pids.max` | nombre maximal de processus (`max` = pas de limite) |
| `pids.current` | nombre actuel de processus |
| `memory.max` | mémoire maximale (en octets, ou avec `K`, `M`, `G`) |
| `memory.current` | mémoire utilisée en ce moment |

Limitons le groupe à 5 processus, puis ouvrons un nouveau shell et rangeons-le dedans (`$$` = son PID) :

```bash
sudo sh -c "echo 5 > /sys/fs/cgroup/boite/pids.max"
bash
sudo sh -c "echo $$ > /sys/fs/cgroup/boite/cgroup.procs"
cat /proc/$$/cgroup
```

```text
0::/boite
```

Ce shell est dans `boite`. Lance cinq `sleep` en arrière-plan :

```bash
for i in 1 2 3 4 5; do sleep 60 & done
```

```text
[1] 269
[2] 270
[3] 271
[4] 272
bash: fork: retry: Resource temporarily unavailable
bash: fork: retry: Resource temporarily unavailable
bash: fork: retry: Resource temporarily unavailable
bash: fork: retry: Resource temporarily unavailable
bash: fork: Resource temporarily unavailable
```

bash + 4 `sleep` = 5 processus : la limite est atteinte, le noyau refuse le cinquième (`fork` est l'appel système qui crée un processus). Bash réessaie quatre fois, puis abandonne. Tape `exit` pour quitter ce shell limité. Le noyau a compté les refus :

```bash
cat /sys/fs/cgroup/boite/pids.events
```

```text
max 5
```

:::tip À quoi ça sert ?
Une **fork bomb** (un programme qui se copie sans fin) ou une fuite de mémoire dans un conteneur ne fait tomber que ce conteneur. Avec Docker, ce sont les options `--memory`, `--cpus` et `--pids-limit` : elles écrivent dans ces mêmes fichiers. On les voit dans la leçon [bonnes pratiques](/cours/conteneurs/05-aller-plus-loin/01-bonnes-pratiques).
:::

## Le système de fichiers en couches

Il manque une brique : les fichiers. Dans la bulle, tu voyais toujours les fichiers du labo. Un vrai conteneur a sa **propre racine** `/`, avec son système (par exemple Alpine ou Debian), différent de celui de l'hôte.

On pourrait copier un système entier pour chaque conteneur, mais ce serait lent et gaspilleur : dix conteneurs Alpine, dix copies identiques. Docker utilise plutôt un système de fichiers **en couches** : **overlayfs**.

:::definition overlayfs
**overlayfs** superpose plusieurs dossiers et les montre comme un seul. Les couches du bas (`lowerdir`) sont en **lecture seule** et peuvent être partagées. La couche du haut (`upperdir`) reçoit **toutes les modifications**. Le résultat fusionné est monté ailleurs.
:::

Fabriquons-en un dans le labo. On prépare quatre dossiers :

| Dossier | Rôle | Chez Docker |
|---|---|---|
| `image` | couche du bas, lecture seule | les couches de l'**image** |
| `haut` | couche du haut, reçoit les écritures | la couche du **conteneur** |
| `travail` | dossier technique interne d'overlayfs, vide | (idem) |
| `fusion` | la vue fusionnée | la racine `/` du conteneur |

```bash
cd ~
mkdir -p couches/image couches/haut couches/travail couches/fusion
echo "version 1" > couches/image/app.txt
echo bonjour > couches/image/lisezmoi.txt
sudo mount -t overlay overlay -o lowerdir=/home/etudiant/couches/image,upperdir=/home/etudiant/couches/haut,workdir=/home/etudiant/couches/travail /home/etudiant/couches/fusion
ls couches/fusion
ls couches/haut
```

```text
app.txt       lisezmoi.txt
```

`fusion` montre les fichiers de l'image ; `haut` est vide (la deuxième commande n'affiche rien). Maintenant, modifie un fichier, supprime-en un, crée-en un, **en passant par `fusion`** :

```bash
echo "version 2" > couches/fusion/app.txt
rm couches/fusion/lisezmoi.txt
echo neuf > couches/fusion/nouveau.txt
ls couches/fusion
ls -l couches/haut
cat couches/image/app.txt
ls couches/image
```

```text
app.txt      nouveau.txt
total 8
-rw-r--r--    1 etudiant etudiant        10 Dec  4 23:38 app.txt
c---------    2 root     root        0,   0 Dec  4 23:38 lisezmoi.txt
-rw-r--r--    1 etudiant etudiant         5 Dec  4 23:38 nouveau.txt
version 1
app.txt       lisezmoi.txt
```

L'image n'a **pas bougé** : `app.txt` y vaut toujours `version 1`, et `lisezmoi.txt` y est toujours. Tout a été écrit dans `haut` :

- **modifier** : overlayfs copie d'abord le fichier dans `haut`, puis le modifie. C'est la **copie à l'écriture** (*copy-on-write*) ;
- **créer** : le nouveau fichier va directement dans `haut` ;
- **supprimer** : impossible d'effacer dans l'image, alors overlayfs pose dans `haut` un **marqueur d'effacement** (*whiteout*) : un fichier spécial de type caractère (le `c` de `c---------`), de numéros `0, 0`, qui cache le fichier du dessous.

:::tip Pourquoi c'est génial pour les conteneurs
Cent conteneurs lancés depuis la même image partagent **une seule copie** des couches du bas. Chacun n'a que sa petite couche du haut. Supprimer le conteneur, c'est jeter sa couche du haut : l'image reste intacte, prête pour le suivant.
:::

Une image Docker est faite de **plusieurs** couches empilées (on peut donner plusieurs dossiers à `lowerdir`, séparés par `:`). Quand Docker télécharge une image, il ne récupère que les couches qu'il n'a pas déjà :

```bash
docker pull httpd:2.4-alpine
```

```text
2.4-alpine: Pulling from library/httpd
daa159109c96: Pulling fs layer
6d35fd70e24f: Pulling fs layer
881fc932939e: Pulling fs layer
…
881fc932939e: Already exists
…
Status: Downloaded newer image for httpd:2.4-alpine
```

La couche `881fc932939e` était déjà là (`Already exists`) : c'est la même base Alpine qu'une autre image déjà téléchargée. On l'a donc partagée au lieu de la retélécharger.

## VM ou conteneur ?

```text
     Machines virtuelles                    Conteneurs
┌──────────┐ ┌──────────┐          ┌──────────┐ ┌──────────┐
│ appli A  │ │ appli B  │          │ appli A  │ │ appli B  │
│ biblios  │ │ biblios  │          │ biblios  │ │ biblios  │
│ NOYAU    │ │ NOYAU    │          └──────────┘ └──────────┘
└──────────┘ └──────────┘          ┌──────────────────────────┐
┌──────────────────────────┐       │ Docker (namespaces,      │
│ Hyperviseur              │       │ cgroups, overlayfs)      │
└──────────────────────────┘       │ NOYAU Linux de l'hôte    │
┌──────────────────────────┐       └──────────────────────────┘
│ Matériel                 │       ┌──────────────────────────┐
└──────────────────────────┘       │ Matériel                 │
                                   └──────────────────────────┘
```

| | Machine virtuelle | Conteneur |
|---|---|---|
| Noyau | le sien | celui de l'hôte, partagé |
| Démarrage | de quelques secondes à une minute | une fraction de seconde |
| Taille | plusieurs Go | quelques Mo à quelques centaines de Mo |
| Isolation | très forte (matériel virtuel) | bonne, mais un seul noyau pour tous |
| Autre système | oui (Windows dans Linux…) | non : un conteneur Linux a besoin d'un noyau Linux |

:::warning Docker sur Windows et macOS
Puisqu'un conteneur Linux a besoin d'un noyau Linux, **Docker Desktop** sur Windows ou macOS démarre en coulisse… une petite **VM Linux** (via WSL 2 sur Windows). Tes conteneurs tournent dedans. Les deux techniques se complètent : en production, les conteneurs tournent très souvent dans des VM du cloud.
:::

## Récapitulatif

| Notion | À retenir |
|---|---|
| conteneur | des processus de l'hôte, isolés et limités, qui partagent son noyau |
| namespace | isole ce que le processus **voit** (`pid`, `net`, `uts`, `mnt`…) |
| `unshare` / `nsenter` | créer de nouveaux namespaces / entrer dans ceux d'un processus |
| cgroup | limite ce que le processus **consomme** (`pids.max`, `memory.max`) |
| overlayfs | couches du bas en lecture seule + couche du haut pour les écritures |
| copy-on-write | un fichier de l'image est copié en haut au moment où on le modifie |
| whiteout | marqueur qui cache un fichier supprimé de l'image |

## TP

:::labo TP : un conteneur fait main
Tu vas reproduire les trois briques de Docker dans le labo. Les fichiers `couches/image/app.txt` (`version 1`) et `couches/image/lisezmoi.txt` sont déjà prêts, ainsi que les dossiers `couches/haut`, `couches/travail` et `couches/fusion`.

**Namespaces.** Ouvre la bulle avec `sudo unshare -n -u -p -f --mount-proc bash` et fais les trois premières étapes **dans la bulle**, puis tape `exit`.

**cgroups et couches.** Fais les étapes suivantes **hors de la bulle** (sinon, les montages restent enfermés dans son namespace de montage).

@setup umount /home/etudiant/couches/fusion 2>/dev/null || true
@setup rm -rf /home/etudiant/couches /home/etudiant/boite-nom.txt /home/etudiant/boite-ps.txt /home/etudiant/boite-ip.txt
@setup mkdir -p /home/etudiant/couches/image /home/etudiant/couches/haut /home/etudiant/couches/travail /home/etudiant/couches/fusion
@setup echo "version 1" > /home/etudiant/couches/image/app.txt
@setup echo "Lis-moi" > /home/etudiant/couches/image/lisezmoi.txt
@setup chown -R etudiant:etudiant /home/etudiant/couches
- [ ] Dans la bulle : nomme la machine `boite`, puis écris la sortie de `hostname` dans `/home/etudiant/boite-nom.txt` | [ "$(cat /home/etudiant/boite-nom.txt)" = boite ] && [ "$(hostname)" = labo ]
- [ ] Dans la bulle : enregistre la sortie de `ps` dans `/home/etudiant/boite-ps.txt` | grep -qE '^ +1 +root .*bash' /home/etudiant/boite-ps.txt && [ "$(wc -l < /home/etudiant/boite-ps.txt)" -le 4 ]
- [ ] Dans la bulle : enregistre la sortie de `ip -br a` dans `/home/etudiant/boite-ip.txt` | [ "$(wc -l < /home/etudiant/boite-ip.txt)" -eq 1 ] && grep -q '^lo ' /home/etudiant/boite-ip.txt
- [ ] Monte les cgroups, active `pids`, et crée le cgroup `/sys/fs/cgroup/boite` limité à **5** processus | [ "$(cat /sys/fs/cgroup/boite/pids.max)" = 5 ]
- [ ] Range un nouveau shell dans `boite` et fais-lui atteindre la limite (le noyau doit avoir refusé au moins un processus) | grep -q '^max [1-9]' /sys/fs/cgroup/boite/pids.events
- [ ] Monte l'overlay sur `~/couches/fusion` (couches `image`, `haut`, `travail`) | grep -q ' /home/etudiant/couches/fusion overlay ' /proc/mounts
- [ ] En passant par `fusion`, remplace le contenu de `app.txt` par `version 2` (l'image doit rester en `version 1`) | [ "$(cat /home/etudiant/couches/fusion/app.txt)" = "version 2" ] && [ "$(cat /home/etudiant/couches/image/app.txt)" = "version 1" ] && [ -f /home/etudiant/couches/haut/app.txt ]
- [ ] En passant par `fusion`, supprime `lisezmoi.txt` (un whiteout doit apparaître dans `haut`) | [ ! -e /home/etudiant/couches/fusion/lisezmoi.txt ] && [ -e /home/etudiant/couches/image/lisezmoi.txt ] && [ -c /home/etudiant/couches/haut/lisezmoi.txt ]
:::

## QCM

:::quiz Teste-toi
? Qu'est-ce qu'un conteneur, vu par le noyau Linux ?
- [ ] Une petite machine virtuelle avec son propre noyau
- [x] Des processus ordinaires, isolés par des namespaces et limités par des cgroups
- [ ] Un fichier compressé contenant une application
> Le conteneur partage le noyau de l'hôte. `docker top` montre ses processus avec leur PID sur l'hôte.

? Quel namespace donne au premier processus d'un conteneur le PID 1 ?
- [ ] `uts`
- [ ] `net`
- [x] `pid`
> Le namespace `pid` a sa propre numérotation : son premier processus a le numéro 1.

? Dans une bulle créée avec `unshare -n`, que donne `ip -br a` ?
- [ ] Les mêmes interfaces que l'hôte
- [x] Seulement `lo`, éteinte
- [ ] Aucune ligne
> Un nouveau namespace réseau est vide, à part l'interface de bouclage. Docker y ajoute ensuite une interface `eth0`.

? Quelle brique empêche un conteneur de consommer toute la mémoire de l'hôte ?
- [ ] les namespaces
- [x] les cgroups
- [ ] overlayfs
> Les cgroups limitent (`memory.max`, `pids.max`…). Les namespaces ne font qu'isoler la vue.

? Avec overlayfs, tu modifies un fichier qui vient de l'image. Où va la modification ?
- [ ] Dans la couche de l'image (`lowerdir`)
- [x] Dans la couche du haut (`upperdir`), après une copie du fichier
- [ ] Nulle part : c'est interdit
> C'est la copie à l'écriture : l'image reste intacte et partageable.

? Que crée overlayfs quand tu supprimes un fichier de l'image ?
- [ ] Rien, le fichier est effacé de l'image
- [x] Un marqueur d'effacement (*whiteout*) dans la couche du haut
- [ ] Une copie de sauvegarde dans `workdir`
> Le whiteout (fichier spécial `c` 0,0) cache le fichier du dessous.

? Pourquoi Docker Desktop sur Windows démarre-t-il une VM Linux ?
- [ ] Pour aller plus vite
- [x] Parce que les conteneurs Linux ont besoin d'un noyau Linux
- [ ] Parce que Windows n'a pas de réseau
> Un conteneur n'a pas de noyau à lui : il utilise celui de l'hôte. Sous Windows, il faut donc un Linux quelque part.

? Que fait `machine serveur` dans le labo ?
- [ ] Elle se connecte en SSH à une autre VM
- [x] Elle entre (avec `nsenter`) dans les namespaces d'un processus de la même VM
- [ ] Elle démarre une nouvelle VM
> Les quatre machines du labo sont des namespaces dans une seule VM.
:::

## Exercices

:::exercise
1. Dans le labo, ouvre une bulle avec seulement `sudo unshare -u bash` (pas `-p`, pas `-n`). Change le nom de machine en `test`. Que donnent `hostname`, `ps` et `ip -br a` ? Explique.
2. Pourquoi faut-il `-f` avec `-p` ? Essaie `sudo unshare -p bash` puis tape `ls` : que se passe-t-il ?
3. Compare `ls -l /proc/$$/ns` dans ton shell et `sudo ls -l /proc/1/ns` (le processus `init`). Sont-ils dans les mêmes namespaces ? Et `serveur` (`sudo ls -l /proc/$(cat /run/machines/serveur.pid)/ns`) ?
4. Dans le cgroup `boite` (ou un nouveau `boite2`), quel fichier écrire pour limiter la mémoire à 20 Mo ? Quelle valeur ?
5. Avec overlayfs, tu crées `fusion/a.txt`, puis tu le supprimes. Y a-t-il un whiteout dans `haut` ? Pourquoi ?
6. Un serveur fait tourner 50 conteneurs basés sur la même image de 80 Mo. Combien de place disque prennent les couches de l'image ? Et si chaque conteneur écrit 2 Mo ?
:::

:::details Solutions
1. `hostname` affiche `test` (namespace UTS séparé). Mais `ps` montre **tous** les processus du labo et `ip -br a` toutes les interfaces : sans `-p` ni `-n`, la bulle partage les PID et le réseau de l'hôte. Chaque namespace est indépendant : on choisit ce qu'on isole.
2. Avec `-p`, c'est le **prochain enfant** créé qui entre dans le nouveau namespace et y devient le PID 1, pas `unshare` lui-même. Sans `-f`, bash reste dehors (`echo $$` affiche un grand nombre). Le premier `ls` marche : il devient le PID 1 de la bulle. Mais quand il se termine, le namespace n'a plus de PID 1 et le noyau refuse d'y créer d'autres processus : le second `ls` affiche `bash: fork: Cannot allocate memory`. Avec `-f`, bash est l'enfant, donc le PID 1, et la bulle vit tant qu'il vit.
3. Ton shell et `init` ont les mêmes numéros : vous êtes dans les namespaces initiaux. `serveur` a d'autres numéros pour `net`, `uts`, `pid` et `mnt` (créés par `unshare -n -u -p -m`), et les mêmes pour les autres (`ipc`, `user`…).
4. `memory.max` : `sudo sh -c "echo 20M > /sys/fs/cgroup/boite/memory.max"`. Le noyau accepte les suffixes `K`, `M`, `G` ; `cat memory.max` affiche ensuite `20971520` (20 × 1024 × 1024 octets).
5. Non : le fichier n'existait que dans `haut`, overlayfs le supprime simplement. Un whiteout n'est nécessaire que pour cacher un fichier d'une couche du **bas**.
6. 80 Mo une seule fois, partagés par les 50 conteneurs. Avec 2 Mo écrits chacun : 80 + 50 × 2 = 180 Mo (au lieu de 50 × 82 = 4 100 Mo avec des copies complètes).
:::
