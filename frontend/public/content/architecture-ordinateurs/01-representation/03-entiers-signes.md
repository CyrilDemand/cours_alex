## Le problème des nombres négatifs

Avec 8 bits, on sait représenter les entiers de 0 à 255. Mais comment écrire **−5** ? Il n'y a pas de case « signe moins » dans la mémoire : seulement des 0 et des 1. Il faut une **convention**.

:::definition Entier signé / non signé
Un entier **non signé** (*unsigned*) ne représente que des valeurs positives ou nulles.
Un entier **signé** (*signed*) peut aussi être négatif : une partie des combinaisons de bits sert aux négatifs.
:::

## Première idée : un bit de signe

On pourrait réserver le bit de poids fort au signe (0 = positif, 1 = négatif) et garder les 7 autres pour la valeur. C'est la représentation **signe + valeur absolue**.

| Valeur | Signe + valeur absolue |
|---:|---|
| +5 | `0000 0101` |
| −5 | `1000 0101` |

:::warning Pourquoi on ne fait pas ça
- Il existe **deux zéros** : `0000 0000` (+0) et `1000 0000` (−0).
- L'addition « normale » ne marche plus : `5 + (−5)` donnerait `1000 1010`, soit −10 au lieu de 0. Il faudrait un circuit spécial pour les négatifs.
:::

## La vraie solution : le complément à deux

Tous les processeurs actuels utilisent le **complément à deux**. Pour obtenir −x sur *n* bits :

1. On écrit x en binaire.
2. On **inverse** tous les bits (les 0 deviennent 1 et inversement).
3. On **ajoute 1**.

```text
 5        = 0000 0101
 inversé  = 1111 1010
 +1       = 1111 1011   → −5
```

:::tip Vérification
`5 + (−5)` = `0000 0101 + 1111 1011` = `1 0000 0000`. Le 9ᵉ bit sort de l'octet et disparaît : il reste `0000 0000`, soit **0**. L'addition normale marche, sans circuit spécial.
:::

### Lire un nombre en complément à deux

Le bit de poids fort vaut **−128** au lieu de +128 (sur 8 bits). Les autres bits gardent leur poids habituel.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Poids | **−128** | 64 | 32 | 16 | 8 | 4 | 2 | 1 |
| `1101 0110` | 1 | 1 | 0 | 1 | 0 | 1 | 1 | 0 |

`1101 0110` = −128 + 64 + 16 + 4 + 2 = **−42**.

### Les plages de valeurs

Sur *n* bits, un entier signé va de **−2ⁿ⁻¹** à **2ⁿ⁻¹ − 1**. Il y a un négatif de plus que de positifs, parce que 0 compte parmi les « positifs ».

| Bits | Type Java | Type C | Minimum | Maximum |
|---:|---|---|---:|---:|
| 8 | `byte` | `int8_t` | −128 | 127 |
| 16 | `short` | `int16_t` | −32 768 | 32 767 |
| 32 | `int` | `int32_t` | −2 147 483 648 | 2 147 483 647 |
| 64 | `long` | `int64_t` | ≈ −9,2 × 10¹⁸ | ≈ 9,2 × 10¹⁸ |

:::details-open Quelques valeurs à reconnaître (8 bits)
| Binaire | Hexa | Non signé | Signé |
|---|:---:|---:|---:|
| `0000 0000` | `00` | 0 | 0 |
| `0111 1111` | `7F` | 127 | 127 |
| `1000 0000` | `80` | 128 | **−128** |
| `1111 1011` | `FB` | 251 | **−5** |
| `1111 1111` | `FF` | 255 | **−1** |
:::

:::note Le même octet, deux lectures
Les bits `1111 1111` ne « sont » ni 255 ni −1 : c'est le **type** de la variable qui décide comment les lire. On retrouve la même idée qu'avec les encodages de texte.
:::

## Le dépassement (overflow)

Si un calcul sort de la plage, le résultat « fait le tour » : après le maximum, on retombe sur le minimum.

```java
int x = Integer.MAX_VALUE;   // 2 147 483 647
System.out.println(x + 1);   // -2147483648

byte b = (byte) 200;
System.out.println(b);       // -56  (200 = 1100 1000 → lu en signé)
```

```c
#include <stdio.h>
#include <stdint.h>

int main(void) {
    int8_t a = 127;
    a = a + 1;
    printf("%d\n", a);   // -128

    uint8_t b = 0;
    b = b - 1;
    printf("%u\n", b);   // 255
    return 0;
}
```

:::danger Un bug bien réel
Un dépassement ne déclenche **aucune erreur** en Java ni en C : le programme continue avec une valeur fausse. C'est la source de bugs célèbres, par exemple l'explosion de la fusée Ariane 5 en 1996, après la conversion d'un nombre trop grand pour un entier 16 bits.
:::

## Exercices

:::exercise
1. Écrire −20 en complément à deux sur 8 bits.
2. Que vaut `1000 0001` en signé sur 8 bits ? Et en non signé ?
3. En Java, que vaut `(byte) 130` ?
4. Pourquoi `Integer.toBinaryString(-5)` affiche-t-il 32 caractères ?
:::

:::details Solutions
1. 20 = `0001 0100` → inversé `1110 1011` → +1 = **`1110 1100`** (`0xEC`).
2. Signé : −128 + 1 = **−127**. Non signé : 128 + 1 = **129**.
3. 130 = `1000 0010` → −128 + 2 = **−126**.
4. Un `int` fait 32 bits, et pour un négatif le bit de poids fort est à 1 : `11111111111111111111111111111011`. Il n'y a donc aucun zéro de tête à supprimer.
:::
