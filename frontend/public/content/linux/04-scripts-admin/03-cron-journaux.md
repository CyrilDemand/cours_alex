## Des tâches qui tournent sans toi

Le script de sauvegarde de la [première leçon sur bash](/cours/linux/04-scripts-admin/01-scripts-bash) est pratique… à condition de penser à le lancer. Un administrateur ne lance pas ses sauvegardes à la main à 2 h du matin : il les **planifie**. Et quand quelque chose tourne mal pendant la nuit, il lit les **journaux** le lendemain.

## Les démons

:::definition Démon (daemon)
Un **démon** est un processus qui tourne **en arrière-plan**, en permanence, sans terminal : un serveur web, un serveur SSH, le planificateur de tâches… Leur nom finit souvent par `d` : `crond`, `syslogd`, `sshd`, `httpd`. On parle aussi de **services**.
:::

Dans la leçon sur les [processus](/cours/linux/03-processus-filtres/01-processus), `pstree` en montrait plusieurs, lancés par `init` au démarrage :

| Démon | Rôle |
|---|---|
| `syslogd` | reçoit les messages des programmes et les écrit dans le journal |
| `crond` | lance les tâches planifiées |
| `dropbear` | le serveur SSH du labo (sur Debian : `sshd`, d'OpenSSH) |
| `httpd` | un serveur web (sur la machine `serveur`) |

Dans le labo, c'est le script `/etc/init.d/rcS` qui les démarre au boot. Sur une vraie Debian, c'est **systemd** (voir plus bas).

## cron : planifier des tâches

`crond` se réveille **chaque minute**, lit les tables de planification et lance ce qui est prévu. Chaque utilisateur a sa table, la **crontab** (*cron table*).

### La syntaxe d'une ligne

```text
┌───────────── minute (0-59)
│  ┌────────── heure (0-23)
│  │  ┌─────── jour du mois (1-31)
│  │  │  ┌──── mois (1-12)
│  │  │  │  ┌─ jour de la semaine (0-7 ; 0 et 7 = dimanche, 1 = lundi)
│  │  │  │  │
30 2  *  *  1-5  /home/etudiant/bin/sauvegarde.sh
```

Cinq champs pour le **quand**, puis la commande. Cette ligne veut dire : « à 2 h 30, du lundi au vendredi ».

| Notation | Sens | Exemple |
|---|---|---|
| `*` | toutes les valeurs | `*` en heure : chaque heure |
| `5` | une valeur | `5` en minute : à la minute 5 |
| `1-5` | un intervalle | lundi à vendredi |
| `1,15` | une liste | le 1er et le 15 du mois |
| `*/10` | toutes les 10 unités | `*/10` en minute : toutes les 10 minutes |

Des exemples à savoir lire :

| Ligne | Quand ? |
|---|---|
| `* * * * * cmd` | chaque minute |
| `0 * * * * cmd` | toutes les heures, à l'heure pile |
| `*/15 * * * * cmd` | toutes les 15 minutes |
| `0 8 * * * cmd` | chaque jour à 8 h 00 |
| `30 2 * * 1-5 cmd` | à 2 h 30, du lundi au vendredi |
| `0 0 1 * * cmd` | le 1er de chaque mois à minuit |
| `0 18 * * 5 cmd` | chaque vendredi à 18 h |

:::warning Le piège des deux jours
Si le jour du mois **et** le jour de la semaine sont tous deux précisés (autres que `*`), cron lance la tâche quand **l'un ou l'autre** correspond. `0 0 13 * 5` s'exécute tous les 13 du mois **et** tous les vendredis, pas seulement les vendredis 13.
:::

:::tip Vérifier une expression
Le site [crontab.guru](https://crontab.guru) traduit une ligne cron en anglais courant. Pratique pour se relire.
:::

### Gérer sa crontab

| Commande | Effet |
|---|---|
| `crontab -l` | afficher (*list*) ta crontab |
| `crontab -e` | l'éditer (*edit*) dans l'éditeur par défaut (`vi` dans le labo, souvent `nano` sur Debian) |
| `commande \| crontab -` | remplacer ta crontab par ce que la commande affiche |
| `crontab -r` | la supprimer (*remove*) entièrement |
| `sudo crontab -u alice -l` | voir celle d'alice (root seulement) |

Au départ, tu n'en as pas :

```bash
crontab -l
```

```text
crontab: can't open 'etudiant': No such file or directory
```

(Sur Debian, le message est `no crontab for etudiant`.) Ajoutons une tâche qui écrit la date chaque minute, sans passer par l'éditeur :

```bash
echo "* * * * * date >> /home/etudiant/cron.log" | crontab -
crontab -l
```

```text
* * * * * date >> /home/etudiant/cron.log
```

Une minute plus tard :

```bash
cat cron.log
```

```text
Fri Dec  4 23:09:00 UTC 2026
```

La tâche est partie à la seconde `00` de la minute suivante.

:::danger crontab -r efface tout
`crontab -r` supprime **toute** ta crontab, sans confirmation. Et le `r` est juste à côté du `e` sur le clavier… Garde une copie : `crontab -l > ~/ma-crontab.txt`.
:::

### Les pièges de cron

Une commande qui marche dans ton terminal peut échouer sous cron. Trois raisons classiques :

1. **Le `PATH` est réduit.** Cron ne lit pas ton `~/.bashrc` : sur Debian, son `PATH` vaut `/usr/bin:/bin`. Ton `~/bin` n'y est pas. Écris des **chemins absolus** : `/home/etudiant/bin/sauvegarde.sh`, pas `sauvegarde.sh`.
2. **Le répertoire courant est ton dossier personnel**, pas celui où est le script. Dans le script, utilise des chemins absolus ou fais un `cd` au début.
3. **Personne ne voit la sortie.** Ce que la tâche affiche est envoyé par e-mail (s'il y a un serveur de mail) ou perdu. **Redirige** toujours la sortie dans un fichier :

```text
30 2 * * 1-5 /home/etudiant/bin/analyse-log.sh /home/etudiant/access.log > /home/etudiant/rapport.txt 2>&1
```

Et pense au `%` : dans une ligne de crontab, il a un sens spécial (fin de commande). `date +%Y` doit s'écrire `date +\%Y`.

:::info Les autres crontabs
Sur Debian, root peut aussi écrire dans `/etc/crontab` et `/etc/cron.d/`, avec un 6e champ : l'**utilisateur** sous lequel lancer la commande. Les dossiers `/etc/cron.daily/`, `/etc/cron.weekly/`… contiennent des scripts lancés une fois par jour, par semaine… Et sur les systèmes récents, les **timers systemd** remplacent parfois cron.
:::

## Les journaux

### syslog

Les démons n'ont pas d'écran : pour signaler ce qu'ils font, ils envoient des messages au service **syslog**, qui les écrit dans des fichiers de `/var/log`. Dans le labo, tout va dans `/var/log/messages` :

```bash
head -4 /var/log/messages
```

```text
Dec  4 23:08:16 labo syslog.info syslogd started: BusyBox v1.36.1
Dec  4 23:08:16 labo cron.info crond[38]: crond (busybox 1.36.1) started, log level 8
Dec  4 23:08:18 labo authpriv.warn dropbear[13]: Failed loading /etc/dropbear/dropbear_rsa_host_key
Dec  4 23:08:18 labo authpriv.warn dropbear[13]: Failed loading /etc/dropbear/dropbear_dss_host_key
```

| Morceau | Sens |
|---|---|
| `Dec  4 23:08:16` | date et heure |
| `labo` | la machine |
| `cron.info` | **catégorie** (*facility*) et **gravité** (*priority*) |
| `crond[38]` | le programme et son PID |
| le reste | le message |

Les gravités, de la plus grave à la plus anodine : `emerg`, `alert`, `crit`, `err`, `warning`, `notice`, `info`, `debug`. Les `warn` de dropbear ci-dessus sont sans gravité : le serveur cherche plusieurs types de clés et n'utilise que celle qu'il trouve.

Le passage de notre tâche cron est noté :

```bash
grep crond /var/log/messages | tail -1
```

```text
Dec  4 23:09:00 labo cron.info crond[38]: USER etudiant pid 246 cmd date >> /home/etudiant/cron.log
```

### Écrire dans le journal : logger

Un script peut écrire dans le journal avec `logger`. C'est mieux que des `echo` perdus quand il tourne sous cron :

```bash
logger "Bonjour depuis le terminal"
logger -t sauvegarde -p user.err "disque plein"
tail -2 /var/log/messages
```

```text
Dec  4 23:09:25 labo user.notice etudiant: Bonjour depuis le terminal
Dec  4 23:09:25 labo user.err sauvegarde: disque plein
```

`-t` donne une étiquette (*tag*), `-p` la gravité.

### Les journaux sur Debian

| Fichier (Debian) | Contenu |
|---|---|
| `/var/log/syslog` | le journal général |
| `/var/log/auth.log` | connexions, `sudo`, SSH : **le** fichier à surveiller pour la sécurité |
| `/var/log/apache2/`, `/var/log/nginx/` | les journaux du serveur web (comme notre `access.log`) |
| `/var/log/apt/` | les installations de paquets |

Ils sont lisibles par root et par le groupe `adm` (voir les [groupes](/cours/linux/02-utilisateurs-droits/01-utilisateurs-groupes#les-groupes-etc-group)). Pour les suivre en direct : `tail -f /var/log/syslog`. Pour éviter qu'ils remplissent le disque, **logrotate** les archive et les compresse chaque semaine (`syslog.1`, `syslog.2.gz`…).

`dmesg` affiche les messages du **noyau** (matériel détecté, erreurs de disque…) :

```bash
dmesg | head -2
```

```text
Linux version 6.8.12 (root@vm) (gcc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0, GNU ld (GNU Binutils for Ubuntu) 2.42) #3 Fri Dec  4 22:14:58 UTC 2026 ()
BIOS-provided physical RAM map:
```

## systemd, systemctl et journalctl (sur Debian)

:::warning Pas dans le labo
Le labo démarre avec BusyBox et un simple script : **ni `systemctl` ni `journalctl` n'y existent**. Cette section décrit une vraie Debian ou Ubuntu ; tu pourras l'essayer sur une machine virtuelle ou un serveur de l'IUT.
:::

Sur Debian, le processus numéro 1 est **systemd**. Il démarre les services, les relance s'ils plantent, et tient son propre journal. Chaque service est décrit par une **unité** (*unit*), par exemple `ssh.service` ou `cron.service`.

| Commande | Effet |
|---|---|
| `systemctl status ssh` | état du service : actif ou non, PID, dernières lignes du journal |
| `sudo systemctl start ssh` / `stop` | démarrer / arrêter maintenant |
| `sudo systemctl restart ssh` | redémarrer (après un changement de configuration) |
| `sudo systemctl reload ssh` | relire la configuration sans couper les connexions |
| `sudo systemctl enable ssh` / `disable` | lancer / ne plus lancer au démarrage |
| `systemctl list-units --type=service` | lister les services |
| `journalctl -u ssh` | le journal d'un service |
| `journalctl -f` | suivre le journal en direct (comme `tail -f`) |
| `journalctl -p err -b` | les erreurs (`-p err`) depuis le dernier démarrage (`-b`) |
| `journalctl --since "1 hour ago"` | la dernière heure |

:::tip start ou enable ?
`start` lance le service **maintenant**, mais il ne redémarrera pas au prochain boot. `enable` le fait démarrer **à chaque boot**, sans le lancer maintenant. Pour les deux : `sudo systemctl enable --now ssh`.
:::

Le journal de systemd (le *journal*) est binaire : on le lit avec `journalctl`, pas avec `cat`. Sur Debian, les messages sont **aussi** copiés dans `/var/log/syslog` par le service `rsyslog`, quand il est installé.

## TP

:::labo TP : planifier et tracer
Utilise `crontab` et `logger`. Pour écrire ta crontab sans éditeur, tu peux utiliser `printf "ligne1\nligne2\n" | crontab -`.

@setup crontab -r -u etudiant 2>/dev/null || true
@setup rm -f /home/etudiant/cron.log /home/etudiant/cron-journal.txt
- [ ] Planifie une tâche qui ajoute la date à la fin de `/home/etudiant/cron.log` **chaque minute** | crontab -l -u etudiant | grep -q "cron.log"
- [ ] Attends qu'elle ait tourné au moins une fois (`cat ~/cron.log`) | test -s /home/etudiant/cron.log
- [ ] Ajoute (sans supprimer la première) une tâche qui lance `/home/etudiant/bin/analyse-log.sh` à **2 h 30 du lundi au vendredi** (le script n'a pas besoin d'exister) | crontab -l -u etudiant | grep -Eq '^30[[:space:]]+2[[:space:]]+\*[[:space:]]+\*[[:space:]]+1-5[[:space:]]+/home/etudiant/bin/analyse-log\.sh'
- [ ] Écris un message dans le journal système avec l'étiquette `tp-cron` | grep -q "tp-cron" /var/log/messages
- [ ] Enregistre dans `~/cron-journal.txt` toutes les lignes du journal écrites par `crond`, et seulement celles-là | grep -q crond /home/etudiant/cron-journal.txt && ! grep -qv crond /home/etudiant/cron-journal.txt
:::

## QCM

:::quiz Teste-toi
? Que signifie la ligne `0 8 * * 1 cmd` ?
- [ ] Toutes les 8 minutes, le 1er du mois
- [x] Chaque lundi à 8 h 00
- [ ] Le 8 janvier à minuit
> Minute 0, heure 8, tout jour du mois, tout mois, jour de la semaine 1 = lundi.

? Comment écrire « toutes les 5 minutes » ?
- [x] `*/5 * * * *`
- [ ] `5 * * * *`
- [ ] `* */5 * * *`
> `5 * * * *` = à la minute 5 de chaque heure (une fois par heure). `* */5 …` = chaque minute, une heure sur cinq.

? Ton script marche dans le terminal mais pas sous cron. Quelle est la cause la plus probable ?
- [ ] cron ne sait pas lancer de scripts bash
- [x] Le `PATH` de cron est réduit et le script utilise des commandes ou chemins relatifs
- [ ] Il faut redémarrer la machine après `crontab -e`
> cron ne lit pas ton `.bashrc`. Utilise des chemins absolus et redirige la sortie dans un fichier pour voir les erreurs.

? Que fait `crontab -r` ?
- [ ] Recharge la crontab
- [x] Supprime toute ta crontab sans confirmation
- [ ] Affiche la crontab de root
> Attention, `r` est à côté de `e`. Garde une copie avec `crontab -l > fichier`.

? Qu'est-ce qu'un démon ?
- [ ] Un virus
- [x] Un processus qui tourne en arrière-plan en permanence, sans terminal
- [ ] Un processus lancé par root
> crond, syslogd, sshd… Ils sont lancés au démarrage et rendent un service.

? Sur Debian, quelle commande fait démarrer le service `ssh` à chaque démarrage de la machine ?
- [ ] `sudo systemctl start ssh`
- [x] `sudo systemctl enable ssh`
- [ ] `sudo journalctl -u ssh`
> `start` le lance maintenant seulement. `journalctl` lit son journal.

? Quelle commande permet à un script d'écrire un message dans le journal système ?
- [x] `logger`
- [ ] `dmesg`
- [ ] `echo >> /var/log/messages`
> `logger` passe par syslog. `echo >>` échouerait : `/var/log/messages` n'est modifiable que par root.
:::

## Exercices

:::exercise
1. Écris la ligne de crontab pour chacun de ces besoins :
   1. lancer `/usr/local/bin/menage.sh` tous les dimanches à 23 h ;
   2. lancer `/home/etudiant/bin/rapport.sh` à 12 h et à 18 h, chaque jour ;
   3. vider `/tmp/cache` le 1er de chaque mois à 4 h 15.
2. Traduis en français : `*/30 9-17 * * 1-5 /opt/verif.sh`.
3. Dans le [Labo Linux](/outils/labo-linux), planifie le script `analyse-log.sh` de la [leçon précédente](/cours/linux/04-scripts-admin/02-conditions-boucles#un-script-complet-analyser-un-journal) toutes les minutes, avec sa sortie dans `~/rapport.txt`. Vérifie, puis supprime la tâche.
4. Quelles lignes de `/var/log/messages` concernent le serveur SSH `dropbear` ? Combien y en a-t-il ?
5. Pourquoi faut-il écrire `date +\%F` et non `date +%F` dans une crontab ?
6. Sur une Debian, quelle suite de commandes utiliserais-tu pour : voir si le service `cron` tourne, le redémarrer, puis lire ses 20 dernières lignes de journal ?
:::

:::details Solutions
1. 1. `0 23 * * 0 /usr/local/bin/menage.sh` (ou `7` pour dimanche).
   2. `0 12,18 * * * /home/etudiant/bin/rapport.sh`
   3. `15 4 1 * * rm -rf /tmp/cache/*`
2. Toutes les 30 minutes (à la minute 0 et 30), de 9 h à 17 h, du lundi au vendredi : 9 h 00, 9 h 30… 17 h 30.
3. Avec le script dans `~/bin` : `echo "* * * * * /home/etudiant/bin/analyse-log.sh /home/etudiant/access.log > /home/etudiant/rapport.txt 2>&1" | crontab -`. Après une minute, `cat ~/rapport.txt` montre le rapport. `crontab -r` pour supprimer (ou `crontab -e` pour retirer la ligne).
4. `grep dropbear /var/log/messages` ; `grep -c dropbear /var/log/messages` pour les compter. Le nombre dépend du moment (chaque connexion SSH ajoute des lignes).
5. Dans une crontab, `%` est transformé en saut de ligne : la commande serait coupée à `date +`. L'antislash le protège.
6. `systemctl status cron`, puis `sudo systemctl restart cron`, puis `journalctl -u cron -n 20` (`-n` = nombre de lignes).
:::
