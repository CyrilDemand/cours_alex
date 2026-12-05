## Comment labo trouve-t-il distant ?

`labo` (192.168.1.10) et `distant` (10.0.0.5) ne sont pas sur le même réseau. Pourtant, `ping distant` marche. Le paquet est passé par `routeur`. Mais comment `labo` savait-il qu'il fallait le lui confier ? Il a consulté sa **table de routage**.

```bash
ip route
```

```text
default via 192.168.1.254 dev eth0
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10
```

:::definition Table de routage
La **table de routage** est la liste des **routes** connues par une machine. Chaque route dit : « pour joindre tel réseau, envoie par telle interface, éventuellement via telle passerelle ». Toutes les machines en ont une, pas seulement les routeurs.
:::

## Lire une table de routage

### La route du réseau local

```text
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10
```

| Morceau | Signification |
|---|---|
| `192.168.1.0/24` | le réseau de destination |
| `dev eth0` | sortir par l'interface `eth0` |
| `proto kernel` | route ajoutée **automatiquement** par le noyau quand on a donné l'adresse 192.168.1.10/24 à `eth0` |
| `scope link` | les destinations sont **directement** joignables sur ce lien (pas de passerelle) |
| `src 192.168.1.10` | l'adresse source à utiliser |

C'est une route **directement connectée** : pour 192.168.1.20, `labo` fait une requête ARP et envoie la trame directement à `serveur`.

### La route par défaut

```text
default via 192.168.1.254 dev eth0
```

`default` (qu'on écrit aussi `0.0.0.0/0`) veut dire « **tout le reste** ». `via 192.168.1.254` : confie le paquet à cette machine, la **passerelle**.

:::definition Passerelle (gateway)
La **passerelle par défaut** est le routeur du réseau local auquel une machine envoie tous les paquets destinés à un **autre réseau**. Elle doit être sur le même réseau que la machine (sinon, impossible de lui envoyer une trame).
:::

Chez toi, la passerelle par défaut, c'est ta box Internet.

## Comment la route est choisie

Pour chaque paquet, la machine cherche dans sa table les routes qui **contiennent** l'adresse de destination, et elle prend **la plus précise**, celle qui a le **plus long préfixe**. C'est la règle du **plus long préfixe** (*longest prefix match*).

La route `default` (/0) contient toutes les adresses, mais c'est la moins précise : elle ne sert que si rien d'autre ne correspond.

`ip route get` demande au noyau quelle route il utiliserait :

```bash
ip route get 192.168.1.20
ip route get 10.0.0.5
```

```text
192.168.1.20 dev eth0 src 192.168.1.10 uid 1000
    cache
10.0.0.5 via 192.168.1.254 dev eth0 src 192.168.1.10 uid 1000
    cache
```

- vers `serveur` : directement (`dev eth0`, pas de `via`) ;
- vers `distant` : via le routeur.

:::example Plus long préfixe
Ajoutons deux routes (fictives) à `labo` :

```text
default via 192.168.1.254 dev eth0
10.0.0.0/8 via 192.168.1.253 dev eth0
10.1.0.0/16 via 192.168.1.252 dev eth0
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10
```

| Destination | Routes qui la contiennent | Gagnante | Envoi |
|---|---|---|---|
| 10.1.2.3 | default, 10.0.0.0/8, 10.1.0.0/16 | **/16** | via 192.168.1.252 |
| 10.2.3.4 | default, 10.0.0.0/8 | **/8** | via 192.168.1.253 |
| 8.8.8.8 | default | **/0** | via 192.168.1.254 |
| 192.168.1.77 | default, 192.168.1.0/24 | **/24** | directement |

C'est exactement ce que répond `ip route get` pour chacune de ces adresses.
:::

## Le routeur

Un routeur est une machine avec **plusieurs interfaces**, une par réseau, qui accepte de faire passer les paquets de l'une à l'autre. Sur `routeur` (`machine routeur`) :

```bash
ip -br a
ip route
```

```text
lo               UNKNOWN        127.0.0.1/8 ::1/128
eth0@if7         UP             192.168.1.254/24 fd00:1::fe/64 fe80::ff:fe00:1fe/64
eth1@if8         UP             10.0.0.254/24 fd00:2::fe/64 fe80::ff:fe00:2fe/64
10.0.0.0/24 dev eth1 proto kernel scope link src 10.0.0.254
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.254
```

Deux interfaces, deux réseaux directement connectés : `routeur` sait joindre les deux. Il n'a **pas** de route par défaut (il n'est relié à rien d'autre).

### ip_forward : autoriser le transit

Par défaut, Linux **refuse** de faire passer un paquet qui ne lui est pas destiné. Pour qu'une machine Linux route, il faut activer le **transfert IP** (*IP forwarding*) :

```bash
cat /proc/sys/net/ipv4/ip_forward
```

Sur `labo`, la réponse est `0` (un poste ne route pas). Sur `routeur`, elle est `1`. On change la valeur avec :

```bash
sudo sysctl -w net.ipv4.ip_forward=1
```

```text
net.ipv4.ip_forward = 1
```

:::warning Désactive-le et tout s'arrête
Si tu passes `ip_forward` à `0` sur `routeur`, `ping distant` depuis `labo` affiche `100% packet loss` : les paquets arrivent au routeur, qui les jette. Pour rendre le réglage permanent sur une Debian, on écrit `net.ipv4.ip_forward=1` dans un fichier de `/etc/sysctl.d/`.
:::

## Le TTL et traceroute

Chaque paquet IP porte un compteur, le **TTL** (*Time To Live*). Chaque routeur traversé retire 1. Arrivé à 0, le paquet est **détruit**, et le routeur renvoie à l'expéditeur un message ICMP « délai dépassé ». Ça évite qu'un paquet tourne indéfiniment si deux routeurs se renvoient la balle.

C'est pour ça que `ping serveur` affiche `ttl=64` et `ping distant` `ttl=63` : la réponse de `distant` a traversé un routeur.

:::definition ICMP
**ICMP** (*Internet Control Message Protocol*) est le protocole des messages de service d'IP : « destination injoignable », « délai dépassé », et aussi les messages de `ping` (*echo request* / *echo reply*).
:::

`traceroute` utilise le TTL pour découvrir le chemin : il envoie un paquet avec TTL = 1 (le premier routeur le détruit et se dénonce), puis TTL = 2, etc.

```bash
traceroute 10.0.0.5
```

```text
traceroute to 10.0.0.5 (10.0.0.5), 30 hops max, 38 byte packets
 1  routeur (192.168.1.254)  0.109 ms  0.105 ms  0.094 ms
 2  distant (10.0.0.5)  0.097 ms  0.085 ms  0.082 ms
```

Deux **sauts** (*hops*) : le routeur, puis la destination. Chaque saut est testé 3 fois (les 3 durées). `-n` affiche les adresses sans chercher les noms.

Vers une adresse que `routeur` ne sait pas joindre :

```bash
traceroute -n -w 1 -m 4 8.8.8.8
```

```text
traceroute to 8.8.8.8 (8.8.8.8), 4 hops max, 38 byte packets
 1  192.168.1.254  0.119 ms !N  0.090 ms !N  *
```

`!N` (*network unreachable*) : `routeur` répond qu'il n'a **aucune route** vers ce réseau. Une `*` est une réponse qui n'est pas arrivée dans le délai.

:::note Sur Windows et sur Debian
Sous Windows, la commande s'appelle `tracert`. Sur Debian, `traceroute` est dans le paquet du même nom ; `mtr` combine `ping` et `traceroute` en continu.
:::

## Sans route par défaut

Supprime la route par défaut de `labo` :

```bash
sudo ip route del default
ip route
ping -c 1 -W 1 10.0.0.5
```

```text
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10
PING 10.0.0.5 (10.0.0.5): 56 data bytes
ping: sendto: Network is unreachable
```

Le message vient de `labo` lui-même : aucune ligne de sa table ne contient 10.0.0.5, le paquet n'est même pas envoyé. Pour la remettre :

```bash
sudo ip route add default via 192.168.1.254
```

:::tip Méthode de dépannage
Quand « Internet ne marche pas », teste dans l'ordre, du plus proche au plus loin :
1. `ip -br a` : ai-je une adresse ?
2. `ip route` : ai-je une route par défaut ?
3. `ping` de la passerelle : le réseau local marche-t-il ?
4. `ping` d'une adresse IP lointaine : le routage marche-t-il ?
5. `ping` d'un **nom** : le [DNS](/cours/reseaux/04-services-securite/01-dns) marche-t-il ?
:::

:::note Les anciennes commandes
`route -n` (paquet `net-tools`) affiche la même table, présentée autrement :

```text
Kernel IP routing table
Destination     Gateway         Genmask         Flags Metric Ref    Use Iface
0.0.0.0         192.168.1.254   0.0.0.0         UG    0      0        0 eth0
192.168.1.0     0.0.0.0         255.255.255.0   U     0      0        0 eth0
```

`U` = route active, `G` = via une passerelle (*gateway*).
:::

## TP

:::labo TP : la table de routage
- [ ] Écris l'adresse de ta passerelle par défaut dans `/home/etudiant/passerelle.txt` | [ "$(tr -d ' \n' < /home/etudiant/passerelle.txt)" = 192.168.1.254 ]
- [ ] Avec `traceroute`, compte le nombre de sauts jusqu'à `distant` et écris ce nombre dans `/home/etudiant/sauts.txt` | [ "$(tr -d ' \n' < /home/etudiant/sauts.txt)" = 2 ]
- [ ] Supprime la route par défaut, lance `ping -c 1 8.8.8.8` et recopie le message d'erreur dans `/home/etudiant/erreur.txt` | grep -q 'Network is unreachable' /home/etudiant/erreur.txt
- [ ] Toujours sans route par défaut, ajoute une route vers `10.0.0.0/24` via le routeur : `distant` doit répondre au ping | ip route | grep -q '^10.0.0.0/24 via 192.168.1.254' && ping -c 1 -W 1 10.0.0.5
- [ ] Remets la route par défaut (garde aussi la route vers `10.0.0.0/24`) | ip route | grep -q '^default via 192.168.1.254' && ip route | grep -q '^10.0.0.0/24'
:::

## QCM

:::quiz Teste-toi
? Que signifie `default via 192.168.1.254` ?
- [ ] Seuls les paquets pour 192.168.1.254 passent par là
- [x] Tout ce qui n'a pas de route plus précise est envoyé à 192.168.1.254
- [ ] 192.168.1.254 est l'adresse de la machine
> `default` = 0.0.0.0/0, la route la moins précise.

? Une table contient `10.0.0.0/8 via A` et `10.1.0.0/16 via B`. Où part un paquet pour 10.1.5.5 ?
- [ ] Vers A
- [x] Vers B
- [ ] Vers la route par défaut
> Les deux routes conviennent ; la /16 est plus précise (plus long préfixe).

? Que fait un routeur quand le TTL d'un paquet tombe à 0 ?
- [ ] Il le remet à 64
- [x] Il détruit le paquet et prévient l'expéditeur par ICMP
- [ ] Il le renvoie à l'expéditeur
> C'est ce qui permet à `traceroute` de découvrir chaque saut.

? Sous Linux, quel réglage permet à une machine de faire passer des paquets d'une interface à une autre ?
- [x] `net.ipv4.ip_forward=1`
- [ ] `ip link set eth0 up`
- [ ] `ip neigh flush all`

? Tu n'as plus de route par défaut. `ping 8.8.8.8` répond :
- [x] `Network is unreachable`
- [ ] `Connection refused`
- [ ] `100% packet loss` après un long délai
> L'erreur est immédiate : aucune route ne correspond, le paquet ne part pas.

? Dans `traceroute`, que signifie `!N` ?
- [ ] La machine est éteinte
- [x] Le routeur indique qu'il n'a pas de route vers ce réseau
- [ ] Le nom n'a pas été trouvé
:::

## Exercices

:::exercise
1. Voici une table de routage :
   ```text
   default via 192.168.1.254 dev eth0
   10.0.0.0/8 via 192.168.1.253 dev eth0
   10.1.0.0/16 via 192.168.1.252 dev eth0
   192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10
   ```
   Par où part un paquet pour : a. `10.1.255.255` ; b. `10.0.0.5` ; c. `172.16.0.1` ; d. `192.168.1.200` ?
2. Un PC a l'adresse `192.168.5.20/24` et la passerelle `192.168.6.1`. Que se passe-t-il ? Pourquoi ?
3. Explique pourquoi `ping serveur` affiche `ttl=64` et `ping distant` `ttl=63`. Quelle valeur afficherait une machine située derrière 3 routeurs, si elle part de 64 ?
4. Dans le labo, passe `ip_forward` à 0 sur `routeur` (`machine routeur`, puis `sudo sysctl -w net.ipv4.ip_forward=0`). Que donnent `ping -c 2 -W 1 distant` et `traceroute -n -w 1 -m 3 distant` depuis `labo` ? Remets la valeur à 1.
5. Quelle est la différence entre le message `Network is unreachable` (immédiat) et un ping qui finit par `100% packet loss` ?
:::

:::details Solutions
1. a. `10.1.255.255` est dans 10.1.0.0/16 → via **192.168.1.252**. b. `10.0.0.5` est dans 10.0.0.0/8 mais pas dans 10.1.0.0/16 → via **192.168.1.253**. c. `172.16.0.1` : seule la route par défaut convient → via **192.168.1.254**. d. `192.168.1.200` : réseau local → **directement** par `eth0`. (Vérifié avec `ip route get` dans le labo, après avoir ajouté les deux routes.)
2. La passerelle `192.168.6.1` n'est pas dans le réseau du PC (192.168.5.0/24) : le PC ne peut pas lui envoyer de trame. Linux refuse d'ailleurs d'ajouter cette route : `ip route add default via 192.168.6.1` répond `RTNETLINK answers: Network is unreachable`. Il faut une passerelle dans 192.168.5.0/24.
3. Les deux machines envoient leur réponse avec un TTL de 64. Celle de `distant` traverse `routeur`, qui retire 1 : 63. Derrière 3 routeurs : 64 − 3 = **61**.
4. `ping` : `2 packets transmitted, 0 packets received, 100% packet loss`. `traceroute` : trois lignes `*  *  *` : `routeur` jette les paquets sans rien répondre. Remettre : `sudo sysctl -w net.ipv4.ip_forward=1`.
5. `Network is unreachable` : la machine **elle-même** n'a pas de route, le paquet ne part pas. `100% packet loss` : le paquet est parti, mais aucune réponse n'est revenue (machine éteinte, routeur qui ne transmet pas, pare-feu, ou pas de route **de retour**).
:::
