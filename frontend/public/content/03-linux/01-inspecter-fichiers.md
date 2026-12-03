## Un fichier n'est qu'une suite d'octets

Qu'il s'agisse d'un texte, d'une image ou d'un programme, un fichier est toujours une **suite d'octets**. Ce sont les programmes qui leur donnent un sens. Les outils de cette leçon permettent de voir ces octets **tels quels**.

Créons un fichier de test :

```bash
printf 'Salut é\n' > test.txt
ls -l test.txt     # 9 octets
```

## Vue d'ensemble des outils

| Commande | Affiche | Points forts |
|---|---|---|
| `xxd` | hexa + ASCII, ou binaire (`-b`) | Lisible, réversible (`-r`) |
| `hexdump -C` | hexa + ASCII | Disponible partout (util-linux) |
| `od` | octal, hexa, décimal, caractères | POSIX, très configurable |
| `file` | le type deviné du fichier | Lit les « nombres magiques » |
| `wc -c` | le nombre d'octets | |
| `stat` | taille, permissions, dates | |

## xxd

```bash
xxd test.txt
```

```text
00000000: 5361 6c75 7420 c3a9 0a                   Salut ...
```

Lecture d'une ligne :

| Partie | Signification |
|---|---|
| `00000000:` | **Offset** : position du premier octet de la ligne (en hexa) |
| `5361 6c75 …` | Les octets en hexa, groupés par 2 |
| `Salut ...` | Les mêmes octets en ASCII ; `.` = non imprimable ou non-ASCII |

:::note
`c3 a9` est le `é` en UTF-8 : il apparaît comme `..` dans la colonne ASCII car ces octets sont supérieurs à 127. Le `0a` final est le saut de ligne `\n`.
:::

### Options utiles

```bash
xxd -b test.txt          # binaire au lieu d'hexa
xxd -c 8 test.txt        # 8 octets par ligne
xxd -l 4 test.txt        # seulement les 4 premiers octets
xxd -s 6 test.txt        # à partir de l'offset 6
xxd -p test.txt          # hexa brut, sans offset ni ASCII
xxd -u test.txt          # hexa en majuscules
```

:::tip Modifier un fichier en hexa
`xxd` sait faire le chemin inverse avec `-r` :

```bash
xxd test.txt > test.hex      # dump éditable
nano test.hex                # on change un octet
xxd -r test.hex > test2.txt  # on reconstruit le fichier
```
:::

## hexdump

```bash
hexdump -C test.txt
```

```text
00000000  53 61 6c 75 74 20 c3 a9  0a                       |Salut ...|
00000009
```

La dernière ligne (`00000009`) donne la **taille totale** du fichier en hexa.

:::warning hexdump sans -C
Sans option, `hexdump` affiche des mots de 16 bits en **petit-boutiste** (*little-endian*) : `6153 756c …`, les octets de chaque paire sont inversés. Utilise `-C` pour éviter la confusion.
:::

## od

```bash
od -A x -t x1z test.txt    # offset hexa, octets en hexa + ASCII
od -c test.txt             # caractères avec échappements (\n, \t…)
od -t u1 test.txt          # octets en décimal
```

```text
$ od -c test.txt
0000000   S   a   l   u   t     303 251  \n
0000011
```

Remarque : sans `-A`, `od` affiche l'offset **en octal** (`0000011` = 9).

## file et les nombres magiques

Beaucoup de formats commencent par une signature fixe, le **nombre magique** (*magic number*). `file` s'en sert pour deviner le type d'un fichier, quelle que soit son extension.

| Format | Premiers octets (hexa) | En ASCII |
|---|---|---|
| PNG | `89 50 4E 47 0D 0A 1A 0A` | `.PNG....` |
| JPEG | `FF D8 FF` | |
| PDF | `25 50 44 46 2D` | `%PDF-` |
| ZIP (et .docx, .jar…) | `50 4B 03 04` | `PK..` |
| ELF (exécutable Linux) | `7F 45 4C 46` | `.ELF` |
| Script | `23 21` | `#!` |

```bash
file /bin/ls
xxd -l 16 /bin/ls
```

:::details Mini-TP : démasquer un fichier
1. Copier une image : `cp /usr/share/pixmaps/*.png mystere.txt` (ou n'importe quelle image PNG).
2. `cat mystere.txt` : que se passe-t-il ?
3. `file mystere.txt` puis `xxd -l 8 mystere.txt` : retrouver la signature PNG.
4. Bonus : `strings mystere.txt | head` affiche les suites de caractères imprimables cachées dans le fichier.
:::

## Exercices

:::exercise
1. Créer un fichier contenant exactement les octets `48 65 6C 6C 6F 0A` sans éditeur de texte. Que contient-il ?
2. Afficher en binaire les 2 premiers octets de `/bin/ls`.
3. Un fichier texte créé sous Windows affiche `^M` en fin de ligne dans `vim`. Quels octets le montrent dans `xxd` ?
:::

:::details Solutions
1. `printf '\x48\x65\x6c\x6c\x6f\x0a' > hello.txt` ou `echo 48656c6c6f0a | xxd -r -p > hello.txt` → **Hello** suivi d'un saut de ligne.
2. `xxd -b -l 2 /bin/ls` → `01111111 01000101` (`0x7F`, `E`).
3. Chaque fin de ligne est `0d 0a` (`\r\n`) ; le `^M` est le `\r` (`0x0D`). `dos2unix` ou `sed -i 's/\r$//'` le retire.
:::
