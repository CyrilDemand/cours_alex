## Plusieurs personnes, une seule machine

Linux est un système **multi-utilisateur** : plusieurs personnes (et plusieurs programmes) utilisent la même machine en même temps, chacune avec ses fichiers. Dans le labo, il y a toi (`etudiant`), mais aussi `alice` et `bob`. Essaie de lire leurs fichiers :

```bash
cat /home/bob/todo.txt
```

```text
cat: can't open '/home/bob/todo.txt': Permission denied
```

Le système sait **qui tu es**, et il refuse. Cette leçon explique comment il le sait ; la [suivante](/cours/linux/02-utilisateurs-droits/02-droits-rwx) explique comment il décide.

## Qui suis-je ? id

```bash
id
```

```text
uid=1000(etudiant) gid=1000(etudiant) groups=4(adm),27(sudo),1000(etudiant)
```

:::definition UID et GID
Pour le noyau, un utilisateur n'est pas un nom mais un **numéro** : l'**UID** (*User IDentifier*). Un **groupe** rassemble plusieurs utilisateurs ; il a lui aussi un numéro, le **GID** (*Group IDentifier*). Les noms (`etudiant`, `sudo`) ne servent qu'aux humains.
:::

Lecture de la ligne :

| Morceau | Sens |
|---|---|
| `uid=1000(etudiant)` | ton numéro d'utilisateur est 1000 |
| `gid=1000(etudiant)` | ton **groupe principal** : `etudiant`, numéro 1000 |
| `groups=4(adm),27(sudo),1000(etudiant)` | tous tes groupes : `adm`, `sudo` et `etudiant` |

Pour un autre compte :

```bash
id alice
groups bob
```

```text
uid=1001(alice) gid=1001(alice) groups=1001(alice),1100(projet)
bob projet
```

alice et bob partagent le groupe `projet` : on pourra leur donner un dossier commun.

:::note Un groupe à ton nom
Sur Debian comme dans le labo, chaque nouvel utilisateur reçoit un groupe principal **du même nom** (`etudiant` dans le groupe `etudiant`). Ça évite de partager ses fichiers par accident avec un groupe trop large.
:::

## Les comptes : /etc/passwd

La liste des comptes est un simple fichier texte, lisible par tous :

```bash
cat /etc/passwd
```

```text
root:x:0:0:root:/root:/bin/bash
daemon:x:1:1:daemon:/usr/sbin:/bin/false
www-data:x:33:33:www-data:/srv/www:/bin/false
nobody:x:65534:65534:nobody:/nonexistent:/bin/false
etudiant:x:1000:1000:Etudiant:/home/etudiant:/bin/bash
alice:x:1001:1001:Alice:/home/alice:/bin/bash
bob:x:1002:1002:Bob:/home/bob:/bin/bash
```

Une ligne par compte, 7 champs séparés par `:`. Pour `etudiant` :

| N° | Champ | Valeur | Sens |
|---:|---|---|---|
| 1 | nom | `etudiant` | le login |
| 2 | mot de passe | `x` | « voir `/etc/shadow` » |
| 3 | UID | `1000` | numéro d'utilisateur |
| 4 | GID | `1000` | numéro du groupe principal |
| 5 | commentaire | `Etudiant` | nom complet (champ *GECOS*) |
| 6 | dossier personnel | `/home/etudiant` | où tu arrives à la connexion |
| 7 | shell | `/bin/bash` | le programme lancé à la connexion |

### Comptes humains et comptes système

`daemon`, `www-data` ou `nobody` ne sont pas des personnes. Ce sont des **comptes système** : un service (le serveur web par exemple) tourne sous ce compte, avec juste les droits dont il a besoin. Leur shell est `/bin/false`, un programme qui s'arrête aussitôt : **personne ne peut s'y connecter**.

| UID | Qui |
|---:|---|
| 0 | **root**, l'administrateur |
| 1 à 999 | comptes système (services) |
| 1000 et plus | comptes humains |

:::definition root
**root** (UID 0) est le **superutilisateur** : le noyau ne lui refuse (presque) rien. Il peut lire tous les fichiers, tuer tous les processus, tout supprimer. Son dossier personnel est `/root`, et son invite finit par `#`.
:::

## Les mots de passe : /etc/shadow

Le `x` du 2e champ renvoie à `/etc/shadow`, qui n'est **pas** lisible par tous :

```bash
cat /etc/shadow
```

```text
cat: can't open '/etc/shadow': Permission denied
```

Avec les droits de root (on verra `sudo` juste après) :

```bash
sudo grep etudiant /etc/shadow
```

```text
etudiant:$6$laboetudiant$T1iu8eqNNA4j8lVLEf7e2Xeh8gIoMU2lkjw41Y1O/WxPxRktnwHhJRUw5H7xb4T0GtdQQmLtpPxGHOHyD2Hk0/:20000:0:99999:7:::
```

Le 2e champ n'est pas le mot de passe, c'est son **empreinte** (*hash*) :

| Morceau | Sens |
|---|---|
| `$6$` | l'algorithme : 6 = SHA-512 |
| `laboetudiant` | le **sel** (*salt*), mélangé au mot de passe avant le calcul |
| `T1iu8eq…` | l'empreinte obtenue |

:::definition Fonction de hachage
Une **fonction de hachage** transforme un texte en une empreinte de taille fixe. On ne peut pas revenir en arrière : à partir de l'empreinte, impossible de retrouver le mot de passe. Pour vérifier ton mot de passe, le système recalcule l'empreinte de ce que tu tapes et compare. Le **sel** fait que deux personnes avec le même mot de passe ont des empreintes différentes.
:::

Les champs suivants gèrent l'expiration : `20000` est la date du dernier changement, comptée en **jours depuis le 1er janvier 1970** ; `99999` est la durée de validité maximale en jours (ici : pas d'expiration). Un `*` ou un `!` à la place de l'empreinte (comme pour `daemon`) signifie « pas de connexion par mot de passe ».

## Les groupes : /etc/group

```bash
cat /etc/group
```

```text
root:x:0:
daemon:x:1:
adm:x:4:etudiant
sudo:x:27:etudiant
www-data:x:33:
users:x:100:
nogroup:x:65534:
etudiant:x:1000:
alice:x:1001:
bob:x:1002:
projet:x:1100:alice,bob
```

4 champs : nom, `x` (mot de passe de groupe, inutilisé), GID, et la liste des **membres secondaires**, séparés par des virgules. Le groupe principal d'un utilisateur est dans `/etc/passwd`, pas besoin de le répéter ici.

| Groupe | Rôle sur Debian |
|---|---|
| `sudo` | ses membres peuvent utiliser `sudo` |
| `adm` | ses membres peuvent lire les journaux de `/var/log` |
| `www-data` | le serveur web |
| `users` | groupe générique des utilisateurs |

## Changer d'identité : su et sudo

### su : devenir quelqu'un d'autre

`su` (*substitute user*) ouvre un shell sous un autre compte. Il demande **le mot de passe de ce compte** (dans le labo, le mot de passe d'alice est `alice`) :

```bash
su alice
```

```text
Password:
```

```bash
whoami
pwd
```

```text
alice
/home/etudiant
```

Tu es alice, mais toujours dans le même dossier. `exit` (ou Ctrl+D) te ramène à `etudiant`.

Avec un tiret, `su - bob` simule une **vraie connexion** : tu arrives dans le dossier de bob, avec son environnement.

```bash
su - bob
pwd
cat todo.txt
```

```text
/home/bob
Bob était ici
```

`su` sans nom d'utilisateur veut dire `su root` : il faut alors connaître le mot de passe de root.

### sudo : une commande en root

`sudo` (*superuser do*) lance **une seule commande** avec les droits de root. Il est réservé aux membres du groupe `sudo` (ou de `wheel` sur Fedora) :

```bash
whoami
sudo whoami
```

```text
etudiant
root
```

alice, elle, n'est pas dans le groupe `sudo` :

```bash
sudo ls
```

```text
alice n'est pas dans le fichier sudoers (groupe sudo). Cet incident sera signalé.
```

| | `su` | `sudo` |
|---|---|---|
| Mot de passe demandé | celui du compte **cible** (root) | le **tien** (sur Debian) |
| Durée | un shell entier, jusqu'à `exit` | une commande |
| Qui peut | quiconque connaît le mot de passe de la cible | les membres du groupe `sudo` |
| Trace | peu | chaque commande est journalisée |

:::tip Pourquoi sudo plutôt que su
Avec `sudo`, personne n'a besoin de connaître le mot de passe de root, on sait **qui** a fait **quoi**, et on retire le droit à quelqu'un en le sortant du groupe. Sur Ubuntu, le compte root n'a même pas de mot de passe : tout passe par `sudo`.
:::

:::info Le sudo du labo
Sur Debian, `sudo` te demande **ton** mot de passe (puis le retient 15 minutes) et sa configuration est dans `/etc/sudoers`. Le labo utilise un `sudo` minimal : il ne demande rien et n'a pas d'options. `sudo -i` (ouvrir un shell root) n'y existe pas ; utilise `sudo su -` à la place.
:::

:::danger Root avec modération
Une faute de frappe en root peut effacer le système. Travaille en utilisateur normal, et préfixe par `sudo` uniquement les commandes qui en ont besoin.
:::

## Gérer les comptes

Les commandes diffèrent entre le labo (BusyBox) et Debian :

| Action | Labo (BusyBox) | Debian |
|---|---|---|
| créer un utilisateur | `sudo adduser -D charlie` | `sudo adduser charlie` (interactif) |
| changer un mot de passe | `sudo passwd charlie` | idem ; `passwd` seul pour le tien |
| créer un groupe | `sudo addgroup web` | idem |
| ajouter à un groupe | `sudo addgroup charlie projet` | `sudo adduser charlie projet` ou `sudo usermod -aG projet charlie` |
| supprimer un utilisateur | `sudo deluser charlie` | idem (`--remove-home` pour effacer son dossier) |

Dans le labo, `-D` crée le compte sans mot de passe (*Don't assign*), et `-g` donne le nom complet :

```bash
sudo adduser -D -g "Charlie Durand" charlie
tail -1 /etc/passwd
sudo addgroup charlie projet
id charlie
```

```text
charlie:x:1003:1003:Charlie Durand:/home/charlie:/bin/bash
uid=1003(charlie) gid=1003(charlie) groups=1003(charlie),1100(projet)
```

`adduser` a choisi le premier UID libre (1003), créé le groupe `charlie` et le dossier `/home/charlie`.

:::warning Les nouveaux groupes arrivent à la prochaine connexion
Si **tu** es ajouté à un groupe, ton shell actuel ne le sait pas encore. Après `sudo addgroup etudiant web` :

```bash
id
id etudiant
```

```text
uid=1000(etudiant) gid=1000(etudiant) groups=4(adm),27(sudo),1000(etudiant)
uid=1000(etudiant) gid=1000(etudiant) groups=1000(etudiant),4(adm),27(sudo),1004(web)
```

`id` seul montre les groupes **de ton shell**, fixés à la connexion. `id etudiant` relit les fichiers. Pour en profiter : déconnecte-toi et reconnecte-toi (ou `su - etudiant`).
:::

## TP

:::labo TP : une équipe projet
Tu es administrateur (tu peux utiliser `sudo`). Crée un compte et organise les groupes.

@setup deluser charlie 2>/dev/null || true
@setup delgroup web 2>/dev/null || true
@setup rm -rf /home/charlie /home/etudiant/shell-alice.txt
- [ ] Crée l'utilisateur `charlie` (sans mot de passe) | id charlie
- [ ] Ajoute `charlie` au groupe `projet` | id -nG charlie | grep -qw projet
- [ ] Crée un groupe `web` | grep -q "^web:" /etc/group
- [ ] Ajoute ton propre compte `etudiant` au groupe `web` | id -nG etudiant | grep -qw web
- [ ] Écris dans `~/shell-alice.txt` le shell de connexion d'alice, lu dans `/etc/passwd` (une seule ligne : `/bin/…`) | [ "$(cat /home/etudiant/shell-alice.txt)" = /bin/bash ]
:::

## QCM

:::quiz Teste-toi
? Quel est l'UID de root ?
- [x] 0
- [ ] 1
- [ ] 1000
> root a toujours l'UID 0. C'est le numéro, pas le nom, qui donne les pleins pouvoirs.

? Dans quel fichier sont stockées les empreintes des mots de passe ?
- [ ] `/etc/passwd`
- [x] `/etc/shadow`
- [ ] `/etc/group`
> `/etc/passwd` est lisible par tous, il ne contient qu'un `x`. Les empreintes sont dans `/etc/shadow`, lisible par root seulement.

? Que contient le 7e champ de `alice:x:1001:1001:Alice:/home/alice:/bin/bash` ?
- [ ] Le dossier personnel
- [x] Le shell lancé à la connexion
- [ ] Le mot de passe
> Les champs : nom, x, UID, GID, commentaire, dossier personnel, shell.

? Pourquoi le compte `www-data` a-t-il le shell `/bin/false` ?
- [ ] C'est une erreur de configuration
- [x] Pour que personne ne puisse se connecter avec ce compte
- [ ] Parce que le serveur web n'a pas besoin de fichiers
> C'est un compte système, utilisé par un service. `/bin/false` termine immédiatement toute tentative de connexion.

? `sudo apt update` sur Debian te demande un mot de passe. Lequel ?
- [x] Le tien
- [ ] Celui de root
- [ ] Aucun, si tu es dans le groupe sudo
> `sudo` vérifie que c'est bien toi qui es devant le clavier. `su`, lui, demande le mot de passe du compte cible.

? Tu viens d'être ajouté au groupe `web`, mais `id` ne l'affiche pas. Pourquoi ?
- [ ] L'ajout a échoué
- [x] Les groupes du shell sont fixés à la connexion
- [ ] Il faut redémarrer la machine
> Il suffit de se reconnecter. `id etudiant` (qui relit `/etc/group`) montre déjà le nouveau groupe.

? Quelles affirmations sur `/etc/shadow` sont vraies ? (plusieurs réponses)
- [x] On ne peut pas retrouver le mot de passe à partir de l'empreinte
- [x] Deux utilisateurs avec le même mot de passe ont des empreintes différentes grâce au sel
- [ ] Le mot de passe y est chiffré et root peut le déchiffrer
> Un hachage n'est pas un chiffrement : il n'y a pas de clé pour revenir en arrière, même pour root.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux) :

1. Quels sont l'UID, le GID et les groupes de bob ?
2. Quels comptes de `/etc/passwd` ne peuvent pas se connecter ? Comment le vois-tu ?
3. Combien de jours séparent le 1er janvier 1970 de la date `20000` lue dans `/etc/shadow` ? Calcule l'année approximative.
4. Deviens alice avec `su`, puis essaie `sudo whoami`. Que se passe-t-il ? Reviens à `etudiant`.
5. Lis `/home/alice/secret.txt` sans devenir alice.
6. Crée un utilisateur `dave`, puis supprime-le. Son dossier `/home/dave` existe-t-il encore ?
:::

:::details Solutions
1. `id bob` : `uid=1002(bob) gid=1002(bob) groups=1002(bob),1100(projet)`.
2. `daemon`, `www-data` et `nobody` : leur shell (7e champ) est `/bin/false`.
3. 20 000 jours / 365,25 ≈ 54,8 ans, donc 1970 + 54 ≈ **2024** (le jour 20 000 est le 4 octobre 2024 : `date -d @$((20000*86400))` sur Debian).
4. `su alice` (mot de passe `alice`), puis `sudo whoami` répond `alice n'est pas dans le fichier sudoers (groupe sudo). Cet incident sera signalé.` alice n'est pas dans le groupe `sudo`. `exit` pour revenir.
5. `sudo cat /home/alice/secret.txt` affiche `Journal intime d'Alice : ne pas lire !`. Root peut tout lire : la confidentialité sur une machine dépend de la confiance qu'on a en ses administrateurs.
6. `sudo adduser -D dave`, puis `sudo deluser dave`. `id dave` répond `id: unknown user dave`, mais `ls -d /home/dave` montre que le dossier est **toujours là** : `deluser` retire le compte, pas les fichiers. Il faut `sudo rm -r /home/dave` (ou `deluser --remove-home` sur Debian).
:::
