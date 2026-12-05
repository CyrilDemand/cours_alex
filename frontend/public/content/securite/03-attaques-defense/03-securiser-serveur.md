## Réduire la surface d'attaque

Tu viens d'installer un serveur Debian chez un hébergeur. Il a une adresse IP publique : dans l'heure, des robots vont scanner ses ports et essayer des mots de passe sur SSH (tu as vu comment dans [Les attaques courantes](/cours/securite/03-attaques-defense/01-menaces-attaques)). Que faire, et dans quel ordre ?

:::definition Surface d'attaque
La **surface d'attaque** est l'ensemble des points par lesquels un attaquant peut tenter d'entrer : services réseau ouverts, comptes, logiciels installés, fichiers trop permissifs. **Durcir** (*hardening*) un serveur, c'est réduire cette surface.
:::

Aucune mesure n'est parfaite à elle seule. On en empile plusieurs, pour qu'une faille dans l'une soit rattrapée par une autre : c'est la **défense en profondeur**. Cette leçon passe en revue les couches essentielles. Les commandes du labo sont faites sur `serveur` quand il le faut (`machine serveur`, ou `sudo dans serveur commande` depuis `labo`).

## 1. Les mises à jour

La plupart des intrusions exploitent une faille **connue**, déjà corrigée par l'éditeur, sur un serveur qui n'a pas été mis à jour. Chaque faille publique reçoit un identifiant **CVE** (*Common Vulnerabilities and Exposures*), par exemple `CVE-2024-6387` pour une faille d'OpenSSH qui permettait de prendre le contrôle d'un serveur à distance.

:::details-open Sur Debian : mettre à jour
```bash
sudo apt update                          # télécharge la liste des paquets (signée, voir GnuPG)
sudo apt upgrade                         # installe les mises à jour
sudo apt install unattended-upgrades     # installe automatiquement les mises à jour de sécurité
```
Après une mise à jour du noyau, il faut redémarrer. Le labo, lui, n'a pas de gestionnaire de paquets : il est reconstruit à neuf à chaque démarrage.
:::

Et on n'installe que le nécessaire : un logiciel absent ne peut pas avoir de faille.

## 2. Les comptes

Chaque compte qui peut se connecter est une porte. Liste ceux qui ont un vrai shell :

```bash
grep -v "nologin\|false" /etc/passwd
```

```text
root:x:0:0:root:/root:/bin/bash
etudiant:x:1000:1000:Etudiant:/home/etudiant:/bin/bash
alice:x:1001:1001:Alice:/home/alice:/bin/bash
bob:x:1002:1002:Bob:/home/bob:/bin/bash
```

Et ceux qui ont l'UID 0, c'est-à-dire les droits de root (il ne doit y en avoir qu'un) :

```bash
awk -F: '$3 == 0' /etc/passwd
```

```text
root:x:0:0:root:/root:/bin/bash
```

Un compte qui ne sert plus (stagiaire parti, ancien collègue) doit être **verrouillé** ou supprimé. `passwd -l` (*lock*) ajoute un `!` devant l'empreinte dans `/etc/shadow` : plus aucun mot de passe ne correspond.

```bash
sudo passwd -l bob
sudo grep "^bob" /etc/shadow
```

```text
passwd: password for bob changed by root
bob:!$6$labobob$P0C4oOVMvP2xET/urKKFPK21ql29Zp98ORGz8rfRiUYGYouTr1LK/eyalqRZP5MFj89qUBm2xvPG93Ogkje2p0:20792:0:99999:7:::
```

La connexion de `bob` par mot de passe échoue désormais, même avec le bon (`DROPBEAR_PASSWORD=bob ssh -y -y bob@serveur` répond `Remote closed the connection`). `sudo passwd -u bob` (*unlock*) le réactive. Sur Debian, on utilise aussi `sudo usermod -L bob` ou `sudo deluser bob`.

:::warning Verrouiller le mot de passe ne suffit pas toujours
`passwd -l` bloque le **mot de passe**, pas une **clé SSH**. Si `bob` a une clé dans `~bob/.ssh/authorized_keys`, il entre encore. Pour fermer complètement un compte : retirer ses clés, et lui donner le shell `/usr/sbin/nologin`.
:::

## 3. sudo plutôt que root

On ne travaille jamais connecté en root. Chaque administrateur a son propre compte, et utilise `sudo` pour les commandes qui demandent des droits. Avantages :

- on sait **qui** a fait quoi (les journaux nomment l'utilisateur, pas « root ») ;
- une erreur de frappe dans un shell ordinaire ne peut pas détruire le système ;
- on retire les droits d'une personne sans changer le mot de passe root.

Qui a droit à `sudo` ? Les membres du groupe `sudo` (sur Debian) :

```bash
grep sudo /etc/group
```

```text
sudo:x:27:etudiant
```

Garde ce groupe aussi petit que possible. Sur Debian, les règles fines sont dans `/etc/sudoers` (à modifier avec `sudo visudo`, qui vérifie la syntaxe) : on peut autoriser une personne à lancer **une seule** commande, par exemple `systemctl reload nginx`.

## 4. SSH par clé uniquement

On l'a fait dans [SSH en profondeur](/cours/securite/02-protocoles/03-ssh#durcir-le-serveur-ssh) : authentification par clé, `PasswordAuthentication no`, `PermitRootLogin no`, éventuellement `AllowUsers`. C'est la mesure qui rend inutiles toutes les attaques par force brute sur SSH.

## 5. Le pare-feu

Quels services écoutent sur `serveur`, et quel programme est derrière chacun ? `ss -tlnp` (`-p` : le processus, il faut `sudo`) :

```bash
machine serveur
sudo ss -tlnp
```

```text
State   Recv-Q  Send-Q   Local Address:Port   Peer Address:Port  Process
LISTEN  0       1000           0.0.0.0:22          0.0.0.0:*      users:(("dropbear",pid=14,fd=4))
LISTEN  0       9                    *:80                *:*      users:(("httpd",pid=12,fd=3))
LISTEN  0       1                    *:7                 *:*      users:(("nc",pid=16,fd=3))
LISTEN  0       1000              [::]:22             [::]:*      users:(("dropbear",pid=14,fd=5))
```

Le service *echo* (port 7) ne sert à rien en production. La première chose à faire est de **l'arrêter** (`sudo kill 16`, ou le désactiver dans systemd sur Debian). Ensuite, le **pare-feu** filtre ce qui reste : on n'ouvre que ce qui doit être joignable. Le principe, et `iptables`, sont expliqués dans la leçon [Le pare-feu](/cours/reseaux/04-services-securite/04-pare-feu) du cours Réseaux. Sur `serveur`, toujours :

```bash
sudo iptables -A INPUT -i lo -j ACCEPT
sudo iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 80 -j ACCEPT
sudo iptables -A INPUT -p icmp -j ACCEPT
sudo iptables -P INPUT DROP
sudo iptables -S INPUT
```

```text
-P INPUT DROP
-A INPUT -i lo -j ACCEPT
-A INPUT -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
-A INPUT -p tcp -m tcp --dport 22 -j ACCEPT
-A INPUT -p tcp -m tcp --dport 80 -j ACCEPT
-A INPUT -p icmp -j ACCEPT
```

:::danger Dans le bon ordre
On autorise SSH **avant** de passer la politique à `DROP`. Dans l'autre ordre, sur un serveur distant, ta propre session SSH est coupée et tu ne peux plus rien corriger.
:::

Depuis `labo` (tape `exit`), on teste trois ports :

```bash
for p in 7 22 80; do nc -z -w2 serveur $p && echo "$p ouvert" || echo "$p bloqué"; done
```

```text
7 bloqué
22 ouvert
80 ouvert
```

Même si un service se met à écouter sur un autre port par erreur, il reste injoignable. Le scan devient aussi beaucoup plus lent pour l'attaquant : les paquets jetés ne reçoivent aucune réponse, et `pscan` doit attendre chaque délai.

```bash
pscan -p 1 -P 30 -t 500 serveur
```

```text
Scanning serveur ports 1 to 30
 Port	Proto	State	Service
   22	tcp	open	ssh
0 closed, 1 open, 29 timed out (or blocked) ports
```

:::details-open Sur Debian : ufw
Debian et Ubuntu proposent `ufw` (*Uncomplicated Firewall*), plus simple qu'iptables :

```bash
sudo ufw allow OpenSSH        # autoriser SSH en premier
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable               # active le pare-feu (politique : tout refuser en entrée)
sudo ufw status verbose
```
:::

## 6. Bannir les insistants : fail2ban

Même avec des clés, les robots remplissent les journaux. **fail2ban** surveille les journaux, compte les échecs de connexion par adresse IP, et **bannit** temporairement (avec le pare-feu) les adresses qui dépassent un seuil.

Le principe tient en une ligne de shell. Après quelques tentatives ratées sur le compte `alice` depuis `labo` :

```bash
for m in 123456 azerty; do DROPBEAR_PASSWORD=$m ssh -y -y alice@serveur true 2>/dev/null; done
```

On compte les échecs par adresse, et on bannit celles qui en ont au moins 10 :

```bash
sudo grep "Bad password attempt" /var/log/messages | awk '{print $NF}' | cut -d: -f1 | sort | uniq -c | while read n ip; do if [ "$n" -ge 10 ]; then sudo dans serveur iptables -I INPUT -s "$ip" -p tcp --dport 22 -j DROP; echo "banni : $ip ($n échecs)"; fi; done
```

```text
banni : 192.168.1.10 (20 échecs)
```

```bash
sudo dans serveur iptables -S INPUT
nc -z -w2 serveur 22; echo "code $?"
```

```text
-P INPUT ACCEPT
-A INPUT -s 192.168.1.10/32 -p tcp -m tcp --dport 22 -j DROP
code 1
```

`labo` ne peut plus joindre le port 22 de `serveur`. Pour lever le ban : `sudo dans serveur iptables -D INPUT -s 192.168.1.10/32 -p tcp --dport 22 -j DROP` (`-D` comme *delete*).

fail2ban fait la même chose en continu, et lève le ban automatiquement après un délai. Sur Debian, `sudo apt install fail2ban`, puis on règle la « prison » (*jail*) SSH dans `/etc/fail2ban/jail.local` :

```text
[sshd]
enabled  = true
maxretry = 5
findtime = 10m
bantime  = 1h
```

5 échecs en 10 minutes, et l'adresse est bannie 1 heure. `sudo fail2ban-client status sshd` affiche les adresses bannies.

:::warning Ne te bannis pas toi-même
Un ban vise une **adresse IP**. Si toute ton équipe sort par la même adresse (le réseau de l'IUT, par exemple), un collègue qui se trompe de mot de passe peut bloquer tout le monde. On peut exclure des adresses de confiance avec `ignoreip` dans `jail.local`.
:::

## 7. Le moindre privilège

:::definition Principe du moindre privilège
Chaque utilisateur, programme ou service ne reçoit **que** les droits dont il a besoin pour sa tâche, et rien de plus. Si on le pirate, l'attaquant n'obtient que ces droits-là.
:::

Exemples concrets :

- un service tourne sous un utilisateur dédié, jamais en root : les workers de nginx tournent sous `www-data` (voir [le premier serveur](/cours/services-web/01-serveur-web/01-premier-serveur)) ;
- les fichiers du site appartiennent à root et sont en lecture seule pour le serveur web : un pirate qui prend le contrôle de nginx ne peut pas modifier le site ;
- une application ne se connecte pas à sa base de données avec le compte administrateur, mais avec un compte qui n'a droit qu'à ses tables ;
- les fichiers secrets (clés privées, `/etc/shadow`) sont en `600` ou `640`.

```bash
ls -ld /srv/www /srv/www/*
ls -l /etc/shadow
```

```text
drwxr-xr-x    2 root     root            60 Dec  4 22:05 /srv/www
-rw-r--r--    1 root     root           157 Dec  4 22:05 /srv/www/index.html
-rw-r-----    1 root     root           586 Dec  4 22:05 /etc/shadow
```

### Les programmes setuid

Un programme **setuid root** s'exécute avec les droits de root, quel que soit l'utilisateur qui le lance (voir les [droits spéciaux](/cours/linux/02-utilisateurs-droits/03-umask-droits-speciaux)). C'est nécessaire pour `sudo` ou `passwd`, mais un setuid de trop est une porte ouverte vers root. On les recense :

```bash
find / -xdev -perm -4000 2>/dev/null
```

```text
/bin/busybox
/usr/bin/sudo
```

Dans le labo, seuls BusyBox (qui contient `su` et `passwd`) et `sudo` le sont. Un fichier setuid inconnu, surtout dans `/tmp`, `/home` ou `/usr/local`, doit alerter : c'est une technique classique pour garder un accès root après une intrusion.

## 8. Les journaux

Les journaux (*logs*) disent ce qui s'est passé : connexions réussies et ratées, erreurs, redémarrages. Sans eux, impossible de savoir si on a été attaqué, ni comment.

| Où | Contenu |
|---|---|
| `/var/log/messages` (labo, et `syslog` sur Debian) | messages du système et des services, dont SSH |
| `/var/log/auth.log` (Debian) | authentifications : SSH, `sudo`, `su` |
| `journalctl` (Debian, systemd) | tous les journaux ; `journalctl -u ssh` pour un service |
| `/var/log/nginx/` | accès et erreurs du serveur web |

Ce qu'il faut surveiller : les échecs de connexion en rafale, les connexions réussies à des heures inhabituelles ou depuis des pays inattendus, l'usage de `sudo`, les nouveaux comptes. La leçon [cron et journaux](/cours/linux/04-scripts-admin/03-cron-journaux) montre comment les filtrer.

:::tip Envoyer les journaux ailleurs
Un attaquant qui devient root efface ses traces dans les journaux locaux. On envoie donc une copie des journaux, en temps réel, vers un **serveur de journaux** séparé (avec `rsyslog`, ou un outil comme Graylog ou la pile ELK), où il ne peut pas les modifier.
:::

## 9. Les sauvegardes

La sauvegarde est la dernière ligne de défense : contre le [rançongiciel](/cours/securite/03-attaques-defense/01-menaces-attaques#les-logiciels-malveillants), le disque qui meurt, l'erreur de manipulation (`rm -rf` au mauvais endroit).

On archive le site avec `tar` (`c` créer, `z` compresser, `f` fichier ; `-C /` : partir de la racine), en datant le nom, et on note son [empreinte](/cours/securite/01-bases/02-hachage) pour vérifier plus tard qu'elle n'est pas abîmée :

```bash
tar czf sauvegarde-www-$(date +%F).tar.gz -C / srv/www
ls -l sauvegarde-www-*
tar tzf sauvegarde-www-*.tar.gz
sha256sum sauvegarde-www-*.tar.gz > sauvegarde.sha256; sha256sum -c sauvegarde.sha256
```

```text
-rw-r--r--    1 etudiant etudiant       255 Dec  5 03:47 sauvegarde-www-2026-12-05.tar.gz
srv/www/
srv/www/index.html
sauvegarde-www-2026-12-05.tar.gz: OK
```

(`tar tzf` liste le contenu de l'archive sans l'extraire.)

:::definition La règle 3-2-1
- **3** copies des données (l'original et deux sauvegardes) ;
- sur **2** supports différents (disque, bande, stockage en ligne) ;
- dont **1** hors site, et idéalement **déconnectée** : un rançongiciel chiffre aussi les sauvegardes qu'il peut atteindre.
:::

Une sauvegarde qu'on n'a jamais essayé de **restaurer** n'est pas une sauvegarde : on teste la restauration régulièrement. Et on automatise avec [cron](/cours/linux/04-scripts-admin/03-cron-journaux).

## La liste de contrôle

| Couche | Action | Commande clé |
|---|---|---|
| mises à jour | système à jour, mises à jour de sécurité automatiques | `apt upgrade`, `unattended-upgrades` |
| logiciels | n'installer et ne lancer que le nécessaire | `ss -tlnp` |
| comptes | pas de compte inutile, un seul UID 0 | `passwd -l`, `deluser` |
| administration | `sudo` nominatif, jamais de session root | `grep sudo /etc/group` |
| SSH | clés seulement, pas de root | `PasswordAuthentication no` |
| pare-feu | tout refuser en entrée, sauf le nécessaire | `iptables -P INPUT DROP`, `ufw` |
| force brute | bannir les adresses insistantes | fail2ban |
| droits | moindre privilège, pas de setuid inconnu | `find / -perm -4000` |
| journaux | les lire, les copier ailleurs | `journalctl`, `/var/log/` |
| sauvegardes | 3-2-1, restauration testée | `tar`, `sha256sum`, cron |
| chiffrement | services en HTTPS, rien en clair | voir [TLS](/cours/securite/02-protocoles/02-tls-https) |

## TP

:::labo TP : durcir serveur
Un audit de `serveur` a relevé plusieurs problèmes. Corrige-les.

Le terminal s'ouvre sur ton poste, `labo`. Les étapes 1 et 4 se font **sur `serveur`** : tape d'abord `machine serveur` (l'invite devient `etudiant@serveur`), puis `exit` pour revenir sur `labo`. Sur `labo`, `ss -tlnp` ne montre que le port 22 : c'est normal, le port 7 est ouvert sur `serveur`.

@setup dans serveur iptables -P INPUT ACCEPT && dans serveur iptables -F INPUT
@setup dans serveur ss -tln | grep -q ':7 ' || dans serveur setsid nc -lk -p 7 -e /bin/cat </dev/null >/dev/null 2>&1 &
@setup cp /bin/bash /usr/local/bin/aide-reseau && chmod 4755 /usr/local/bin/aide-reseau
@setup passwd -u bob >/dev/null 2>&1 || true
@setup rm -f /home/etudiant/sauvegarde-www.tar.gz
- [ ] Sur `serveur`, arrête le service *echo* (port 7), qui ne sert à rien | ! dans serveur ss -tln | grep -q ':7 '
- [ ] Un programme **setuid root** suspect a été ajouté sur le système (autre que `busybox` et `sudo`). Trouve-le et retire-lui le bit setuid | [ ! -u /usr/local/bin/aide-reseau ] && [ -u /usr/bin/sudo ] && [ -u /bin/busybox ]
- [ ] Le stagiaire `bob` est parti : verrouille son compte | grep -q '^bob:!' /etc/shadow
- [ ] Sur `serveur`, mets en place un pare-feu : politique `DROP` en entrée, mais SSH (22) et le web (80) restent joignables depuis `labo` | dans serveur iptables -S INPUT | grep -qx -- '-P INPUT DROP' && nc -z -w2 192.168.1.20 22 && nc -z -w2 192.168.1.20 80
- [ ] Sauvegarde le dossier `/srv/www` dans l'archive `~/sauvegarde-www.tar.gz` | tar tzf /home/etudiant/sauvegarde-www.tar.gz 2>/dev/null | grep -q 'srv/www/index.html'
:::

:::details Coup de pouce
- `machine serveur`, puis `sudo ss -tlnp` donne le numéro du processus à arrêter avec `sudo kill`.
- `find / -xdev -perm -4000 2>/dev/null`, puis `sudo chmod u-s FICHIER`.
- Pare-feu : reprends les règles de la leçon, **dans l'ordre** (sur `serveur`).
:::

## QCM

:::quiz Teste-toi
? Qu'appelle-t-on la défense en profondeur ?
- [ ] Un pare-feu très strict
- [x] Empiler plusieurs protections, pour qu'une faille dans l'une soit rattrapée par une autre
- [ ] Chiffrer le disque dur
> Mises à jour + pare-feu + SSH par clé + sauvegardes… aucune ne suffit seule.

? Pourquoi éviter de se connecter directement en root ?
- [x] On perd la trace de qui a fait quoi, et la moindre erreur a des droits illimités
- [ ] root ne peut pas utiliser SSH
- [ ] Les commandes sont plus lentes en root
> Avec `sudo`, chaque action est attribuée à une personne.

? Tu passes la politique INPUT à DROP avant d'autoriser le port 22, sur un serveur distant. Que se passe-t-il ?
- [ ] Rien, iptables attend la fin de la commande
- [x] Ta session SSH est coupée et tu ne peux plus te reconnecter
- [ ] Seules les nouvelles connexions web sont bloquées
> D'où l'ordre : autoriser d'abord, interdire ensuite.

? Que fait fail2ban ?
- [ ] Il chiffre les mots de passe
- [x] Il lit les journaux et bannit avec le pare-feu les adresses qui échouent trop souvent
- [ ] Il met à jour les paquets
> C'est une parade à la force brute en ligne.

? `passwd -l bob` suffit-il à empêcher bob de se connecter en SSH ?
- [ ] Oui, dans tous les cas
- [x] Non, s'il a une clé dans `authorized_keys`, il entre encore
- [ ] Non, il faut aussi redémarrer le serveur
> Le verrou porte sur le mot de passe seulement.

? Que dit la règle 3-2-1 des sauvegardes ?
- [x] 3 copies, sur 2 supports différents, dont 1 hors site
- [ ] 3 sauvegardes par jour, 2 par semaine, 1 par mois
- [ ] 3 disques, 2 serveurs, 1 administrateur
> La copie hors site, déconnectée, protège contre l'incendie et le rançongiciel.

? Un fichier `/tmp/.x` est setuid root. Que fais-tu ?
- [ ] Rien, `/tmp` est vidé au redémarrage
- [x] Je le considère comme une trace d'intrusion possible et j'enquête (journaux, date, propriétaire)
- [ ] Je le lance pour voir ce qu'il fait
> Un setuid root caché est une porte dérobée classique.
:::

## Exercices

:::exercise
1. Écris les règles iptables d'un serveur qui doit seulement accepter SSH (22), HTTP (80) et HTTPS (443), dans le bon ordre.
2. Dans le journal, 600 échecs SSH viennent de `203.0.113.7` en 10 minutes. Écris la commande qui le bannit sur le port 22. Quel outil le ferait automatiquement ?
3. Pourquoi un serveur web ne doit-il pas pouvoir **écrire** dans le dossier de son site ?
4. Un serveur a des sauvegardes quotidiennes sur un disque branché en permanence. Un rançongiciel l'infecte. Qu'est-ce qui risque d'arriver ? Que conseilles-tu ?
5. Classe ces mesures selon l'objectif de sécurité qu'elles protègent le plus (confidentialité, intégrité, disponibilité) : sauvegardes, HTTPS, pare-feu contre un DoS, signature des paquets apt.
6. Rédige, pour ton futur serveur de projet, les 5 premières actions à faire après l'installation, dans l'ordre.
:::

:::details Solutions
1. ```bash
   sudo iptables -A INPUT -i lo -j ACCEPT
   sudo iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
   sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT
   sudo iptables -A INPUT -p tcp --dport 80 -j ACCEPT
   sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
   sudo iptables -P INPUT DROP
   ```
2. `sudo iptables -I INPUT -s 203.0.113.7 -p tcp --dport 22 -j DROP` (`-I` : en tête de chaîne, avant les règles qui acceptent le port 22). **fail2ban** le fait automatiquement, avec une durée de ban.
3. Moindre privilège : si un attaquant exploite une faille du serveur web, il obtient les droits de `www-data`. S'il ne peut pas écrire dans le site, il ne peut ni le défigurer, ni y déposer une page piégée ou un script.
4. Le rançongiciel chiffre aussi le disque de sauvegarde, puisqu'il est accessible : tout est perdu. Il faut une copie **déconnectée** ou hors site (règle 3-2-1), idéalement non modifiable (stockage en ajout seul), et tester la restauration.
5. Sauvegardes : **disponibilité** (et intégrité : retrouver des données saines). HTTPS : **confidentialité** (et intégrité en transit). Pare-feu contre un DoS : **disponibilité**. Signature des paquets apt : **intégrité** (et authenticité de la source).
6. Par exemple : (1) mettre à jour (`apt update && apt upgrade`) et activer `unattended-upgrades` ; (2) créer son compte, l'ajouter au groupe `sudo` ; (3) installer sa clé SSH, tester, puis `PasswordAuthentication no` et `PermitRootLogin no` ; (4) pare-feu : autoriser SSH puis les services utiles, politique DROP ; (5) installer fail2ban et mettre en place les sauvegardes automatiques.
:::
