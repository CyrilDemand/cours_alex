## Des noms plutôt que des numéros

Tu tapes `www.lan` dans le navigateur, pas `192.168.1.20`. Pourtant, IP ne connaît que des adresses. Quelqu'un doit traduire le nom en adresse : c'est le **DNS**.

```bash
ping -c 1 www.lan
```

```text
PING www.lan (192.168.1.20): 56 data bytes
64 bytes from 192.168.1.20: seq=0 ttl=64 time=0.761 ms

--- www.lan ping statistics ---
1 packets transmitted, 1 packets received, 0% packet loss
round-trip min/avg/max = 0.761/0.761/0.761 ms
```

Avant même d'envoyer son premier paquet, `ping` a demandé « quelle est l'adresse de `www.lan` ? » et reçu 192.168.1.20.

:::definition DNS
Le **DNS** (*Domain Name System*) est l'annuaire d'Internet : il traduit un **nom** (`www.exemple.fr`) en **adresse IP** (et inversement). C'est une base de données répartie sur des millions de serveurs dans le monde. Il utilise principalement **UDP, port 53**.
:::

## La hiérarchie des noms

Un nom se lit **de droite à gauche**, du plus général au plus précis :

```text
www . iut-exemple . fr .
 │        │         │  └─ la racine (souvent omise)
 │        │         └──── domaine de premier niveau (TLD) : fr, com, org, lan…
 │        └────────────── le domaine, acheté auprès d'un registrar
 └─────────────────────── un nom de machine (ou sous-domaine) choisi par le propriétaire
```

Un nom complet, jusqu'à la racine, s'appelle un **FQDN** (*Fully Qualified Domain Name*). Dans le labo, la zone s'appelle `lan` : `serveur.lan`, `www.lan`, `distant.lan`…

Chaque niveau est géré par des serveurs différents : les serveurs **racine** connaissent les serveurs de `fr`, ceux de `fr` (gérés par l'AFNIC) connaissent ceux de `iut-exemple.fr`, qui connaissent `www.iut-exemple.fr`. Le serveur qui détient la réponse finale pour un domaine est dit **faisant autorité**.

## Comment se passe une résolution

Ton PC ne parcourt pas lui-même la hiérarchie. Il pose la question à **un** serveur, le **résolveur** (celui de ta box, de l'IUT, ou un public comme `1.1.1.1`), qui fait le travail :

```text
PC ──(1) www.iut-exemple.fr ?──▶ résolveur ──(2)──▶ serveur racine   : « vois avec les serveurs de .fr »
                                          ──(3)──▶ serveur de .fr    : « vois avec ceux de iut-exemple.fr »
                                          ──(4)──▶ serveur faisant autorité : « 198.51.100.80 »
PC ◀─(5) 198.51.100.80 ─────── résolveur (garde la réponse en cache)
```

- Entre le PC et le résolveur, la requête est **récursive** : « donne-moi la réponse finale ».
- Entre le résolveur et les autres serveurs, elle est **itérative** : chacun renvoie vers le niveau suivant.
- Le résolveur garde chaque réponse en **cache** pendant une durée fixée par le domaine, le **TTL** (souvent quelques minutes à quelques heures). La question suivante est instantanée.

:::warning Le cache, source de surprises
Quand on change l'adresse d'un site, l'ancienne reste dans les caches jusqu'à expiration du TTL. « Chez moi ça marche, chez toi non » vient souvent de là.
:::

## Les enregistrements DNS

Une zone DNS contient des **enregistrements** (*records*), de plusieurs types :

| Type | Associe… | Exemple |
|---|---|---|
| `A` | un nom → une adresse **IPv4** | `www.lan → 192.168.1.20` |
| `AAAA` | un nom → une adresse **IPv6** | `www.exemple.fr → 2001:db8::80` |
| `CNAME` | un nom → un **autre nom** (alias) | `site.exemple.fr → www.exemple.fr` |
| `MX` | un domaine → son serveur de **mail** | `exemple.fr → mail.exemple.fr` |
| `NS` | un domaine → ses serveurs DNS | `exemple.fr → ns1.exemple.fr` |
| `PTR` | une adresse → un nom (résolution **inverse**) | `192.168.1.20 → serveur.lan` |
| `TXT` | un domaine → un texte libre | vérifications, anti-spam (SPF) |

## La configuration côté client

### /etc/hosts : l'annuaire local

Avant le DNS, Linux regarde dans `/etc/hosts`, un simple fichier texte :

```bash
cat /etc/hosts
```

```text
127.0.0.1	localhost
::1		localhost
192.168.1.10	labo
192.168.1.20	serveur
192.168.1.254	routeur
10.0.0.5	distant
```

C'est pour ça que `ping serveur` marche dans le labo. L'ordre de recherche est fixé dans `/etc/nsswitch.conf` :

```text
hosts: files dns
```

`files` (= `/etc/hosts`) d'abord, puis `dns`.

:::tip Usage pratique
`/etc/hosts` sert à tester un site avant de changer le vrai DNS, à donner un nom à une machine de TP, ou à bloquer un site (`0.0.0.0 pub.exemple.com`). Il faut être root pour le modifier. Sous Windows, il est dans `C:\Windows\System32\drivers\etc\hosts`.
:::

### /etc/resolv.conf : le résolveur à interroger

```bash
cat /etc/resolv.conf
```

```text
nameserver 192.168.1.20
```

Toutes les questions DNS de `labo` partent vers `serveur` (192.168.1.20). On peut mettre plusieurs lignes `nameserver` : la deuxième sert si la première ne répond pas.

:::note Sur une vraie Debian ou Ubuntu
Ce fichier est souvent géré automatiquement : par le client DHCP, ou par `systemd-resolved` sur Ubuntu (qui y écrit `nameserver 127.0.0.53`, un petit résolveur local). Le vrai serveur se voit alors avec `resolvectl status`.
:::

## Interroger le DNS avec nslookup

`nslookup` pose une question DNS et affiche la réponse :

```bash
nslookup -type=a www.lan
```

```text
Server:		192.168.1.20
Address:	192.168.1.20:53

Name:	www.lan
Address: 192.168.1.20
```

`Server` est le résolveur interrogé (port 53), `Name` / `Address` la réponse.

### Le message NOTIMP

Sans `-type=a`, on obtient une ligne de plus :

```bash
nslookup serveur.lan
```

```text
Server:		192.168.1.20
Address:	192.168.1.20:53

Name:	serveur.lan
Address: 192.168.1.20

** server can't find serveur.lan: NOTIMP

```

Le `nslookup` du labo pose **deux** questions : `A` (IPv4) et `AAAA` (IPv6). Le serveur du labo, `dnsd` (un mini-serveur DNS de BusyBox), ne sait répondre qu'aux questions `A` et `PTR`. À la question `AAAA`, il répond par le code d'erreur **NOTIMP** (*not implemented*, « pas implémenté »). La réponse IPv4 est bonne ; l'erreur concerne seulement IPv6. Avec `-type=a`, on ne pose que la question `A`.

### Nom inconnu : NXDOMAIN

```bash
nslookup -type=a intranet
```

```text
Server:		192.168.1.20
Address:	192.168.1.20:53

** server can't find intranet: NXDOMAIN

```

**NXDOMAIN** (*non-existent domain*) : le serveur affirme que ce nom n'existe pas. (Le labo n'a pas accès à Internet : `nslookup google.com` donne aussi NXDOMAIN.)

:::warning nslookup ignore /etc/hosts
`nslookup serveur` répond NXDOMAIN, alors que `ping serveur` marche. `nslookup` interroge **directement** le serveur DNS, sans passer par `/etc/hosts`. Pour tester la résolution « comme un programme normal », utilise `ping` (ou `getent hosts serveur` sur Debian).
:::

### La résolution inverse

En donnant une adresse, `nslookup` cherche l'enregistrement `PTR` :

```bash
nslookup 192.168.1.20
```

```text
Server:		192.168.1.20
Address:	192.168.1.20:53

20.1.168.192.in-addr.arpa	name = serveur.lan

```

L'adresse est écrite **à l'envers** sous le domaine spécial `in-addr.arpa` : pour le DNS, le plus général est à droite, donc `192` doit être à droite.

:::note dig et host
Sur Debian, on préfère souvent `dig` (paquet `dnsutils` ou `bind9-dnsutils`), plus détaillé : `dig www.exemple.fr A`, `dig +short exemple.fr MX`. La commande `host www.exemple.fr` donne une réponse courte. Le labo n'a que `nslookup`.
:::

## Le serveur DNS du labo

Sur `serveur`, `dnsd` lit ses enregistrements dans `/etc/dnsd.conf`, une ligne par nom :

```text
labo.lan 192.168.1.10
serveur.lan 192.168.1.20
www.lan 192.168.1.20
routeur.lan 192.168.1.254
distant.lan 10.0.0.5
```

Pour ajouter un nom : ajouter une ligne, puis **redémarrer** `dnsd` (il ne relit le fichier qu'au démarrage). Sur `serveur` :

```bash
echo "wiki.lan 192.168.1.20" | sudo tee -a /etc/dnsd.conf
sudo killall dnsd
sudo dnsd -c /etc/dnsd.conf -d
```

(`tee -a` ajoute à la fin du fichier avec les droits root ; `-d` lance `dnsd` en arrière-plan.) Depuis `labo` :

```bash
nslookup -type=a wiki.lan
```

```text
Server:		192.168.1.20
Address:	192.168.1.20:53

Name:	wiki.lan
Address: 192.168.1.20
```

:::info Les vrais serveurs DNS
En entreprise, on utilise **BIND** (`bind9` sur Debian), **Unbound** (résolveur) ou le DNS d'Active Directory sous Windows Server. Les zones s'écrivent dans des fichiers plus riches, avec tous les types d'enregistrements et leur TTL. Tu en installeras un en R2.05.
:::

:::note Fichiers partagés dans le labo
Les machines du labo partagent le même disque : `/etc/hosts` ou `/etc/dnsd.conf` modifiés sur une machine le sont sur toutes. Sur un vrai réseau, chaque machine a ses propres fichiers.
:::

## TP

:::labo TP : DNS
- [ ] Ajoute dans `/etc/hosts` le nom `intranet` pour l'adresse `192.168.1.20` ; `ping intranet` doit marcher | grep -Eq '^192\.168\.1\.20[[:space:]]+intranet' /etc/hosts && ping -c 1 -W 1 intranet
- [ ] Avec `nslookup`, trouve l'adresse de `distant.lan` et écris-la dans `/home/etudiant/distant-lan.txt` | [ "$(tr -d ' \n' < /home/etudiant/distant-lan.txt)" = 10.0.0.5 ]
- [ ] Ajoute le nom `wiki.lan` (adresse `192.168.1.20`) au serveur DNS de `serveur` ; `nslookup -type=a wiki.lan` doit le trouver | nslookup -type=a wiki.lan 192.168.1.20 | grep -q '^Name:.*wiki.lan'
:::

## QCM

:::quiz Teste-toi
? Quel type d'enregistrement associe un nom à une adresse IPv4 ?
- [x] `A`
- [ ] `AAAA`
- [ ] `MX`
- [ ] `PTR`
> `AAAA` pour IPv6, `MX` pour le mail, `PTR` pour la résolution inverse.

? Quel port et quel protocole utilise principalement le DNS ?
- [ ] TCP 80
- [x] UDP 53
- [ ] UDP 67
> UDP 67/68, c'est DHCP.

? Dans quel fichier Linux trouve-t-on le serveur DNS à interroger ?
- [ ] `/etc/hosts`
- [x] `/etc/resolv.conf`
- [ ] `/etc/services`

? Sous Linux, avec `hosts: files dns`, qu'est-ce qui est consulté en premier ?
- [x] `/etc/hosts`
- [ ] Le serveur DNS
> `files` = `/etc/hosts`, puis `dns`.

? Que signifie la réponse `NXDOMAIN` ?
- [ ] Le serveur DNS est injoignable
- [x] Le nom demandé n'existe pas
- [ ] Le type de question n'est pas géré
> « Pas géré », c'est NOTIMP. Serveur injoignable : `connection timed out; no servers could be reached`.

? Pourquoi `nslookup serveur` échoue-t-il alors que `ping serveur` marche, dans le labo ?
- [ ] Le DNS est en panne
- [x] `nslookup` interroge le serveur DNS sans lire `/etc/hosts`, où `serveur` est défini
- [ ] `ping` utilise IPv6

? Quel enregistrement sert à la résolution inverse (adresse → nom) ?
- [ ] `CNAME`
- [x] `PTR`
- [ ] `NS`
:::

## Exercices

:::exercise
1. Découpe `mail.etu.iut-exemple.fr` : quel est le TLD ? le domaine ? Quel serveur est interrogé en premier par un résolveur dont le cache est vide ?
2. Quel type d'enregistrement faut-il créer pour : a. que `exemple.fr` reçoive des mails ; b. que `blog.exemple.fr` soit un alias de `www.exemple.fr` ; c. que `www.exemple.fr` soit joignable en IPv6 ?
3. Sous quel nom est stocké l'enregistrement `PTR` de l'adresse `10.0.0.5` ? Vérifie avec `nslookup 10.0.0.5` dans le labo.
4. Un site vient de changer d'adresse IP. Ton PC tombe encore sur l'ancien serveur, celui de ton voisin sur le nouveau. Explique.
5. Dans le labo, ajoute `192.168.1.20 intranet` à `/etc/hosts`. Compare `ping -c 1 intranet` et `nslookup -type=a intranet`. Explique la différence.
6. Si `/etc/resolv.conf` contenait une mauvaise adresse, quelles commandes marcheraient encore dans le labo : `ping 10.0.0.5`, `ping distant`, `ping distant.lan` ?
:::

:::details Solutions
1. TLD : `fr`. Domaine : `iut-exemple.fr`. `etu` est un sous-domaine et `mail` le nom de la machine. Le résolveur interroge d'abord un **serveur racine**, qui le renvoie vers les serveurs de `fr`.
2. a. `MX` ; b. `CNAME` ; c. `AAAA`.
3. `5.0.0.10.in-addr.arpa`. Dans le labo, `nslookup 10.0.0.5` répond `5.0.0.10.in-addr.arpa	name = distant.lan`.
4. Les résolveurs (et le PC lui-même) gardent la réponse en cache pendant le TTL. Ton résolveur a encore l'ancienne adresse en cache ; celui du voisin a fait la demande après le changement.
5. `ping intranet` marche : il lit `/etc/hosts`. `nslookup -type=a intranet` répond `NXDOMAIN` : il interroge directement le serveur DNS, qui ne connaît pas ce nom.
6. `ping 10.0.0.5` (pas de nom à résoudre) et `ping distant` (trouvé dans `/etc/hosts`) marchent. `ping distant.lan` échoue : ce nom n'est connu que du serveur DNS.
:::
