## Administrer une machine qu'on ne voit pas

Les serveurs d'une entreprise sont dans une salle climatisée, parfois à l'autre bout du pays, chez un hébergeur. Personne ne s'assoit devant. On s'y connecte **à travers le réseau**, avec SSH, et on obtient un shell exactement comme celui de ton terminal.

:::definition SSH
**SSH** (*Secure SHell*) est un protocole pour ouvrir un shell sur une machine distante, à travers le réseau, de façon **chiffrée** : personne sur le chemin ne peut lire ni ce que tu tapes (mots de passe compris), ni les réponses. Il remplace les vieux `telnet` et `rsh`, qui envoyaient tout en clair.
:::

## Client et serveur

SSH fonctionne en **client-serveur** :

| Rôle | Programme | Où |
|---|---|---|
| **serveur** SSH | un démon qui écoute sur le **port 22** : `sshd` (OpenSSH) sur Debian, `dropbear` dans le labo | sur la machine à administrer |
| **client** SSH | la commande `ssh` | sur ton poste |

:::definition Port
Une machine peut faire tourner plusieurs services réseau. Le **port** est un numéro (de 0 à 65535) qui dit à quel service s'adresse une connexion : 22 pour SSH, 80 pour le web… Les adresses IP, les ports et TCP sont expliqués dans le cours [Réseaux](/cours/reseaux).
:::

Dans le labo, le serveur SSH écoute bien sur le port 22 :

```bash
ss -tln
```

```text
State      Recv-Q     Send-Q         Local Address:Port           Peer Address:Port     Process
LISTEN     0          1000                 0.0.0.0:22                  0.0.0.0:*
LISTEN     0          1000                    [::]:22                     [::]:*
```

(`ss -tln` liste les ports **TCP** en **écoute** (*listening*), en **numérique**.)

Le labo simule un petit réseau de 4 machines. Tape `machine` pour les voir :

| Machine | Adresse | Services |
|---|---|---|
| `labo` | 192.168.1.10 | ton poste |
| `serveur` | 192.168.1.20 | web, SSH, DNS |
| `routeur` | 192.168.1.254 / 10.0.0.254 | SSH |
| `distant` | 10.0.0.5 | web, SSH |

## Se connecter : ssh utilisateur@machine

```bash
ssh etudiant@serveur
```

La forme est `ssh utilisateur@machine`, où `machine` est un nom ou une adresse IP (`ssh etudiant@192.168.1.20`). Sans `utilisateur@`, ssh prend ton nom actuel.

### La première connexion

```text
Host 'serveur' is not in the trusted hosts file.
(ssh-ed25519 fingerprint SHA256:SEspRaDGLk+zZf0eoPMKHceugjHocX9+T9Qd7wuXPI8)
Do you want to continue connecting? (y/n)
```

Le client ne connaît pas encore ce serveur. Il affiche l'**empreinte** de sa clé (*fingerprint*) : une sorte de carte d'identité du serveur. Réponds `y` (*yes*) : le client l'enregistre dans `~/.ssh/known_hosts`.

```text
etudiant@serveur's password:
```

Tape le mot de passe (`etudiant`) : rien ne s'affiche pendant la saisie, c'est normal. Te voilà sur l'autre machine :

```bash
hostname
who
```

```text
serveur
etudiant        ttyS0           00:00   Dec  4 23:13:17
etudiant        pts/0           00:00   Dec  4 23:13:18  192.168.1.10
```

L'invite est devenue `etudiant@serveur:~$`. `who` montre deux connexions : la tienne sur `labo` (`ttyS0`), et la session SSH (`pts/0`) venue de `192.168.1.10`. `exit` (ou Ctrl+D) ferme la session et te ramène sur `labo`.

:::warning Regarde toujours l'invite
Avec plusieurs sessions SSH ouvertes, il est facile de taper une commande sur la mauvaise machine. Un `rm` ou un `reboot` sur le serveur de production au lieu de ta machine de test… Vérifie le nom dans l'invite avant chaque commande sensible.
:::

:::note Dans le labo, les dossiers personnels sont partagés
Les 4 machines du labo partagent le même `/home` : ton dossier est le même sur `labo` et sur `serveur`. C'est aussi le cas dans beaucoup d'IUT, où les dossiers personnels sont sur un serveur de fichiers. Sur deux machines indépendantes, chacune aurait son propre `/home/etudiant`.
:::

### Pourquoi l'empreinte compte

L'empreinte enregistrée dans `known_hosts` protège contre l'**usurpation** : si un pirate se fait passer pour `serveur` (attaque de l'homme du milieu, *man-in-the-middle*), sa clé sera différente. Le client refusera alors de se connecter : OpenSSH affiche un grand avertissement `REMOTE HOST IDENTIFICATION HAS CHANGED`. Ne l'ignore jamais sans comprendre pourquoi la clé a changé (serveur réinstallé ? ou attaque ?).

```bash
cat ~/.ssh/known_hosts
```

```text
serveur ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBgn+Amz9v72TZajAhrIwkekA0XEv+zLufMFubstB7fR
```

### Lancer une seule commande

Si on ajoute une commande après la machine, ssh l'exécute à distance et revient aussitôt :

```bash
ssh etudiant@serveur "hostname; uptime"
```

```text
serveur
 23:13:20 up 0 min,  1 users,  load average: 0.16, 0.03, 0.01
```

Le résultat s'affiche chez toi : on peut le rediriger ou le passer dans un pipe, `ssh etudiant@serveur uptime > uptime-serveur.txt`.

| Option | Effet | Exemple |
|---|---|---|
| `-p PORT` | port autre que 22 | `ssh -p 2222 etudiant@serveur` |
| `-i CLÉ` | clé privée à utiliser | `ssh -i ~/.ssh/id_dropbear etudiant@serveur` |
| `-v` | affiche les détails de la connexion (dépannage) | `ssh -v etudiant@serveur` |

## L'authentification par clé

Taper un mot de passe à chaque connexion est pénible, et un mot de passe peut se deviner. SSH sait faire mieux : une **paire de clés**.

:::definition Paire de clés
Une **paire de clés** est faite de deux fichiers liés mathématiquement :

- la **clé privée** reste sur ton poste et ne se montre **jamais** à personne ;
- la **clé publique** peut être copiée partout, sans risque.

Ce qui est chiffré avec l'une ne peut être vérifié qu'avec l'autre. C'est la **cryptographie asymétrique**.
:::

Le principe, avec une image : la clé publique est un **cadenas** ouvert que tu distribues, la clé privée est la seule **clé** qui l'ouvre.

1. Tu déposes ta clé publique sur le serveur, dans `~/.ssh/authorized_keys` (« les cadenas autorisés »).
2. À la connexion, le serveur envoie un **défi** que seul le possesseur de la clé privée peut résoudre.
3. Ton client résout le défi avec ta clé privée, **sans jamais l'envoyer**. Le serveur vérifie avec la clé publique : c'est bien toi.

Avantages : pas de mot de passe qui circule, impossible à deviner, et on peut retirer l'accès d'un poste en supprimant une ligne de `authorized_keys`.

### Créer ses clés dans le labo : dropbearkey

Le labo utilise **Dropbear**, une version légère de SSH. Sa commande de génération de clés est `dropbearkey` :

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
dropbearkey -t ed25519 -f ~/.ssh/id_dropbear
```

```text
Generating 256 bit ed25519 key, this may take a while...
Public key portion is:
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPkcKfDPz0dQ9z+64BWseaGN1kB2Hhb+EvDJqQS+Wn7K etudiant@labo
Fingerprint: SHA256:bIQJTJEoDEvtFsOQ3tHgDdmHE20gUGg8/xDtEy8HNU4
```

- `-t ed25519` : le type de clé (Ed25519, moderne, courte et sûre) ;
- `-f` : le fichier de la clé **privée**. `id_dropbear` est le nom que le client du labo utilise par défaut ;
- la ligne `ssh-ed25519 AAAA… etudiant@labo` est la clé **publique**.

`dropbearkey -y -f ~/.ssh/id_dropbear` réaffiche la clé publique quand tu en as besoin.

### Autoriser la clé : authorized_keys

On ajoute la ligne de la clé publique dans `~/.ssh/authorized_keys` **sur le serveur**. Ici, le `/home` est partagé : il suffit de l'écrire chez toi.

```bash
dropbearkey -y -f ~/.ssh/id_dropbear | grep "^ssh-" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
ls -la ~/.ssh
```

```text
total 12
drwx------    2 etudiant etudiant       100 Dec  4 23:13 .
drwxr-xr-x    6 etudiant etudiant       200 Dec  4 23:14 ..
-rw-------    1 etudiant etudiant        95 Dec  4 23:13 authorized_keys
-rw-------    1 etudiant etudiant        83 Dec  4 23:13 id_dropbear
-rw-r--r--    1 etudiant etudiant        89 Dec  4 23:13 known_hosts
```

Plus de mot de passe :

```bash
ssh etudiant@serveur hostname
```

```text
serveur
```

Le journal du serveur garde la trace de la méthode utilisée :

```bash
grep "auth succeeded" /var/log/messages | tail -1
```

```text
Dec  4 23:13:46 labo authpriv.notice dropbear[19]: Pubkey auth succeeded for 'etudiant' with ssh-ed25519 key SHA256:bIQJTJEoDEvtFsOQ3tHgDdmHE20gUGg8/xDtEy8HNU4 from 192.168.1.10:53944
```

:::danger Les droits de ~/.ssh
Le serveur SSH **refuse** les clés si `~/.ssh` ou `authorized_keys` sont modifiables par d'autres (sinon, quelqu'un pourrait y ajouter sa clé). Dans le labo, après un `chmod 666 ~/.ssh/authorized_keys`, le serveur redemande le mot de passe et note dans le journal :

```text
/home/etudiant/.ssh/authorized_keys must be owned by user or root, and not writable by group or others
```

Règle : `chmod 700 ~/.ssh` et `chmod 600` sur `authorized_keys` et sur la clé privée. Revois la leçon sur les [droits](/cours/linux/02-utilisateurs-droits/02-droits-rwx) si besoin. Et ne copie **jamais** ta clé privée sur un serveur, dans un mail ou sur [GitHub](/cours/git).
:::

### Sur une vraie Debian : ssh-keygen et ssh-copy-id

Sur Debian, Ubuntu, macOS ou Windows 10+, le client est **OpenSSH**. Les commandes changent, le principe est le même :

| Étape | Labo (Dropbear) | Debian (OpenSSH) |
|---|---|---|
| générer la paire | `dropbearkey -t ed25519 -f ~/.ssh/id_dropbear` | `ssh-keygen -t ed25519` |
| clé privée | `~/.ssh/id_dropbear` | `~/.ssh/id_ed25519` |
| clé publique | affichée par `dropbearkey -y -f …` | le fichier `~/.ssh/id_ed25519.pub` |
| la copier sur le serveur | à la main dans `authorized_keys` | `ssh-copy-id etudiant@serveur` |
| serveur SSH | `dropbear` | `sshd`, géré par `systemctl status ssh` |

`ssh-keygen` pose deux questions : l'emplacement (Entrée pour garder `~/.ssh/id_ed25519`) et une **phrase de passe** (*passphrase*) qui chiffre la clé privée sur ton disque. Mets-en une : si on te vole ton PC, la clé reste inutilisable. `ssh-copy-id` se connecte une dernière fois avec ton mot de passe et ajoute ta clé publique au `authorized_keys` du serveur, avec les bons droits.

:::tip Les clés servent aussi pour Git
GitHub et GitLab utilisent les mêmes clés SSH : tu y colles le contenu de `id_ed25519.pub`, et `git push` ne te demande plus de mot de passe. Voir le cours [Git](/cours/git).
:::

:::info Configurer le serveur (Debian)
La configuration du serveur OpenSSH est dans `/etc/ssh/sshd_config`. Deux réglages classiques pour un serveur exposé sur Internet : `PermitRootLogin no` (pas de connexion directe en root) et `PasswordAuthentication no` (clés uniquement, ce qui rend inutiles les attaques qui essaient des milliers de mots de passe). Après modification : `sudo systemctl reload ssh` (voir [systemctl](/cours/linux/04-scripts-admin/03-cron-journaux#systemd-systemctl-et-journalctl-sur-debian)). Garde une session ouverte pendant le test, pour ne pas t'enfermer dehors.
:::

## Copier des fichiers : scp

`scp` (*secure copy*) s'utilise comme `cp`, mais un des deux chemins est sur une autre machine, sous la forme `utilisateur@machine:chemin` :

```bash
scp notes.txt etudiant@serveur:/home/etudiant/copie-notes.txt
ssh etudiant@serveur ls -l copie-notes.txt
```

```text
-rw-r--r--    1 etudiant etudiant       120 Dec  4 23:14 copie-notes.txt
```

| Commande | Sens |
|---|---|
| `scp f.txt etudiant@serveur:/tmp/` | envoyer `f.txt` dans `/tmp` du serveur |
| `scp etudiant@serveur:/etc/motd .` | récupérer `/etc/motd` du serveur, ici |
| `scp -r documents etudiant@serveur:/tmp/` | envoyer un dossier entier (`-r`) |
| `scp -P 2222 f.txt etudiant@serveur:` | port 2222 (majuscule `-P` pour scp !) ; `:` seul = le dossier personnel distant |

```bash
scp -r documents etudiant@serveur:/tmp/
ssh etudiant@serveur ls /tmp/documents
```

```text
lettre.txt
rapport.txt
```

:::warning N'oublie pas les deux-points
`scp notes.txt etudiant@serveur` (sans `:`) crée simplement une copie **locale** nommée `etudiant@serveur`. C'est le `:` qui indique une machine distante.
:::

:::info rsync et sftp
Pour synchroniser de gros dossiers, `rsync -av dossier/ etudiant@serveur:dossier/` ne copie que ce qui a changé (absent du labo). `sftp etudiant@serveur` ouvre une session interactive façon FTP, et les logiciels comme FileZilla savent parler SFTP.
:::

## Récapitulatif

| Je veux… | Commande |
|---|---|
| ouvrir un shell distant | `ssh etudiant@serveur` |
| lancer une commande distante | `ssh etudiant@serveur "commande"` |
| créer une paire de clés | `dropbearkey -t ed25519 -f ~/.ssh/id_dropbear` (labo) ou `ssh-keygen -t ed25519` (Debian) |
| autoriser ma clé | ajouter la clé publique dans `~/.ssh/authorized_keys` du serveur (ou `ssh-copy-id`) |
| envoyer / récupérer un fichier | `scp f etudiant@serveur:chemin` / `scp etudiant@serveur:chemin .` |
| quitter | `exit` ou Ctrl+D |

## TP

:::labo TP : connexion par clé
Mets en place une connexion SSH sans mot de passe vers `serveur`, puis utilise-la. Mot de passe de `etudiant` : `etudiant`.

@setup rm -rf /home/etudiant/.ssh /home/etudiant/uptime-serveur.txt /tmp/documents
- [ ] Connecte-toi une première fois à `serveur` avec ton mot de passe, accepte sa clé, puis reviens sur `labo` | grep -q "^serveur " /home/etudiant/.ssh/known_hosts
- [ ] Génère une paire de clés **ed25519** dans `~/.ssh/id_dropbear` | dropbearkey -y -f /home/etudiant/.ssh/id_dropbear 2>/dev/null | grep -q "^ssh-ed25519 "
- [ ] Autorise ta clé publique dans `~/.ssh/authorized_keys`, avec les bons droits (`700` pour `~/.ssh`, `600` pour le fichier) | cle=$(dropbearkey -y -f /home/etudiant/.ssh/id_dropbear | grep "^ssh-" | cut -d" " -f2) && grep -qF "$cle" /home/etudiant/.ssh/authorized_keys && [ "$(stat -c %a /home/etudiant/.ssh/authorized_keys)" = 600 ] && [ "$(stat -c %a /home/etudiant/.ssh)" = 700 ]
- [ ] Connecte-toi à `serveur` **sans mot de passe** (avec ta clé) | grep -q "Pubkey auth succeeded for 'etudiant'" /var/log/messages
- [ ] Avec `scp`, copie ton dossier `documents` dans le `/tmp` de `serveur` | dans serveur test -f /tmp/documents/lettre.txt
- [ ] Sans ouvrir de shell sur `serveur`, lance-y `uptime` et enregistre le résultat **sur labo** dans `~/uptime-serveur.txt` | grep -q "load average" /home/etudiant/uptime-serveur.txt
:::

## QCM

:::quiz Teste-toi
? Sur quel port écoute un serveur SSH par défaut ?
- [ ] 21
- [x] 22
- [ ] 80
> 21 est le port de FTP, 80 celui du web (HTTP).

? Quelle clé ne doit **jamais** quitter ton poste ?
- [x] La clé privée
- [ ] La clé publique
- [ ] Les deux
> La clé publique se copie partout (serveurs, GitHub). La clé privée prouve ton identité : qui la possède peut se connecter à ta place.

? Dans quel fichier du **serveur** met-on les clés publiques autorisées à se connecter ?
- [ ] `~/.ssh/known_hosts`
- [x] `~/.ssh/authorized_keys`
- [ ] `/etc/passwd`
> `known_hosts` est côté client : il mémorise les empreintes des serveurs déjà visités.

? À quoi sert la question « Do you want to continue connecting? » à la première connexion ?
- [ ] À accepter les conditions d'utilisation
- [x] À valider l'empreinte du serveur, qui sera mémorisée pour détecter une usurpation
- [ ] À choisir entre mot de passe et clé
> Les connexions suivantes compareront l'empreinte : si elle change, ssh refuse et avertit.

? Que fait `scp rapport.txt etudiant@serveur:/tmp/` ?
- [ ] Copie `/tmp/rapport.txt` du serveur vers ici
- [x] Envoie `rapport.txt` dans le dossier `/tmp` du serveur
- [ ] Déplace `rapport.txt` sur le serveur
> Comme `cp source destination` : la source est locale, la destination distante.

? La connexion par clé échoue alors que la clé est bien dans `authorized_keys`, en `rw-rw-rw-`. Pourquoi ?
- [ ] La clé est trop longue
- [x] Le serveur refuse un `authorized_keys` modifiable par d'autres
- [ ] Il faut redémarrer le serveur
> `chmod 600 ~/.ssh/authorized_keys` et `chmod 700 ~/.ssh`.

? Sur Debian, quelle commande crée une paire de clés SSH ?
- [ ] `dropbearkey`
- [x] `ssh-keygen`
- [ ] `ssh-copy-id`
> `dropbearkey` est l'équivalent de Dropbear (le labo). `ssh-copy-id` copie une clé publique existante sur un serveur.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux) :

1. Connecte-toi en SSH à `distant` (10.0.0.5) en tant que `bob` (mot de passe `bob`). Quel est le nom de la machine ? Qui d'autre est connecté (`who`) ?
2. Sans ouvrir de session, compte le nombre de lignes de `/etc/passwd` sur `serveur`.
3. Récupère le fichier `/etc/motd` de `serveur` dans ton dossier, sous le nom `motd-serveur.txt`.
4. Après avoir mis en place ta clé, connecte-toi à `routeur` : te demande-t-il un mot de passe ? Pourquoi ?
5. Retrouve dans `/var/log/messages` les connexions SSH réussies. Lesquelles ont utilisé un mot de passe, lesquelles une clé ?
6. Explique pourquoi on recommande de désactiver `PasswordAuthentication` sur un serveur exposé sur Internet, et ce qu'il faut avoir fait **avant**.
:::

:::details Solutions
1. `ssh bob@distant` (ou `ssh bob@10.0.0.5`), accepte l'empreinte, mot de passe `bob`. `hostname` affiche `distant`. `who` montre la session de bob venue de `192.168.1.10` (la connexion traverse le `routeur`, voir le cours [Réseaux](/cours/reseaux)).
2. `ssh etudiant@serveur "wc -l < /etc/passwd"` (ou `ssh etudiant@serveur wc -l /etc/passwd`).
3. `scp etudiant@serveur:/etc/motd motd-serveur.txt`.
4. Non : `routeur` partage le même `/home`, donc le même `~/.ssh/authorized_keys`. Ta clé y est déjà autorisée. Il te demande seulement d'accepter son empreinte, la première fois.
5. `grep "auth succeeded" /var/log/messages` : les lignes `Password auth succeeded` correspondent au mot de passe, `Pubkey auth succeeded … with ssh-ed25519 key` à une clé.
6. Un serveur sur Internet reçoit en permanence des tentatives de connexion automatiques qui essaient des mots de passe courants. Avec les clés seulement, ces attaques ne peuvent pas réussir. Mais **avant**, il faut avoir installé et **testé** sa propre clé (dans une autre session encore ouverte), sinon on s'enferme dehors.
:::
