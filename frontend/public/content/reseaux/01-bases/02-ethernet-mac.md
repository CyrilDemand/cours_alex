## Parler à sa voisine

Dans une salle de TP, trente PC sont branchés sur le même boîtier : un **switch**. Quand ton PC envoie un fichier à l'imprimante de la salle, il n'a besoin ni de routeur ni d'Internet. Il lui faut juste un moyen de dire « ce message est pour **elle** » et pas pour les 29 autres.

C'est le rôle de la couche **liaison** (couche 2 d'OSI). Sur un réseau filaire, le protocole utilisé est presque toujours **Ethernet** (le Wi-Fi fonctionne sur le même principe).

## L'adresse MAC

Chaque carte réseau possède une adresse **MAC** (*Media Access Control*), qui l'identifie sur le réseau local.

```bash
ip link show eth0
```

```text
2: eth0@if3: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP mode DEFAULT group default qlen 1000
    link/ether 02:00:00:00:01:10 brd ff:ff:ff:ff:ff:ff link-netnsid 0
```

- `eth0` : le nom de l'**interface** (la carte réseau vue par Linux) ;
- `link/ether 02:00:00:00:01:10` : l'adresse MAC de `labo` ;
- `brd ff:ff:ff:ff:ff:ff` : l'adresse de **diffusion** (*broadcast*), qui veut dire « à tout le monde » ;
- `mtu 1500` : la taille maximale des données dans une trame, en octets.

La version courte, une ligne par interface :

```bash
ip -br link
```

```text
lo               UNKNOWN        00:00:00:00:00:00 <LOOPBACK,UP,LOWER_UP>
eth0@if3         UP             02:00:00:00:01:10 <BROADCAST,MULTICAST,UP,LOWER_UP>
```

:::definition Adresse MAC
Une **adresse MAC** fait **48 bits**, soit 6 octets, écrits en [hexadécimal](/cours/architecture-ordinateurs/01-representation/02-hexadecimal) et séparés par `:`. Exemple : `02:00:00:00:01:10`. Elle sert uniquement **sur le réseau local** : elle ne traverse pas les routeurs.
:::

:::note Sur une vraie Debian
Dans le labo, l'interface s'appelle `eth0@if3` : le `@if3` indique qu'il s'agit d'un câble virtuel (une paire *veth*) relié à l'interface n° 3 du switch. Sur un vrai PC sous Debian ou Ubuntu, tu verras plutôt `enp0s3` (carte filaire) ou `wlp2s0` (Wi-Fi).
:::

### Qui fabrique l'adresse ?

Normalement, l'adresse MAC est gravée dans la carte par son fabricant :

- les **3 premiers octets** identifient le fabricant (l'**OUI**, *Organizationally Unique Identifier*, attribué par l'IEEE) ;
- les **3 derniers** sont un numéro de série choisi par le fabricant.

Les adresses du labo commencent par `02`, et ce n'est pas un hasard. En binaire, `02` = `0000 0010` : le **deuxième bit de poids faible** du premier octet vaut 1. Ce bit veut dire « adresse **administrée localement** » : elle a été choisie par l'administrateur, pas par un fabricant. C'est ce qu'on fait pour les machines virtuelles.

| Bit du 1er octet | Vaut 0 | Vaut 1 |
|---|---|---|
| bit 0 (poids faible) | adresse **unicast** (une seule carte) | adresse **multicast** (un groupe) |
| bit 1 | adresse du fabricant (universelle) | adresse **locale**, choisie par l'admin |

`ff:ff:ff:ff:ff:ff` (48 bits à 1) est l'adresse de **broadcast** : toutes les cartes du réseau local lisent la trame.

## La trame Ethernet

Les données sont envoyées dans une **trame**. Ses champs, dans l'ordre :

| Champ | Taille | Rôle |
|---|---:|---|
| MAC destination | 6 octets | à qui est la trame |
| MAC source | 6 octets | qui l'envoie |
| EtherType | 2 octets | ce que contient la trame : `0x0800` IPv4, `0x0806` ARP, `0x86DD` IPv6 |
| Données | 46 à 1 500 octets | le paquet IP (ou ARP…) |
| FCS | 4 octets | somme de contrôle, pour détecter une trame abîmée |

La MAC **destination** est en premier : un switch ou une carte réseau sait dès les 6 premiers octets si la trame la concerne. Les 1 500 octets maximum de données, c'est la **MTU** affichée par `ip link`.

:::info Trame abîmée
Si le FCS calculé à l'arrivée ne correspond pas à celui de la trame, la trame est jetée, sans prévenir personne. Ethernet **détecte** les erreurs mais ne les **corrige** pas : c'est TCP, plus haut, qui redemandera les données manquantes.
:::

## Le switch et sa table MAC

Le switch du labo a trois prises (on dit **ports**) :

```text
port1 ── labo     (02:00:00:00:01:10)
port2 ── serveur  (02:00:00:00:01:20)
port3 ── routeur  (02:00:00:00:01:fe)
```

Au démarrage, le switch ne sait pas qui est branché où. Il **apprend** en regardant passer les trames :

1. `labo` envoie une trame à `serveur`. Elle arrive sur port1. Le switch note : « `02:00:00:00:01:10` est sur port1 ».
2. Il ne sait pas encore où est `02:00:00:00:01:20` : il **inonde**, c'est-à-dire qu'il recopie la trame sur **tous** les autres ports (port2 et port3).
3. `serveur` répond. Le switch note : « `02:00:00:00:01:20` est sur port2 ». Il sait déjà où est `labo` : la réponse part **uniquement** sur port1.
4. Ensuite, toutes les trames entre ces deux machines vont directement au bon port.

| Adresse MAC | Port | Appris à l'étape |
|---|---|---:|
| 02:00:00:00:01:10 | port1 | 1 |
| 02:00:00:00:01:20 | port2 | 3 |

:::definition Table MAC
La **table MAC** (ou table CAM) d'un switch associe chaque adresse MAC au port sur lequel elle a été vue. Les entrées s'effacent après quelques minutes sans trafic.
:::

Une trame envoyée en **broadcast** (`ff:ff:ff:ff:ff:ff`) est toujours recopiée sur tous les ports. L'ensemble des machines qui la reçoivent forme un **domaine de diffusion** : en pratique, c'est le réseau local.

:::info Le hub, ancêtre du switch
Un **hub** recopiait **chaque** trame sur tous les ports, sans rien apprendre. Toutes les machines voyaient tout le trafic, et les envois simultanés se percutaient (des **collisions**). Le switch a remplacé le hub dans les années 2000.
:::

:::note Pour aller plus loin : les switchs Cisco (R4B.11)
En entreprise, les switchs administrables (Cisco, HPE…) font plus que commuter :

- **VLAN** (*Virtual LAN*, norme 802.1Q) : découper **un** switch physique en plusieurs réseaux locaux séparés (un VLAN « étudiants », un VLAN « profs »). Une machine d'un VLAN ne voit pas les broadcasts d'un autre. Entre switchs, un lien **trunk** transporte plusieurs VLAN en ajoutant une étiquette de 4 octets dans la trame.
- **STP** (*Spanning Tree Protocol*) : quand on relie des switchs en boucle pour avoir un chemin de secours, les broadcasts tourneraient à l'infini (une « tempête de broadcast »). STP coupe automatiquement les liens en trop et les réactive si un lien tombe.

Tu les configureras en TP sur du vrai matériel ; ici, retiens juste à quoi ils servent.
:::

## ARP : trouver la MAC à partir de l'IP

Problème : `labo` connaît l'**adresse IP** de `serveur` (192.168.1.20), mais pour construire la trame, il lui faut son adresse **MAC**. Il la demande avec le protocole **ARP** (*Address Resolution Protocol*) :

1. `labo` envoie en **broadcast** : « Qui a 192.168.1.20 ? Répondez à 02:00:00:00:01:10 ».
2. Toutes les machines du réseau reçoivent la question. Seule `serveur` répond, directement à `labo` : « 192.168.1.20, c'est moi : 02:00:00:00:01:20 ».
3. `labo` garde la réponse dans son **cache ARP** pour ne pas redemander à chaque trame.

Le cache ARP s'affiche avec `ip neigh` (*neighbours*, les voisins). Au démarrage du labo, il est vide. Après un `ping` :

```bash
ping -c 1 serveur > /dev/null
ip neigh
```

```text
192.168.1.20 dev eth0 lladdr 02:00:00:00:01:20 REACHABLE
```

`lladdr` (*link-layer address*) est l'adresse MAC. Les états possibles :

| État | Signification |
|---|---|
| `REACHABLE` | réponse récente, l'adresse est sûre |
| `STALE` | entrée ancienne, sera revérifiée au prochain envoi |
| `DELAY` / `PROBE` | vérification en cours |
| `INCOMPLETE` | question posée, pas de réponse (machine absente ?) |
| `FAILED` | pas de réponse après plusieurs essais |

Une adresse où personne ne répond reste `INCOMPLETE` :

```bash
ping -c 1 -W 1 192.168.1.99
ip neigh
```

```text
PING 192.168.1.99 (192.168.1.99): 56 data bytes

--- 192.168.1.99 ping statistics ---
1 packets transmitted, 0 packets received, 100% packet loss
192.168.1.99 dev eth0 INCOMPLETE
```

Pour poser la question ARP « à la main », il y a `arping` (il faut être root) :

```bash
sudo arping -c 2 -I eth0 192.168.1.20
```

```text
ARPING 192.168.1.20 from 192.168.1.10 eth0
Unicast reply from 192.168.1.20 [02:00:00:00:01:20] 0.211ms
Unicast reply from 192.168.1.20 [02:00:00:00:01:20] 0.261ms
Sent 2 probe(s) (0 broadcast(s))
Received 2 response(s) (0 request(s), 0 broadcast(s))
```

Et pour vider le cache : `sudo ip neigh flush all`.

:::warning Et pour une machine d'un autre réseau ?
Quand `labo` parle à `distant` (10.0.0.5, un autre réseau), il ne demande **pas** la MAC de `distant` : elle ne servirait à rien, les trames ne traversent pas le routeur. Il demande la MAC du **routeur**, et lui confie le paquet. Après un `ping distant` sur un cache vide, `ip neigh` affiche seulement `192.168.1.254 dev eth0 lladdr 02:00:00:00:01:fe REACHABLE`.
:::

:::note Commandes anciennes
Sur de vieux tutoriels, tu verras `arp -n` et `ifconfig`. Elles existent encore (le labo les a), mais elles sont remplacées par `ip neigh` et `ip a` sur les Linux récents.
:::

## TP

:::labo TP : MAC et cache ARP
- [ ] Écris l'adresse MAC de `labo` dans `/home/etudiant/mac.txt` (indice : `cat /sys/class/net/eth0/address`) | [ "$(tr -d ' \n' < /home/etudiant/mac.txt)" = 02:00:00:00:01:10 ]
- [ ] Sans aller sur `serveur`, trouve son adresse MAC et écris-la dans `/home/etudiant/mac-serveur.txt` | [ "$(tr -d ' \n' < /home/etudiant/mac-serveur.txt)" = 02:00:00:00:01:20 ]
- [ ] Fais apparaître la MAC du routeur (192.168.1.254) dans ton cache ARP | ip neigh show 192.168.1.254 | grep -q 02:00:00:00:01:fe
:::

## QCM

:::quiz Teste-toi
? Combien de bits contient une adresse MAC ?
- [ ] 32
- [x] 48
- [ ] 128
> 6 octets de 8 bits = 48 bits. (32 bits, c'est une adresse IPv4 ; 128 bits, une adresse IPv6.)

? Que représentent les 3 premiers octets d'une adresse MAC attribuée par un fabricant ?
- [x] Le fabricant de la carte (OUI)
- [ ] Le réseau de la machine
- [ ] Le numéro du port du switch
> L'OUI est attribué par l'IEEE à chaque fabricant.

? Un switch reçoit une trame pour une MAC qui n'est pas dans sa table. Que fait-il ?
- [ ] Il jette la trame
- [ ] Il la renvoie à l'expéditeur
- [x] Il la recopie sur tous ses ports sauf celui d'arrivée
> C'est l'inondation. La réponse du destinataire lui apprendra sur quel port il se trouve.

? Comment un switch remplit-il sa table MAC ?
- [ ] L'administrateur la remplit à la main
- [x] Il note la MAC **source** de chaque trame et le port d'arrivée
- [ ] Il demande les adresses avec ARP
> Le switch apprend tout seul en lisant la MAC source des trames qui passent.

? À quoi sert ARP ?
- [ ] À trouver l'adresse IP d'un nom de machine
- [x] À trouver l'adresse MAC qui correspond à une adresse IP du réseau local
- [ ] À attribuer une adresse IP à une machine
> Nom → IP, c'est le DNS. Attribuer une IP, c'est DHCP. IP → MAC, c'est ARP.

? `labo` veut envoyer un paquet à `distant` (10.0.0.5), sur un autre réseau. Quelle MAC destination met-il dans la trame ?
- [ ] Celle de `distant`
- [x] Celle du routeur
- [ ] `ff:ff:ff:ff:ff:ff`
> La trame ne va que jusqu'au routeur ; c'est lui qui construira une nouvelle trame de l'autre côté.

? Quelle commande affiche le cache ARP sous Linux ?
- [ ] `ip route`
- [x] `ip neigh`
- [ ] `ss -tn`
:::

## Exercices

:::exercise
1. L'adresse `00:1A:2B:3C:4D:5E` est-elle unicast ou multicast ? Universelle ou locale ? Même question pour `02:00:00:00:01:10` et `01:00:5E:00:00:FB`.
2. Écris en binaire le premier octet de `02:00:00:00:01:fe`. Quel bit indique que l'adresse est locale ?
3. Un switch vient de démarrer (table vide). Les trames suivantes passent, dans cet ordre : A (port 1) → B ; B (port 3) → A ; C (port 2) → broadcast ; A → C. Pour chaque trame, indique sur quel(s) port(s) le switch l'envoie, et donne la table MAC à la fin.
4. Dans le labo, vide le cache ARP (`sudo ip neigh flush all`), fais `ping -c 1 distant`, puis `ip neigh`. Quelle(s) entrée(s) vois-tu ? Pourquoi pas celle de 10.0.0.5 ?
5. Une trame Ethernet transporte 1 500 octets de données. Quelle est sa taille totale, sans compter le préambule ? Et pour 20 octets de données ?
6. Pourquoi la MAC destination est-elle placée **avant** la MAC source dans la trame ?
:::

:::details Solutions
1. `00:1A:2B:3C:4D:5E` : premier octet `00` = `0000 0000` → unicast, universelle. `02:00:00:00:01:10` : `0000 0010` → unicast, **locale**. `01:00:5E:00:00:FB` : `0000 0001` → **multicast** (bit 0 à 1), universelle. (C'est une adresse multicast IPv4 utilisée par mDNS.)
2. `02` = `0000 0010`. Le bit 1 (le deuxième en partant de la droite) vaut 1 : adresse administrée localement.
3. A → B : le switch apprend « A = port 1 », ne connaît pas B → inonde sur les ports 2 et 3. B → A : il apprend « B = port 3 », connaît A → envoie sur le port 1 seulement. C → broadcast : il apprend « C = port 2 », broadcast → ports 1 et 3. A → C : C est connu → port 2 seulement. Table finale : A = port 1, B = port 3, C = port 2.
4. On voit seulement `192.168.1.254 dev eth0 lladdr 02:00:00:00:01:fe REACHABLE`. `distant` est sur un autre réseau : `labo` envoie la trame au routeur, il n'a donc besoin que de la MAC du routeur.
5. 6 + 6 + 2 + 1 500 + 4 = **1 518 octets**. Pour 20 octets de données, le champ est complété (*padding*) jusqu'au minimum de 46 octets : 6 + 6 + 2 + 46 + 4 = **64 octets**, la taille minimale d'une trame Ethernet.
6. Pour que le switch (ou la carte réseau) sache le plus tôt possible où envoyer la trame, ou si elle la concerne, dès la lecture des 6 premiers octets.
:::
