## Un nombre, plusieurs octets

Un octet contient 8 bits, mais un `int` en fait 32 : il occupe **4 octets** consécutifs en mémoire, ou dans un fichier. Question : dans quel **ordre** range-t-on ces 4 octets ?

Prenons `0x12345678`. Ses octets sont `12`, `34`, `56` et `78`. `12` est l'octet de poids fort, `78` celui de poids faible.

:::definition Boutisme (endianness)
Le **boutisme** est l'ordre dans lequel les octets d'un nombre sont rangés en mémoire.
- **Gros-boutiste** (*big-endian*) : l'octet de **poids fort** d'abord.
- **Petit-boutiste** (*little-endian*) : l'octet de **poids faible** d'abord.
:::

| Adresse | +0 | +1 | +2 | +3 |
|---|:---:|:---:|:---:|:---:|
| Big-endian | `12` | `34` | `56` | `78` |
| Little-endian | `78` | `56` | `34` | `12` |

:::tip Moyen mnémotechnique
En big-endian, on lit les octets dans le même ordre qu'on écrit le nombre. En little-endian, on commence par « le petit bout ».
:::

## Qui utilise quoi ?

| Système | Boutisme |
|---|---|
| Processeurs x86 / x86-64 (Intel, AMD) | Little-endian |
| ARM (téléphones, Mac M1+, Raspberry Pi) | Little-endian (en pratique) |
| Réseau (en-têtes TCP/IP) | Big-endian, appelé « ordre réseau » |
| Fichiers Java `.class`, PNG, JPEG | Big-endian |
| Fichiers BMP, ZIP, ELF x86 | Little-endian |

Pour connaître le boutisme de ta machine :

```bash
lscpu | grep -i "byte order"
# Byte Order:   Little Endian
```

## Le voir dans un fichier

Écrivons l'entier 1000 (`0x000003E8`) sur 4 octets, comme le ferait un programme C sur un PC :

```bash
python3 -c "import struct,sys; sys.stdout.buffer.write(struct.pack('<I', 1000))" > n.bin
od -A x -t x1 n.bin
```

```text
000000 e8 03 00 00
000004
```

Les octets sont bien **à l'envers** : `e8` (poids faible) en premier. Si on demande à `od` de lire des entiers de 4 octets, il remet l'ordre pour nous, selon le boutisme de la machine :

```text
$ od -A x -t x4 n.bin
000000 000003e8
$ od -A x -t d4 n.bin
000000        1000
```

:::warning Le piège de hexdump sans -C
C'est exactement ce qui se passe avec `hexdump` sans option : il affiche des mots de 2 octets **lus en little-endian**, donc chaque paire d'octets apparaît inversée. Avec `hexdump -C` ou `xxd`, on voit les octets dans l'ordre réel du fichier.
:::

## Pourquoi c'est important

- **Lire un format binaire** (image, son, exécutable) : il faut savoir dans quel ordre en sont rangés les nombres.
- **Réseau** : un PC (little-endian) qui envoie un port ou une adresse IP doit les convertir en ordre réseau (big-endian). En C, on utilise `htons()` et `htonl()`.
- **Le texte UTF-8 n'est pas concerné** : il est lu octet par octet. UTF-16, lui, l'est, d'où ses variantes UTF-16LE et UTF-16BE, et son BOM `FF FE` ou `FE FF`.

:::details Et en Java ?
La JVM cache le boutisme : un `int` se manipule comme un nombre, jamais comme 4 octets. Le problème revient quand on lit ou écrit des octets bruts. `DataOutputStream` écrit en big-endian, et `ByteBuffer` permet de choisir :

```java
ByteBuffer buf = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN);
buf.putInt(1000);
// buf contient e8 03 00 00
```
:::

## Exercices

:::exercise
1. Comment est rangé l'entier 32 bits `0xCAFEBABE` en little-endian ? Et en big-endian ?
2. Un fichier contient les octets `2C 01 00 00`. On sait qu'il s'agit d'un entier 32 bits little-endian. Quelle est sa valeur en décimal ?
3. Les fichiers `.class` de Java commencent par `CA FE BA BE`. Ce nombre magique est-il stocké en big ou en little-endian ?
:::

:::details Solutions
1. Little-endian : `BE BA FE CA`. Big-endian : `CA FE BA BE`.
2. On remet dans l'ordre : `0x0000012C` = 256 + 44 = **300**.
3. **Big-endian** : on lit `CAFEBABE` dans l'ordre naturel. Le format `.class` est entièrement big-endian.
:::
