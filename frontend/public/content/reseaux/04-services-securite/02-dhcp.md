## Brancher et c'est tout

Tu arrives à l'IUT, tu te connectes au Wi-Fi : quelques secondes plus tard, ton PC a une adresse IP, connaît la passerelle et le serveur DNS. Tu n'as rien configuré. Un serveur **DHCP** l'a fait pour toi.

Pour fonctionner sur un réseau IP, une machine a besoin de quatre informations :

| Information | Dans le labo, pour `labo` | Vue dans la leçon |
|---|---|---|
| une adresse IP et un masque | 192.168.1.10/24 | [Adresses IPv4](/cours/reseaux/01-bases/03-adressage-ipv4) |
| une passerelle par défaut | 192.168.1.254 | [Table de routage](/cours/reseaux/03-routage/01-table-routage) |
| un serveur DNS | 192.168.1.20 | [DNS](/cours/reseaux/04-services-securite/01-dns) |
| (souvent) un nom de domaine | `lan` | |

Les configurer à la main sur 500 PC, c'est long et source d'erreurs (deux PC avec la même adresse : conflit). D'où DHCP.

:::definition DHCP
Le **DHCP** (*Dynamic Host Configuration Protocol*) distribue automatiquement la configuration IP aux machines qui la demandent. Il utilise **UDP** : port **67** côté serveur, **68** côté client. L'adresse est **prêtée** pour une durée limitée : c'est un **bail** (*lease*).
:::

## DORA : les quatre messages

Le client n'a pas encore d'adresse, ni celle du serveur. Il commence donc par crier à tout le réseau :

```text
client (pas d'adresse)                                    serveur DHCP 192.168.1.20
      │                                                          │
      │ ── 1. DISCOVER (broadcast) ────────────────────────────▶ │  « Y a-t-il un serveur DHCP ? »
      │                                                          │
      │ ◀──────────────────────────────── 2. OFFER ─────────── │  « Je te propose 192.168.1.100 »
      │                                                          │
      │ ── 3. REQUEST (broadcast) ─────────────────────────────▶ │  « J'accepte 192.168.1.100 de 192.168.1.20 »
      │                                                          │
      │ ◀──────────────────────────────── 4. ACK ────────────── │  « C'est noté, bail de 1 h »
```

| Message | De → vers | Contenu |
|---|---|---|
| **D**ISCOVER | client `0.0.0.0:68` → `255.255.255.255:67` | « je cherche un serveur », avec l'adresse MAC du client |
| **O**FFER | serveur → client | une adresse proposée, le masque, la passerelle, le DNS, la durée du bail |
| **R**EQUEST | client → broadcast | « je prends l'offre de tel serveur » |
| **A**CK | serveur → client | confirmation : le client peut utiliser l'adresse |

:::tip Pourquoi REQUEST en broadcast ?
S'il y a plusieurs serveurs DHCP, le client a pu recevoir plusieurs offres. Son REQUEST, envoyé à tous, dit lequel il a choisi : les autres serveurs comprennent que leur offre est refusée et libèrent l'adresse proposée.
:::

## Le bail

L'adresse n'est pas donnée pour toujours :

- à **50 %** de la durée du bail, le client demande au serveur de le **renouveler** (un REQUEST directement au serveur) ;
- s'il n'a pas de réponse, il réessaie vers **87,5 %**, cette fois en broadcast, auprès de n'importe quel serveur ;
- à la fin du bail sans renouvellement, il doit **arrêter** d'utiliser l'adresse ;
- en partant proprement, il peut la **rendre** (message RELEASE).

Un bail court (1 h) convient à un Wi-Fi public où les machines passent ; un bail long (8 jours) à un réseau d'entreprise stable.

## La configuration d'un serveur DHCP

Un serveur DHCP se configure avec :

- une **plage** (*pool*) d'adresses à distribuer, par exemple 192.168.1.100 à 192.168.1.150 ;
- les **options** à envoyer : masque, passerelle (*router*), DNS, nom de domaine, durée du bail ;
- éventuellement des **réservations** : « la machine de MAC `02:…:20` reçoit toujours 192.168.1.20 ». Pratique pour les imprimantes et les serveurs, qui gardent la même adresse tout en restant gérés par DHCP.

:::warning Ne pas chevaucher les adresses fixes
La plage DHCP ne doit **pas** contenir les adresses fixées à la main (passerelle, serveurs). Sinon, le serveur DHCP finira par les prêter à un PC : conflit d'adresses. C'est le rôle du [plan d'adressage](/cours/reseaux/01-bases/04-sous-reseaux#le-plan-d-adressage).
:::

## DHCP et routeurs : le relais

Le DISCOVER est un **broadcast** : il ne traverse pas les routeurs. Faut-il alors un serveur DHCP dans chaque sous-réseau ? Non : on configure un **relais DHCP** sur le routeur. Il capte les broadcasts DHCP de son réseau et les retransmet en **unicast** au serveur central, en indiquant de quel réseau vient la demande (pour que le serveur choisisse la bonne plage).

:::note Sur du matériel Cisco
Le relais s'active sur l'interface du routeur qui donne sur le réseau des clients : `ip helper-address 192.168.1.20`. Et les switchs Cisco ont une protection, le **DHCP snooping** : seuls les ports déclarés « de confiance » ont le droit d'envoyer des OFFER. Ça empêche un **serveur DHCP pirate** (*rogue DHCP*) de distribuer une fausse passerelle pour intercepter le trafic.
:::

:::info Et sans réponse ?
Si aucun serveur ne répond, un PC Windows ou Linux (avec NetworkManager) se donne une adresse en `169.254.x.y` (**APIPA**, ou lien-local IPv4). Il ne peut parler qu'aux machines du même lien, sans passerelle. Voir `169.254…` dans `ip a`, c'est le signe d'un problème DHCP.
:::

## DHCP dans le labo

Le labo a les outils DHCP de BusyBox : `udhcpd` (serveur) et `udhcpc` (client). Toutes les machines ont déjà une adresse fixe, mais on peut lancer un serveur sur `serveur` et observer un échange DORA depuis `labo`.

### Le serveur

Sur `serveur` (`machine serveur`), on écrit la configuration dans `/etc/udhcpd.conf` :

```text
start 192.168.1.100
end 192.168.1.150
interface eth0
option subnet 255.255.255.0
option router 192.168.1.254
option dns 192.168.1.20
option lease 3600
```

`start` et `end` délimitent la plage, `interface` l'interface d'écoute, et chaque `option` est envoyée au client (le bail dure 3 600 s, soit 1 h). Puis on lance le serveur (le dossier `/var/lib/misc` reçoit le fichier des baux) :

```bash
sudo mkdir -p /var/lib/misc
sudo udhcpd /etc/udhcpd.conf
sudo ss -ulnp
```

```text
State   Recv-Q  Send-Q     Local Address:Port     Peer Address:Port  Process
UNCONN  0       0                0.0.0.0:53            0.0.0.0:*      users:(("dnsd",pid=18,fd=3))
UNCONN  0       0                0.0.0.0:67            0.0.0.0:*      users:(("udhcpd",pid=30,fd=5))
```

`udhcpd` écoute sur le port UDP **67**.

### Le client

De retour sur `labo` (`exit`), on demande un bail :

```bash
sudo udhcpc -i eth0 -n -q -s /bin/true
```

```text
udhcpc: started, v1.36.1
udhcpc: broadcasting discover
udhcpc: broadcasting select for 192.168.1.100, server 192.168.1.20
udhcpc: lease of 192.168.1.100 obtained from 192.168.1.20, lease time 3600
```

On reconnaît DORA : `discover` (D), l'offre de 192.168.1.100 (O), `select` = le REQUEST (R), `lease … obtained` = l'ACK (A).

| Option | Rôle |
|---|---|
| `-i eth0` | interface sur laquelle demander |
| `-n` | abandonner si aucun bail n'est obtenu (au lieu d'insister indéfiniment) |
| `-q` | quitter dès le bail obtenu |
| `-s /bin/true` | script à lancer avec le résultat. Normalement, ce script **applique** l'adresse à l'interface. Ici, `/bin/true` ne fait rien : `labo` garde son adresse 192.168.1.10 et le labo reste utilisable |

Le serveur a noté le bail ; `dumpleases` l'affiche :

```bash
dumpleases
```

```text
Mac Address       IP Address      Host Name           Expires in
02:00:00:00:01:10 192.168.1.100                       01:00:00
```

On retrouve la MAC de `labo` : c'est elle qui identifie le client.

:::note Sur une vraie Debian
Côté serveur, on installe **Kea** (`kea-dhcp4-server`, configuration en JSON) ou l'ancien `isc-dhcp-server` (`/etc/dhcp/dhcpd.conf`). Côté client, c'est NetworkManager (poste de bureau) ou `dhclient` / `systemd-networkd` (serveur) ; dans `/etc/network/interfaces`, une interface en DHCP s'écrit `iface eth0 inet dhcp`.
:::

## TP

:::labo TP : un serveur DHCP
@setup rm -f /etc/udhcpd.conf /var/lib/misc/udhcpd.leases
@setup mkdir -p /var/lib/misc
Tu vas installer un serveur DHCP sur `serveur` et obtenir un bail depuis `labo`.

- [ ] Sur `serveur`, écris `/etc/udhcpd.conf` : plage de `192.168.1.100` à `192.168.1.150` sur `eth0`, avec le masque, la passerelle et le DNS du labo | grep -Eq '^start[[:space:]]+192\.168\.1\.100' /etc/udhcpd.conf && grep -Eq '^end[[:space:]]+192\.168\.1\.150' /etc/udhcpd.conf && grep -Eq '^option[[:space:]]+router[[:space:]]+192\.168\.1\.254' /etc/udhcpd.conf
- [ ] Lance `udhcpd` sur `serveur` | dans serveur ss -uln | grep -q ':67 '
- [ ] Depuis `labo`, obtiens un bail avec `udhcpc` (sans changer l'adresse de `labo` !) | dumpleases -f /var/lib/misc/udhcpd.leases | grep -q '02:00:00:00:01:10' && ip -4 addr show eth0 | grep -q 'inet 192.168.1.10/24'
- [ ] Écris dans `/home/etudiant/bail.txt` l'adresse que le serveur t'a proposée | [ "$(tr -d ' \n' < /home/etudiant/bail.txt)" = 192.168.1.100 ]
:::

## QCM

:::quiz Teste-toi
? Dans quel ordre se déroulent les messages DHCP ?
- [ ] Request, Offer, Discover, Ack
- [x] Discover, Offer, Request, Ack
- [ ] Discover, Request, Offer, Ack
> DORA.

? Quels ports utilise DHCP ?
- [ ] TCP 53 et 80
- [x] UDP 67 (serveur) et 68 (client)
- [ ] UDP 53

? Pourquoi le DISCOVER est-il envoyé en broadcast ?
- [ ] Pour aller plus vite
- [x] Parce que le client n'a pas encore d'adresse et ne connaît pas celle du serveur
- [ ] Parce que DHCP utilise TCP

? Quelles informations un serveur DHCP fournit-il en général ? (plusieurs réponses)
- [x] Une adresse IP et un masque
- [x] La passerelle par défaut
- [x] Le ou les serveurs DNS
- [ ] Le mot de passe Wi-Fi
> Le mot de passe Wi-Fi est demandé **avant** d'être sur le réseau, donc avant DHCP.

? À quel moment le client essaie-t-il de renouveler son bail pour la première fois ?
- [ ] À la fin du bail
- [x] À la moitié du bail
- [ ] Toutes les minutes

? Un PC affiche l'adresse `169.254.12.34`. Que s'est-il passé ?
- [ ] Il a reçu une adresse publique
- [x] Aucun serveur DHCP n'a répondu
- [ ] Le DNS est en panne

? Les clients et le serveur DHCP sont dans deux sous-réseaux séparés par un routeur. Que faut-il ?
- [ ] Rien, le broadcast traverse les routeurs
- [x] Un relais DHCP sur le routeur
- [ ] Une route par défaut sur le serveur DHCP uniquement
:::

## Exercices

:::exercise
1. Pour chacun des 4 messages DORA, donne l'adresse IP source et destination (le client n'a pas encore d'adresse, le serveur est 192.168.1.20).
2. Un bail dure 8 heures. À quelle heure le client essaiera-t-il de le renouveler s'il l'a obtenu à 9 h 00 ? Et la deuxième tentative ?
3. Le plan d'adressage d'un réseau `192.168.50.0/24` prévoit : passerelle .254, deux serveurs .10 et .11, une imprimante .20. Propose une plage DHCP et dis comment donner une adresse fixe à l'imprimante tout en la gérant par DHCP.
4. Que se passerait-il si un étudiant lançait `udhcpd` sur son PC dans une salle de TP, avec `option router` pointant vers son propre PC ?
5. Dans le labo, pourquoi utilise-t-on `-s /bin/true` avec `udhcpc` ? Que se passerait-il avec le script normal ?
:::

:::details Solutions
1. DISCOVER : `0.0.0.0` → `255.255.255.255`. OFFER : `192.168.1.20` → l'adresse proposée (ou `255.255.255.255` selon le client). REQUEST : `0.0.0.0` → `255.255.255.255`. ACK : `192.168.1.20` → l'adresse attribuée (ou broadcast).
2. À 50 % : 13 h 00. À 87,5 % (7 h) : 16 h 00.
3. Par exemple `192.168.50.100` à `192.168.50.200`, en dehors des adresses fixes (.10, .11, .20, .254). Pour l'imprimante : une **réservation** associant sa MAC à 192.168.50.20 (et la retirer de la plage ou la placer hors plage).
4. C'est un **serveur DHCP pirate** : certains PC accepteraient son offre (le premier qui répond gagne) et enverraient tout leur trafic vers lui comme passerelle. Il pourrait l'espionner, ou tout bloquer. Le DHCP snooping des switchs empêche ça.
5. Le script normal **appliquerait** l'adresse reçue (192.168.1.100) à `eth0` et changerait les routes et `/etc/resolv.conf`. Avec `/bin/true`, on obtient le bail sans rien modifier, et `labo` garde 192.168.1.10.
:::
