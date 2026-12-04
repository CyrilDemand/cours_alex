## Lire les droits dans ls -l

Le script `projets/bonjour.sh` ne veut pas se lancer :

```bash
./projets/bonjour.sh
```

```text
-bash: ./projets/bonjour.sh: Permission denied
```

La réponse est dans les 10 premiers caractères de `ls -l` :

```bash
ls -l projets/bonjour.sh
```

```text
-rw-r--r--    1 etudiant etudiant        33 Dec  4 22:06 projets/bonjour.sh
```

```text
 -    rw-    r--    r--      etudiant   etudiant
type  user   group  others   propriétaire  groupe
```

| Morceau | Sens |
|---|---|
| `-` | le **type** : `-` fichier, `d` dossier (*directory*), `l` lien symbolique |
| `rw-` | droits du **propriétaire** (*user*, `u`) : ici `etudiant` |
| `r--` | droits du **groupe** (`g`) : ici le groupe `etudiant` |
| `r--` | droits de **tous les autres** (*others*, `o`) |

Personne n'a le droit `x` : le fichier n'est pas exécutable. D'où le refus.

## Les trois droits r, w, x

Sur un **fichier**, c'est intuitif :

| Lettre | Nom | Sur un fichier |
|---|---|---|
| `r` | *read* | lire le contenu (`cat`, `cp`…) |
| `w` | *write* | modifier le contenu |
| `x` | *execute* | lancer le fichier comme un programme |
| `-` | | droit absent |

### Qui est concerné ?

Quand tu accèdes à un fichier, le système regarde **une seule** des trois catégories, dans cet ordre :

1. Es-tu le **propriétaire** ? Alors seuls les droits `u` comptent.
2. Sinon, es-tu dans le **groupe** du fichier ? Alors seuls les droits `g` comptent.
3. Sinon, ce sont les droits `o`.

:::warning Le propriétaire n'hérite pas des droits des autres
Avec `----r--r--`, tout le monde peut lire le fichier… sauf son propriétaire ! Le système s'arrête à la première catégorie qui te correspond. (Le propriétaire peut toutefois remettre ses droits, puisqu'il a le droit de faire `chmod`.)
:::

:::note Root passe outre
Les droits ne s'appliquent pas à root (UID 0) : il lit et modifie tout. Seul `x` lui est refusé si **personne** n'a le droit d'exécution.
:::

## chmod avec des lettres

`chmod` (*change mode*) modifie les droits. La forme « symbolique » se lit comme une phrase :

```text
chmod  qui  opération  droits  fichier
       u g o a   + - =    r w x
```

- **qui** : `u` (propriétaire), `g` (groupe), `o` (autres), `a` (*all*, les trois) ;
- **opération** : `+` ajouter, `-` retirer, `=` fixer exactement.

```bash
chmod u+x projets/bonjour.sh
ls -l projets/bonjour.sh
./projets/bonjour.sh
```

```text
-rwxr--r--    1 etudiant etudiant        33 Dec  4 22:06 projets/bonjour.sh
Bonjour etudiant
```

D'autres exemples sur `notes.txt` (au départ `-rw-r--r--`) :

| Commande | Résultat | En français |
|---|---|---|
| `chmod go-r notes.txt` | `-rw-------` | retirer la lecture au groupe et aux autres |
| `chmod a=r notes.txt` | `-r--r--r--` | tout le monde en lecture seule, même moi |
| `chmod u=rw,g=r,o= notes.txt` | `-rw-r-----` | plusieurs règles séparées par des virgules |
| `chmod +x script.sh` | `-rwxr-xr-x` | sans `qui`, `x` pour tous (sauf ce que masque l'[umask](/cours/linux/02-utilisateurs-droits/03-umask-droits-speciaux)) |

Après `chmod a=r notes.txt`, même toi tu ne peux plus écrire :

```bash
echo test >> notes.txt
```

```text
-bash: notes.txt: Permission denied
```

## chmod en octal

On peut aussi écrire les droits avec **trois chiffres**. Chaque droit vaut une puissance de 2 :

| Droit | Valeur | En binaire |
|---|---:|---:|
| `r` | 4 | `100` |
| `w` | 2 | `010` |
| `x` | 1 | `001` |

On **additionne** les droits de chaque catégorie, ce qui donne un chiffre de 0 à 7 :

| Chiffre | Droits | Calcul |
|---:|---|---|
| 7 | `rwx` | 4 + 2 + 1 |
| 6 | `rw-` | 4 + 2 |
| 5 | `r-x` | 4 + 1 |
| 4 | `r--` | 4 |
| 0 | `---` | 0 |

Trois chiffres : propriétaire, groupe, autres. Par exemple `640` :

```text
  6     4     0
 rw-   r--   ---
```

```bash
chmod 640 notes.txt
ls -l notes.txt
stat -c "%a %A %U %G" notes.txt
```

```text
-rw-r-----    1 etudiant etudiant       120 Dec  4 22:06 notes.txt
640 -rw-r----- etudiant etudiant
```

`stat -c %a` affiche les droits en octal : pratique pour vérifier.

:::info Pourquoi « octal » ?
Chaque chiffre code **3 bits** (r, w, x), donc va de 0 à 7 : c'est un chiffre en base 8, l'**octal**. `rw-r-----` est le nombre binaire `110 100 000`, soit `640` en octal. Les bases et la conversion binaire sont expliquées dans le cours d'architecture : [bits et octets](/cours/architecture-ordinateurs/01-representation/01-bits-octets) et [hexadécimal](/cours/architecture-ordinateurs/01-representation/02-hexadecimal).
:::

Les valeurs à connaître par cœur :

| Octal | Droits | Usage typique |
|---:|---|---|
| `644` | `rw-r--r--` | fichier normal : je modifie, tout le monde lit |
| `600` | `rw-------` | fichier privé (clé SSH, mots de passe) |
| `755` | `rwxr-xr-x` | programme ou dossier : je modifie, tout le monde utilise |
| `700` | `rwx------` | dossier ou script privé |
| `640` | `rw-r-----` | lisible par mon groupe seulement |
| `777` | `rwxrwxrwx` | **tout le monde fait tout** : presque toujours une erreur |

:::danger chmod 777 n'est pas une solution
Face à un `Permission denied`, la tentation est de tout ouvrir avec `chmod 777`. N'importe quel utilisateur (ou un pirate qui a pris le contrôle du serveur web) peut alors modifier ou remplacer le fichier. Cherche **qui** a besoin de **quel** droit, et donne juste celui-là.
:::

## Les droits sur un dossier

Sur un **dossier**, les lettres changent de sens. Un dossier est une liste de noms (voir les [inodes](/cours/linux/01-prise-en-main/04-chercher-liens-disques#les-inodes)) :

| Lettre | Sur un dossier |
|---|---|
| `r` | **lister** les noms qu'il contient (`ls`) |
| `w` | **créer, supprimer, renommer** des fichiers dedans |
| `x` | **traverser** : y entrer (`cd`) et accéder aux fichiers dont on connaît le nom |

Testons avec un dossier `d` qui contient `f.txt`.

**`x` sans `r`** : on passe, mais on ne voit pas.

```bash
chmod 100 d
ls d
cat d/f.txt
```

```text
ls: can't open 'd': Permission denied
coucou
```

**`r` sans `x`** : on voit les noms, mais on ne peut rien en faire.

```bash
chmod 400 d
ls d
```

```text
ls: d/f.txt: Permission denied
```

Le nom `f.txt` apparaît (dans le message), mais `ls` ne peut pas lire sa fiche. Sur Debian, `ls` affiche le nom, et `ls -l` des `?` à la place des droits et de la taille.

**`w` sur le dossier, pas sur le fichier** : supprimer un fichier, c'est retirer un nom de la liste. C'est donc le droit `w` du **dossier** qui compte :

```bash
echo y > d/g.txt
chmod 555 d
rm -f d/g.txt
```

```text
rm: can't remove 'd/g.txt': Permission denied
```

Le fichier `g.txt` est en `rw-`, mais le dossier est en `r-x` : impossible de le supprimer. À l'inverse, dans un dossier où tu as `w`, tu peux supprimer un fichier en lecture seule qui ne t'appartient même pas.

:::tip Pour un dossier, r et x vont ensemble
En pratique, on donne `r-x` (5) ou rien (0) : `755` pour un dossier public, `750` pour un dossier d'équipe, `700` pour un dossier privé. Le labo montre bien les trois cas :

```text
drwx------    2 alice    alice           60 Dec  4 22:06 /home/alice
drwxr-x---    2 bob      bob             60 Dec  4 22:06 /home/bob
drwxr-xr-x    5 etudiant etudiant       160 Dec  4 22:06 /home/etudiant
```

Tout le monde peut entrer chez `etudiant` et lire ses fichiers (s'ils sont en `r` pour les autres), seuls les membres du groupe `bob` entrent chez bob, et personne n'entre chez alice.
:::

## Changer de propriétaire : chown et chgrp

`chown` (*change owner*) change le propriétaire, et éventuellement le groupe avec `proprio:groupe`. C'est réservé à **root** :

```bash
chown alice notes.txt
```

```text
chown: notes.txt: Operation not permitted
```

Sinon, n'importe qui pourrait « donner » des fichiers à quelqu'un d'autre, par exemple pour remplir son quota de disque.

```bash
sudo chown alice:projet notes.txt
ls -l notes.txt
cat notes.txt
```

```text
-rw-r-----    1 alice    projet         120 Dec  4 22:06 notes.txt
cat: can't open 'notes.txt': Permission denied
```

Le fichier est à alice : tu n'es ni alice, ni dans le groupe `projet`, tu tombes dans « autres », qui n'ont aucun droit.

`chgrp` (*change group*) change seulement le groupe. Le propriétaire peut le faire, mais **uniquement vers un groupe dont il est membre** :

```bash
sudo chown etudiant:etudiant notes.txt
chgrp projet notes.txt
chgrp adm notes.txt
ls -l notes.txt
```

```text
chgrp: notes.txt: Operation not permitted
-rw-r-----    1 etudiant adm            120 Dec  4 22:06 notes.txt
```

`etudiant` n'est pas dans `projet` (refusé), mais il est dans `adm` (accepté).

| Commande | Effet | Qui peut |
|---|---|---|
| `chown alice f` | propriétaire → alice | root |
| `chown alice:projet f` | propriétaire et groupe | root |
| `chgrp projet f` | groupe → projet | root, ou le propriétaire s'il est dans `projet` |
| `chmod 640 f` | droits | root ou le propriétaire |

Avec `-R` (*recursive*), ces trois commandes s'appliquent à tout un dossier : `sudo chown -R alice:projet /srv/projet`.

## Récapitulatif

| Je veux… | Commande |
|---|---|
| rendre un script exécutable | `chmod u+x script.sh` (ou `chmod 755`) |
| rendre un fichier privé | `chmod 600 fichier` |
| un dossier partagé avec mon groupe | `chmod 770 dossier` (ou `750` en lecture seule pour le groupe) |
| voir les droits en octal | `stat -c %a fichier` |
| donner un fichier à quelqu'un | `sudo chown alice fichier` |

## TP

:::labo TP : régler les droits
Dans `~/droits`, quatre éléments ont de mauvais droits. Corrige-les. Les vérifications testent aussi ce qu'alice et bob peuvent faire.

@setup rm -rf /home/etudiant/droits
@setup mkdir -p /home/etudiant/droits/equipe
@setup printf '#!/bin/bash\necho "Le script tourne"\n' > /home/etudiant/droits/script.sh
@setup echo "Mon code de carte bleue" > /home/etudiant/droits/prive.txt
@setup echo "Bienvenue a tous" > /home/etudiant/droits/public.txt
@setup chmod 644 /home/etudiant/droits/script.sh /home/etudiant/droits/prive.txt
@setup chmod 600 /home/etudiant/droits/public.txt
@setup chown -R etudiant:etudiant /home/etudiant/droits
- [ ] Rends `script.sh` exécutable **pour toi seulement**, sans toucher au reste, puis lance-le avec `./script.sh` | [ "$(stat -c %a /home/etudiant/droits/script.sh)" = 744 ]
- [ ] `prive.txt` : lecture et écriture pour toi, **rien** pour les autres (alice ne doit pas pouvoir le lire) | [ "$(stat -c %a /home/etudiant/droits/prive.txt)" = 600 ] && ! su alice -c "cat /home/etudiant/droits/prive.txt" >/dev/null 2>&1
- [ ] `public.txt` : lisible par tout le monde, modifiable par toi seul | [ "$(stat -c %a /home/etudiant/droits/public.txt)" = 644 ] && su alice -c "cat /home/etudiant/droits/public.txt" >/dev/null 2>&1
- [ ] Le dossier `equipe` doit appartenir au groupe `projet` (il te faudra `sudo`), avec tous les droits pour toi et le groupe, rien pour les autres. bob doit pouvoir y créer un fichier | [ "$(stat -c "%G %a" /home/etudiant/droits/equipe)" = "projet 770" ] && su bob -c "touch /home/etudiant/droits/equipe/bob.txt" && rm -f /home/etudiant/droits/equipe/bob.txt
:::

## QCM

:::quiz Teste-toi
? Que signifie `-rwxr-x---` ?
- [x] Propriétaire : tout ; groupe : lire et exécuter ; autres : rien
- [ ] Propriétaire : lire et exécuter ; groupe : tout ; autres : rien
- [ ] Tout le monde peut lire, écrire et exécuter
> Après le type (`-`), on lit trois blocs : `rwx` (u), `r-x` (g), `---` (o).

? Quel nombre octal correspond à `rw-r--r--` ?
- [ ] 755
- [x] 644
- [ ] 466
> rw- = 4+2 = 6 ; r-- = 4 ; r-- = 4.

? Quels droits donne `chmod 750 dossier` ?
- [ ] `rwxr-x--x`
- [x] `rwxr-x---`
- [ ] `rw-r-x---`
> 7 = rwx, 5 = r-x (4+1), 0 = ---.

? Sur un dossier, quel droit faut-il pour **supprimer** un fichier qu'il contient ?
- [ ] `w` sur le fichier
- [x] `w` (et `x`) sur le dossier
- [ ] `x` sur le fichier
> Supprimer, c'est retirer un nom de la liste du dossier : c'est le dossier qu'on modifie.

? Un fichier a les droits `----r--r--` et appartient à etudiant. etudiant peut-il le lire ?
- [ ] Oui, car tout le monde peut le lire
- [x] Non : il est le propriétaire, seuls les droits `u` (`---`) comptent
> Le système prend la première catégorie qui correspond et s'arrête là.

? Pourquoi un utilisateur normal ne peut-il pas faire `chown alice fichier` ?
- [ ] Parce qu'alice doit d'abord accepter
- [x] Parce que changer de propriétaire est réservé à root
- [ ] Il le peut si le fichier est à lui
> Sinon, on pourrait donner des fichiers à d'autres utilisateurs (et remplir leur quota, ou les faire accuser).

? Quelles commandes rendent `script.sh` (droits `644`) exécutable par son propriétaire seulement ? (plusieurs réponses)
- [x] `chmod u+x script.sh`
- [x] `chmod 744 script.sh`
- [ ] `chmod +x script.sh`
- [ ] `chmod 711 script.sh`
> `+x` sans `u` donne `x` à tout le monde (selon l'umask). `711` retire en plus la lecture au groupe et aux autres.
:::

## Exercices

:::exercise
1. Traduis en octal : `rwxr-xr-x`, `rw-------`, `r--r-----`, `rwxrwxr-x`.
2. Traduis en lettres : `700`, `664`, `555`, `640`.
3. Donne la commande symbolique (lettres) qui transforme `rw-r--r--` en `rw-rw----`.
4. Dans le [Labo Linux](/outils/labo-linux), crée un dossier `coffre` où toi seul peux entrer. Vérifie en tant qu'alice (`su alice`, mot de passe `alice`) que `ls ~etudiant/coffre` échoue.
5. Un fichier `f` est en `rw-r--r--`, il appartient à `alice:projet`. Que peut faire bob (membre de `projet`) ? Et etudiant ?
6. Pourquoi `/home/bob` est-il en `750` plutôt qu'en `700` ? Qui peut y entrer ?
:::

:::details Solutions
1. `755`, `600`, `440`, `775`.
2. `rwx------`, `rw-rw-r--`, `r-xr-xr-x`, `rw-r-----`.
3. `chmod g+w,o-r fichier` (ou `chmod g=rw,o= fichier`). En octal : `chmod 660 fichier`.
4. `mkdir coffre` puis `chmod 700 coffre`. En alice, `ls /home/etudiant/coffre` répond `Permission denied`. `exit` pour redevenir etudiant.
5. bob est dans le groupe `projet` : il a `r--`, il peut lire. etudiant n'est ni alice ni dans `projet` : il est dans « autres », `r--`, il peut lire aussi. Aucun des deux ne peut modifier.
6. `750` = `rwxr-x---` : bob a tous les droits, les membres du **groupe** `bob` peuvent entrer et lister, les autres rien. Comme le groupe `bob` n'a pas d'autre membre, en pratique seul bob (et root) y entre ; mais il suffirait d'ajouter quelqu'un au groupe `bob` pour lui ouvrir le dossier en lecture.
:::
