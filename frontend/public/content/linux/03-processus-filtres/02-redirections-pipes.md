## Les trois canaux d'un processus

Lance `ls` sur un fichier qui existe et un qui n'existe pas :

```bash
ls notes.txt absent.txt
```

```text
ls: absent.txt: No such file or directory
notes.txt
```

Les deux lignes s'affichent pareil, mais elles ne sortent pas par le même canal. Tout processus démarre avec trois **flux** (*streams*) ouverts, numérotés :

| N° | Nom | Abréviation | Par défaut |
|---:|---|---|---|
| 0 | entrée standard | `stdin` | le clavier |
| 1 | sortie standard | `stdout` | l'écran |
| 2 | sortie d'erreur | `stderr` | l'écran |

Les résultats normaux vont sur la **sortie standard** (1), les messages d'erreur sur la **sortie d'erreur** (2). Les deux arrivent à l'écran, d'où la confusion. Mais on peut les **rediriger** séparément.

:::definition Redirection
Une **redirection** branche un flux ailleurs qu'au clavier ou à l'écran : dans un fichier, ou depuis un fichier. C'est le **shell** qui l'installe avant de lancer la commande ; la commande ne sait même pas où va sa sortie.
:::

## Rediriger la sortie : > et >>

`>` envoie la sortie standard dans un fichier :

```bash
ls notes.txt absent.txt > sortie.txt
```

```text
ls: absent.txt: No such file or directory
```

```bash
cat sortie.txt
```

```text
notes.txt
```

Le résultat normal est dans le fichier ; l'erreur, elle, s'affiche toujours : elle sort par le canal 2, qu'on n'a pas redirigé.

| Opérateur | Effet |
|---|---|
| `> fichier` | crée le fichier, ou **l'écrase** s'il existe |
| `>> fichier` | **ajoute** à la fin du fichier (le crée s'il n'existe pas) |

```bash
echo "ligne 1" > journal.txt
echo "ligne 2" >> journal.txt
cat journal.txt
```

```text
ligne 1
ligne 2
```

```bash
echo "écrasé" > journal.txt
cat journal.txt
```

```text
écrasé
```

:::danger > écrase sans prévenir
Un `>` à la place de `>>` vide le fichier avant d'écrire. Et le shell **vide le fichier avant** de lancer la commande : `sort notes.txt > notes.txt` donne un fichier vide, car `sort` lit un fichier déjà vidé. Écris dans un autre fichier, puis renomme-le.
:::

## Rediriger les erreurs : 2>

Le numéro devant `>` dit **quel canal** rediriger. `>` tout court veut dire `1>`.

```bash
ls notes.txt absent.txt 2> erreurs.txt
cat erreurs.txt
```

```text
notes.txt
ls: absent.txt: No such file or directory
```

Cette fois, le résultat normal s'affiche et l'erreur part dans `erreurs.txt`.

### Tout dans le même fichier : 2>&1

`2>&1` signifie « envoie le canal 2 **au même endroit que** le canal 1 » :

```bash
ls notes.txt absent.txt > tout.txt 2>&1
cat tout.txt
```

```text
ls: absent.txt: No such file or directory
notes.txt
```

Bash propose un raccourci : `&> tout.txt`.

:::warning L'ordre compte
Les redirections sont lues **de gauche à droite**. Dans `> tout.txt 2>&1`, le canal 1 va d'abord dans le fichier, puis le 2 le rejoint. À l'envers :

```bash
ls notes.txt absent.txt 2>&1 > tout2.txt
```

```text
ls: absent.txt: No such file or directory
```

Ici, le canal 2 est d'abord branché là où va le 1 **à ce moment-là** (l'écran), puis le 1 part dans le fichier. L'erreur reste à l'écran.
:::

## La poubelle : /dev/null

`/dev/null` est un fichier spécial : tout ce qu'on y écrit **disparaît**. On s'en sert pour faire taire une commande :

```bash
find / -name "*.conf" 2>/dev/null
```

Les dizaines de `Permission denied` partent à la poubelle, il ne reste que les résultats. Tu as déjà vu cette forme dans la leçon sur [find](/cours/linux/01-prise-en-main/04-chercher-liens-disques#chercher-avec-find).

| Forme | Usage |
|---|---|
| `commande 2>/dev/null` | masquer les erreurs |
| `commande >/dev/null` | masquer le résultat, garder les erreurs |
| `commande >/dev/null 2>&1` | silence total (on ne veut que le code de retour) |

## Lire depuis un fichier : <

`<` branche l'**entrée standard** sur un fichier, au lieu du clavier :

```bash
wc -l access.log
wc -l < access.log
```

```text
300 access.log
300
```

Même nombre de lignes, mais dans le second cas `wc` lit son entrée sans connaître le nom du fichier : il n'affiche que le nombre. Certaines commandes, comme `tr` (qui remplace des caractères), ne lisent **que** l'entrée standard :

```bash
tr a-z A-Z < notes.txt
```

```text
LISTE DE COURSES
- PAIN
- LAIT
- CAFé
A FAIRE : RéVISER LES DROITS LINUX (CHMOD, CHOWN)
A FAIRE : FINIR LE TP RéSEAU
```

(Les lettres accentuées ne sont pas dans l'intervalle `a-z` : elles restent en minuscules. Le pourquoi est dans le cours d'architecture, sur [UTF-8](/cours/architecture-ordinateurs/02-texte/02-unicode-utf8) : `é` occupe 2 octets.)

:::info Le here-document : <<
`<< FIN` envoie les lignes qui suivent, jusqu'à une ligne `FIN`, sur l'entrée standard. Pratique dans les scripts pour écrire un fichier de plusieurs lignes :

```bash
cat > courses.txt << FIN
pommes
poires
FIN
```

Le mot `FIN` est libre (on voit souvent `EOF`, *end of file*).
:::

## Le pipe |

Le **pipe** (tube) `|` branche la **sortie standard** d'une commande sur l'**entrée standard** de la suivante. Pas de fichier intermédiaire : les données passent directement.

```bash
ls -l /etc | wc -l
```

```text
18
```

`ls -l` produit 18 lignes (17 entrées et la ligne `total`), que `wc -l` compte. On peut enchaîner autant de commandes qu'on veut :

```bash
grep 404 access.log | wc -l
```

```text
29
```

:::definition Pipeline
Une suite de commandes reliées par des `|` est un **pipeline**. Chaque commande fait **une seule chose**, et on les assemble comme des briques. C'est la philosophie Unix : « des petits outils qui font bien une chose, et qui travaillent ensemble ».
:::

:::warning Le piège du 4048
29 lignes contiennent « 404 »… mais pas toutes sont des erreurs 404 :

```bash
grep 404 access.log | grep -v " 404 " | head -3
```

```text
198.51.100.3 - - [01/Dec/2026:13:56:59 +0100] "GET /images/logo.png HTTP/1.1" 200 4048
```

Cette ligne a le code 200 ; « 404 » apparaît dans la taille, `4048` octets. Avec les espaces, `grep -c " 404 " access.log` donne le bon compte : **28**. Chercher un motif précis, c'est le sujet des [expressions régulières](/cours/linux/03-processus-filtres/04-expressions-regulieres).
:::

Le pipe ne transporte que la sortie **standard**. Pour y faire passer aussi les erreurs : `commande 2>&1 | suite`.

### tee : voir et enregistrer

`tee` lit son entrée, l'écrit dans un fichier **et** la renvoie sur sa sortie. Comme un raccord en T sur un tuyau :

```bash
grep " 404 " access.log | tee erreurs404.txt | wc -l
```

```text
28
```

Les 28 lignes sont dans `erreurs404.txt`, et le pipeline continue avec `wc -l`. `tee -a` ajoute au lieu d'écraser.

:::tip sudo et les redirections
`sudo echo test > /etc/fichier` échoue : la redirection est faite par **ton** shell (pas root) avant de lancer `sudo`. La solution classique : `echo test | sudo tee /etc/fichier`. C'est `tee`, lancé en root, qui ouvre le fichier.
:::

## Les codes de retour

Chaque commande, en se terminant, renvoie un **code de retour** (*exit status*) : un nombre entre 0 et 255. La variable `$?` contient celui de la dernière commande.

| Code | Sens |
|---|---|
| `0` | succès |
| autre (1 à 255) | échec ; le numéro dit souvent pourquoi |

```bash
ls notes.txt
echo $?
ls absent.txt
echo $?
```

```text
notes.txt
0
ls: absent.txt: No such file or directory
1
```

:::warning 0 = succès
C'est l'inverse de beaucoup de langages, où 0 veut dire « faux ». Pour le shell, 0 est **la** réussite et tous les autres nombres sont des façons d'échouer. Pour `grep`, `1` veut dire « aucune ligne trouvée » et `2` « erreur » (fichier absent, par exemple).
:::

## Enchaîner selon le résultat : && et ||

| Opérateur | La 2e commande s'exécute… |
|---|---|
| `cmd1 ; cmd2` | toujours, après `cmd1` |
| `cmd1 && cmd2` | seulement si `cmd1` a **réussi** (code 0) |
| `cmd1 \|\| cmd2` | seulement si `cmd1` a **échoué** |

```bash
mkdir -p sauvegarde && cp notes.txt sauvegarde/ && echo "copie OK"
```

```text
copie OK
```

```bash
cp absent.txt sauvegarde/ && echo "copie OK" || echo "échec de la copie"
```

```text
cp: can't stat 'absent.txt': No such file or directory
échec de la copie
```

Le `&&` protège : si `mkdir` échoue, on ne copie pas. C'est la base des [scripts](/cours/linux/04-scripts-admin/01-scripts-bash).

```bash
grep -q café notes.txt && echo "il y a du café"
```

```text
il y a du café
```

`grep -q` (*quiet*) n'affiche rien : seul son code de retour compte.

## Récapitulatif

| Syntaxe | Effet |
|---|---|
| `cmd > f` | sortie dans `f` (écrase) |
| `cmd >> f` | sortie ajoutée à `f` |
| `cmd 2> f` | erreurs dans `f` |
| `cmd > f 2>&1` ou `cmd &> f` | tout dans `f` |
| `cmd 2>/dev/null` | erreurs jetées |
| `cmd < f` | entrée lue dans `f` |
| `cmd1 \| cmd2` | sortie de `cmd1` → entrée de `cmd2` |
| `cmd \| tee f` | afficher et enregistrer |
| `$?` | code de retour de la dernière commande |
| `&&` / `\|\|` | enchaîner si succès / si échec |

## TP

:::labo TP : brancher les tuyaux
Chaque étape tient en une ligne de commande. Les fichiers à produire vont dans ton dossier personnel.

@setup rm -f /home/etudiant/erreurs.log /home/etudiant/liste.txt /home/etudiant/nb404.txt /home/etudiant/ventes-info.txt /home/etudiant/code.txt
- [ ] Lance `ls /etc /root /inexistant` en envoyant **seulement les erreurs** dans `~/erreurs.log` | grep -q "/root" /home/etudiant/erreurs.log && grep -q "inexistant" /home/etudiant/erreurs.log && ! grep -q passwd /home/etudiant/erreurs.log
- [ ] Mets la liste de `/etc` dans `~/liste.txt`, puis **ajoute** à la suite la liste de `/var/log` | grep -qx passwd /home/etudiant/liste.txt && grep -qx messages /home/etudiant/liste.txt
- [ ] Écris dans `~/nb404.txt` le nombre de requêtes de `access.log` dont le code est **404** (attention au piège) | [ "$(tr -d ' \n' < /home/etudiant/nb404.txt)" = 28 ]
- [ ] Avec un pipe et `tee`, enregistre dans `~/ventes-info.txt` les lignes de `ventes.csv` de la catégorie `info`, en affichant leur nombre à l'écran | [ "$(wc -l < /home/etudiant/ventes-info.txt)" = 19 ] && ! grep -qv ";info;" /home/etudiant/ventes-info.txt
- [ ] Lance `ls /inexistant`, puis écris son code de retour dans `~/code.txt` | [ "$(cat /home/etudiant/code.txt)" = 1 ]
:::

## QCM

:::quiz Teste-toi
? Quel est le numéro de la sortie d'erreur ?
- [ ] 0
- [ ] 1
- [x] 2
> 0 = entrée standard, 1 = sortie standard, 2 = sortie d'erreur.

? Que contient `f.txt` après `echo a > f.txt; echo b > f.txt` ?
- [ ] `a` puis `b`
- [x] `b`
- [ ] `a`
> Chaque `>` écrase le fichier. Pour ajouter, il faut `>>`.

? Quelle commande envoie **tout** (résultat et erreurs) dans `log.txt` ?
- [x] `cmd > log.txt 2>&1`
- [ ] `cmd 2>&1 > log.txt`
- [x] `cmd &> log.txt`
- [ ] `cmd | log.txt`
> L'ordre compte : `2>&1` doit venir **après** `> log.txt`. `| log.txt` chercherait une commande nommée `log.txt`.

? Que fait `cmd1 | cmd2` ?
- [ ] Lance `cmd2` seulement si `cmd1` échoue
- [x] Envoie la sortie standard de `cmd1` sur l'entrée standard de `cmd2`
- [ ] Écrit la sortie de `cmd1` dans un fichier nommé `cmd2`
> C'est le pipe. « Si échec », c'est `||`.

? Après une commande réussie, que vaut `$?` ?
- [x] 0
- [ ] 1
- [ ] `true`
> Pour le shell, 0 signifie succès.

? `mkdir /root/test && echo fait` est lancé par etudiant. Qu'affiche-t-on ?
- [ ] `fait`
- [x] Seulement l'erreur de `mkdir`
- [ ] L'erreur, puis `fait`
> `mkdir` échoue (`Permission denied`), son code n'est pas 0 : `&&` n'exécute pas `echo`.

? À quoi sert `2>/dev/null` ?
- [ ] À enregistrer les erreurs dans un fichier caché
- [x] À jeter les messages d'erreur
- [ ] À annuler la commande en cas d'erreur
> `/dev/null` avale tout ce qu'on y écrit.
:::

## Exercices

:::exercise
Dans le [Labo Linux](/outils/labo-linux) :

1. Compte le nombre de fichiers et dossiers dans `/bin` (une commande avec un pipe).
2. Enregistre dans `toutes-erreurs.txt` les erreurs de `find /home -name "*.txt"`, et affiche seulement les résultats.
3. Que fait `cat notes.txt > notes.txt` ? Essaie sur une copie.
4. Écris une ligne qui crée le dossier `archives` et y copie `ventes.csv`, et affiche « échec » si l'une des deux étapes rate.
5. Que vaut `$?` après `grep zzz notes.txt` ? Et après `grep zzz absent.txt` ? Que signifient ces deux codes ?
6. Pourquoi `sudo echo "nameserver 1.1.1.1" > /etc/resolv.conf` échoue-t-il ? Propose une version qui marche.
:::

:::details Solutions
1. `ls /bin | wc -l` donne `94` dans le labo.
2. `find /home -name "*.txt" 2> toutes-erreurs.txt`. Le fichier contient les `Permission denied` pour `/home/alice` et `/home/bob`.
3. Le shell vide `notes.txt` **avant** de lancer `cat` : `cat` lit un fichier vide, et le résultat est un fichier vide. Le contenu est perdu.
4. `mkdir -p archives && cp ventes.csv archives/ || echo "échec"`.
5. `1` : `grep` n'a rien trouvé, mais tout s'est bien passé. `2` : une vraie erreur (le fichier n'existe pas). Un script peut ainsi distinguer « pas trouvé » et « problème ».
6. La redirection `>` est faite par ton shell, qui tourne en `etudiant`, avant même de lancer `sudo` : `Permission denied`. Version correcte : `echo "nameserver 1.1.1.1" | sudo tee /etc/resolv.conf`. (Dans le labo, ne le fais pas pour de vrai : le DNS du labo est configuré dans ce fichier.)
:::
