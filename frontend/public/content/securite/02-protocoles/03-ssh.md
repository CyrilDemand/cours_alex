## Ce que tu sais déjà

Dans le cours Linux, tu as appris à [utiliser SSH](/cours/linux/04-scripts-admin/04-ssh) : `ssh etudiant@serveur`, `scp`, et une première authentification par clé. Ici, on regarde **comment** SSH te protège, avec les outils des leçons précédentes : empreintes, clés publiques, signatures, homme du milieu.

Comme TLS, SSH commence par une poignée de main : un **échange Diffie-Hellman** fabrique une clé de session, puis tout est chiffré (AES ou ChaCha20). Mais SSH n'utilise pas de certificats ni de CA. Il doit quand même répondre à deux questions :

| Question | Qui prouve | Avec quoi |
|---|---|---|
| Suis-je bien sur le bon serveur ? | le **serveur** prouve son identité au client | sa **clé d'hôte** |
| Es-tu bien `etudiant` ? | le **client** prouve son identité au serveur | un mot de passe, ou **ta clé** |

## La clé d'hôte du serveur

Chaque serveur SSH possède une paire de clés qui l'identifie : la **clé d'hôte** (*host key*). Elle est créée à l'installation et ne change plus.

| Serveur | Où sont les clés d'hôte |
|---|---|
| Dropbear (le labo) | `/etc/dropbear/dropbear_ed25519_host_key` |
| OpenSSH (Debian) | `/etc/ssh/ssh_host_ed25519_key` (privée) et `.pub` (publique), plus des variantes RSA et ECDSA |

La clé privée n'est lisible que par root :

```bash
ls -l /etc/dropbear
```

```text
total 4
-rw-------    1 root     root            83 Dec  4 22:06 dropbear_ed25519_host_key
```

`dropbearkey -y` affiche la partie publique et son **empreinte** :

```bash
sudo dropbearkey -y -f /etc/dropbear/dropbear_ed25519_host_key
```

```text
Public key portion is:
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBgn+Amz9v72TZajAhrIwkekA0XEv+zLufMFubstB7fR root@labo
Fingerprint: SHA256:SEspRaDGLk+zZf0eoPMKHceugjHocX9+T9Qd7wuXPI8
```

:::definition Empreinte d'une clé (fingerprint)
L'**empreinte** d'une clé SSH est le [hachage SHA-256](/cours/securite/01-bases/02-hachage) de sa clé publique, codé en base64 : `SHA256:SEspRaDG…`. Elle est assez courte pour être lue au téléphone ou comparée à l'œil, et deux clés différentes ont des empreintes différentes.
:::

Sur Debian, l'équivalent est `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` (`-l` : afficher l'empreinte, `-f` : de ce fichier).

:::note Une seule clé pour tout le labo
Dans le labo, les machines `serveur`, `routeur` et `distant` partagent le même dossier `/etc` : elles ont donc **la même** clé d'hôte, et la même empreinte. Sur de vraies machines, chaque serveur a sa propre clé. Deux serveurs avec la même empreinte, c'est le signe d'une image système clonée sans régénérer les clés.
:::

## La première connexion

À la première connexion, ton client ne connaît pas encore cette clé. Il te montre son empreinte et te demande de décider :

```text
Host 'serveur' is not in the trusted hosts file.
(ssh-ed25519 fingerprint SHA256:SEspRaDGLk+zZf0eoPMKHceugjHocX9+T9Qd7wuXPI8)
Do you want to continue connecting? (y/n)
```

C'est le moment où l'homme du milieu peut agir : si un pirate s'est glissé entre toi et le serveur, c'est **sa** clé que tu vois. La bonne pratique : **comparer l'empreinte** avec celle que l'administrateur t'a donnée par un autre moyen (affichée sur la console du serveur, envoyée par un collègue, publiée sur l'intranet). Ici, elle est identique à celle que `dropbearkey -y` a affichée sur le serveur : tu peux répondre `y`.

On appelle ce modèle **TOFU** (*Trust On First Use*, confiance à la première utilisation) : on vérifie une fois, puis le client se souvient.

## known_hosts : la mémoire du client

Après `y`, le client enregistre la clé publique du serveur dans `~/.ssh/known_hosts` :

```bash
cat ~/.ssh/known_hosts
```

```text
serveur ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBgn+Amz9v72TZajAhrIwkekA0XEv+zLufMFubstB7fR
```

Une ligne par serveur : le nom, le type de clé, la clé publique. À chaque connexion suivante, le client vérifie que le serveur présente **la même** clé, et qu'il possède la clé privée correspondante (il signe la poignée de main avec, comme en TLS).

### Simuler un homme du milieu

Que se passe-t-il si un autre serveur répond à la place de `serveur` ? On peut le simuler à l'envers : on garde le vrai serveur, mais on remplace dans `known_hosts` la clé enregistrée par une autre, fabriquée pour l'occasion.

```bash
dropbearkey -t ed25519 -f /tmp/pirate > /dev/null
sed -i "s#^serveur .*#serveur $(dropbearkey -y -f /tmp/pirate | grep ^ssh- | cut -d" " -f1,2)#" ~/.ssh/known_hosts
cat ~/.ssh/known_hosts
```

```text
serveur ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJlfZsgkoRHfFxmyljRUQtvLj1OmaG/BCDuI2Jv8c4bx
```

(`sed` remplace la ligne de `serveur` ; `cut -d" " -f1,2` garde le type et la clé.) Connecte-toi :

```bash
ssh etudiant@serveur hostname; echo "code $?"
```

```text
ssh: Connection to etudiant@serveur:22 exited:

ssh-ed25519 host key mismatch for serveur !
Fingerprint is SHA256:SEspRaDGLk+zZf0eoPMKHceugjHocX9+T9Qd7wuXPI8
Expected SHA256:BYchPzINqApU538uPSQ4o
code 1
```

Le client **refuse** de se connecter : la clé reçue n'est pas celle attendue (dropbear tronque l'empreinte attendue, `Expected …`). OpenSSH, lui, affiche un grand cadre `WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!`.

:::warning Que faire face à ce message ?
Ne supprime **pas** la ligne par réflexe. Demande d'abord pourquoi la clé a changé :

- le serveur a été réinstallé, ou l'adresse IP a été réattribuée à une autre machine : c'est normal, l'administrateur doit te le confirmer ;
- personne n'a touché au serveur : c'est peut-être une attaque. Ne te connecte pas, et surtout ne tape pas ton mot de passe.

Une fois la nouvelle empreinte vérifiée, on supprime l'ancienne ligne : `sed -i '/^serveur /d' ~/.ssh/known_hosts` dans le labo, `ssh-keygen -R serveur` sur Debian.
:::

## L'authentification par clé, en détail

Côté client, le mot de passe a deux défauts : il peut être deviné (voir la [force brute](/cours/securite/01-bases/03-mots-de-passe#la-force-brute-et-la-longueur)), et il est envoyé au serveur (chiffré, mais un serveur piraté le lirait). L'authentification par clé n'a aucun de ces défauts.

Ce qui se passe vraiment, avec le vocabulaire de la [leçon sur la signature](/cours/securite/01-bases/05-chiffrement-asymetrique#signer-prouver-qui-a-ecrit) :

1. Ta clé **publique** est dans `~/.ssh/authorized_keys` sur le serveur.
2. À la connexion, le client **signe** avec ta clé **privée** des données propres à cette session (dont un identifiant tiré de l'échange Diffie-Hellman).
3. Le serveur **vérifie** la signature avec la clé publique. Elle est bonne : c'est toi.

La clé privée ne quitte jamais ton poste. Une signature volée ne sert à rien : elle n'est valable que pour cette session.

### Dans le labo : dropbearkey

```bash
mkdir -p ~/.ssh && chmod 700 ~/.ssh
dropbearkey -t ed25519 -f ~/.ssh/id_dropbear
```

```text
Generating 256 bit ed25519 key, this may take a while...
Public key portion is:
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILXFF5Oy7m1rwqIkSBZkj07A6JjvDB8xdRV6+kSnCCXg etudiant@labo
Fingerprint: SHA256:cOdL/0kbhPg9/eZDgbWIVlX2zr9ijL8ybKuxdXRH1BM
```

On ajoute la clé publique dans `authorized_keys` (dans le labo, `/home` est partagé : c'est le même fichier sur `serveur`) :

```bash
dropbearkey -y -f ~/.ssh/id_dropbear | grep ^ssh- >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
ls -la ~/.ssh
```

```text
total 8
drwx------    2 etudiant etudiant        80 Dec  5 03:16 .
drwxr-xr-x    6 etudiant etudiant       200 Dec  5 03:16 ..
-rw-------    1 etudiant etudiant        95 Dec  5 03:16 authorized_keys
-rw-------    1 etudiant etudiant        83 Dec  5 03:16 id_dropbear
```

:::warning Les droits comptent
Si `~/.ssh` ou `authorized_keys` sont modifiables par d'autres que toi, le serveur SSH **ignore** le fichier : n'importe qui pourrait y ajouter sa clé. Garde `700` pour le dossier, `600` pour les fichiers (voir [les droits](/cours/linux/02-utilisateurs-droits/02-droits-rwx)).
:::

Le serveur note dans son journal **quelle clé** a servi, par son empreinte :

```text
Dec  5 03:16:31 labo authpriv.notice dropbear[32]: Pubkey auth succeeded for 'etudiant' with ssh-ed25519 key SHA256:cOdL/0kbhPg9/eZDgbWIVlX2zr9ijL8ybKuxdXRH1BM from 192.168.1.10:58860
```

### Sur Debian : ssh-keygen

:::details-open Les commandes OpenSSH
Sur une vraie machine avec OpenSSH (non disponible dans le labo) :

```bash
ssh-keygen -t ed25519                 # crée ~/.ssh/id_ed25519 et ~/.ssh/id_ed25519.pub
ssh-keygen -lf ~/.ssh/id_ed25519.pub  # affiche l'empreinte
ssh-copy-id etudiant@serveur          # ajoute la clé publique dans authorized_keys du serveur
ssh-keygen -R serveur                 # oublie la clé d'hôte de serveur (known_hosts)
```

`ssh-keygen` propose de protéger la clé privée par une **phrase de passe** (*passphrase*) : la clé est alors stockée chiffrée sur le disque. Si on te vole ton ordinateur portable, la clé seule ne suffit pas. Pour ne pas retaper la phrase à chaque connexion, l'**agent SSH** (`ssh-agent`, `ssh-add`) garde la clé déchiffrée en mémoire pendant ta session.
:::

| | Dropbear (labo) | OpenSSH (Debian) |
|---|---|---|
| créer une clé | `dropbearkey -t ed25519 -f ~/.ssh/id_dropbear` | `ssh-keygen -t ed25519` |
| afficher la clé publique | `dropbearkey -y -f FICHIER` | `cat ~/.ssh/id_ed25519.pub` |
| empreinte | affichée par `dropbearkey -y` | `ssh-keygen -lf FICHIER.pub` |
| phrase de passe | non | oui (recommandée) |
| format de la clé privée | propre à dropbear | OpenSSH (`-----BEGIN OPENSSH PRIVATE KEY-----`) |

## Durcir le serveur SSH

Un serveur SSH ouvert sur Internet reçoit des milliers de tentatives de connexion par jour, de robots qui essaient `root` / `123456`, `admin` / `admin`… (tu en feras une dans la leçon sur les [attaques](/cours/securite/03-attaques-defense/01-menaces-attaques)). **Durcir** (*hardening*) le serveur, c'est réduire ce qu'un attaquant peut tenter.

### Sur Debian : /etc/ssh/sshd_config

Le serveur OpenSSH, `sshd`, se règle dans `/etc/ssh/sshd_config`. Les réglages les plus importants :

| Directive | Valeur conseillée | Effet |
|---|---|---|
| `PermitRootLogin` | `no` | interdit la connexion directe en root : on se connecte avec son compte, puis `sudo` |
| `PasswordAuthentication` | `no` | clés seulement : la force brute sur les mots de passe devient inutile |
| `PubkeyAuthentication` | `yes` | autorise les clés (c'est le défaut) |
| `AllowUsers` | `etudiant alice` | seuls ces comptes peuvent se connecter en SSH |
| `MaxAuthTries` | `3` | coupe la connexion après 3 échecs |
| `Port` | `22` | changer de port réduit le bruit des robots, mais ce n'est **pas** une protection |

Après modification, on teste la syntaxe, puis on recharge :

```bash
sudo sshd -t                    # teste la configuration (rien = OK)
sudo systemctl reload ssh       # relit la configuration sans couper les sessions
```

:::danger Ne te ferme pas la porte
Avant de mettre `PasswordAuthentication no`, vérifie que ta connexion **par clé** fonctionne. Et garde une session SSH ouverte pendant que tu testes, dans un autre terminal : si tu t'es trompé, elle te permet de corriger. Sur un serveur distant, sans accès à la console, une erreur ici peut t'enfermer dehors pour de bon.
:::

### Dans le labo : les options de dropbear

Dropbear n'a pas de fichier de configuration : tout passe par des options au lancement (`dropbear -h` les liste).

| Option dropbear | Équivalent OpenSSH |
|---|---|
| `-w` | `PermitRootLogin no` |
| `-s` | `PasswordAuthentication no` |
| `-g` | `PermitRootLogin prohibit-password` (root par clé seulement) |
| `-T 3` | `MaxAuthTries 3` |
| `-p 2222` | `Port 2222` |

Sur la machine `serveur`, dropbear tourne avec `-p 22`. On le relance avec `-w -s` :

```bash
machine serveur
ps -o pid,args | grep [d]ropbear
sudo killall dropbear
sudo dropbear -p 22 -w -s
ps -o pid,args | grep [d]ropbear
exit
```

```text
   14 dropbear -p 22
   28 dropbear -p 22 -w -s
```

(Les sessions déjà ouvertes ne sont pas coupées par `killall dropbear` : chacune a son propre processus. Et `machine serveur` n'utilise pas SSH.)

Depuis `labo`, une connexion **par mot de passe** est maintenant refusée. Dropbear permet de passer le mot de passe dans la variable `DROPBEAR_PASSWORD` (pour les tests uniquement) ; `-y -y` saute la vérification de la clé d'hôte :

```bash
DROPBEAR_PASSWORD=etudiant ssh -y -y etudiant@serveur hostname; echo "code $?"
```

```text
ssh: Caution, skipping hostkey check for serveur


ssh: Connection to etudiant@serveur:22 exited: No auth methods could be used.
code 1
```

« Aucune méthode d'authentification utilisable » : le serveur ne propose plus le mot de passe. Avec ta clé, en revanche :

```bash
ssh -y -y etudiant@serveur hostname; echo "code $?"
```

```text
ssh: Caution, skipping hostkey check for serveur

serveur
code 0
```

:::tip Et ensuite ?
Un serveur bien durci combine plusieurs protections : SSH par clé uniquement, un [pare-feu](/cours/reseaux/04-services-securite/04-pare-feu) qui n'ouvre le port 22 qu'aux adresses utiles, et un outil comme fail2ban qui bannit les adresses trop insistantes. On les assemble dans la leçon [Sécuriser un serveur Linux](/cours/securite/03-attaques-defense/03-securiser-serveur).
:::

## Récapitulatif

| Notion | À retenir |
|---|---|
| clé d'hôte | identifie le serveur ; `/etc/dropbear/…` ou `/etc/ssh/ssh_host_*` |
| empreinte | `SHA256:…` ; à comparer par un autre canal à la 1ʳᵉ connexion |
| known_hosts | clés des serveurs déjà vus, côté client |
| clé qui change | refus de connexion : réinstallation ou homme du milieu, à vérifier |
| authentification par clé | le client **signe**, le serveur vérifie avec `authorized_keys` |
| droits | `~/.ssh` en 700, `authorized_keys` et clé privée en 600 |
| OpenSSH | `ssh-keygen`, `ssh-copy-id`, `ssh-keygen -R`, phrase de passe + `ssh-agent` |
| durcir | `PermitRootLogin no`, `PasswordAuthentication no`, `AllowUsers` ; `sshd -t` avant de recharger |
| dropbear | `-w` (pas de root), `-s` (pas de mot de passe), `-T` (essais max) |

## TP

:::labo TP : SSH par clé uniquement
Tu vas passer `serveur` en authentification par clé seulement, sans te fermer la porte.

@setup rm -rf /home/etudiant/.ssh /home/etudiant/empreinte.txt
@setup dans serveur sh -c 'killall dropbear; sleep 1; dropbear -p 22'
- [ ] Crée ta clé Ed25519 `~/.ssh/id_dropbear` | dropbearkey -y -f /home/etudiant/.ssh/id_dropbear 2>/dev/null | grep -q '^ssh-ed25519 '
- [ ] Autorise-la dans `~/.ssh/authorized_keys`, avec les bons droits (700 pour le dossier, 600 pour le fichier) | k=$(dropbearkey -y -f /home/etudiant/.ssh/id_dropbear | grep ^ssh- | cut -d' ' -f2); grep -qF "$k" /home/etudiant/.ssh/authorized_keys && [ "$(stat -c %a /home/etudiant/.ssh)" = 700 ] && [ "$(stat -c %a /home/etudiant/.ssh/authorized_keys)" = 600 ]
- [ ] Connecte-toi une première fois à `serveur` et accepte sa clé d'hôte, pour qu'elle soit dans `~/.ssh/known_hosts` | grep -qF "serveur $(dropbearkey -y -f /etc/dropbear/dropbear_ed25519_host_key | grep ^ssh- | cut -d' ' -f1,2)" /home/etudiant/.ssh/known_hosts
- [ ] Écris dans `~/empreinte.txt` l'empreinte de la clé d'hôte de `serveur` (de la forme `SHA256:…`) | grep -qF "$(dropbearkey -y -f /etc/dropbear/dropbear_ed25519_host_key | sed -n 's/^Fingerprint: //p')" /home/etudiant/empreinte.txt
- [ ] Sur `serveur`, relance dropbear en interdisant root et les mots de passe | a=$(dans serveur ps -o args | grep -E '(^|/)dropbear ') && echo "$a" | grep -q -- -w && echo "$a" | grep -q -- -s && ! HOME=/tmp DROPBEAR_PASSWORD=etudiant timeout 8 ssh -y -y etudiant@192.168.1.20 true </dev/null >/dev/null 2>&1 && su etudiant -c 'timeout 8 ssh -y -y etudiant@192.168.1.20 true </dev/null' >/dev/null 2>&1
:::

:::details Coup de pouce
- La clé : `dropbearkey -t ed25519 -f ~/.ssh/id_dropbear`, puis `dropbearkey -y … | grep ^ssh- >> ~/.ssh/authorized_keys`.
- L'empreinte de la clé d'hôte est affichée à la première connexion, ou par `sudo dropbearkey -y -f /etc/dropbear/dropbear_ed25519_host_key`.
- Sur `serveur` : `machine serveur`, `sudo killall dropbear`, `sudo dropbear -p 22 -w -s`, `exit`.
:::

## QCM

:::quiz Teste-toi
? À quoi sert la clé d'hôte d'un serveur SSH ?
- [ ] À chiffrer les mots de passe dans `/etc/shadow`
- [x] À prouver au client qu'il parle au bon serveur
- [ ] À authentifier l'utilisateur
> Le client compare la clé présentée à celle de `known_hosts`.

? Où le client enregistre-t-il les clés des serveurs déjà rencontrés ?
- [ ] `~/.ssh/authorized_keys`
- [x] `~/.ssh/known_hosts`
- [ ] `/etc/ssh/sshd_config`
> `authorized_keys` est côté serveur : les clés des utilisateurs autorisés.

? À ta connexion habituelle, le client refuse : `host key mismatch`. Que fais-tu ?
- [ ] Je supprime la ligne de `known_hosts` et je me reconnecte
- [x] Je demande à l'administrateur si le serveur a changé avant de faire quoi que ce soit
- [ ] Je me connecte avec `-y -y` pour passer outre
> C'est peut-être une attaque de l'homme du milieu.

? Lors d'une authentification par clé, que reçoit le serveur ?
- [ ] La clé privée de l'utilisateur
- [x] Une signature faite avec la clé privée, qu'il vérifie avec la clé publique
- [ ] Le mot de passe chiffré
> La clé privée ne quitte jamais le poste du client.

? Quelle directive de `sshd_config` rend la force brute sur les mots de passe inutile ?
- [ ] `Port 2222`
- [ ] `PermitRootLogin no`
- [x] `PasswordAuthentication no`
> Sans mot de passe accepté, il n'y a rien à deviner. Changer de port ne fait que réduire le bruit.

? Pourquoi garder une session ouverte quand on modifie la configuration SSH d'un serveur distant ?
- [x] Pour pouvoir corriger si la nouvelle configuration empêche de se connecter
- [ ] Parce que `sshd` ne recharge sa configuration qu'à la fermeture des sessions
- [ ] Pour que la clé d'hôte ne change pas
> Les sessions existantes ne sont pas coupées par un rechargement.
:::

## Exercices

:::exercise
1. Quelle est la différence entre `~/.ssh/known_hosts` et `~/.ssh/authorized_keys` ? Sur quelle machine se trouve chacun ?
2. Ton collègue t'envoie par Slack l'empreinte du nouveau serveur : `SHA256:SEspRaDGLk+zZf0eoPMKHceugjHocX9+T9Qd7wuXPI8`. À la connexion, tu vois `SHA256:SEspRaDGLk+zZf0eoPMKHceugjHocX9+T9Qd7wuXPI9`. Que fais-tu ?
3. Pourquoi la connexion par clé est-elle plus sûre qu'un bon mot de passe, même face à un serveur piraté ?
4. Écris les lignes de `sshd_config` pour : interdire root, interdire les mots de passe, n'autoriser que `alice` et `bob`, 3 essais au maximum.
5. Un administrateur a mis `PasswordAuthentication no` puis a rechargé `sshd`, sans avoir installé sa clé. Il ferme sa session. Que se passe-t-il ?
6. Dans le labo, pourquoi `ssh etudiant@distant` affiche-t-il la même empreinte que `serveur` ? Est-ce normal en vrai ?
:::

:::details Solutions
1. `known_hosts` est sur le **client** : les clés publiques des **serveurs** auxquels tu t'es déjà connecté. `authorized_keys` est sur le **serveur** : les clés publiques des **utilisateurs** autorisés à se connecter à ce compte.
2. Le dernier caractère diffère : ce n'est **pas** la même clé. Tu refuses (`n`) et tu préviens ton collègue. Une empreinte se compare en entier : un attaquant peut fabriquer des clés dont l'empreinte ressemble au début.
3. Avec un mot de passe, le serveur le reçoit (chiffré dans le tunnel, mais en clair une fois arrivé) : un serveur piraté peut le capturer et le réutiliser ailleurs. Avec une clé, le serveur ne reçoit qu'une signature valable pour cette session, inutilisable ailleurs. Et une clé Ed25519 ne se devine pas.
4. `PermitRootLogin no`, `PasswordAuthentication no`, `AllowUsers alice bob`, `MaxAuthTries 3` (une directive par ligne), puis `sudo sshd -t` et `sudo systemctl reload ssh`.
5. Il ne peut plus se connecter : pas de mot de passe accepté, pas de clé installée. Il faut un accès à la **console** (écran et clavier, ou la console web de l'hébergeur) pour corriger.
6. Les machines du labo partagent le même `/etc`, donc le même fichier de clé d'hôte. En vrai, chaque serveur génère sa propre clé à l'installation ; deux serveurs avec la même empreinte, c'est une image clonée dont il faut régénérer les clés.
:::
