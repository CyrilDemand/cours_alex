## Pourquoi découper un réseau ?

Le département informatique reçoit le réseau `192.168.10.0/24` : 254 adresses. On pourrait mettre toutes les machines dedans : salles de TP, bureaux des enseignants, secrétariat, serveurs. Mais :

- un broadcast (une requête ARP, par exemple) envoyé par un PC de TP arriverait sur **toutes** les machines, y compris les serveurs ;
- un étudiant pourrait joindre directement le PC du secrétariat, sans passer par aucun filtre ;
- en cas de panne ou de virus, tout le monde est touché.

On préfère **découper** le /24 en plusieurs petits réseaux, les **sous-réseaux**, reliés par un routeur qui peut filtrer ce qui passe de l'un à l'autre.

:::definition Sous-réseau
Un **sous-réseau** est un morceau d'un réseau plus grand, obtenu en **allongeant le masque** : on prend des bits de la partie hôte pour numéroter les sous-réseaux.
:::

## Emprunter des bits à la partie hôte

Dans `192.168.10.0/24`, les 8 derniers bits sont pour les hôtes. Si on en « emprunte » 2 pour numéroter des sous-réseaux, le masque passe à `/26` :

```text
/24 : 11000000.10101000.00001010.|00000000      1 réseau, 8 bits d'hôte
/26 : 11000000.10101000.00001010.SS|000000      SS = n° de sous-réseau, 6 bits d'hôte
```

Avec 2 bits, on numérote 2² = **4** sous-réseaux (`00`, `01`, `10`, `11`), de 2⁶ − 2 = **62** hôtes chacun.

| Bits empruntés | Nouveau préfixe | Sous-réseaux | Hôtes par sous-réseau |
|---:|:---:|---:|---:|
| 1 | /25 | 2 | 126 |
| 2 | /26 | 4 | 62 |
| 3 | /27 | 8 | 30 |
| 4 | /28 | 16 | 14 |
| 5 | /29 | 32 | 6 |
| 6 | /30 | 64 | 2 |

Le compromis est toujours le même : **plus de sous-réseaux = moins d'hôtes dans chacun**.

## Découper un /24 en 4

Nombre magique de `/26` : 256 − 192 = **64**. Les sous-réseaux avancent de 64 en 64 :

| N° | Bits SS | Sous-réseau | Hôtes | Broadcast |
|---:|:---:|---|---|---|
| 0 | `00` | 192.168.10.0/26 | .1 à .62 | 192.168.10.63 |
| 1 | `01` | 192.168.10.64/26 | .65 à .126 | 192.168.10.127 |
| 2 | `10` | 192.168.10.128/26 | .129 à .190 | 192.168.10.191 |
| 3 | `11` | 192.168.10.192/26 | .193 à .254 | 192.168.10.255 |

Vérifie : le broadcast d'un sous-réseau est **juste avant** l'adresse du suivant, et le dernier broadcast est celui du /24 d'origine.

:::example Découper en 8
En `/27` (3 bits empruntés, nombre magique 32) : 192.168.10.0, .32, .64, .96, .128, .160, .192, .224, de 30 hôtes chacun. Le sous-réseau 192.168.10.96/27 va de .97 à .126, broadcast .127.
:::

## Choisir le bon masque

Deux questions possibles en exercice :

1. **« Il me faut N sous-réseaux »** : cherche le plus petit `b` tel que 2ᵇ ≥ N. Nouveau préfixe = ancien + b.
2. **« Il me faut H hôtes par sous-réseau »** : cherche le plus petit `h` tel que 2ʰ − 2 ≥ H. Nouveau préfixe = 32 − h.

| Hôtes voulus (passerelle comprise) | Bits d'hôte | Préfixe | Hôtes possibles |
|---:|---:|:---:|---:|
| 2 | 2 | /30 | 2 |
| 5 | 3 | /29 | 6 |
| 30 | 5 | /27 | 30 |
| 31 | 6 | /26 | 62 |
| 62 | 6 | /26 | 62 |
| 63 | 7 | /25 | 126 |
| 500 | 9 | /23 | 510 |
| 1 000 | 10 | /22 | 1 022 |

:::warning N'oublie pas la passerelle
Le routeur a lui aussi une adresse dans chaque sous-réseau. « 30 PC dans la salle » = 31 adresses avec la passerelle : un /27 (30 hôtes) ne suffit plus, il faut un /26.
:::

## VLSM : des sous-réseaux de tailles différentes

Découper en parts égales gaspille des adresses : la direction (20 machines) n'a pas besoin d'autant de place que les salles de TP (100 machines). Le **VLSM** (*Variable Length Subnet Mask*) donne à chaque sous-réseau **son propre masque**.

:::definition VLSM
Découpage d'un réseau en sous-réseaux de **tailles différentes**, chacun avec le masque adapté à son nombre d'hôtes.
:::

Exemple : on dispose de `192.168.20.0/24` pour :

- Info : 100 hôtes ;
- Compta : 50 hôtes ;
- Direction : 20 hôtes ;
- une liaison entre deux routeurs : 2 hôtes.

La méthode : **du plus grand au plus petit**, et chaque sous-réseau commence juste après le broadcast du précédent.

| Besoin | Hôtes | Préfixe | Sous-réseau | Masque | Plage d'hôtes | Broadcast |
|---|---:|:---:|---|---|---|---|
| Info | 100 | /25 (126) | 192.168.20.0/25 | 255.255.255.128 | .1 à .126 | .127 |
| Compta | 50 | /26 (62) | 192.168.20.128/26 | 255.255.255.192 | .129 à .190 | .191 |
| Direction | 20 | /27 (30) | 192.168.20.192/27 | 255.255.255.224 | .193 à .222 | .223 |
| Liaison | 2 | /30 (2) | 192.168.20.224/30 | 255.255.255.252 | .225 à .226 | .227 |

Il reste de la place libre à partir de 192.168.20.228 pour des besoins futurs.

:::tip Pourquoi du plus grand au plus petit ?
Un sous-réseau doit **commencer sur un multiple de sa taille** (un /26 commence à .0, .64, .128 ou .192). En plaçant les gros d'abord, ils tombent toujours bien alignés et on ne crée pas de trous.
:::

## Le plan d'adressage

Le **plan d'adressage** est le document qui dit quelle adresse va où. Il évite les conflits (deux machines avec la même IP) et aide au dépannage. On y note, pour chaque sous-réseau : son adresse, son masque, sa passerelle, la plage donnée par le DHCP, les adresses fixes.

Le plan du labo, par exemple :

| Réseau | Passerelle | Adresses fixes | Usage |
|---|---|---|---|
| 192.168.1.0/24 | 192.168.1.254 | `serveur` .20 | réseau local (postes et serveurs) |
| 10.0.0.0/24 | 10.0.0.254 | `distant` .5 | réseau « de l'autre côté » |

:::tip Conventions courantes
- La passerelle prend la **première** (.1) ou la **dernière** (.254) adresse du réseau. Choisis une convention et garde-la partout.
- Les serveurs et imprimantes ont des adresses **fixes**, en début de plage.
- Les postes reçoivent leur adresse par [DHCP](/cours/reseaux/04-services-securite/02-dhcp), dans une plage à part (par exemple .100 à .200).
:::

### Le regroupement de routes

L'opération inverse du découpage sert aux routeurs : quatre réseaux voisins `192.168.0.0/24`, `192.168.1.0/24`, `192.168.2.0/24` et `192.168.3.0/24` peuvent être annoncés par **une seule** route `192.168.0.0/22` (on raccourcit le masque de 2 bits). C'est l'**agrégation** (ou résumé) de routes ; elle allège les tables de routage d'Internet.

## TP

:::labo TP : sous-réseaux
On va constater sur `labo` ce qui se passe avec un mauvais masque.

- [ ] Écris dans `/home/etudiant/masque26.txt` le masque en décimal pointé d'un `/26` | [ "$(tr -d ' \n' < /home/etudiant/masque26.txt)" = 255.255.255.192 ]
- [ ] Écris dans `/home/etudiant/reseau28.txt` l'adresse réseau puis, sur la ligne suivante, le broadcast de `192.168.1.10/28` | [ "$(sed -n 1p /home/etudiant/reseau28.txt | tr -d ' ')" = 192.168.1.0 ] && [ "$(sed -n 2p /home/etudiant/reseau28.txt | tr -d ' ')" = 192.168.1.15 ]
- [ ] Passe `labo` en `/28` : `sudo ip addr del 192.168.1.10/24 dev eth0` puis `sudo ip addr add 192.168.1.10/28 dev eth0`. Lance `ping -c 1 serveur` et recopie le message d'erreur dans `/home/etudiant/erreur28.txt` | grep -q 'Network is unreachable' /home/etudiant/erreur28.txt
- [ ] Remets l'adresse `192.168.1.10/24` et la route par défaut (`sudo ip route add default via 192.168.1.254`) : `ping serveur` et `ping distant` doivent remarcher | test -f /home/etudiant/erreur28.txt && ip -4 addr show eth0 | grep -q 'inet 192.168.1.10/24' && ping -c 1 -W 1 192.168.1.20 && ping -c 1 -W 1 10.0.0.5
:::

## QCM

:::quiz Teste-toi
? On découpe un /24 en sous-réseaux /27. Combien en obtient-on ?
- [ ] 4
- [x] 8
- [ ] 27
> 27 − 24 = 3 bits empruntés : 2³ = 8 sous-réseaux.

? Combien d'hôtes dans chaque sous-réseau /27 ?
- [ ] 32
- [x] 30
- [ ] 62
> 5 bits d'hôte : 2⁵ − 2 = 30.

? Quelle est l'adresse du 3ᵉ sous-réseau /26 de 192.168.10.0/24 (en comptant à partir du premier) ?
- [ ] 192.168.10.64
- [x] 192.168.10.128
- [ ] 192.168.10.192
> 0, 64, 128, 192 : le 3ᵉ commence à .128.

? Une salle compte 30 PC plus la passerelle. Quel préfixe choisir ?
- [ ] /27
- [x] /26
- [ ] /28
> 31 adresses nécessaires ; /27 n'en offre que 30. Il faut un /26 (62).

? En VLSM, dans quel ordre place-t-on les sous-réseaux ?
- [ ] Par ordre alphabétique
- [ ] Du plus petit au plus grand
- [x] Du plus grand au plus petit
> Les gros blocs restent ainsi alignés sur un multiple de leur taille.

? Quel préfixe pour une liaison point à point entre deux routeurs (2 adresses) ?
- [x] /30
- [ ] /32
- [ ] /29
> /30 : 4 adresses dont 2 utilisables.

? Quelle route unique résume 192.168.0.0/24 à 192.168.3.0/24 ?
- [ ] 192.168.0.0/16
- [x] 192.168.0.0/22
- [ ] 192.168.0.0/23
> 4 réseaux /24 = 2 bits de moins : /22. Un /23 n'en couvre que deux.
:::

## Exercices

:::exercise
1. Découpe `192.168.10.0/24` en 8 sous-réseaux. Donne pour chacun l'adresse, la plage d'hôtes et le broadcast.
2. Découpe `172.16.0.0/16` en 16 sous-réseaux de même taille. Quel est le nouveau masque ? Donne les trois premiers sous-réseaux et le dernier, avec son broadcast.
3. Quel préfixe minimal faut-il pour 5 hôtes ? 62 hôtes ? 63 hôtes ? 1 000 hôtes ?
4. À quel sous-réseau appartient `192.168.10.77/26` ? Et `192.168.10.200/27` ? Donne le broadcast de chacun.
5. VLSM. Une PME dispose de `10.0.0.0/24`. Besoins : Dev 60 hôtes, Commercial 28 hôtes, Direction 12 hôtes, et deux liaisons entre routeurs (2 hôtes chacune). Fais le plan d'adressage (sous-réseau, masque, plage, broadcast). À partir de quelle adresse reste-t-il de la place ?
6. Une entreprise a `10.10.0.0/16` et veut un /24 par étage. Combien d'étages peut-elle couvrir ? Quel est le réseau du 6ᵉ étage si on numérote à partir de 10.10.0.0/24 ?
:::

:::details Solutions
1. Préfixe /27, nombre magique 32 :

   | Sous-réseau | Hôtes | Broadcast |
   |---|---|---|
   | 192.168.10.0/27 | .1 à .30 | .31 |
   | 192.168.10.32/27 | .33 à .62 | .63 |
   | 192.168.10.64/27 | .65 à .94 | .95 |
   | 192.168.10.96/27 | .97 à .126 | .127 |
   | 192.168.10.128/27 | .129 à .158 | .159 |
   | 192.168.10.160/27 | .161 à .190 | .191 |
   | 192.168.10.192/27 | .193 à .222 | .223 |
   | 192.168.10.224/27 | .225 à .254 | .255 |
2. 16 = 2⁴ : 4 bits empruntés, **/20** = `255.255.240.0`. Nombre magique 16 dans le 3ᵉ octet : `172.16.0.0/20`, `172.16.16.0/20`, `172.16.32.0/20`… et le dernier `172.16.240.0/20`, broadcast `172.16.255.255`.
3. 5 hôtes : 2³ − 2 = 6 → **/29**. 62 hôtes : 2⁶ − 2 = 62 → **/26**. 63 hôtes : il faut 7 bits (126) → **/25**. 1 000 hôtes : 2¹⁰ − 2 = 1 022 → **/22**.
4. `192.168.10.77/26` : nombre magique 64, 77 est entre 64 et 128 → réseau `192.168.10.64/26`, broadcast `192.168.10.127`. `192.168.10.200/27` : nombre magique 32, 200 est entre 192 et 224 → réseau `192.168.10.192/27`, broadcast `192.168.10.223`.
5. Du plus grand au plus petit :

   | Besoin | Sous-réseau | Masque | Plage | Broadcast |
   |---|---|---|---|---|
   | Dev (60) | 10.0.0.0/26 | 255.255.255.192 | .1 à .62 | .63 |
   | Commercial (28) | 10.0.0.64/27 | 255.255.255.224 | .65 à .94 | .95 |
   | Direction (12) | 10.0.0.96/28 | 255.255.255.240 | .97 à .110 | .111 |
   | Liaison 1 | 10.0.0.112/30 | 255.255.255.252 | .113 à .114 | .115 |
   | Liaison 2 | 10.0.0.116/30 | 255.255.255.252 | .117 à .118 | .119 |

   Il reste de la place à partir de `10.0.0.120`.
6. De /16 à /24 : 8 bits empruntés, 2⁸ = **256** étages. Le 1ᵉʳ étage a 10.10.0.0/24, le 6ᵉ a **10.10.5.0/24**.
:::
