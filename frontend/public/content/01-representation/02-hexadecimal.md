## Le problème du binaire

Le binaire est exact mais illisible : `1101111010101101101111101110111` ne se lit pas d'un coup d'œil. On a besoin d'une notation plus compacte qui se convertit **facilement** en binaire.

## La base 16

L'**hexadécimal** utilise 16 symboles : `0`–`9` puis `A`–`F`.

| Décimal | Binaire | Hexa | | Décimal | Binaire | Hexa |
|---:|---:|:---:|---|---:|---:|:---:|
| 0 | `0000` | 0 | | 8 | `1000` | 8 |
| 1 | `0001` | 1 | | 9 | `1001` | 9 |
| 2 | `0010` | 2 | | 10 | `1010` | A |
| 3 | `0011` | 3 | | 11 | `1011` | B |
| 4 | `0100` | 4 | | 12 | `1100` | C |
| 5 | `0101` | 5 | | 13 | `1101` | D |
| 6 | `0110` | 6 | | 14 | `1110` | E |
| 7 | `0111` | 7 | | 15 | `1111` | F |

:::tip L'astuce clé
Comme 16 = 2⁴, **un chiffre hexa correspond exactement à 4 bits** (un *quartet*, ou *nibble*). Un octet s'écrit donc toujours avec **2 chiffres hexa**, de `00` à `FF`.
:::

### Binaire → hexa

On découpe en paquets de 4 bits **en partant de la droite**, puis on traduit chaque paquet :

```text
1011 0110 1111 0001
  B    6    F    1     →  0xB6F1
```

### Hexa → décimal

Chaque position a un poids qui est une puissance de 16 :

```text
0x2F = 2×16¹ + 15×16⁰ = 32 + 15 = 47
```

## Notations

On rencontre plusieurs façons d'indiquer qu'un nombre est en hexa :

| Notation | Où on la voit |
|---|---|
| `0x2F` | C, Java, Python, Bash, JavaScript |
| `2Fh` | Assembleur Intel |
| `#2F` | Couleurs CSS (`#FF8800`) |
| `%2F` | Encodage d'URL (`%20` = espace) |
| `\x2F` | Chaînes en C / Python / Bash |
| `U+002F` | Points de code Unicode |

## L'octal (base 8)

L'**octal** utilise les chiffres `0`–`7`. Un chiffre octal = **3 bits**. On le croise surtout pour les **permissions Unix** :

```bash
chmod 754 script.sh
```

| Chiffre | Binaire | Droits |
|:---:|:---:|:---:|
| 7 | `111` | `rwx` |
| 5 | `101` | `r-x` |
| 4 | `100` | `r--` |

:::warning Piège du zéro initial
En C, en Java et en JavaScript (mode non strict), un nombre commençant par `0` est lu en octal : `010` vaut **8**. En Python 3, il faut écrire `0o10`.
:::

## Dans le terminal

```bash
printf '%x\n' 255      # décimal → hexa : ff
printf '%d\n' 0xff     # hexa → décimal : 255
printf '%o\n' 8        # décimal → octal : 10
echo $((2#101010))     # binaire → décimal : 42
echo "obase=2; 42" | bc   # décimal → binaire : 101010
```

## Exercices

:::exercise
1. Convertir `0xC0FFEE` en binaire.
2. Convertir `11111010010₂` en hexa.
3. Quelle couleur CSS correspond à `rgb(255, 128, 0)` ?
:::

:::details Solutions
1. `1100 0000 1111 1111 1110 1110`
2. On complète à gauche : `0111 1101 0010` → **`0x7D2`** (= 2002)
3. 255 = `FF`, 128 = `80`, 0 = `00` → **`#FF8000`**
:::
