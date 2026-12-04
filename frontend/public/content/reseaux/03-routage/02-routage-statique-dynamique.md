## L'aller ne suffit pas

Imagine que `distant` n'ait **aucune** route par défaut. Sa table ne contient que son réseau local :

```text
10.0.0.0/24 dev eth0 proto kernel scope link src 10.0.0.5
```

Depuis `labo`, `ping distant` :

```text
PING 10.0.0.5 (10.0.0.5): 56 data bytes

--- 10.0.0.5 ping statistics ---
1 packets transmitted, 0 packets received, 100% packet loss
```

Le paquet **aller** est bien arrivé : `labo` l'a confié à `routeur`, qui connaît 10.0.0.0/24. Mais `distant` doit répondre à 192.168.1.10, et il ne sait pas où est ce réseau. La réponse ne part jamais.

:::warning Toujours penser au retour
Une communication marche seulement si **chaque** machine du chemin sait aller vers la destination **et** si la destination sait revenir. « Le ping part mais rien ne revient » est souvent un problème de **route de retour**.
:::

## La route statique

Une **route statique** est une route ajoutée **à la main** par l'administrateur. Sur `distant`, il suffit de dire : « pour 192.168.1.0/24, passe par 10.0.0.254 » :

```bash
sudo ip route add 192.168.1.0/24 via 10.0.0.254
ip route
```

```text
10.0.0.0/24 dev eth0 proto kernel scope link src 10.0.0.5
192.168.1.0/24 via 10.0.0.254 dev eth0
```

Et le ping depuis `labo` remarche :

```text
PING 10.0.0.5 (10.0.0.5): 56 data bytes
64 bytes from 10.0.0.5: seq=0 ttl=63 time=3.146 ms

--- 10.0.0.5 ping statistics ---
1 packets transmitted, 1 packets received, 0% packet loss
round-trip min/avg/max = 3.146/3.146/3.146 ms
```

:::definition Route statique
Route écrite manuellement dans la table de routage. Elle ne change pas toute seule : si le lien tombe, elle reste là, et le trafic est perdu.
:::

### La syntaxe d'ip route

| Commande | Effet |
|---|---|
| `ip route add 10.0.0.0/24 via 192.168.1.254` | ajouter une route via une passerelle |
| `ip route add 10.0.0.0/24 dev eth1` | ajouter une route directement par une interface |
| `ip route add default via 192.168.1.254` | ajouter la route par défaut |
| `ip route del 10.0.0.0/24` | supprimer une route |
| `ip route replace 10.0.0.0/24 via 192.168.1.253` | remplacer une route (ou l'ajouter si elle n'existe pas) |
| `ip route get 10.0.0.5` | quelle route serait utilisée ? |

La passerelle doit être joignable **directement** (dans un réseau connecté), sinon `ip` refuse la route.

:::note Rendre la route permanente sur Debian
Comme pour les adresses, `ip route add` est perdu au redémarrage. Avec le fichier `/etc/network/interfaces` de Debian, on ajoute une ligne `up` sous l'interface :

```text
iface eth0 inet static
    address 10.0.0.5/24
    up ip route add 192.168.1.0/24 via 10.0.0.254
```
:::

### Un exemple à deux routeurs

```text
LAN A 192.168.1.0/24 ── R1 ──── 172.16.0.0/30 ──── R2 ── LAN B 192.168.2.0/24
                      .254    .1              .2    .254
```

- R1 connaît 192.168.1.0/24 et 172.16.0.0/30 (directement connectés). Il lui manque **LAN B** : `ip route add 192.168.2.0/24 via 172.16.0.2`.
- R2 connaît 192.168.2.0/24 et 172.16.0.0/30. Il lui manque **LAN A** : `ip route add 192.168.1.0/24 via 172.16.0.1`.
- Les PC de chaque LAN ont simplement leur routeur comme passerelle par défaut.

Le lien entre R1 et R2 est un /30 : 2 adresses utilisables, juste ce qu'il faut (voir [les sous-réseaux](/cours/reseaux/01-bases/04-sous-reseaux)).

:::note Sur un routeur Cisco
La même route statique s'écrit, en mode configuration, avec un **masque** au lieu du préfixe :

```text
R1(config)# ip route 192.168.2.0 255.255.255.0 172.16.0.2
```

Et `show ip route` affiche la table, avec une lettre devant chaque route : `C` (connectée), `S` (statique), `R` (RIP), `O` (OSPF), `B` (BGP).
:::

## Les limites du routage statique

Avec 2 routeurs, deux routes suffisent. Avec 50 routeurs et 200 réseaux, il faudrait écrire et **maintenir** des milliers de routes à la main. Et surtout, si un lien tombe, rien ne bascule automatiquement sur un chemin de secours.

| | Routage statique | Routage dynamique |
|---|---|---|
| Configuration | à la main, route par route | les routeurs s'échangent leurs routes |
| Panne d'un lien | rien ne change : trafic perdu | les routeurs recalculent un autre chemin |
| Charge | aucune | messages échangés en permanence, calculs |
| Usage | petits réseaux, route par défaut, liens uniques | réseaux d'entreprise, d'opérateur, Internet |

## Le routage dynamique

Avec un **protocole de routage dynamique**, chaque routeur annonce à ses voisins les réseaux qu'il connaît. De proche en proche, tous les routeurs apprennent toutes les routes. Si un lien tombe, l'information se propage et les tables se mettent à jour : c'est la **convergence**.

:::definition Métrique
Quand plusieurs chemins mènent au même réseau, le routeur choisit celui qui a la meilleure **métrique** : un « coût » calculé par le protocole (nombre de routeurs traversés, débit des liens…).
:::

### RIP : compter les sauts

**RIP** (*Routing Information Protocol*) est le plus simple. Toutes les 30 secondes, chaque routeur envoie **toute sa table** à ses voisins. La métrique est le **nombre de sauts** (de routeurs traversés). Au-delà de 15 sauts, un réseau est considéré comme injoignable.

On dit que RIP est à **vecteur de distance** : chaque routeur ne connaît que « la distance et la direction » vers chaque réseau, pas la carte complète.

Défauts : il est lent à converger, et il préfère un chemin à 2 sauts en liaison lente à un chemin à 3 sauts en fibre. On le voit surtout en TP.

### OSPF : la carte complète

**OSPF** (*Open Shortest Path First*) est **à état de liens** : chaque routeur diffuse l'état de ses liens (voisins, débit), si bien que tous les routeurs ont la **même carte** du réseau. Chacun calcule ensuite le plus court chemin avec l'algorithme de **Dijkstra**. La métrique est un **coût** qui dépend du débit des liens.

Il converge vite, n'envoie des mises à jour qu'en cas de changement, et découpe les grands réseaux en **zones** (*areas*). C'est le protocole classique en entreprise.

### BGP : le protocole d'Internet

Internet est fait de dizaines de milliers de **systèmes autonomes** (AS) : le réseau d'un opérateur, d'un hébergeur, d'une grande entreprise, chacun avec son numéro. **BGP** (*Border Gateway Protocol*) échange les routes **entre** AS. Il ne cherche pas le chemin le plus court mais applique des **politiques** : contrats commerciaux, préférences, filtrage.

Une erreur de configuration BGP peut couper une partie d'Internet : c'est arrivé à Facebook en octobre 2021, qui a disparu d'Internet pendant environ six heures.

| Protocole | Type | Métrique | Où |
|---|---|---|---|
| RIP | vecteur de distance | nombre de sauts (max 15) | petits réseaux, TP |
| OSPF | état de liens | coût (lié au débit) | réseau d'entreprise, d'opérateur |
| BGP | vecteur de chemin | politiques, chemin d'AS | entre opérateurs : Internet |

:::info IGP et EGP
RIP et OSPF sont des **IGP** (*Interior Gateway Protocols*) : ils routent **à l'intérieur** d'un AS. BGP est un **EGP** (*Exterior Gateway Protocol*) : il route **entre** AS. Tu les configureras sur des routeurs Cisco en R3.06 ; ici, retiens le principe.
:::

## TP

:::labo TP : route statique
@setup dans distant ip route del default
Au démarrage de ce TP, `distant` a perdu sa route par défaut.

- [ ] Depuis `labo`, lance `ping -c 1 -W 1 distant` et écris le pourcentage de perte (le nombre seul) dans `/home/etudiant/perte.txt` | [ "$(tr -d ' %\n' < /home/etudiant/perte.txt)" = 100 ]
- [ ] Sur `distant` (`machine distant`), ajoute **une route statique** vers le réseau de `labo` (pas une route par défaut) ; le ping doit remarcher | dans distant ip route | grep -q '^192.168.1.0/24 via 10.0.0.254' && ping -c 1 -W 1 10.0.0.5
- [ ] Écris dans `/home/etudiant/ttl.txt` la valeur du `ttl` affichée par `ping distant` | [ "$(tr -d ' \n' < /home/etudiant/ttl.txt)" = 63 ]
:::

## QCM

:::quiz Teste-toi
? Le ping vers une machine affiche `100% packet loss`, mais la machine reçoit bien les paquets. Quelle est la cause probable ?
- [ ] Le câble est débranché
- [x] La machine n'a pas de route pour répondre (route de retour)
- [ ] Le DNS ne marche pas
> L'aller fonctionne, pas le retour.

? Quelle commande ajoute une route vers 192.168.2.0/24 via 172.16.0.2 ?
- [ ] `ip route add 172.16.0.2 via 192.168.2.0/24`
- [x] `ip route add 192.168.2.0/24 via 172.16.0.2`
- [ ] `ip addr add 192.168.2.0/24 dev 172.16.0.2`
> Destination d'abord, passerelle ensuite.

? Quel est le principal défaut du routage statique ?
- [ ] Il est lent à chaque paquet
- [x] Il ne s'adapte pas automatiquement à une panne
- [ ] Il ne marche qu'en IPv6

? Quelle est la métrique de RIP ?
- [x] Le nombre de sauts
- [ ] Le débit des liens
- [ ] Le prix du lien
> Maximum 15 sauts ; 16 = injoignable.

? Quel protocole échange les routes entre les opérateurs d'Internet ?
- [ ] RIP
- [ ] OSPF
- [x] BGP

? Quel algorithme utilise OSPF pour calculer les meilleurs chemins ?
- [ ] Le tri à bulles
- [x] Dijkstra (plus court chemin)
- [ ] La recherche dichotomique
:::

## Exercices

:::exercise
1. Reprends le schéma à deux routeurs R1 / R2. Un PC du LAN A (192.168.1.10) pingue un PC du LAN B (192.168.2.20). Décris le trajet de la requête et de la réponse, en citant la route utilisée à chaque étape.
2. Dans ce même schéma, on oublie la route sur R2. Que se passe-t-il pour le ping ? Qu'affiche le PC de A ?
3. Ajoute un LAN C (192.168.3.0/24) derrière R2. Quelle route faut-il ajouter, et sur quel routeur ? Pourrait-on remplacer les routes de R1 par une seule route ?
4. Un chemin RIP passe par 2 routeurs reliés en ADSL (1 Mbit/s) ; un autre par 3 routeurs reliés en fibre (1 Gbit/s). Lequel RIP choisit-il ? Et OSPF ?
5. Écris la commande Cisco équivalente à `ip route add 10.10.0.0/16 via 192.168.1.253`.
:::

:::details Solutions
1. Le PC de A n'est pas sur 192.168.2.0/24 : il utilise sa **route par défaut** vers R1 (192.168.1.254). R1 utilise la route statique `192.168.2.0/24 via 172.16.0.2` vers R2. R2 a le LAN B **directement connecté** : il livre au PC. La réponse fait le chemin inverse : route par défaut du PC de B vers R2, route `192.168.1.0/24 via 172.16.0.1` sur R2, puis réseau connecté sur R1.
2. La requête arrive au PC de B, sa réponse arrive à R2… qui ne connaît pas 192.168.1.0/24 et n'a pas de route par défaut. Il jette la réponse (et renvoie un message ICMP « réseau injoignable » au PC de B). Le PC de A affiche `100% packet loss`.
3. Sur **R1** : `ip route add 192.168.3.0/24 via 172.16.0.2`. (R2 l'a en direct.) Comme tout ce qui n'est pas local à R1 passe par R2, on peut remplacer ses deux routes par une seule **route par défaut** : `ip route add default via 172.16.0.2`.
4. RIP compte les sauts : il prend le chemin à **2 routeurs**, en ADSL, le plus lent. OSPF calcule un coût lié au débit : il prend la **fibre**.
5. `ip route 10.10.0.0 255.255.0.0 192.168.1.253`.
:::
