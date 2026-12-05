## Trier ce qui entre

`serveur` fait tourner quatre services : web (80), SSH (22), echo (7), DNS (53). Tout le monde, depuis n'importe quel réseau, peut s'y connecter. Or le service echo ne sert qu'aux tests, et on aimerait que seul le réseau local accède au web. Il faut un **pare-feu**.

:::definition Pare-feu (firewall)
Un **pare-feu** examine chaque paquet et décide, d'après des **règles**, de le laisser passer ou non. Les critères : adresses IP source et destination, protocole (TCP, UDP, ICMP), ports, interface, état de la connexion.
:::

Un pare-feu peut être :

- **sur la machine** elle-même : il protège ce seul hôte (c'est ce qu'on va faire sur `serveur`) ;
- **sur un routeur** ou un boîtier dédié : il filtre le trafic **entre** des réseaux (entre Internet et le réseau de l'entreprise, entre le Wi-Fi invités et les serveurs).

## iptables et les chaînes

Sous Linux, le filtrage est fait par le noyau (le module **Netfilter**) et se configure avec la commande `iptables`. Les règles de filtrage sont dans la table `filter` (celle par défaut), rangées en trois **chaînes** selon le chemin du paquet :

```text
                    paquet pour cette machine ──▶ INPUT ──▶ programme local (httpd, sshd…)
paquet entrant ──▶ décision
                   de routage                                          programme local
                    paquet à faire passer ─────▶ FORWARD ──▶ sortie          │
                    (machine = routeur)                                      ▼
                                                                OUTPUT ──▶ sortie
```

| Chaîne | Paquets concernés | Exemple |
|---|---|---|
| `INPUT` | destinés à **cette** machine | une connexion au web de `serveur`, sur `serveur` |
| `OUTPUT` | émis **par** cette machine | `serveur` qui fait un `wget` |
| `FORWARD` | qui **traversent** la machine (routeur) | `labo` → `distant`, sur `routeur` |

Chaque chaîne a une **politique** (*policy*) : ce qu'on fait d'un paquet qui ne correspond à **aucune** règle. Au départ, tout est ouvert :

```bash
sudo iptables -L
```

```text
Chain INPUT (policy ACCEPT)
target     prot opt source               destination

Chain FORWARD (policy ACCEPT)
target     prot opt source               destination

Chain OUTPUT (policy ACCEPT)
target     prot opt source               destination
```

(Sans `sudo`, la commande répond `Permission denied (you must be root)`.)

## Les règles

Une règle = des **critères** + une **cible** (ce qu'on fait si le paquet correspond). Les règles d'une chaîne sont lues **dans l'ordre**, de haut en bas ; la **première** qui correspond décide. Si aucune ne correspond, c'est la politique.

| Cible | Effet |
|---|---|
| `ACCEPT` | laisser passer |
| `DROP` | jeter **en silence** : l'expéditeur attend, puis abandonne (délai dépassé) |
| `REJECT` | refuser **en prévenant** l'expéditeur : il reçoit une erreur immédiate |

| Option | Sens |
|---|---|
| `-A CHAÎNE` / `-I CHAÎNE` | ajouter une règle à la fin / insérer au début |
| `-D CHAÎNE n` | supprimer la règle n° n |
| `-F [CHAÎNE]` | vider toutes les règles (*flush*) |
| `-P CHAÎNE CIBLE` | changer la politique |
| `-L -n --line-numbers` / `-S` | lister (tableau numéroté / sous forme de commandes) |
| `-p tcp` / `udp` / `icmp` | protocole |
| `--dport 80` / `--sport` | port de destination / source (avec `-p tcp` ou `udp`) |
| `-s 10.0.0.0/24` / `-d` | adresse ou réseau source / destination |
| `-i eth0` / `-o eth0` | interface d'entrée / de sortie |
| `-m state --state ESTABLISHED,RELATED` | paquets appartenant à une connexion déjà acceptée |
| `-j CIBLE` | la cible (*jump*) |

## Bloquer un port

Sur `serveur` (`machine serveur`), bloque le web :

```bash
sudo iptables -A INPUT -p tcp --dport 80 -j DROP
sudo iptables -L INPUT -n --line-numbers
```

```text
Chain INPUT (policy ACCEPT)
num  target     prot opt source               destination
1    DROP       6    --  0.0.0.0/0            0.0.0.0/0            tcp dpt:80
```

Lecture : règle n° 1, jeter (`DROP`) les paquets TCP (`6`) de n'importe qui (`0.0.0.0/0`) vers n'importe quelle adresse de la machine, port de destination 80.

:::note La colonne prot dans le labo
L'`iptables` du labo affiche le **numéro** du protocole : `6` = TCP, `17` = UDP, `1` = ICMP, `0` = tous. Sur Debian, tu verras le nom (`tcp`, `udp`, `icmp`, `all`). `iptables -S`, lui, affiche toujours les noms.
:::

Depuis `labo` :

```bash
wget -T 3 -qO- http://serveur/; echo "code: $?"
```

```text
wget: download timed out
code: 1
```

Avec `DROP`, `labo` n'a **aucune** réponse : il attend 3 secondes (`-T 3`) et abandonne. Les autres services ne sont pas touchés : `echo test | nc -w 2 serveur 7` répond toujours `test`.

Remplace la règle par un `REJECT` (sur `serveur`) :

```bash
sudo iptables -D INPUT 1
sudo iptables -A INPUT -p tcp --dport 80 -j REJECT
```

Depuis `labo` :

```text
wget: can't connect to remote host (192.168.1.20): Connection refused
code: 1
```

L'erreur est immédiate : `serveur` a répondu « refusé ».

:::tip DROP ou REJECT ?
`REJECT` est plus poli et rend le dépannage plus facile (on sait tout de suite que c'est bloqué). `DROP` ne donne aucune information à un attaquant qui scanne les ports, mais fait patienter les clients légitimes. On utilise souvent `DROP` face à Internet et `REJECT` en interne.
:::

## L'ordre des règles

Les règles sont lues dans l'ordre : la première qui correspond gagne. Avec :

```text
-A INPUT -p tcp --dport 80 -j DROP
-A INPUT -s 192.168.1.10 -p tcp --dport 80 -j ACCEPT
```

`labo` (192.168.1.10) est **bloqué** : la première règle l'arrête, la seconde n'est jamais lue. Pour faire une exception, elle doit être **avant** : `iptables -I INPUT -s 192.168.1.10 -p tcp --dport 80 -j ACCEPT` (`-I` insère en tête).

## Tout interdire sauf…

L'approche sûre est la **liste blanche** : politique `DROP`, et on n'autorise que ce qui est nécessaire. Sur `serveur` :

```bash
sudo iptables -F INPUT
sudo iptables -A INPUT -i lo -j ACCEPT
sudo iptables -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 80 -s 192.168.1.0/24 -j ACCEPT
sudo iptables -A INPUT -p icmp -j ACCEPT
sudo iptables -P INPUT DROP
sudo iptables -S
```

```text
-P INPUT DROP
-P FORWARD ACCEPT
-P OUTPUT ACCEPT
-A INPUT -i lo -j ACCEPT
-A INPUT -m state --state RELATED,ESTABLISHED -j ACCEPT
-A INPUT -p tcp -m tcp --dport 22 -j ACCEPT
-A INPUT -s 192.168.1.0/24 -p tcp -m tcp --dport 80 -j ACCEPT
-A INPUT -p icmp -j ACCEPT
```

| Règle | Pourquoi |
|---|---|
| `-i lo -j ACCEPT` | les programmes de la machine se parlent entre eux par `127.0.0.1` |
| `--state ESTABLISHED,RELATED` | laisser entrer les **réponses** aux connexions déjà acceptées, et celles que `serveur` a lui-même ouvertes |
| `--dport 22` | SSH, pour administrer (et ne pas s'enfermer dehors) |
| `--dport 80 -s 192.168.1.0/24` | le web, seulement pour le réseau local |
| `-p icmp` | `ping` et les messages d'erreur ICMP |
| `-P INPUT DROP` | tout le reste est jeté |

Depuis `labo`, le web marche, l'echo est bloqué… et une surprise :

```bash
wget -T 3 -qO /dev/null http://serveur/; echo "web: $?"
echo test | nc -w 2 serveur 7; echo "echo: $?"
nslookup -type=a www.lan
```

```text
web: 0
echo: 1
;; connection timed out; no servers could be reached

```

Le **DNS** ne répond plus : on a oublié d'autoriser le port **UDP 53**. Une liste blanche oblige à recenser **tous** les services. Il manque : `sudo iptables -A INPUT -p udp --dport 53 -j ACCEPT`.

### Pourquoi ESTABLISHED est indispensable

Sur `serveur`, avec ces règles, `wget -T 3 -qO- http://distant:8080/` **fonctionne** : la requête sort par `OUTPUT` (ouverte), et la réponse de `distant` revient par `INPUT`, où elle est acceptée par la règle `ESTABLISHED`. Le module de **suivi de connexions** reconnaît qu'elle appartient à une connexion ouverte par `serveur`. Sans cette règle, il faudrait autoriser tous les ports sources possibles des réponses : autant tout ouvrir.

:::danger Ne t'enferme pas dehors
Sur un serveur distant administré par SSH, passer la politique à `DROP` **avant** d'avoir autorisé le port 22 (et `ESTABLISHED`) coupe ta propre session. Tu n'as plus qu'à te déplacer dans la salle serveur. Ajoute toujours les règles d'autorisation **d'abord**, la politique `DROP` **en dernier**. (Dans le labo, « Réinitialiser » répare tout.)
:::

## Filtrer sur un routeur : FORWARD

Sur `routeur`, les paquets entre `labo` et `distant` passent par la chaîne `FORWARD`. Par exemple, pour empêcher le réseau 192.168.1.0/24 d'accéder au web de `distant` tout en laissant le reste :

```bash
sudo iptables -A FORWARD -s 192.168.1.0/24 -d 10.0.0.5 -p tcp --dport 8080 -j REJECT
```

C'est le principe d'un pare-feu d'entreprise : une **politique** entre zones (Internet, serveurs publics, postes internes), appliquée sur la machine qui les relie.

## Rendre les règles permanentes

Comme les commandes `ip`, les règles `iptables` sont perdues au redémarrage.

- `sudo iptables-save > regles.v4` écrit les règles dans un fichier (au format de `iptables -S`) ; `sudo iptables-restore < regles.v4` les recharge.
- Sur Debian, le paquet `iptables-persistent` recharge automatiquement `/etc/iptables/rules.v4` au démarrage.

:::info nftables, ufw, firewalld
Le successeur d'`iptables` s'appelle **nftables** (commande `nft`), utilisé par défaut depuis Debian 10. La commande `iptables` y existe encore, mais traduit les règles pour nftables (elle affiche `iptables v1.8.x (nf_tables)`). Le labo utilise l'ancien moteur (`legacy`). Il existe aussi des outils plus simples par-dessus : **ufw** sur Ubuntu (`sudo ufw allow 22/tcp`) et **firewalld** sur Red Hat / Fedora. Les notions (chaînes, politique, état, ordre des règles) restent les mêmes.
:::

:::note Les ACL sur matériel Cisco (R4B.11, R4B.12)
Sur un routeur Cisco, le filtrage se fait avec des **ACL** (*Access Control Lists*), appliquées à une interface, en entrée ou en sortie :

```text
R1(config)# access-list 101 deny tcp any host 192.168.1.20 eq 80
R1(config)# access-list 101 permit ip any any
R1(config)# interface g0/1
R1(config-if)# ip access-group 101 in
```

Mêmes principes qu'`iptables` : les lignes sont lues dans l'ordre, la première qui correspond décide. Et chaque ACL se termine par un **refus implicite** (`deny any`) invisible : sans la ligne `permit ip any any`, tout le reste serait bloqué. Les ACL **standard** (numéros 1 à 99) ne regardent que l'adresse source ; les ACL **étendues** (100 à 199) regardent aussi la destination, le protocole et les ports.
:::

## TP

:::labo TP : un pare-feu sur serveur
@setup dans serveur iptables -F
@setup dans serveur iptables -P INPUT ACCEPT
Toutes les règles se posent **sur `serveur`** (`machine serveur`, puis `sudo iptables …`). Tu vérifies leur effet depuis `labo` et `distant`.

- [ ] Bloque le web de `serveur` (port TCP 80) avec `DROP` : `wget` depuis `labo` doit échouer après un délai | dans serveur iptables -S INPUT | grep -q -- '--dport 80 -j DROP' && ! wget -T 2 -q -O /dev/null http://serveur/
- [ ] Refuse (`REJECT`) le service echo (port TCP 7) : `nc` doit échouer tout de suite | dans serveur iptables -S INPUT | grep -- '--dport 7 ' | grep -q REJECT && ! (echo test | nc -w 1 serveur 7 | grep -q test)
- [ ] Empêche le réseau `10.0.0.0/24` de faire un `ping` vers `serveur`, mais pas `labo` | ! dans distant ping -c 1 -W 1 192.168.1.20 && ping -c 1 -W 1 192.168.1.20
- [ ] Sauvegarde tes règles dans `/home/etudiant/regles.txt` avec `sudo iptables -S` (sur `serveur`) | grep -q -- '--dport 80 -j DROP' /home/etudiant/regles.txt
:::

## QCM

:::quiz Teste-toi
? Quelle chaîne filtre les paquets destinés à la machine elle-même ?
- [x] `INPUT`
- [ ] `OUTPUT`
- [ ] `FORWARD`
> `FORWARD` : les paquets qui traversent la machine (routeur). `OUTPUT` : ceux qu'elle émet.

? Quelle est la différence entre `DROP` et `REJECT` ?
- [ ] Aucune
- [x] `DROP` jette sans rien dire, `REJECT` renvoie une erreur à l'expéditeur
- [ ] `REJECT` jette sans rien dire, `DROP` renvoie une erreur
> Avec DROP, le client attend jusqu'au délai d'expiration ; avec REJECT, il a « Connection refused » tout de suite.

? Les règles d'une chaîne sont `1. DROP tcp dport 80` puis `2. ACCEPT tcp dport 80 depuis 192.168.1.10`. 192.168.1.10 peut-il accéder au web ?
- [ ] Oui, la règle 2 est plus précise
- [x] Non, la règle 1 correspond d'abord et décide
> Première règle qui correspond = décision. Il faut insérer l'exception avant (`-I`).

? À quoi sert la politique d'une chaîne ?
- [ ] À nommer la chaîne
- [x] À décider du sort des paquets qui ne correspondent à aucune règle
- [ ] À trier les règles

? Avec une politique `INPUT DROP`, pourquoi ajoute-t-on `-m state --state ESTABLISHED,RELATED -j ACCEPT` ?
- [ ] Pour accepter toutes les nouvelles connexions
- [x] Pour laisser entrer les réponses aux connexions déjà acceptées ou ouvertes par la machine
- [ ] Pour journaliser les paquets

? Tu passes la politique INPUT d'un serveur distant à DROP sans autre règle. Que se passe-t-il ?
- [ ] Rien, ta session SSH est protégée
- [x] Ta session SSH est coupée et tu ne peux plus te reconnecter
- [ ] Le serveur redémarre
> D'où la règle : les autorisations d'abord, la politique DROP en dernier.

? Quelle commande liste les règles sous forme de commandes réutilisables ?
- [ ] `iptables -L`
- [x] `iptables -S`
- [ ] `iptables -F`
> `-F` vide les règles : attention !
:::

## Exercices

:::exercise
1. Écris les règles `iptables` pour : a. autoriser SSH seulement depuis `192.168.1.10` ; b. refuser (REJECT) le port 3306 (MySQL) à tout le monde ; c. jeter tout ce qui vient de `10.0.0.0/24`.
2. Remets dans le bon ordre ces règles pour que `labo` (et seulement lui) accède au web : `-A INPUT -p tcp --dport 80 -j DROP` ; `-A INPUT -s 192.168.1.10 -p tcp --dport 80 -j ACCEPT`.
3. Avec la liste blanche de la leçon (politique DROP), le DNS de `serveur` ne répond plus. Écris la règle manquante. Pourquoi ne faut-il pas oublier `-p udp` ?
4. Sur `routeur`, écris une règle qui empêche `distant` d'ouvrir une connexion SSH vers le réseau 192.168.1.0/24. Dans quelle chaîne ?
5. Un client signale qu'un site « charge dans le vide pendant 30 s puis échoue ». Un autre que « la connexion est refusée tout de suite ». Quelle cible de pare-feu peut expliquer chaque cas ?
6. Dans le labo, applique la liste blanche de la leçon sur `serveur`, puis vérifie depuis `labo` : web, echo, `ping`, DNS, SSH (`nc -z -w 1 serveur 22`). Corrige pour que le DNS remarche.
:::

:::details Solutions
1. a. `iptables -A INPUT -s 192.168.1.10 -p tcp --dport 22 -j ACCEPT` puis `iptables -A INPUT -p tcp --dport 22 -j DROP` (ou une politique DROP). b. `iptables -A INPUT -p tcp --dport 3306 -j REJECT`. c. `iptables -A INPUT -s 10.0.0.0/24 -j DROP`.
2. L'`ACCEPT` pour 192.168.1.10 **d'abord**, puis le `DROP` pour tous les autres.
3. `iptables -A INPUT -p udp --dport 53 -j ACCEPT` (on peut ajouter la même en `tcp` pour les grosses réponses). `--dport` n'existe qu'avec un protocole qui a des ports : sans `-p udp`, `iptables` refuse la règle ; et avec `-p tcp`, elle ne concernerait pas les requêtes DNS, qui passent en UDP.
4. Chaîne `FORWARD`, car les paquets traversent le routeur : `iptables -A FORWARD -s 10.0.0.5 -d 192.168.1.0/24 -p tcp --dport 22 -j REJECT` (ou `-s 10.0.0.0/24` pour tout le réseau).
5. 30 s puis échec : `DROP` (aucune réponse, le client attend son délai). Refus immédiat : `REJECT` (ou aucun service sur ce port).
6. Résultats attendus : web `0`, echo `1` (bloqué), `ping` OK (ICMP autorisé), DNS `connection timed out`, SSH `0`. Correction : `sudo iptables -A INPUT -p udp --dport 53 -j ACCEPT` ; `nslookup -type=a www.lan` répond de nouveau.
:::
