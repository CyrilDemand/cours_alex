## Dix appareils, une seule adresse publique

Chez toi, ton PC, ton téléphone et ta console ont des adresses comme `192.168.1.x`. Ce sont des adresses **privées** : elles ne sont pas routées sur Internet (voir [les adresses particulières](/cours/reseaux/01-bases/03-adressage-ipv4#les-adresses-particulieres)). Des millions de foyers utilisent exactement les mêmes. Ta box, elle, a **une seule** adresse **publique**, donnée par ton opérateur.

Comment ton PC peut-il alors charger une page web ? Grâce à la box, qui fait du **NAT**.

:::definition NAT
Le **NAT** (*Network Address Translation*, traduction d'adresses) consiste, pour un routeur, à **réécrire les adresses IP** (et souvent les ports) des paquets qui le traversent. Le cas le plus courant : remplacer l'adresse privée de la source par l'adresse publique du routeur.
:::

## Le principe

Prenons ton PC (192.168.1.10) qui se connecte à un serveur web (198.51.100.80) à travers une box dont l'adresse publique est 203.0.113.5.

```text
PC 192.168.1.10 ──── box ───────────────────── Internet ──── serveur web 198.51.100.80
               192.168.1.254 │ 203.0.113.5
```

1. **Aller.** Le PC envoie `192.168.1.10:40000 → 198.51.100.80:443`.
2. La box **remplace la source** par sa propre adresse publique : `203.0.113.5:40000 → 198.51.100.80:443`. Elle note la correspondance dans sa **table de traduction**.
3. Le serveur répond à **203.0.113.5:40000**, la seule adresse qu'il voit.
4. **Retour.** La box consulte sa table, retrouve que cette connexion appartient au PC, et **remplace la destination** : `198.51.100.80:443 → 192.168.1.10:40000`.

| Côté privé (avant) | Côté public (après) | Destination |
|---|---|---|
| 192.168.1.10:40000 | 203.0.113.5:40000 | 198.51.100.80:443 |
| 192.168.1.11:40000 | 203.0.113.5:40001 | 198.51.100.80:443 |
| 192.168.1.12:51234 | 203.0.113.5:51234 | 192.0.2.53:53 |

Deuxième ligne : deux machines ont choisi le même port source. La box change aussi le **port** (40001) pour pouvoir distinguer les réponses. Cette variante, la plus courante, s'appelle **PAT** ou **NAPT** (*Port Address Translation*) : c'est elle qui permet de cacher tout un réseau derrière **une** adresse.

:::note Adresses d'exemple
`203.0.113.x`, `198.51.100.x` et `192.0.2.x` sont des plages **réservées à la documentation** : elles n'appartiennent à personne, on les utilise dans les cours et les exemples.
:::

## Mettre en place le NAT avec iptables

Sous Linux, le NAT se configure avec `iptables`, l'outil qui gère le filtrage des paquets dans le noyau (on l'utilise aussi pour le [pare-feu](/cours/reseaux/04-services-securite/04-pare-feu)). Les règles sont rangées dans des **tables** ; celle du NAT s'appelle `nat`.

### La situation dans le labo

Pour le TP, on fait jouer à `distant` le rôle d'Internet : on lui retire sa route par défaut (`dans distant ip route del default`, fait automatiquement par le TP). Comme un vrai serveur d'Internet, il ne connaît plus le réseau privé 192.168.1.0/24.

```bash
wget -T 3 -O nat.html http://distant:8080/
```

```text
Connecting to distant:8080 (10.0.0.5:8080)
wget: download timed out
```

La requête arrive, mais `distant` ne sait pas répondre à 192.168.1.10.

### La règle MASQUERADE

Sur `routeur` (`machine routeur`) :

```bash
sudo iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE
```

| Morceau | Signification |
|---|---|
| `-t nat` | travailler dans la table `nat` |
| `-A POSTROUTING` | **ajouter** (*append*) une règle à la chaîne `POSTROUTING` : les paquets **après** la décision de routage, juste avant qu'ils sortent |
| `-o eth1` | seulement les paquets qui **sortent** par `eth1` (côté `distant`, « côté Internet ») |
| `-j MASQUERADE` | action : remplacer l'adresse source par celle de l'interface de sortie (10.0.0.254) |

```bash
sudo iptables -t nat -L POSTROUTING -n
```

```text
Chain POSTROUTING (policy ACCEPT)
target     prot opt source               destination
MASQUERADE  0    --  0.0.0.0/0            0.0.0.0/0
```

(`-L` liste les règles, `-n` affiche les adresses en chiffres. Dans le labo, la colonne `prot` affiche le numéro du protocole : `0` = tous, `6` = TCP, `1` = ICMP ; sur Debian, tu verras plutôt `all`, `tcp`, `icmp`.)

De retour sur `labo`, la page arrive :

```bash
wget -O nat.html http://distant:8080/
```

```text
Connecting to distant:8080 (10.0.0.5:8080)
saving to 'nat.html'
nat.html             100% |****************************************************|   173  0:00:00 ETA
'nat.html' saved
```

### Ce que voit distant

Ouvre une connexion qui dure (`sleep 30 | nc distant 22 > /dev/null &`), puis compare les deux côtés avec `ss -tn`. Sur `labo` :

```text
State     Recv-Q     Send-Q         Local Address:Port            Peer Address:Port     Process
ESTAB     0          0               192.168.1.10:44681               10.0.0.5:22
```

Sur `distant` :

```text
State     Recv-Q     Send-Q         Local Address:Port           Peer Address:Port      Process
ESTAB     0          0                   10.0.0.5:22               10.0.0.254:44681
```

`distant` croit parler à **10.0.0.254**, le routeur. Il ne connaît pas l'existence de `labo`. C'est exactement ce qui se passe entre ta box et Internet.

:::info MASQUERADE ou SNAT ?
`MASQUERADE` prend automatiquement l'adresse de l'interface de sortie : pratique quand elle change (box dont l'opérateur change l'adresse publique). Si l'adresse publique est fixe, on écrit plutôt `-j SNAT --to-source 203.0.113.5`, un peu plus efficace.
:::

:::note Le suivi de connexions
Le routeur ne réfléchit qu'au **premier** paquet de chaque connexion. Ensuite, le module de **suivi de connexions** (*conntrack*) du noyau se souvient de la traduction et l'applique à tous les paquets suivants, dans les deux sens. Sur Debian, `sudo conntrack -L` (paquet `conntrack`) affiche cette table ; le labo n'a pas cet outil.
:::

## Dans l'autre sens : la redirection de port

Le NAT ci-dessus ne laisse passer que les connexions **sortantes**. Si quelqu'un sur Internet veut se connecter à ton PC, il ne peut viser que l'adresse publique de la box… qui ne sait pas à quelle machine transmettre.

Pour héberger un serveur derrière une box, on configure une **redirection de port** (*port forwarding*) : « ce qui arrive sur le port 8080 de la box, envoie-le au port 80 de 192.168.1.20 ». C'est du **DNAT** (NAT de destination). Sur `routeur` :

```bash
sudo iptables -t nat -A PREROUTING -i eth1 -p tcp --dport 8080 -j DNAT --to-destination 192.168.1.20:80
```

`PREROUTING` : on change la destination **avant** la décision de routage, pour que le paquet soit ensuite routé vers `serveur`. Depuis `distant` :

```bash
wget -qO- http://10.0.0.254:8080/
```

```text
<!doctype html>
<html><head><meta charset="utf-8"><title>Serveur du labo</title></head>
<body><h1>Bonjour depuis serveur (192.168.1.20) !</h1></body></html>
```

`distant` a demandé une page au **routeur**, et c'est `serveur` qui a répondu.

| | SNAT / MASQUERADE | DNAT |
|---|---|---|
| Ce qui change | l'adresse **source** | l'adresse **destination** |
| Chaîne | `POSTROUTING` | `PREROUTING` |
| Usage | sortir sur Internet avec une adresse privée | publier un serveur interne (redirection de port) |

## Les limites du NAT

- Une machine derrière un NAT n'est pas joignable de l'extérieur sans redirection de port. Pour un serveur, c'est une contrainte ; certains y voient une protection, mais **le NAT n'est pas un pare-feu**.
- Il casse le principe « bout en bout » d'IP : certains protocoles (appels VoIP, jeux en pair à pair) doivent ruser pour traverser les NAT.
- Les opérateurs mobiles, à court d'adresses, empilent un deuxième NAT chez eux : le **CGNAT** (*Carrier-Grade NAT*). Ton téléphone est alors derrière deux NAT.
- En **IPv6**, chaque machine a une adresse globale : le NAT n'est plus nécessaire. La protection vient alors du pare-feu.

## TP

:::labo TP : le NAT
@setup dans distant ip route del default
@setup dans routeur iptables -t nat -F
Au démarrage du TP, `distant` n'a plus de route par défaut : il ne connaît plus le réseau 192.168.1.0/24, comme un serveur d'Internet. N'ajoute **pas** de route sur `distant` : le but est que le routeur fasse du NAT.

- [ ] Sur `routeur`, ajoute la règle de NAT qui masque les adresses des paquets sortant par `eth1` | dans routeur iptables -t nat -S POSTROUTING | grep -q -- '-o eth1 -j MASQUERADE'
- [ ] Depuis `labo`, télécharge la page de `distant` (port 8080) dans `/home/etudiant/nat.html` | grep -q 'ici distant' /home/etudiant/nat.html && ! dans distant ip route | grep -q '^192.168.1'
- [ ] Ouvre une connexion vers `distant`, regarde-la avec `ss -tn` **sur `distant`**, et écris dans `/home/etudiant/source.txt` l'adresse IP que `distant` voit comme source | [ "$(tr -d ' \n' < /home/etudiant/source.txt)" = 10.0.0.254 ]
:::

## QCM

:::quiz Teste-toi
? Pourquoi a-t-on besoin du NAT pour aller sur Internet depuis un réseau en 192.168.1.0/24 ?
- [ ] Parce que ces adresses sont trop lentes
- [x] Parce que les adresses privées ne sont pas routées sur Internet
- [ ] Parce que le DNS ne connaît pas ces adresses
> Le serveur distant ne saurait pas où renvoyer la réponse.

? Que fait la règle `iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE` ?
- [ ] Elle bloque les paquets qui sortent par eth1
- [x] Elle remplace l'adresse source des paquets sortant par eth1 par l'adresse de eth1
- [ ] Elle redirige un port vers un serveur interne

? Comment le routeur sait-il à quelle machine interne renvoyer une réponse ?
- [ ] Il l'envoie en broadcast à toutes les machines
- [x] Il a gardé la correspondance dans sa table de traduction (suivi de connexions)
- [ ] La réponse contient l'adresse privée
> La réponse est adressée au routeur ; c'est sa table qui fait le lien.

? Tu veux rendre ton serveur web interne (192.168.1.20:80) accessible depuis Internet. Il te faut :
- [ ] Une règle MASQUERADE
- [x] Une redirection de port (DNAT)
- [ ] Une route par défaut sur le serveur web uniquement
> DNAT change la destination des paquets entrants.

? Que signifie PAT (ou NAPT) ?
- [x] Le routeur traduit aussi les numéros de port, pour cacher plusieurs machines derrière une seule adresse
- [ ] Le routeur ne traduit que les ports, jamais les adresses
- [ ] Un NAT réservé à IPv6

? Le NAT remplace-t-il un pare-feu ?
- [ ] Oui, il bloque tout ce qui entre
- [x] Non : c'est un effet de bord, pas une politique de sécurité
> Une règle DNAT mal placée, un protocole qui ouvre des ports tout seul (UPnP)… seul un vrai pare-feu applique une politique claire.
:::

## Exercices

:::exercise
1. Trois PC (192.168.1.10, .11, .12) ouvrent chacun une connexion vers `198.51.100.80:443` avec le port source 50000. La box a l'adresse publique 203.0.113.5. Propose une table de traduction possible.
2. Dans la règle `iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE`, que se passerait-il si on écrivait `-o eth0` sur `routeur` ?
3. Écris la règle `iptables` qui redirige le port 2222 de l'interface `eth1` du routeur vers le port SSH (22) de `serveur`. Comment tester depuis `distant` ?
4. Pourquoi une console de jeu derrière un CGNAT a-t-elle du mal à héberger une partie en ligne ?
5. En IPv6, ton PC a une adresse globale. Faut-il encore du NAT ? Qu'est-ce qui le protège ?
:::

:::details Solutions
1. Par exemple : `192.168.1.10:50000 ↔ 203.0.113.5:50000`, `192.168.1.11:50000 ↔ 203.0.113.5:50001`, `192.168.1.12:50000 ↔ 203.0.113.5:50002`. Le premier garde son port ; les suivants reçoivent un port libre, pour que les réponses soient distinguables.
2. Ce sont les paquets sortant vers le réseau **local** (vers `labo` et `serveur`) qui seraient masqués. Les paquets vers `distant` garderaient leur adresse 192.168.1.10, et `distant` (sans route) ne pourrait toujours pas répondre.
3. `sudo iptables -t nat -A PREROUTING -i eth1 -p tcp --dport 2222 -j DNAT --to-destination 192.168.1.20:22`. Depuis `distant` : `nc -z -w 1 10.0.0.254 2222; echo $?` doit afficher 0, ou `ssh -p 2222 etudiant@10.0.0.254` pour ouvrir une session sur `serveur`.
4. Héberger une partie, c'est accepter des connexions **entrantes**. Derrière un CGNAT, l'adresse publique est partagée par des centaines de clients et gérée par l'opérateur : impossible d'y configurer une redirection de port.
5. Non : chaque machine a une adresse unique et routable, il n'y a rien à traduire. C'est le **pare-feu** (de la box, du PC) qui bloque les connexions entrantes non désirées.
:::
