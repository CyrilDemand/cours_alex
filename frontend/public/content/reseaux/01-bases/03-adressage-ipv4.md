## L'adresse de ta machine

Dans le labo, tape :

```bash
ip -4 -br a
```

```text
lo               UNKNOWN        127.0.0.1/8
eth0@if3         UP             192.168.1.10/24
```

(`-4` : seulement IPv4 ; `-br` : *brief*, une ligne par interface ; `a` : *address*.)

Ta carte `eth0` a l'adresse **192.168.1.10**, suivie de **/24**. Cette leçon explique ces deux morceaux. L'adresse MAC de la [leçon précédente](/cours/reseaux/01-bases/02-ethernet-mac) ne sert que sur le réseau local ; l'adresse **IP** (*Internet Protocol*), elle, permet de joindre une machine **n'importe où**, à travers les routeurs.

## Une adresse IPv4, c'est 32 bits

Une adresse IPv4 est un nombre de **32 bits**, découpé en 4 octets. On écrit chaque octet en décimal (de 0 à 255), séparés par des points : c'est la **notation décimale pointée**.

```text
  192      .  168      .  1        .  10
  11000000 .  10101000 .  00000001 .  00001010
```

Si la conversion décimal → binaire ne te paraît pas évidente, revois [Bits, octets et binaire](/cours/architecture-ordinateurs/01-representation/01-bits-octets) : en réseau, tu vas en faire tout le temps.

:::tip Les poids d'un octet
Pour convertir vite, garde en tête les poids des 8 bits : `128 64 32 16 8 4 2 1`. Exemple : 200 = 128 + 64 + 8 → `11001000`.
:::

## Partie réseau et partie hôte

Une adresse IP a deux morceaux, comme une adresse postale :

- la **partie réseau** : la rue (tous les voisins ont la même) ;
- la **partie hôte** : le numéro dans la rue (unique pour chaque machine).

Le **/24** dit où est la coupure : les **24 premiers bits** sont la partie réseau, les 8 derniers la partie hôte.

```text
192.168.1.10/24
11000000.10101000.00000001 . 00001010
└──── réseau (24 bits) ────┘   └ hôte ┘
```

Toutes les machines dont l'adresse commence par `192.168.1.` sont sur le même réseau que `labo` : `serveur` (192.168.1.20), `routeur` (192.168.1.254). Elles se parlent **directement**, à travers le switch. Pour toute autre adresse, `labo` doit passer par le routeur.

## Le masque de sous-réseau

L'autre façon d'écrire la coupure est le **masque** : 32 bits, avec des **1 sur la partie réseau** et des **0 sur la partie hôte**.

```text
/24  =  11111111.11111111.11111111.00000000  =  255.255.255.0
/20  =  11111111.11111111.11110000.00000000  =  255.255.240.0
```

:::definition Masque et notation CIDR
Le **masque** indique quels bits de l'adresse forment la partie réseau. La notation **CIDR** (*Classless Inter-Domain Routing*) l'écrit en abrégé : `/n` = « les n premiers bits sont à 1 ». `192.168.1.10/24` et `192.168.1.10` avec le masque `255.255.255.0` disent la même chose.
:::

Un octet de masque ne peut prendre que 9 valeurs (des 1 à gauche, puis des 0) :

| Bits à 1 | Binaire | Décimal |
|---:|:---:|---:|
| 0 | `00000000` | 0 |
| 1 | `10000000` | 128 |
| 2 | `11000000` | 192 |
| 3 | `11100000` | 224 |
| 4 | `11110000` | 240 |
| 5 | `11111000` | 248 |
| 6 | `11111100` | 252 |
| 7 | `11111110` | 254 |
| 8 | `11111111` | 255 |

## Calculer l'adresse réseau et le broadcast

Pour chaque réseau, deux adresses sont réservées :

- l'**adresse réseau** : partie hôte **à 0**. Elle désigne le réseau lui-même (dans une table de routage, par exemple) ;
- l'**adresse de broadcast** : partie hôte **à 1**. Un paquet envoyé à cette adresse est reçu par toutes les machines du réseau.

Les machines prennent les adresses **entre les deux**.

### Le cas simple : /24

Avec `/24`, la coupure tombe pile entre deux octets : on lit le résultat directement.

| | 192.168.1.10/24 |
|---|---|
| Adresse réseau | 192.168.1.**0** |
| Première adresse d'hôte | 192.168.1.**1** |
| Dernière adresse d'hôte | 192.168.1.**254** |
| Broadcast | 192.168.1.**255** |
| Nombre d'hôtes | 2⁸ − 2 = **254** |

### Le cas général : 172.16.45.200/20

Ici, la coupure est **au milieu** du 3ᵉ octet. On passe en binaire. L'adresse réseau est un **ET logique** bit à bit entre l'adresse et le masque (1 ET 1 = 1, sinon 0) :

```text
Adresse    172.16.45.200   10101100.00010000.0010|1101.11001000
Masque /20 255.255.240.0   11111111.11111111.1111|0000.00000000
                           ─────────────────────────────────────
Réseau     (hôte à 0)      10101100.00010000.0010|0000.00000000  = 172.16.32.0
Broadcast  (hôte à 1)      10101100.00010000.0010|1111.11111111  = 172.16.47.255
```

- Premier hôte : 172.16.32.1 ; dernier hôte : 172.16.47.254.
- Bits d'hôte : 32 − 20 = 12, donc 2¹² − 2 = **4 094** hôtes.

:::definition Nombre d'hôtes
Avec un préfixe `/n`, il reste `32 − n` bits pour les hôtes : **2⁽³²⁻ⁿ⁾ − 2** adresses utilisables (on retire l'adresse réseau et le broadcast).
:::

:::tip La méthode du « nombre magique »
Sans tout passer en binaire : dans l'octet où tombe la coupure, calcule **256 − valeur du masque**. Pour `/20`, l'octet vaut 240, donc 256 − 240 = **16**. Les réseaux avancent de 16 en 16 dans le 3ᵉ octet : 0, 16, 32, 48… 45 est entre 32 et 48 : le réseau est 172.16.**32**.0 et le broadcast est juste avant le suivant : 172.16.**47**.255.
:::

### Vérifier avec ipcalc

Le labo a `ipcalc`, qui fait le calcul pour toi (`-n` réseau, `-b` broadcast, `-m` masque, `-p` préfixe) :

```bash
ipcalc -nbm 172.16.45.200/20
```

```text
NETMASK=255.255.240.0
BROADCAST=172.16.47.255
NETWORK=172.16.32.0
```

Et pour retrouver le préfixe d'un masque :

```bash
ipcalc -p 192.168.1.10 255.255.255.192
```

```text
PREFIX=26
```

:::note Sur une vraie Debian
L'`ipcalc` du labo est celui de BusyBox (sortie courte `CLE=valeur`). Sur Debian, `sudo apt install ipcalc` installe une autre version, plus bavarde, qui affiche aussi le binaire, le premier et le dernier hôte. En Python, le module `ipaddress` fait les mêmes calculs : `ipaddress.ip_interface('172.16.45.200/20').network`. Fais d'abord le calcul à la main : c'est ce qu'on te demandera en contrôle.
:::

## Même réseau ou pas ?

Avant chaque envoi, une machine se pose une question : « le destinataire est-il sur **mon** réseau ? ». Elle applique **son** masque à l'adresse du destinataire et compare avec sa propre adresse réseau.

| Destination | Destination ET 255.255.255.0 | = 192.168.1.0 ? | Envoi |
|---|---|:---:|---|
| 192.168.1.20 (`serveur`) | 192.168.1.0 | oui | directement (ARP sur 192.168.1.20) |
| 10.0.0.5 (`distant`) | 10.0.0.0 | non | au routeur (ARP sur 192.168.1.254) |

:::warning Le masque doit être le même partout
Si `labo` passe en `/28` (réseau 192.168.1.0 à 192.168.1.15), il croit que `serveur` (192.168.1.20) est sur un autre réseau. Et comme le routeur (192.168.1.254) n'est plus sur « son » réseau non plus, il ne sait plus du tout l'atteindre : `ping: sendto: Network is unreachable`. Un masque faux est une panne classique.
:::

## Les adresses particulières

| Plage | Usage |
|---|---|
| `10.0.0.0/8` | **privée** (réseaux locaux) |
| `172.16.0.0/12` (172.16.0.0 à 172.31.255.255) | **privée** |
| `192.168.0.0/16` | **privée** (les box Internet) |
| `127.0.0.0/8` | **boucle locale** (*loopback*) : `127.0.0.1` = la machine elle-même |
| `169.254.0.0/16` | adresse auto-attribuée quand le DHCP ne répond pas (APIPA) |
| `0.0.0.0` | « aucune adresse » / « toutes les adresses » selon le contexte |
| `255.255.255.255` | broadcast sur le réseau local, quel qu'il soit |

:::definition Adresse privée, adresse publique
Une adresse **privée** (RFC 1918) peut être utilisée librement dans n'importe quel réseau local, mais elle n'est **pas routée sur Internet**. Une adresse **publique** est unique au monde, attribuée par un organisme (en Europe, le RIPE NCC). Pour sortir sur Internet avec une adresse privée, il faut le [NAT](/cours/reseaux/03-routage/03-nat).
:::

:::info Les classes A, B, C (historique)
Avant 1993, la taille du réseau dépendait du premier octet : **classe A** (1 à 126, masque /8), **B** (128 à 191, /16), **C** (192 à 223, /24). Ce système gaspillait énormément d'adresses ; le CIDR l'a remplacé. Tu croiseras encore le vocabulaire : « une classe C » désigne souvent un /24. `ipcalc -m 10.1.2.3` répond d'ailleurs encore `NETMASK=255.0.0.0`, le masque de la classe A.
:::

## Ajouter une adresse à une interface

Une interface peut avoir plusieurs adresses. `ip addr add` en ajoute une (il faut être root) :

```bash
sudo ip addr add 192.168.1.11/24 dev eth0
ip -br a show eth0
```

```text
eth0@if3         UP             192.168.1.10/24 192.168.1.11/24 fd00:1::10/64 fe80::ff:fe00:110/64
```

`ip addr del` la retire (même syntaxe).

:::warning Changements temporaires
Les commandes `ip` modifient la configuration **en mémoire** : tout est perdu au redémarrage. Sur une Debian, la configuration permanente est dans `/etc/network/interfaces` (ou gérée par NetworkManager sur un poste de bureau). Et attention : supprimer l'adresse principale d'une interface supprime aussi les routes qui en dépendent, dont la route par défaut.
:::

## TP

:::labo TP : adresses IPv4
- [ ] Ajoute l'adresse `192.168.1.11/24` à l'interface `eth0` de `labo` (`serveur` doit pouvoir la pinguer) | ip -4 addr show eth0 | grep -q 'inet 192.168.1.11/24' && dans serveur ping -c 1 -W 1 192.168.1.11
- [ ] Calcule à la main l'adresse réseau de `172.16.45.200/20` et écris-la dans `/home/etudiant/reseau.txt` | [ "$(tr -d ' \n' < /home/etudiant/reseau.txt)" = 172.16.32.0 ]
- [ ] Écris l'adresse de broadcast de `10.45.67.89/12` dans `/home/etudiant/broadcast.txt` (vérifie ensuite avec `ipcalc`) | [ "$(tr -d ' \n' < /home/etudiant/broadcast.txt)" = 10.47.255.255 ]
:::

## QCM

:::quiz Teste-toi
? Combien de bits contient une adresse IPv4 ?
- [x] 32
- [ ] 48
- [ ] 64
> 4 octets de 8 bits.

? Quel masque correspond à `/26` ?
- [ ] 255.255.255.0
- [ ] 255.255.255.128
- [x] 255.255.255.192
- [ ] 255.255.255.224
> 26 bits à 1 : trois octets à 255, puis `11000000` = 192.

? Quelle est l'adresse réseau de `192.168.1.130/25` ?
- [ ] 192.168.1.0
- [x] 192.168.1.128
- [ ] 192.168.1.130
> Avec /25, le nombre magique est 128 : les réseaux sont 192.168.1.0 et 192.168.1.128. 130 est dans le second.

? Combien d'hôtes peut contenir un réseau `/28` ?
- [ ] 16
- [x] 14
- [ ] 28
> 32 − 28 = 4 bits d'hôte : 2⁴ − 2 = 14.

? Quelles adresses sont privées ? (plusieurs réponses)
- [x] 10.2.3.4
- [ ] 172.32.0.1
- [x] 172.20.0.1
- [x] 192.168.200.1
- [ ] 8.8.8.8
> 172.16.0.0/12 va de 172.16.0.0 à 172.31.255.255 : 172.32.0.1 est en dehors.

? À quoi sert l'adresse 127.0.0.1 ?
- [ ] À joindre la box
- [x] À désigner la machine elle-même
- [ ] À envoyer à tout le réseau
> C'est la boucle locale (*loopback*), interface `lo`.

? `labo` (192.168.1.10/24) envoie un paquet à 192.168.2.5. Que fait-il ?
- [ ] Il l'envoie directement, c'est presque la même adresse
- [x] Il l'envoie au routeur, car 192.168.2.5 n'est pas dans 192.168.1.0/24
- [ ] Il refuse d'envoyer
> 192.168.2.5 ET 255.255.255.0 = 192.168.2.0, différent de 192.168.1.0.
:::

## Exercices

:::exercise
1. Convertis en binaire : `192.168.1.10`, `200.100.50.25`. Convertis en décimal : `10101100.00010000.00101101.11001000`.
2. Donne le masque en décimal pointé de `/12`, `/20`, `/27`. Donne le préfixe CIDR de `255.255.255.224` et de `255.255.252.0`.
3. Pour chaque adresse, donne l'adresse réseau, le broadcast, la première et la dernière adresse d'hôte, et le nombre d'hôtes :
   - a. `192.168.1.10/24`
   - b. `10.45.67.89/12`
   - c. `200.100.50.25` avec le masque `255.255.255.240`
   - d. `192.168.10.77/26`
4. `192.168.1.100/26` et `192.168.1.130/26` sont-elles sur le même réseau ? Justifie en binaire.
5. Privée ou publique ? `10.2.3.4`, `172.15.0.1`, `172.20.0.1`, `192.168.200.1`, `8.8.8.8`. Que penses-tu d'une machine qui a l'adresse `169.254.1.1` ?
6. Un réseau doit accueillir 500 machines. Quel est le plus grand préfixe (le plus petit réseau) possible ?
7. Dans le labo, vérifie tes réponses de l'exercice 3 avec `ipcalc -nb`.
:::

:::details Solutions
1. `192.168.1.10` = `11000000.10101000.00000001.00001010` ; `200.100.50.25` = `11001000.01100100.00110010.00011001` ; `10101100.00010000.00101101.11001000` = `172.16.45.200`.
2. `/12` = `255.240.0.0` ; `/20` = `255.255.240.0` ; `/27` = `255.255.255.224`. `255.255.255.224` = `/27` ; `255.255.252.0` = 8 + 8 + 6 = `/22`.
3. | | Réseau | Broadcast | 1ᵉʳ hôte | Dernier hôte | Hôtes |
   |---|---|---|---|---|---:|
   | a. /24 | 192.168.1.0 | 192.168.1.255 | 192.168.1.1 | 192.168.1.254 | 254 |
   | b. /12 | 10.32.0.0 | 10.47.255.255 | 10.32.0.1 | 10.47.255.254 | 1 048 574 |
   | c. /28 | 200.100.50.16 | 200.100.50.31 | 200.100.50.17 | 200.100.50.30 | 14 |
   | d. /26 | 192.168.10.64 | 192.168.10.127 | 192.168.10.65 | 192.168.10.126 | 62 |

   Pour b : nombre magique 256 − 240 = 16 dans le 2ᵉ octet ; 45 est entre 32 et 48. Pour c : 256 − 240 = 16 dans le 4ᵉ octet ; 25 est entre 16 et 32. Pour d : 256 − 192 = 64 ; 77 est entre 64 et 128.
4. Non. Dernier octet : 100 = `01|100100` et 130 = `10|000010`. Les 2 premiers bits (ceux du masque dans cet octet) diffèrent : réseaux 192.168.1.64/26 et 192.168.1.128/26.
5. Privées : `10.2.3.4`, `172.20.0.1`, `192.168.200.1`. Publiques : `172.15.0.1` (juste avant 172.16.0.0/12), `8.8.8.8` (le DNS de Google). `169.254.1.1` est une adresse auto-attribuée : la machine n'a pas reçu de réponse du serveur DHCP, il faut vérifier le câble ou le DHCP.
6. Il faut 2⁽³²⁻ⁿ⁾ − 2 ≥ 500. 2⁸ − 2 = 254, trop peu ; 2⁹ − 2 = 510, suffisant. Donc 9 bits d'hôte : **/23**.
7. Par exemple, `ipcalc -nb 10.45.67.89/12` affiche `BROADCAST=10.47.255.255` et `NETWORK=10.32.0.0`.
:::
