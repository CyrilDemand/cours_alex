## L'adresse IP ne suffit pas

Grâce à IP, un paquet arrive sur la bonne **machine**. Mais `serveur` fait tourner plusieurs programmes à la fois : un serveur web, un serveur SSH, un serveur DNS… À **quel programme** donner les données ? Et si un paquet se perd en route, qui s'en aperçoit ?

C'est le travail de la couche **transport** (couche 4). Elle a deux protocoles, avec deux philosophies opposées :

- **TCP** (*Transmission Control Protocol*) : fiable, mais plus lent à démarrer ;
- **UDP** (*User Datagram Protocol*) : rapide et léger, mais sans garantie.

Les deux utilisent des **ports** : un numéro de 0 à 65 535 qui désigne un programme sur la machine (80 pour le web, 22 pour SSH…). La [leçon suivante](/cours/reseaux/02-transport/02-ports-sockets) les détaille.

## TCP : la conversation téléphonique

Avec TCP, on **établit une connexion** avant de parler, comme un appel : « Allô ? », « Oui, je t'écoute », « OK, je commence ». Ensuite, chaque morceau envoyé est **confirmé** par le destinataire.

### La poignée de main en trois temps

Quand `labo` se connecte au serveur web de `serveur`, trois segments sont échangés avant toute donnée :

```text
labo (port 40000)                                   serveur (port 80)
      │                                                    │
      │ ── SYN        seq=100 ──────────────────────────▶  │  « je veux me connecter »
      │                                                    │
      │ ◀─────────────── SYN-ACK  seq=300 ack=101 ──────  │  « d'accord, et moi aussi »
      │                                                    │
      │ ── ACK        ack=301 ──────────────────────────▶  │  « bien reçu »
      │                                                    │
      │          connexion établie (ESTABLISHED)           │
```

- **SYN** (*synchronize*) : demande d'ouverture. Chaque côté choisit un **numéro de séquence** de départ (ici 100 et 300 ; en vrai, un nombre aléatoire).
- **ACK** (*acknowledgement*) : accusé de réception. `ack=101` veut dire « j'ai tout reçu jusqu'à 100, j'attends la suite à partir de 101 ».

:::definition Poignée de main TCP (three-way handshake)
Échange **SYN → SYN-ACK → ACK** qui ouvre une connexion TCP. Il permet aux deux côtés de vérifier que l'autre est joignable et de se mettre d'accord sur les numéros de séquence.
:::

### Ce que TCP garantit

| Mécanisme | Comment | Ce que ça garantit |
|---|---|---|
| Numéros de séquence | chaque octet envoyé est numéroté | les données sont remises **dans l'ordre** |
| Accusés de réception (ACK) | le destinataire confirme ce qu'il a reçu | l'émetteur sait ce qui est arrivé |
| Retransmission | sans ACK au bout d'un certain délai, on renvoie | **aucune perte** |
| Somme de contrôle | calculée sur chaque segment | les données abîmées sont détectées et jetées (puis renvoyées) |
| Contrôle de flux (fenêtre) | le destinataire annonce combien il peut encore recevoir | un serveur rapide ne noie pas un client lent |

À la fin, chaque côté envoie un **FIN** (« j'ai fini ») que l'autre confirme par un ACK. Un segment **RST** (*reset*) coupe brutalement la connexion, par exemple quand personne n'écoute sur le port demandé.

## UDP : la carte postale

Avec UDP, pas de connexion : on envoie un **datagramme** et c'est tout. Pas d'accusé de réception, pas de retransmission, pas d'ordre garanti. S'il se perd, personne ne le saura (sauf si le programme lui-même s'en occupe).

L'intérêt : c'est **rapide**. L'en-tête UDP fait **8 octets** (ports source et destination, longueur, somme de contrôle), contre **20 octets minimum** pour TCP, et il n'y a pas d'aller-retour avant d'envoyer.

:::example Pourquoi la visio utilise UDP
Dans un appel vidéo, une image qui arrive avec une seconde de retard ne sert plus à rien. Mieux vaut la perdre et afficher la suivante que bloquer tout le flux pour la renvoyer, comme le ferait TCP.
:::

## TCP ou UDP ?

| | TCP | UDP |
|---|---|---|
| Connexion | oui (poignée de main) | non |
| Fiabilité | ordre et livraison garantis | aucune garantie |
| En-tête | 20 octets minimum | 8 octets |
| Unité | segment | datagramme |
| Vitesse | plus lent à démarrer, ralentit en cas de pertes | immédiat |
| Exemples | web (HTTP/HTTPS), SSH, mail (SMTP, IMAP), bases de données | DNS, DHCP, visio, jeux en ligne, streaming en direct, NTP (l'heure) |

:::info Et HTTP/3 ?
La dernière version du web, HTTP/3, utilise **QUIC**, un protocole construit sur UDP. Il refait lui-même la fiabilité de TCP, mais plus vite (moins d'allers-retours à l'ouverture). Comme quoi, UDP + un peu de travail dans le programme peut battre TCP.
:::

## Observer la différence dans le labo

### Une connexion TCP

`serveur` fait tourner un service **echo** sur le port TCP 7 : il renvoie tout ce qu'on lui envoie. `nc` (*netcat*) ouvre une connexion et envoie ce qu'il lit :

```bash
echo bonjour | nc serveur 7
```

```text
bonjour
```

Pour **voir** la connexion, on la garde ouverte 20 secondes en arrière-plan (`sleep 20 |` retarde la fin des données, `&` rend la main), puis on liste les connexions TCP avec `ss -tn` :

```bash
sleep 20 | nc serveur 7 > /dev/null &
ss -tn
```

```text
State     Recv-Q     Send-Q         Local Address:Port            Peer Address:Port     Process
ESTAB     0          0               192.168.1.10:38709           192.168.1.20:7
```

`ESTAB` (*established*) : la poignée de main a eu lieu. Côté `labo`, le système a choisi tout seul le port **38709**.

### Personne n'écoute : TCP le dit, UDP non

Personne n'écoute sur le port 8080 de `serveur`. En TCP, `serveur` répond par un **RST** : l'erreur est immédiate.

```bash
wget -qO- http://serveur:8080/
```

```text
wget: can't connect to remote host (192.168.1.20): Connection refused
```

En UDP, on envoie un datagramme vers un port fermé (9999) :

```bash
echo bonjour | nc -u -w 1 serveur 9999; echo "code $?"
```

```text
code 0
```

Aucune erreur (code de retour 0) : le datagramme est parti, et `nc` n'a aucun moyen de savoir s'il est arrivé. C'est toute la différence.

:::note Voir les paquets passer
Le labo n'a pas d'outil de capture. Sur une Debian, `sudo tcpdump -n -i eth0 port 80` affiche chaque segment (avec les drapeaux `[S]`, `[S.]`, `[.]` pour SYN, SYN-ACK, ACK), et **Wireshark** fait la même chose en mode graphique. C'est l'outil des TP de R2.04 et R3.06.
:::

## Les états d'une connexion TCP

`ss` affiche l'état de chaque connexion. Les plus courants :

| État | Signification |
|---|---|
| `LISTEN` | un serveur attend des connexions sur ce port |
| `SYN-SENT` | SYN envoyé, en attente du SYN-ACK |
| `ESTAB` | connexion établie, les données circulent |
| `FIN-WAIT` / `CLOSE-WAIT` | fermeture en cours |
| `TIME-WAIT` | connexion fermée, le système attend un peu avant de réutiliser le port |

:::tip Diagnostic
Beaucoup de connexions bloquées en `SYN-SENT` : le serveur ne répond pas (machine éteinte, pare-feu qui jette les paquets). Un `Connection refused` immédiat : la machine répond, mais aucun programme n'écoute sur ce port.
:::

## TP

:::labo TP : TCP et UDP
@setup rm -f /tmp/udp.txt
Le dossier `/tmp` est partagé entre les machines du labo : ce que `serveur` y écrit, tu le vois depuis `labo`.

- [ ] Envoie `ping-tcp` au service echo de `serveur` (port 7) et enregistre la réponse dans `/home/etudiant/echo.txt` | grep -q 'ping-tcp' /home/etudiant/echo.txt
- [ ] Sur `serveur` (`machine serveur`), lance un écouteur UDP sur le port 9000 qui écrit dans `/tmp/udp.txt` : `nc -lu -p 9000 < /dev/null > /tmp/udp.txt &`, puis `exit`. Depuis `labo`, envoie-lui le texte `bonjour udp` | grep -q 'bonjour udp' /tmp/udp.txt
- [ ] Cherche dans `/etc/services` le nom du service du port 53 et écris-le dans `/home/etudiant/service53.txt` | [ "$(tr -d ' \n' < /home/etudiant/service53.txt)" = domain ]
:::

## QCM

:::quiz Teste-toi
? Dans quel ordre se fait la poignée de main TCP ?
- [ ] ACK, SYN, SYN-ACK
- [x] SYN, SYN-ACK, ACK
- [ ] SYN, ACK, FIN
> Le client envoie SYN, le serveur répond SYN-ACK, le client confirme avec ACK.

? Quelles garanties apporte TCP ? (plusieurs réponses)
- [x] Les données arrivent dans l'ordre
- [x] Les données perdues sont renvoyées
- [ ] Les données sont chiffrées
- [ ] Le délai de livraison est garanti
> TCP ne chiffre rien (c'est le rôle de TLS) et ne garantit aucun délai : en cas de pertes, il ralentit.

? Quel protocole utilise principalement le DNS ?
- [ ] TCP
- [x] UDP
> Une question DNS tient dans un seul datagramme : inutile d'ouvrir une connexion. (Le DNS passe en TCP pour les grosses réponses.)

? Quelle est la taille de l'en-tête UDP ?
- [x] 8 octets
- [ ] 20 octets
- [ ] 40 octets

? Tu te connectes en TCP à un port où personne n'écoute. Que se passe-t-il en général ?
- [ ] Rien, la connexion reste ouverte
- [x] Le serveur répond par un RST : « Connection refused »
- [ ] Le serveur lance le programme manquant
> Sauf si un pare-feu jette les paquets : dans ce cas, on attend jusqu'à l'expiration du délai.

? Que signifie l'état `ESTAB` dans `ss` ?
- [ ] Le port attend des connexions
- [x] La connexion est établie
- [ ] La connexion est en train de se fermer

? Pour quel usage UDP est-il le plus adapté ?
- [ ] Transférer un fichier
- [x] Un appel vidéo en direct
- [ ] Se connecter en SSH
> Un fichier ou une session SSH ne supportent pas la moindre perte : TCP. La visio préfère perdre une image que prendre du retard.
:::

## Exercices

:::exercise
1. Pour chaque application, choisis TCP ou UDP et justifie : téléchargement d'une mise à jour, jeu de tir en ligne, envoi d'un mail, requête DNS, synchronisation de l'heure (NTP), connexion SSH.
2. Dans une poignée de main, le client envoie `SYN seq=5000`, le serveur répond `SYN-ACK seq=9000 ack=?`. Que vaut `ack` ? Que contient le troisième segment ?
3. Un client envoie 3 segments de 100 octets (octets 1 à 300). Le serveur répond `ack=101`. Que s'est-il passé ? Que va faire le client ?
4. Dans le labo, lance `sleep 20 | nc serveur 7 > /dev/null &`, puis `ss -tn`. Note le port local choisi. Relance la même commande : le port est-il le même ?
5. Pourquoi `echo test | nc -u -w 1 serveur 9999` ne signale-t-il aucune erreur, alors que personne n'écoute ?
6. Calcule la part de l'en-tête dans un datagramme UDP qui transporte 12 octets de données, puis dans un segment TCP (en-tête minimal) qui transporte les mêmes 12 octets.
:::

:::details Solutions
1. Mise à jour : **TCP** (pas un octet ne doit manquer). Jeu de tir : **UDP** (la position d'il y a 200 ms ne sert plus). Mail : **TCP** (SMTP). DNS : **UDP** (une question, une réponse). NTP : **UDP** (un petit message ; un message en retard fausserait l'heure). SSH : **TCP**.
2. `ack=5001` (le SYN compte pour un numéro). Le troisième segment est un `ACK` avec `ack=9001`.
3. Le serveur a reçu les octets 1 à 100, mais pas le segment 101 à 200 (perdu, ou arrivé dans le désordre). Le client renverra les données à partir de l'octet 101.
4. Les ports changent : à chaque connexion, le système choisit un nouveau **port éphémère** (un numéro élevé, libre) pour le client.
5. UDP n'a pas de connexion ni d'accusé de réception : `nc` envoie le datagramme et considère que c'est fini. (En réalité `serveur` renvoie un message ICMP « port injoignable », mais `nc` n'attend pas de réponse et ne le signale pas.)
6. UDP : 8 / (8 + 12) = **40 %**. TCP : 20 / (20 + 12) = **62,5 %**. Pour de tout petits messages, UDP est nettement plus économe.
:::
