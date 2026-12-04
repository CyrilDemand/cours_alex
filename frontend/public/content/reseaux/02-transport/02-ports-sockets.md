## Un immeuble, plusieurs portes

L'adresse IP de `serveur` (192.168.1.20), c'est l'adresse d'un immeuble. Dedans, plusieurs services attendent des visiteurs : le serveur web, le serveur SSH, le DNS… Chacun derrière **sa porte**, numérotée. Ce numéro, c'est le **port**.

Sur `serveur`, liste les ports TCP et UDP **en écoute** (`machine serveur`, puis) :

```bash
ss -tuln
```

```text
Netid    State     Recv-Q    Send-Q       Local Address:Port        Peer Address:Port    Process
udp      UNCONN    0         0                  0.0.0.0:53               0.0.0.0:*
tcp      LISTEN    0         1000               0.0.0.0:22               0.0.0.0:*
tcp      LISTEN    0         1                        *:7                      *:*
tcp      LISTEN    0         1000                  [::]:22                  [::]:*
tcp      LISTEN    0         9                        *:80                     *:*
```

Quatre services : DNS (UDP 53), SSH (TCP 22), echo (TCP 7) et web (TCP 80). C'est ce qu'annonce la commande `machine`.

:::definition Port
Un **port** est un nombre de **16 bits** (de 0 à 65 535) qui désigne un programme sur une machine. Les ports TCP et UDP sont indépendants : le port TCP 53 et le port UDP 53 sont deux portes différentes.
:::

## Les ports connus

Pour qu'un client sache où frapper, les services standard ont un numéro fixe, attribué par l'IANA :

| Port | Protocole | Service |
|---:|---|---|
| 20, 21 | TCP | FTP (transfert de fichiers, ancien) |
| 22 | TCP | **SSH** (terminal à distance, `scp`) |
| 23 | TCP | Telnet (terminal à distance **non chiffré**, à éviter) |
| 25 | TCP | SMTP (envoi de mails) |
| 53 | UDP et TCP | **DNS** |
| 67, 68 | UDP | **DHCP** (serveur, client) |
| 80 | TCP | **HTTP** |
| 110 / 143 | TCP | POP3 / IMAP (lecture de mails) |
| 123 | UDP | NTP (l'heure) |
| 443 | TCP (et UDP pour HTTP/3) | **HTTPS** |
| 3306 | TCP | MySQL / MariaDB |
| 5432 | TCP | PostgreSQL |
| 8080 | TCP | HTTP « alternatif » (serveurs de développement, Tomcat, Spring Boot) |

Sous Linux, la correspondance nom ↔ port est dans `/etc/services` :

```bash
grep -E "^(ssh|domain|http)[[:space:]]" /etc/services
```

```text
ssh		22/tcp
domain		53/tcp
domain		53/udp
http		80/tcp
```

Les plages de ports :

| Plage | Nom | Usage |
|---|---|---|
| 0 à 1023 | ports **connus** (*well-known*) | services standard ; il faut être **root** pour écouter dessus |
| 1024 à 49151 | ports **enregistrés** | applications (MySQL 3306, PostgreSQL 5432…) |
| 49152 à 65535 | ports **dynamiques** | choisis au hasard pour le côté client |

Essaie d'écouter sur le port 80 en tant qu'`etudiant` :

```bash
nc -l -p 80
```

```text
nc: bind: Permission denied
```

:::note Le port du client
Le client aussi a un port : le système en choisit un libre, au hasard, à chaque connexion. On l'appelle **port éphémère**. Linux ne suit pas exactement la plage de l'IANA : il pioche entre 32768 et 60999 (`cat /proc/sys/net/ipv4/ip_local_port_range`). C'est pour ça que tu as vu `192.168.1.10:38709` dans la [leçon précédente](/cours/reseaux/02-transport/01-tcp-udp).
:::

## Le socket

Une connexion TCP est identifiée par **quatre** valeurs : IP et port de chaque côté.

```text
192.168.1.10 : 38709   ⟷   192.168.1.20 : 7
└─ IP source ┘ └ port ┘     └ IP dest. ─┘ └ port ┘
```

:::definition Socket
Un **socket** est l'extrémité d'une communication : une adresse IP + un port (+ le protocole, TCP ou UDP). C'est aussi le nom de l'objet que les programmes utilisent pour communiquer (en Java : `java.net.Socket` et `ServerSocket`). Une connexion TCP relie deux sockets.
:::

Grâce au port du client, deux onglets de ton navigateur ouverts sur le même site ont deux connexions distinctes : même IP, même port côté serveur (443), mais deux ports client différents. Le serveur ne mélange pas les réponses.

## Lister les ports avec ss

`ss` (*socket statistics*) liste les sockets. Les options se combinent :

| Option | Effet |
|---|---|
| `-t` / `-u` | sockets TCP / UDP |
| `-l` | seulement ceux en **écoute** (*listening*) |
| `-n` | numéros au lieu des noms (`22` au lieu de `ssh`) : plus rapide et plus clair |
| `-p` | le programme qui utilise le socket (il faut `sudo` pour voir ceux des autres) |
| `-a` | tous : en écoute **et** connexions établies |

Les deux combinaisons à retenir :

- `ss -tlnp` : « qui écoute sur quel port TCP ? »
- `ss -tn` : « quelles connexions TCP sont ouvertes ? »

```bash
sudo ss -tlnp
```

```text
State   Recv-Q  Send-Q   Local Address:Port   Peer Address:Port  Process
LISTEN  0       1000           0.0.0.0:22          0.0.0.0:*      users:(("dropbear",pid=14,fd=4))
LISTEN  0       1                    *:7                 *:*      users:(("nc",pid=16,fd=3))
LISTEN  0       1000              [::]:22             [::]:*      users:(("dropbear",pid=14,fd=5))
LISTEN  0       9                    *:80                *:*      users:(("httpd",pid=12,fd=3))
```

(C'est sur `serveur`.) `dropbear` est le serveur SSH du labo, `httpd` le serveur web de BusyBox, `nc` fait tourner l'echo.

### L'adresse d'écoute

La colonne `Local Address` dit **sur quelle adresse** le service accepte des connexions :

| Adresse d'écoute | Accessible depuis |
|---|---|
| `0.0.0.0:22` | toutes les adresses IPv4 de la machine |
| `[::]:22` | toutes les adresses IPv6 |
| `*:80` | toutes les adresses, IPv4 et IPv6 |
| `127.0.0.1:5432` | **seulement la machine elle-même** |

:::warning « Ça marche en local mais pas depuis l'autre PC »
Si ton serveur (une API Spring Boot, une base PostgreSQL…) écoute sur `127.0.0.1`, il est invisible depuis le réseau. C'est un réglage de sécurité fréquent par défaut. `ss -tlnp` le montre tout de suite.
:::

:::note Sur une vraie Debian
`ss` vient du paquet `iproute2`, comme `ip`. L'ancienne commande `netstat -tlnp` (paquet `net-tools`) donne la même information ; le labo a une version BusyBox de `netstat`. Les colonnes de `ss` s'adaptent à la largeur de ton terminal : ne t'étonne pas si l'alignement change.
:::

## nc : ouvrir un port et s'y connecter

`nc` (*netcat*) est le couteau suisse du réseau. Il sait être **client** (se connecter) ou **serveur** (écouter).

| Commande | Rôle |
|---|---|
| `nc serveur 7` | client TCP : se connecter au port 7 de `serveur` |
| `nc -u serveur 9000` | client UDP |
| `nc -l -p 5000` | serveur TCP : écouter sur le port 5000 |
| `nc -lu -p 9000` | serveur UDP |
| `nc -z -w 1 serveur 80` | tester si le port est ouvert, sans rien envoyer |
| `-w 1` | abandonner après 1 seconde d'inactivité |

### Ouvrir un port et le voir

Sur `labo`, écoute sur le port 5000 en arrière-plan, et range ce qui arrive dans un fichier :

```bash
nc -l -p 5000 < /dev/null > /tmp/recu.txt &
ss -tln
```

```text
State      Recv-Q     Send-Q         Local Address:Port           Peer Address:Port     Process
LISTEN     0          1000                 0.0.0.0:22                  0.0.0.0:*
LISTEN     0          1000                    [::]:22                     [::]:*
LISTEN     0          1                          *:5000                      *:*
```

Le port 5000 est apparu. Depuis `serveur` (`machine serveur`), envoie-lui un message :

```bash
echo coucou | nc -w 1 labo 5000
exit
```

De retour sur `labo` :

```bash
cat /tmp/recu.txt
```

```text
coucou
```

:::warning Pourquoi `< /dev/null` ?
Un programme lancé en arrière-plan avec `&` qui essaie de lire le clavier est **suspendu** par le shell (`Stopped`). `< /dev/null` lui donne une entrée vide à la place du clavier. Et sans `-k`, `nc -l` s'arrête après la première connexion (`Done`).
:::

### Tester un port

```bash
nc -z -w 1 serveur 80; echo "code $?"
nc -z -w 1 serveur 81; echo "code $?"
```

```text
code 0
code 1
```

Code 0 : le port 80 est ouvert. Code 1 : rien sur le port 81.

:::danger Le scan de ports
Tester un à un les ports d'une machine, c'est un **scan de ports** (l'outil classique s'appelle `nmap`). Sur une machine qui ne t'appartient pas, sans autorisation, c'est considéré comme une tentative d'intrusion, et c'est puni par la loi. Dans le labo, vas-y.
:::

## TP

:::labo TP : ports et sockets
- [ ] Lance sur `labo` un serveur echo **permanent** sur le port 5000 : `nc -lk -p 5000 -e /bin/cat &` | ss -tln | grep -q ':5000 '
- [ ] Lance sur `labo` un écouteur sur le port 6000 qui écrit dans `/home/etudiant/recu.txt`, puis, **depuis `serveur`**, envoie-lui le mot `coucou` | grep -q coucou /home/etudiant/recu.txt
- [ ] Écris dans `/home/etudiant/ports-serveur.txt` les ports TCP en écoute sur `serveur`, un numéro par ligne | [ "$(sort -nu /home/etudiant/ports-serveur.txt | tr -s ' \n' ' ')" = '7 22 80 ' ]
- [ ] Quel programme écoute sur le port 22 de `labo` ? Écris son nom dans `/home/etudiant/proc22.txt` | [ "$(tr -d ' \n' < /home/etudiant/proc22.txt)" = dropbear ]
:::

## QCM

:::quiz Teste-toi
? Sur combien de bits est codé un numéro de port ?
- [ ] 8
- [x] 16
- [ ] 32
> De 0 à 65 535 = 2¹⁶ − 1.

? Quel est le port standard de SSH ?
- [ ] 21
- [x] 22
- [ ] 23
- [ ] 443

? Quel est le port standard de HTTPS ?
- [ ] 80
- [ ] 8080
- [x] 443

? Quelle commande liste les ports TCP en écoute avec le programme associé ?
- [ ] `ss -tn`
- [x] `sudo ss -tlnp`
- [ ] `ip route`
> `-t` TCP, `-l` en écoute, `-n` numérique, `-p` programme.

? Un service écoute sur `127.0.0.1:5432`. Qui peut s'y connecter ?
- [ ] Tout le réseau local
- [x] Seulement la machine elle-même
- [ ] Personne
> `127.0.0.1` est l'adresse de boucle locale.

? Qu'est-ce qui identifie une connexion TCP de façon unique ? (plusieurs réponses)
- [x] L'IP source
- [x] Le port source
- [x] L'IP destination
- [x] Le port destination
- [ ] L'adresse MAC du switch
> Les quatre ensemble (plus le protocole). Deux connexions vers le même serveur se distinguent par leur port source.

? Pourquoi `nc -l -p 80` échoue-t-il en tant qu'`etudiant` ?
- [ ] Le port 80 n'existe pas
- [x] Il faut être root pour écouter sur un port inférieur à 1024
- [ ] `nc` ne sait pas faire de HTTP
:::

## Exercices

:::exercise
1. Associe chaque service à son port : DNS, HTTP, HTTPS, SSH, SMTP, PostgreSQL, DHCP serveur, MySQL.
2. Dans `ss -tuln` sur `serveur`, pourquoi le port 53 apparaît-il avec `udp UNCONN` et pas `LISTEN` ?
3. Ton API Spring Boot répond sur `http://localhost:8080` depuis ton PC, mais pas depuis le téléphone d'un collègue sur le même Wi-Fi. `ss -tlnp` affiche `127.0.0.1:8080`. Explique et propose une solution.
4. Dans le labo, ouvre deux connexions en même temps vers le service echo de `serveur` (`sleep 20 | nc serveur 7 > /dev/null &`, deux fois). Donne les deux lignes de `ss -tn`. Qu'est-ce qui les distingue ?
5. Écris la commande `nc` qui teste si le port SSH de `distant` est ouvert, et celle qui teste son port 80. Explique les résultats.
6. Pourquoi les serveurs de développement (Spring Boot, Angular) utilisent-ils des ports comme 8080 ou 4200 plutôt que 80 ?
:::

:::details Solutions
1. DNS 53 (UDP surtout), HTTP 80, HTTPS 443, SSH 22, SMTP 25, PostgreSQL 5432, DHCP serveur 67 (UDP), MySQL 3306.
2. UDP n'a pas de connexion : un socket UDP ne « écoute » pas au sens de TCP, il attend des datagrammes. `ss` l'affiche donc `UNCONN` (non connecté).
3. L'API n'écoute que sur la boucle locale : elle n'accepte que les connexions venant du PC lui-même. Il faut la faire écouter sur toutes les adresses (`0.0.0.0`), par exemple avec `server.address=0.0.0.0` dans la configuration Spring Boot, et vérifier que le pare-feu du PC laisse passer le port 8080.
4. Deux lignes `ESTAB` avec la même adresse distante `192.168.1.20:7` et la même adresse locale `192.168.1.10`, mais deux **ports locaux** différents, choisis par le système entre 32768 et 60999.
5. `nc -z -w 1 distant 22; echo $?` renvoie 0 (SSH tourne sur `distant`). `nc -z -w 1 distant 80; echo $?` renvoie 1 : le web de `distant` est sur le port **8080**, pas 80.
6. Les ports inférieurs à 1024 demandent les droits root. Un développeur lance son serveur en utilisateur normal : il prend donc un port au-dessus de 1024.
:::
