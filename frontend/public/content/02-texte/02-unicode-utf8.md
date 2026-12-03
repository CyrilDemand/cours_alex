## Unicode : un catalogue universel

:::definition Unicode
**Unicode** attribue un numéro unique, appelé **point de code** (*code point*), à chaque caractère de toutes les écritures du monde, ainsi qu'aux symboles et emojis. On l'écrit `U+` suivi de sa valeur en hexa.
:::

| Caractère | Point de code | Nom Unicode |
|:---:|---|---|
| A | `U+0041` | LATIN CAPITAL LETTER A |
| é | `U+00E9` | LATIN SMALL LETTER E WITH ACUTE |
| € | `U+20AC` | EURO SIGN |
| 中 | `U+4E2D` | CJK UNIFIED IDEOGRAPH-4E2D |
| 😀 | `U+1F600` | GRINNING FACE |

Les points de code vont de `U+0000` à `U+10FFFF` (un peu plus d'un million de possibilités). Les 128 premiers sont **identiques à l'ASCII**.

:::warning Unicode n'est pas un encodage
Unicode dit *quel numéro* a un caractère, pas *comment l'écrire en octets*. Pour ça, il faut un **format de transformation** : UTF-8, UTF-16 ou UTF-32.
:::

## Les encodages UTF

| Encodage | Taille par caractère | Compatible ASCII | Usage |
|---|---|:---:|---|
| **UTF-8** | 1 à 4 octets | ✅ | Web, Linux, fichiers texte : le standard de fait |
| UTF-16 | 2 ou 4 octets | ❌ | Windows (API), Java, JavaScript (en interne) |
| UTF-32 | 4 octets fixes | ❌ | Rare, traitements internes |

## Comment fonctionne UTF-8

UTF-8 utilise **un nombre variable d'octets** selon la taille du point de code. Les bits de poids fort du premier octet indiquent combien d'octets suivent.

| Points de code | Octets | Motif binaire |
|---|:---:|---|
| `U+0000` – `U+007F` | 1 | `0xxxxxxx` |
| `U+0080` – `U+07FF` | 2 | `110xxxxx 10xxxxxx` |
| `U+0800` – `U+FFFF` | 3 | `1110xxxx 10xxxxxx 10xxxxxx` |
| `U+10000` – `U+10FFFF` | 4 | `11110xxx 10xxxxxx 10xxxxxx 10xxxxxx` |

Les `x` sont remplis avec les bits du point de code, de gauche à droite.

:::note Les octets de continuation
Tout octet qui commence par `10` est un octet **de continuation** : il n'est jamais le début d'un caractère. Un programme peut donc toujours retrouver le début d'un caractère, même au milieu d'un fichier.
:::

### Exemple pas à pas : `é` (U+00E9)

::::details-open Encoder `é` en UTF-8
1. `0xE9` est entre `0x80` et `0x7FF` → **2 octets**, motif `110xxxxx 10xxxxxx` (11 bits disponibles).
2. `0xE9` en binaire sur 11 bits : `000 1110 1001` → `00011 101001`.
3. On remplit le motif :

```text
110 00011   10 101001
  1100 0011   1010 1001
     C    3      A    9
```

Résultat : `é` = **`C3 A9`**.

:::tip Vérification dans le terminal
```bash
printf 'é' | xxd
# 00000000: c3a9      ..
```
:::
::::

### Exemple : `€` (U+20AC)

```text
0x20AC = 0010 0000 1010 1100   (16 bits → 3 octets)
1110 0010   10 000010   10 101100
   E    2      8    2      A    C
```

`€` = **`E2 82 AC`**.

## Le BOM

Certains éditeurs (surtout sous Windows) ajoutent au début d'un fichier UTF-8 les octets `EF BB BF` : le **BOM** (*Byte Order Mark*). Il est inutile en UTF-8 et peut casser des scripts (`#!/bin/bash` n'est plus reconnu).

```bash
head -c 3 fichier.txt | xxd     # détecter un BOM
sed -i '1s/^\xEF\xBB\xBF//' fichier.txt   # le supprimer
```

## Caractères, octets… et ce que compte le terminal

```bash
printf 'héllo' | wc -c    # 6 octets
printf 'héllo' | wc -m    # 5 caractères (avec une locale UTF-8)
file fichier.txt           # devine l'encodage : "UTF-8 Unicode text"
iconv -f UTF-8 -t ISO-8859-1 in.txt > out.txt   # changer d'encodage
```

:::details Pourquoi `Ã©` apparaît à la place de `é` ?
Le texte est en UTF-8 (`C3 A9`) mais il est **lu** comme du Latin-1, où `C3` = `Ã` et `A9` = `©`. Chaque caractère accentué devient donc deux caractères bizarres. La solution : lire le fichier avec le bon encodage, pas le réencoder.
:::

## Exercices

:::exercise
1. Combien d'octets fait la chaîne `Noël 🎄` en UTF-8 ?
2. Décoder les octets UTF-8 `E2 9C 93`.
3. Pourquoi un fichier ne contenant que de l'ASCII est-il aussi un fichier UTF-8 valide ?
:::

:::details Solutions
1. `N`,`o`,`l`,espace = 4 × 1 ; `ë` = 2 ; `🎄` (`U+1F384`) = 4 → **10 octets**.
2. `1110 0010 / 10 011100 / 10 010011` → bits utiles `0010 011100 010011` = `0x2713` → **✓** (CHECK MARK).
3. Parce que les points de code `U+0000` à `U+007F` s'encodent en UTF-8 sur un seul octet identique au code ASCII.
:::

Pour expérimenter avec n'importe quel texte : [convertisseur](/outils/convertisseur).
