## Pourquoi le binaire ?

Un ordinateur est construit avec des milliards de **transistors**, des interrupteurs électroniques qui n'ont que deux états stables : le courant passe, ou il ne passe pas. On note ces deux états **1** et **0**.

:::definition Bit
Un **bit** (*binary digit*) est la plus petite unité d'information : il vaut `0` ou `1`.
:::

Avec un seul bit on ne représente que deux valeurs. En les regroupant, on en représente beaucoup plus : avec *n* bits, on obtient **2ⁿ** combinaisons différentes.

| Nombre de bits | Combinaisons | Valeurs (entiers non signés) |
|---:|---:|---|
| 1 | 2 | 0 à 1 |
| 4 | 16 | 0 à 15 |
| 8 | 256 | 0 à 255 |
| 16 | 65 536 | 0 à 65 535 |
| 32 | 4 294 967 296 | 0 à ~4,3 milliards |

## L'octet

:::definition Octet
Un **octet** (*byte* en anglais) est un groupe de **8 bits**. C'est la plus petite unité adressable en mémoire : un fichier, c'est une suite d'octets.
:::

:::warning bit ≠ byte
En anglais, *byte* veut dire **octet** (8 bits), pas *bit*. On écrit **b** pour bit et **B** pour byte : une connexion à 100 Mb/s transfère au mieux 12,5 Mo/s.
:::

### Les multiples

| Préfixe | Symbole | Valeur | Préfixe binaire | Symbole | Valeur |
|---|---|---:|---|---|---:|
| kilo | ko | 10³ = 1 000 | kibi | Kio | 2¹⁰ = 1 024 |
| méga | Mo | 10⁶ | mébi | Mio | 2²⁰ = 1 048 576 |
| giga | Go | 10⁹ | gibi | Gio | 2³⁰ |
| téra | To | 10¹² | tébi | Tio | 2⁴⁰ |

:::tip Pourquoi mon disque de 1 To affiche 931 Go ?
Le fabricant compte en puissances de 10 (10¹² octets), le système d'exploitation souvent en puissances de 2 : 10¹² / 2³⁰ ≈ 931 « Go » (en réalité des Gio).
:::

## Lire un nombre binaire

En base 10, chaque chiffre a un poids qui est une puissance de 10 : `352 = 3×10² + 5×10¹ + 2×10⁰`.

En base 2, c'est pareil avec des puissances de 2. Les poids d'un octet, de gauche à droite :

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Poids | 128 | 64 | 32 | 16 | 8 | 4 | 2 | 1 |
| `01000001` | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |

Donc `01000001₂ = 64 + 1 = 65₁₀`.

:::note Vocabulaire
Le bit de poids le plus fort (à gauche) s'appelle le **MSB** (*Most Significant Bit*), celui de poids le plus faible (à droite) le **LSB** (*Least Significant Bit*).
:::

## Convertir du décimal vers le binaire

Méthode des **divisions successives par 2** : on divise, on note le reste, on recommence avec le quotient jusqu'à 0. On lit ensuite les restes **de bas en haut**.

```text
42 ÷ 2 = 21  reste 0
21 ÷ 2 = 10  reste 1
10 ÷ 2 =  5  reste 0
 5 ÷ 2 =  2  reste 1
 2 ÷ 2 =  1  reste 0
 1 ÷ 2 =  0  reste 1   ← on lit de bas en haut
```

Résultat : `42₁₀ = 101010₂`.

:::details Autre méthode : soustraire les puissances de 2
On prend la plus grande puissance de 2 qui tient dans le nombre, on la soustrait, et on recommence.

- 42 − **32** = 10 → bit 5 à 1
- 10 − **8** = 2 → bit 3 à 1
- 2 − **2** = 0 → bit 1 à 1

Bits 5, 3 et 1 à 1 : `101010`.
:::

## Exercices

:::exercise Conversions
1. Convertir `11010110₂` en décimal.
2. Convertir `200₁₀` en binaire sur 8 bits.
3. Quel est le plus grand nombre représentable sur 12 bits ?
:::

:::details Solutions
1. 128 + 64 + 16 + 4 + 2 = **214**
2. 200 = 128 + 64 + 8 → **`11001000`**
3. 2¹² − 1 = **4095**
:::

Pour vérifier tes calculs, utilise le [convertisseur](/outils/convertisseur).
