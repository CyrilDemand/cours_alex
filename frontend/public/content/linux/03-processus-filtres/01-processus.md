## Un programme qui tourne

`/bin/busybox` est un **programme** : un fichier, posé sur le disque, qui ne fait rien tout seul. Quand tu tapes `ls`, le système charge ce programme en mémoire et l'exécute : il devient un **processus**. Si dix personnes tapent `ls` en même temps, il y a un seul programme et dix processus.

:::definition Processus
Un **processus** est un programme **en cours d'exécution**. Il a sa mémoire, ses fichiers ouverts, son répertoire courant, et il appartient à un utilisateur. Le noyau lui attribue un numéro unique, le **PID** (*Process IDentifier*).
:::

Ton shell lui-même est un processus. `$$` donne son PID :

```bash
echo $$
echo $PPID
```

```text
230
1
```

:::note Les numéros changent
Les PID sont attribués au démarrage de chaque processus. Dans ton labo, tu n'auras pas forcément les mêmes nombres que dans cette leçon.
:::

## Parents et enfants

Chaque processus est **lancé par un autre** : son **parent**. Le **PPID** (*Parent PID*) est le PID du parent. Quand tu tapes `ps` dans bash, bash est le parent de `ps`.

Tout en haut, il y a le processus numéro 1, **init** : le premier lancé par le noyau au démarrage, ancêtre de tous les autres. Sur Debian, il s'appelle **systemd**.

`pstree` dessine l'arbre de famille (`-p` ajoute les PID) :

```bash
pstree -p | head -8
```

```text
init(1)-+-bash(230)-+-head(238)
        |           `-pstree(237)
        |-crond(38)
        |-dropbear(229)
        |-syslogd(36)
        |-tp-agent(231)
        |-unshare(41)---machine-init(44)
        |-unshare(49)---machine-init(52)-+-dnsd(215)
```

On lit : `init` (1) a lancé `bash` (230), qui a lancé `pstree` et `head` (les deux commandes de la ligne). `init` a aussi lancé `crond`, `syslogd`, `dropbear`… : ce sont des **services**, des programmes qui tournent en permanence en arrière-plan. On les retrouve dans la leçon sur les [journaux](/cours/linux/04-scripts-admin/03-cron-journaux).

## Lister les processus : ps

`ps` (*process status*) affiche les processus à un instant donné. Avec `-o`, on choisit les colonnes :

```bash
ps -o pid,ppid,user,comm | grep -E "PID|init|syslogd|crond|bash|ps"
```

```text
PID   PPID  USER     COMMAND
    1     0 root     init
   36     1 root     syslogd
   38     1 root     crond
   44    41 root     machine-init
   52    49 root     machine-init
   60    57 root     machine-init
   68    65 root     machine-init
  230     1 etudiant bash
  251   230 etudiant ps
```

(Le `grep` ne garde que quelques lignes, sinon la liste est longue.)

| Colonne | Sens |
|---|---|
| `PID` | numéro du processus |
| `PPID` | numéro du parent |
| `USER` | propriétaire : le processus a **ses** droits |
| `STAT` | état : `R` en cours d'exécution, `S` endormi (attend quelque chose), `T` stoppé, `Z` zombie |
| `COMMAND` | la commande |

:::info ps sur Debian
Le `ps` du labo (BusyBox) affiche toujours **tous** les processus et ignore les options classiques. Sur Debian, `ps` seul ne montre que ceux de ton terminal ; on tape `ps aux` (style BSD : `USER PID %CPU %MEM … COMMAND`) ou `ps -ef` (style Unix : `UID PID PPID … CMD`) pour tout voir. `ps -o pid,ppid,user,comm` marche dans les deux.
:::

Les lignes entre crochets, comme `[kthreadd]`, sont des **threads du noyau** : du travail interne de Linux, pas des programmes.

### Trouver un PID par son nom

```bash
pgrep sleep
pidof sleep
```

`pgrep` affiche le PID des processus dont le nom correspond, un par ligne ; `pidof` les met sur une seule ligne. `pgrep -u alice` ne garde que ceux d'alice.

## Surveiller en direct : top

`top` affiche les processus **en continu**, triés par utilisation du processeur. `q` pour quitter. En mode « une seule fois » (`-b -n 1`), pour l'enregistrer :

```bash
top -b -n 1 | head -6
```

```text
Mem: 17208K used, 91344K free, 11448K shrd, 0K buff, 11448K cached
CPU:  0.0% usr  8.3% sys  0.0% nic 91.6% idle  0.0% io  0.0% irq  0.0% sirq
Load average: 0.00 0.00 0.00 1/42 252
  PID  PPID USER     STAT   VSZ %VSZ CPU %CPU COMMAND
  250   230 etudiant R     2600  2.3   0  8.3 top -b -n 1
    1     0 root     S     2600  2.3   0  0.0 init
```

- `Mem` : mémoire utilisée et libre ;
- `CPU` : `idle` 91.6 % : le processeur ne fait presque rien ;
- `Load average` : la **charge** moyenne sur 1, 5 et 15 minutes (le nombre de processus qui veulent le processeur) ;
- puis un processus par ligne, le plus gourmand en haut.

:::tip htop
Sur Debian, installe `htop` (`sudo apt install htop`) : c'est un `top` en couleurs, qui se manipule aux flèches et à la souris. Il n'est pas dans le labo.
:::

## Arrêter un processus : kill et les signaux

On ne « tue » pas vraiment un processus : on lui envoie un **signal**, un petit message du noyau.

:::definition Signal
Un **signal** est une notification envoyée à un processus : « arrête-toi », « mets-toi en pause », « relis ta configuration »… Chaque signal a un nom et un numéro. Le processus peut **intercepter** la plupart des signaux pour réagir à sa façon.
:::

Les signaux à connaître :

| N° | Nom | Envoyé par | Effet par défaut |
|---:|---|---|---|
| 15 | `SIGTERM` | `kill PID` (défaut) | demande poliment de se terminer |
| 9 | `SIGKILL` | `kill -9 PID` | tue immédiatement, **impossible à intercepter** |
| 2 | `SIGINT` | **Ctrl+C** | interrompt |
| 20 | `SIGTSTP` | **Ctrl+Z** | met en pause (stoppe) |
| 19 / 18 | `SIGSTOP` / `SIGCONT` | `kill -STOP` / `kill -CONT` | stoppe / relance |
| 1 | `SIGHUP` | fermeture du terminal | termine ; beaucoup de services relisent leur configuration |

`kill -l` affiche la liste complète. On peut donner le nom ou le numéro : `kill -9 241`, `kill -KILL 241` et `kill -SIGKILL 241` sont identiques.

### TERM d'abord, KILL en dernier recours

`SIGTERM` laisse au programme le temps de **ranger** : enregistrer un fichier, fermer une connexion. Un script peut l'intercepter avec `trap` :

```bash
bash -c "trap \"echo je range avant de partir; exit\" TERM; sleep 100 & wait" &
kill %1
```

```text
[1] 247
je range avant de partir
```

`SIGKILL` ne laisse aucune chance : le noyau supprime le processus sur-le-champ. Utilise-le seulement si `SIGTERM` n'a pas suffi.

### On ne tue que ses processus

```bash
pidof syslogd
kill $(pidof syslogd)
```

```text
36
-bash: kill: (36) - Operation not permitted
```

`syslogd` appartient à root. Un utilisateur ne peut envoyer de signal qu'à **ses** processus ; root peut viser n'importe lequel (`sudo kill 36`).

:::tip killall et pkill
`killall sleep` et `pkill sleep` envoient le signal à **tous** les processus de ce nom. Pratique, mais vérifie d'abord avec `pgrep sleep` ce qui sera touché.
:::

## Premier plan et arrière-plan

Quand tu lances `sleep 300` (attendre 300 secondes), le shell attend que la commande finisse : elle est au **premier plan** (*foreground*). Tu ne peux rien taper d'autre.

Avec `&` à la fin, la commande part en **arrière-plan** (*background*) et le shell te rend la main :

```bash
sleep 300 &
sleep 600 &
jobs
```

```text
[1] 242
[2] 243
[1]-  Running                 sleep 300 &
[2]+  Running                 sleep 600 &
```

`[1] 242` : tâche numéro **1**, PID **242**. `jobs` liste les tâches de **ce shell**.

:::definition Tâche (job)
Une **tâche** est une commande lancée depuis ton shell, au premier plan ou en arrière-plan. Les tâches ont leur propre numérotation (`%1`, `%2`…), plus courte que les PID. Le `+` marque la tâche courante, le `-` la précédente.
:::

| Commande ou touche | Effet |
|---|---|
| `commande &` | lancer en arrière-plan |
| **Ctrl+Z** | stopper la tâche au premier plan |
| `bg` (ou `bg %1`) | relancer une tâche stoppée en **arrière-plan** |
| `fg` (ou `fg %1`) | ramener une tâche au **premier plan** |
| `kill %1` | envoyer SIGTERM à la tâche 1 |
| `jobs` | lister les tâches |

Le cas typique : tu lances une commande longue en oubliant le `&`. Ctrl+Z, puis `bg` :

```bash
sleep 500
```

Tu appuies sur Ctrl+Z :

```text
[1]+  Stopped                 sleep 500
```

```bash
bg
jobs
```

```text
[1]+ sleep 500 &
[1]+  Running                 sleep 500 &
```

Après Ctrl+Z, `ps` montre la tâche avec l'état `T` (stoppée).

:::note Ctrl+C et le code 130
Ctrl+C envoie `SIGINT`. La commande s'arrête et `echo $?` affiche `130` : 128 + 2 (le numéro de SIGINT). C'est la convention : un processus tué par le signal *n* renvoie 128 + *n*. Les codes de retour sont expliqués dans la leçon sur les [redirections](/cours/linux/03-processus-filtres/02-redirections-pipes#les-codes-de-retour).
:::

## Survivre à la déconnexion : nohup

Quand tu fermes le terminal (ou qu'une connexion SSH coupe), le shell envoie `SIGHUP` (*hang up*, « raccrocher ») à ses tâches, qui s'arrêtent. Pour qu'une longue commande survive :

```bash
nohup sleep 100 &
```

```text
[1] 254
nohup: appending output to nohup.out
```

`nohup` (*no hang up*) fait ignorer `SIGHUP` à la commande, et range ce qu'elle affiche dans le fichier `nohup.out`.

:::tip Sur un vrai serveur
Pour un programme qui doit tourner en permanence, on n'utilise pas `nohup` mais un **service** géré par le système (voir [services et journaux](/cours/linux/04-scripts-admin/03-cron-journaux)). Pour une session de travail qu'on veut retrouver après une coupure SSH, il existe `tmux` ou `screen` (absents du labo).
:::

## Récapitulatif

| Je veux… | Commande |
|---|---|
| voir les processus | `ps`, `ps -o pid,ppid,user,comm`, `top` |
| voir l'arbre | `pstree -p` |
| trouver un PID | `pgrep nom`, `pidof nom` |
| arrêter proprement | `kill PID` (SIGTERM) |
| arrêter de force | `kill -9 PID` (SIGKILL) |
| lancer en arrière-plan | `commande &` |
| gérer les tâches | `jobs`, Ctrl+Z, `bg`, `fg` |

## TP

:::labo TP : chasser un processus
Un processus nommé `gourmand` tourne sous ton compte et ne s'arrête jamais. Trouve-le, arrête-le, puis joue avec les tâches.

@setup pkill -x gourmand 2>/dev/null || true
@setup printf '#!/bin/bash\n# Un processus qui ne s arrete jamais\nwhile true; do sleep 1; done\n' > /usr/local/bin/gourmand
@setup chmod 755 /usr/local/bin/gourmand
@setup su etudiant -c "nohup /usr/local/bin/gourmand >/dev/null 2>&1 &"
@setup rm -f /home/etudiant/pid.txt /home/etudiant/parent.txt
@setup sleep 1
@setup pgrep -x gourmand > /tmp/.pid-gourmand || true
- [ ] Trouve le PID de `gourmand` et écris-le (seul) dans `~/pid.txt` | [ -s /home/etudiant/pid.txt ] && [ "$(cat /home/etudiant/pid.txt)" = "$(pgrep -x gourmand || cat /tmp/.pid-gourmand)" ]
- [ ] Arrête `gourmand` avec `kill` | ! pgrep -x gourmand
- [ ] Lance `sleep 1000` en arrière-plan | pgrep -f "sleep 1000"
- [ ] Écris dans `~/parent.txt` le PPID de ce `sleep 1000` (indice : qui l'a lancé ?) | [ -s /home/etudiant/parent.txt ] && [ "$(cat /home/etudiant/parent.txt)" = "$(ps -o ppid,args | awk '$2=="sleep" && $3=="1000" {print $1}')" ]
- [ ] Lance `sleep 3000` au premier plan, puis **stoppe-le** sans le tuer | ps -o stat,args | grep -q "^T *sleep 3000"
:::

## QCM

:::quiz Teste-toi
? Quelle est la différence entre un programme et un processus ?
- [ ] Aucune, ce sont deux mots pour la même chose
- [x] Un programme est un fichier ; un processus est un programme en cours d'exécution
- [ ] Un processus est un programme écrit en C
> Un même programme peut donner plusieurs processus en même temps, chacun avec son PID.

? Quel est le PID du premier processus lancé par le noyau ?
- [ ] 0
- [x] 1
- [ ] 1000
> init (ou systemd sur Debian) a le PID 1. C'est l'ancêtre de tous les processus.

? Quel signal envoie `kill 1234` sans option ?
- [ ] SIGKILL (9)
- [x] SIGTERM (15)
- [ ] SIGINT (2)
> SIGTERM demande au processus de se terminer proprement. SIGKILL (`kill -9`) est le dernier recours.

? Quel signal ne peut **pas** être intercepté par un programme ?
- [ ] SIGTERM
- [ ] SIGINT
- [x] SIGKILL
> SIGKILL (et SIGSTOP) sont traités directement par le noyau. Le programme n'a pas son mot à dire.

? Tu as lancé une longue commande sans `&`. Comment la passer en arrière-plan ?
- [ ] Ctrl+C puis `bg`
- [x] Ctrl+Z puis `bg`
- [ ] `fg` puis `&`
> Ctrl+Z la stoppe, `bg` la relance en arrière-plan. Ctrl+C l'aurait arrêtée définitivement.

? etudiant tape `kill 36` sur un processus de root. Que se passe-t-il ?
- [ ] Le processus s'arrête
- [x] `Operation not permitted`
- [ ] Le processus s'arrête au prochain redémarrage
> On ne peut envoyer de signal qu'à ses propres processus, sauf si on est root.

? À quoi sert `nohup` ?
- [ ] À lancer une commande en root
- [x] À ce qu'une commande continue après la fermeture du terminal
- [ ] À empêcher Ctrl+C
> nohup fait ignorer SIGHUP, le signal envoyé à la fermeture du terminal.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux) :

1. Quel est le PID de ton shell ? Celui de son parent ? Qui est ce parent ?
2. Lance trois `sleep` en arrière-plan (`sleep 100 &`, `sleep 200 &`, `sleep 300 &`). Arrête le deuxième avec son numéro de tâche, puis le troisième avec son PID.
3. Lance `sleep 200 &`, puis envoie-lui `SIGSTOP`. Quel est son état dans `ps` ? Relance-le avec `SIGCONT`.
4. Quels processus appartiennent à root et ne sont pas des threads du noyau ? Cites-en trois et devine leur rôle.
5. Lance `top`. Comment le quitter ? Qu'affiche la ligne `Load average` ?
6. Après Ctrl+C sur un `sleep 100`, que vaut `$?` ? Et après `kill -9` d'un `sleep 100 &` (regarde le message de `jobs`) ?
:::

:::details Solutions
1. `echo $$` et `echo $PPID` (ou `ps -o pid,ppid,comm`). Le parent de ton shell de connexion a le PID 1 : c'est `init`, qui a lancé la connexion au démarrage.
2. `kill %2`, puis `jobs` pour voir le PID du troisième (ou `pgrep -f "sleep 300"`), et `kill <PID>`.
3. `kill -STOP %1` (ou `kill -STOP <PID>`). `ps -o pid,stat,args` montre l'état `T` ; bash affiche `[1]+  Stopped                 sleep 200`. `kill -CONT %1` le remet en `S` (endormi, il attend la fin du délai).
4. `syslogd` (le journal système), `crond` (les tâches planifiées), `dropbear` (le serveur SSH), `httpd` (un serveur web), `init` (le PID 1).
5. `q`. `Load average` donne la charge moyenne sur 1, 5 et 15 minutes : `0.00` sur le labo, qui ne fait presque rien.
6. `130` après Ctrl+C (128 + 2, SIGINT). Après `kill -9`, `jobs` affiche `Killed` ; le code serait 137 (128 + 9).
:::
