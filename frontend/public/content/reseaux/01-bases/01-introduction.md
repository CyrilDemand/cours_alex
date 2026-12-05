## Pourquoi un réseau ?

Tu tapes une adresse dans ton navigateur. Une demi-seconde plus tard, la page s'affiche. Entre les deux, ta machine a envoyé une **demande** à un ordinateur situé peut-être à des milliers de kilomètres, et cet ordinateur lui a **répondu**. Tout ça passe par des câbles, du Wi-Fi, des boîtiers… : c'est le **réseau**.

Un réseau sert à trois choses :

- **communiquer** : messagerie, visio, mails ;
- **partager des ressources** : une imprimante, un disque, une connexion Internet ;
- **accéder à des services** : un site web, une base de données, un serveur de fichiers.

:::definition Réseau informatique
Un **réseau** est un ensemble de machines reliées entre elles (par câble, Wi-Fi, fibre…) qui peuvent **échanger des données**.
:::

## Le vocabulaire de base

| Terme | Ce que c'est | Exemple |
|---|---|---|
| **Hôte** | une machine qui envoie ou reçoit des données | ton PC, un serveur web, ton téléphone |
| **Lien** | le support qui relie deux équipements | câble Ethernet, Wi-Fi, fibre optique |
| **Switch** (commutateur) | relie les machines d'un même réseau local | le boîtier à 24 prises d'une salle de TP |
| **Routeur** | relie des réseaux **différents** entre eux | ta box Internet |
| **LAN** (*Local Area Network*) | un réseau local : une maison, une salle, un bâtiment | le réseau de l'IUT |
| **WAN** (*Wide Area Network*) | un réseau étendu, qui relie des sites éloignés | le réseau d'un opérateur |

**Internet** n'est pas un seul réseau : c'est un **réseau de réseaux**. Des dizaines de milliers de réseaux (opérateurs, universités, entreprises) sont reliés par des routeurs.

:::definition Protocole
Un **protocole** est un ensemble de règles que deux machines suivent pour se comprendre : le format des messages, leur ordre, ce qu'on fait en cas d'erreur. HTTP (le web), IP (l'adressage), Ethernet (le réseau local) sont des protocoles.
:::

## Le réseau du labo

Pendant tout ce cours, tu vas manipuler un vrai petit réseau qui tourne dans ton navigateur : le [labo Linux](/outils/labo-linux). Il contient quatre machines :

```text
  labo     192.168.1.10 ──┐
                          ├── switch ─── 192.168.1.254 [routeur] 10.0.0.254 ─── distant 10.0.0.5
  serveur  192.168.1.20 ──┘

  └──────── réseau local 192.168.1.0/24 ─────────┘           └──── réseau 10.0.0.0/24 ────┘
```

| Machine | Adresse | Rôle |
|---|---|---|
| `labo` | 192.168.1.10 | **ton poste** : tu y es connecté en tant que `etudiant` |
| `serveur` | 192.168.1.20 | un serveur : web (port 80), SSH (22), echo (7), DNS (53) |
| `routeur` | 192.168.1.254 et 10.0.0.254 | relie les deux réseaux |
| `distant` | 10.0.0.5 | une machine « de l'autre côté » : web (port 8080), SSH |

La commande `machine` affiche cette liste :

```bash
machine
```

```text
Machines du labo :
  labo     192.168.1.10   (celle-ci, ton poste)
  serveur  192.168.1.20   web (80), ssh (22), echo (7), dns (53)
  routeur  192.168.1.254 / 10.0.0.254
  distant  10.0.0.5       web (8080), ssh (22)
  switch   (le switch qui relie le réseau local, interfaces port1..3)

Usage : machine serveur    (puis « exit » pour revenir)
```

`machine serveur` ouvre un terminal **sur** `serveur`, comme si tu t'asseyais devant. `exit` te ramène sur `labo`.

:::tip Pas peur de casser
Le labo est une machine virtuelle : si tu casses le réseau, clique sur « Réinitialiser » ou recharge la page. Tout revient comme au départ. Si les commandes Linux de base (`cd`, `cat`, `sudo`…) ne te sont pas familières, commence par le [cours Linux](/cours/linux).
:::

## Premier contact : ping

`ping` envoie un petit message à une machine et attend sa réponse. C'est le premier test quand « le réseau ne marche pas ».

```bash
ping -c 3 serveur
```

```text
PING serveur (192.168.1.20): 56 data bytes
64 bytes from 192.168.1.20: seq=0 ttl=64 time=1.461 ms
64 bytes from 192.168.1.20: seq=1 ttl=64 time=0.711 ms
64 bytes from 192.168.1.20: seq=2 ttl=64 time=0.817 ms

--- serveur ping statistics ---
3 packets transmitted, 3 packets received, 0% packet loss
round-trip min/avg/max = 0.711/0.996/1.461 ms
```

- `-c 3` : envoyer 3 messages puis s'arrêter (sans `-c`, `ping` tourne jusqu'à `Ctrl+C`) ;
- `serveur (192.168.1.20)` : le nom a été traduit en **adresse IP** ;
- `time=` : le temps d'aller-retour, en millisecondes ;
- `0% packet loss` : aucun message perdu, la machine est joignable.

:::note Et le ttl ?
`ttl=64` vient de `serveur`, sur le même réseau. Si tu fais `ping distant`, tu lis `ttl=63` : le message a traversé **un routeur**, qui a retiré 1. On y revient dans la leçon sur le [routage](/cours/reseaux/03-routage/01-table-routage).
:::

## Le modèle en couches

Envoyer une page web à travers le monde, c'est beaucoup de problèmes à la fois : coder des bits en signal électrique, trouver la machine voisine, trouver le chemin jusqu'au destinataire, ne rien perdre, comprendre la demande… Pour s'y retrouver, on découpe le travail en **couches**. Chaque couche règle **un** problème et rend service à la couche du dessus.

C'est comme envoyer un colis : tu écris la lettre (le contenu), tu la mets dans une enveloppe avec l'adresse, La Poste la met dans un sac, le sac part en camion. Personne n'a besoin de tout savoir : le chauffeur ne lit pas ta lettre.

### Le modèle OSI (7 couches)

Le modèle **OSI** (*Open Systems Interconnection*) est le modèle de référence, celui qu'on cite dans les cours et chez Cisco. On le lit de bas en haut :

| N° | Couche | Rôle | Exemples |
|---:|---|---|---|
| 7 | Application | le service rendu à l'utilisateur | HTTP, DNS, SSH |
| 6 | Présentation | format des données, chiffrement | TLS, UTF-8 |
| 5 | Session | ouvrir, maintenir, fermer un dialogue | (rarement isolée en pratique) |
| 4 | Transport | acheminer les données d'**un programme** à un autre | TCP, UDP |
| 3 | Réseau | trouver le chemin entre deux réseaux | IP, ICMP |
| 2 | Liaison | transmettre à la machine **voisine** | Ethernet, Wi-Fi |
| 1 | Physique | transformer les bits en signal | câble, fibre, ondes radio |

:::tip Moyen mnémotechnique
De la couche 1 à la 7 : **P**our **L**e **R**éseau **T**out **S**e **P**asse **A**utomatiquement (Physique, Liaison, Réseau, Transport, Session, Présentation, Application).
:::

### Le modèle TCP/IP (4 couches)

Dans la vraie vie, Internet utilise le modèle **TCP/IP**, plus simple : les couches 5, 6 et 7 sont regroupées en une seule, et les couches 1 et 2 aussi.

| Couche TCP/IP | Couches OSI | Unité de données | Adresse utilisée | Équipement |
|---|---|---|---|---|
| Application | 5, 6, 7 | message | (nom : `www.exemple.fr`) | — |
| Transport | 4 | **segment** (TCP) / **datagramme** (UDP) | **port** (80, 22…) | — |
| Internet | 3 | **paquet** | **adresse IP** (192.168.1.20) | routeur |
| Accès réseau | 1, 2 | **trame** | **adresse MAC** (02:00:00:00:01:20) | switch |

Ce tableau est le plan du cours : la [couche liaison](/cours/reseaux/01-bases/02-ethernet-mac), la [couche réseau](/cours/reseaux/01-bases/03-adressage-ipv4), la [couche transport](/cours/reseaux/02-transport/01-tcp-udp), puis les [applications](/cours/reseaux/04-services-securite/01-dns).

## L'encapsulation

Quand `labo` demande la page de `serveur`, chaque couche **ajoute son en-tête** (des informations de service) devant les données de la couche du dessus. C'est l'**encapsulation**, comme des enveloppes glissées les unes dans les autres.

```text
Application   [ GET / HTTP/1.0 ]                                     message HTTP
Transport     [ TCP : port 40000 → 80 ][ GET / HTTP/1.0 ]            segment
Internet      [ IP : 192.168.1.10 → 192.168.1.20 ][ TCP ][ GET … ]   paquet
Accès réseau  [ Eth : 02:…:01:10 → 02:…:01:20 ][ IP ][ TCP ][ GET … ] trame → bits sur le câble
```

À l'arrivée, `serveur` fait l'inverse, la **désencapsulation** : la couche liaison retire l'en-tête Ethernet et passe le paquet à IP, qui retire son en-tête et passe le segment à TCP, qui le donne au programme web (port 80).

:::definition En-tête
Un **en-tête** (*header*) est un bloc d'informations placé devant les données : adresses, numéro de port, longueur, somme de contrôle… Chaque couche ne lit **que son propre** en-tête.
:::

:::info Pourquoi c'est pratique
On peut changer une couche sans toucher aux autres. Ton navigateur parle HTTP de la même façon que tu sois en Wi-Fi, en 5G ou sur un câble : seule la couche du bas change.
:::

## TP

:::labo TP : découvrir le labo
Démarre le labo, puis réalise les étapes dans le terminal. Clique sur « Vérifier mes réponses » à la fin.

- [ ] Écris le nom de ta machine dans `/home/etudiant/machine.txt` (indice : `hostname > machine.txt`) | [ "$(tr -d ' \n' < /home/etudiant/machine.txt)" = labo ]
- [ ] Fais un `ping` vers `serveur` (2 messages suffisent) | ip neigh show 192.168.1.20 | grep -q lladdr
- [ ] Télécharge la page web de `distant` dans `/home/etudiant/distant.html` avec `wget -O distant.html http://distant:8080/`, puis lis-la avec `cat` | grep -q 'ici distant' /home/etudiant/distant.html
:::

## QCM

:::quiz Teste-toi
? Quel équipement relie des réseaux **différents** entre eux ?
- [ ] Un switch
- [x] Un routeur
- [ ] Un câble Ethernet
> Le switch relie les machines d'un même réseau local. Le routeur fait passer les paquets d'un réseau à un autre.

? Combien de couches compte le modèle OSI ?
- [ ] 4
- [ ] 5
- [x] 7
> OSI : 7 couches. TCP/IP : 4 couches.

? À quelle couche OSI appartient IP ?
- [ ] 2 (Liaison)
- [x] 3 (Réseau)
- [ ] 4 (Transport)
> IP s'occupe d'adresser les machines et de trouver le chemin entre réseaux : couche 3.

? Comment s'appelle l'unité de données de la couche liaison (Ethernet) ?
- [x] Une trame
- [ ] Un paquet
- [ ] Un segment
> Trame (couche 2), paquet (couche 3), segment TCP ou datagramme UDP (couche 4).

? Qu'est-ce que l'encapsulation ?
- [ ] Le chiffrement des données
- [x] Chaque couche ajoute son en-tête devant les données de la couche du dessus
- [ ] La compression des paquets
> À l'envoi, on ajoute les en-têtes de haut en bas. À la réception, on les retire de bas en haut (désencapsulation).

? Quelles informations trouve-t-on dans une trame Ethernet qui transporte une page web ? (plusieurs réponses)
- [x] Des adresses MAC
- [x] Des adresses IP
- [x] Des numéros de port
- [ ] Le nom de l'utilisateur connecté
> La trame contient le paquet IP, qui contient le segment TCP, qui contient le message HTTP : toutes les adresses sont là, chacune dans son en-tête.
:::

## Exercices

:::exercise
1. Classe ces éléments dans la bonne couche du modèle TCP/IP : `HTTP`, `adresse MAC`, `TCP`, `port 22`, `IP`, `switch`, `routeur`, `DNS`, `Wi-Fi`, `UDP`.
2. Remets dans l'ordre, de l'extérieur vers l'intérieur, les morceaux d'une trame qui transporte une requête web : en-tête TCP, en-tête Ethernet, message HTTP, en-tête IP.
3. Dans le labo, `ping serveur` affiche `ttl=64` et `ping distant` affiche `ttl=63`. Que peux-tu en déduire sur le chemin vers `distant` ?
4. Un collègue dit : « Internet, c'est un gros réseau qui appartient à Google ». Corrige-le.
5. Pourquoi découpe-t-on le travail en couches plutôt que d'écrire un seul gros protocole ? Donne deux raisons.
:::

:::details Solutions
1. Application : `HTTP`, `DNS`. Transport : `TCP`, `UDP`, `port 22`. Internet : `IP`, `routeur`. Accès réseau : `adresse MAC`, `switch`, `Wi-Fi`.
2. En-tête Ethernet → en-tête IP → en-tête TCP → message HTTP. (L'en-tête de la couche la plus basse est à l'extérieur.)
3. Le message vers `distant` a traversé **un** routeur : chaque routeur retire 1 au TTL, et les deux machines sont parties de 64.
4. Internet est un **réseau de réseaux** : des dizaines de milliers de réseaux (opérateurs, entreprises, universités…) appartenant à des propriétaires différents, reliés entre eux par des routeurs et qui parlent les mêmes protocoles (IP).
5. Chaque couche règle un seul problème, donc elle est plus simple à écrire et à comprendre. Et on peut changer une couche sans toucher aux autres (passer du câble au Wi-Fi sans modifier HTTP).
:::
