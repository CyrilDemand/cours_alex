## Un nombre pour chaque caractère

Un ordinateur ne stocke que des nombres. Pour stocker du texte, il faut une **table de correspondance** entre caractères et nombres : un **encodage** (*character encoding*).

:::definition ASCII
L'**ASCII** (*American Standard Code for Information Interchange*, 1963) associe un nombre de **0 à 127** à 128 caractères. Il tient sur **7 bits** ; en pratique chaque caractère occupe un octet dont le bit de poids fort vaut 0.
:::

## Structure de la table

| Plage (déc.) | Plage (hexa) | Contenu |
|---|---|---|
| 0 – 31 | `00` – `1F` | Caractères de **contrôle** (non imprimables) |
| 32 | `20` | Espace |
| 48 – 57 | `30` – `39` | Chiffres `0` à `9` |
| 65 – 90 | `41` – `5A` | Majuscules `A` à `Z` |
| 97 – 122 | `61` – `7A` | Minuscules `a` à `z` |
| 127 | `7F` | `DEL` (contrôle) |

Le reste (33–47, 58–64, 91–96, 123–126) contient la ponctuation et les symboles : `! " # $ % & ' ( ) * + , - . / : ; < = > ? @ [ \ ] ^ _ \` { | } ~`.

:::details-open Les caractères de contrôle à connaître
| Déc. | Hexa | Nom | Échappement | Rôle |
|---:|:---:|---|:---:|---|
| 0 | `00` | NUL | `\0` | Fin de chaîne en C |
| 7 | `07` | BEL | `\a` | Bip sonore |
| 8 | `08` | BS | `\b` | Retour arrière |
| 9 | `09` | HT | `\t` | Tabulation |
| 10 | `0A` | LF | `\n` | Saut de ligne (Linux, macOS) |
| 13 | `0D` | CR | `\r` | Retour chariot (Windows : `\r\n`) |
| 27 | `1B` | ESC | `\e` | Début des séquences de couleur du terminal |
:::

## Des régularités bien pensées

:::tip Chiffres
Le chiffre `n` a pour code `0x30 + n`. Pour convertir le caractère `'7'` en nombre : `'7' - '0' = 0x37 - 0x30 = 7`.
:::

:::tip Majuscules et minuscules
`A` = `0x41` = `0100 0001` et `a` = `0x61` = `0110 0001`. Ils ne diffèrent que par **le bit 5** (valeur 32). Passer de l'un à l'autre revient à basculer ce bit : `c ^ 0x20`.
:::

```c
char c = 'g';
char upper = c & ~0x20;   // 'G'
char lower = 'Q' | 0x20;  // 'q'
```

## Voir l'ASCII dans le terminal

```bash
man ascii                 # la table complète
printf 'A' | xxd          # 00000000: 41      A
printf '%d\n' "'A"        # 65
printf '\x48\x69\n'       # Hi
```

## Les limites de l'ASCII

128 caractères suffisent pour l'anglais, mais pas pour `é`, `ç`, `ß`, `ж`, `中` ou `😀`. Des **extensions sur 8 bits** sont apparues (ISO-8859-1 / Latin-1, Windows-1252…), chacune utilisant les codes 128–255 différemment. Résultat : un même octet `0xE9` vaut `é` dans un encodage et `щ` dans un autre. C'est l'origine des textes illisibles du type `Ã©tÃ©` (*mojibake*).

La solution moderne s'appelle **Unicode** : c'est la [leçon suivante](/cours/architecture-ordinateurs/02-texte/02-unicode-utf8).

## Exercices

:::exercise
1. Quel est le code hexa de `Z` ? Et de `z` ?
2. Décoder la suite d'octets `42 6F 6E 6A 6F 75 72`.
3. Combien d'octets occupe un fichier contenant `Salut` suivi d'un saut de ligne Linux ? Et sous Windows ?
:::

:::details Solutions
1. `Z` = `0x5A`, `z` = `0x7A` (différence de `0x20`).
2. **Bonjour**
3. 5 + 1 (`\n`) = **6 octets** sous Linux, 5 + 2 (`\r\n`) = **7 octets** sous Windows.
:::
