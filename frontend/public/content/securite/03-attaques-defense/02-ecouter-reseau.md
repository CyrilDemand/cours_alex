## Ce qui circule sur le fil

Chaque fois que tu charges une page, des **paquets** partent de ta carte réseau, traversent un switch, un point d'accès Wi-Fi, des routeurs. Toute machine placée sur ce chemin peut les **copier** et les lire. On appelle cela **capturer** le trafic, ou **renifler** (*sniffing*).

:::definition Capture de paquets
**Capturer** le trafic, c'est enregistrer une copie des paquets qui passent par une interface réseau, pour les afficher ou les analyser. Les administrateurs le font pour dépanner ; les attaquants pour voler des informations.
:::

Qui peut voir tes paquets ?

| Où | Qui voit le trafic |
|---|---|
| Wi-Fi ouvert (café, gare) | tous ceux qui sont à portée, s'il n'y a pas de chiffrement Wi-Fi |
| réseau local avec un switch | en principe seulement les deux machines concernées, mais un [homme du milieu](/cours/securite/03-attaques-defense/01-menaces-attaques#l-homme-du-milieu) (empoisonnement ARP) peut tout détourner |
| Internet | ton fournisseur d'accès, les opérateurs traversés, le réseau du serveur |

La conclusion de cette leçon tient en une phrase : **ce qui n'est pas chiffré peut être lu**. On va le constater avec `tcpdump`.

:::danger Le cadre légal
Capturer le trafic des autres sans autorisation est interdit (atteinte au secret des correspondances, Code pénal). Dans le labo, le réseau est à toi : vas-y.
:::

## tcpdump, les bases

**tcpdump** est l'outil de capture en ligne de commande. Il lui faut les droits root (`sudo`), car il lit tout ce qui passe sur l'interface. Liste d'abord les interfaces :

```bash
sudo tcpdump -D
```

```text
1.eth0 [Up, Running, Connected]
2.any (Pseudo-device that captures on all interfaces) [Up, Running]
3.lo [Up, Running, Loopback]
```

Capturons 4 paquets ICMP pendant qu'un `ping` tourne. La parenthèse lance le ping en arrière-plan, 2 secondes plus tard, pour que tcpdump ait le temps de démarrer :

```bash
(sleep 2; ping -c 2 serveur > /dev/null) & sudo tcpdump -i eth0 -n -c 4 icmp
```

```text
tcpdump: verbose output suppressed, use -v[v]... for full protocol decode
listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes
03:28:13.833407 IP 192.168.1.10 > 192.168.1.20: ICMP echo request, id 250, seq 0, length 64
03:28:13.833868 IP 192.168.1.20 > 192.168.1.10: ICMP echo reply, id 250, seq 0, length 64
03:28:14.834617 IP 192.168.1.10 > 192.168.1.20: ICMP echo request, id 250, seq 1, length 64
03:28:14.834977 IP 192.168.1.20 > 192.168.1.10: ICMP echo reply, id 250, seq 1, length 64
4 packets captured
4 packets received by filter
0 packets dropped by kernel
```

Une ligne par paquet : l'heure, le protocole, la source `>` la destination, puis le détail. On voit les deux *echo request* de `labo` (192.168.1.10) et les deux *echo reply* de `serveur` (192.168.1.20).

| Option | Rôle |
|---|---|
| `-i eth0` | l'interface à écouter (`any` : toutes) |
| `-n` | ne pas traduire les adresses en noms (plus rapide, plus lisible) |
| `-c 4` | s'arrêter après 4 paquets (sinon : Ctrl+C) |
| `-A` | afficher le contenu des paquets en texte (ASCII) |
| `-X` | afficher le contenu en hexadécimal et en ASCII |
| `-w fichier.pcap` | enregistrer les paquets dans un fichier au lieu de les afficher |
| `-r fichier.pcap` | relire un fichier enregistré |

À la fin de la commande, un **filtre** dit quels paquets garder :

| Filtre | Garde |
|---|---|
| `icmp` | les pings |
| `host 192.168.1.20` | ce qui vient de cette machine ou y va |
| `port 80` | ce qui utilise le port 80, dans un sens ou dans l'autre |
| `tcp dst port 22` | le TCP **à destination** du port 22 |
| `tcp port 80 and host serveur` | on combine avec `and`, `or`, `not` |

## Un mot de passe en clair sur HTTP

Beaucoup de sites anciens, d'interfaces d'administration de box ou de caméras, utilisent l'**authentification HTTP basique** : le navigateur envoie l'identifiant et le mot de passe dans l'en-tête `Authorization` de **chaque** requête. Sur HTTP, sans TLS.

Lançons une capture qui affiche le contenu (`-A`) du premier paquet HTTP **contenant des données** (le filtre `tcp[tcpflags] & tcp-push != 0` ignore les paquets vides de l'ouverture de connexion), pendant que `wget` se connecte avec l'identifiant `alice` et le mot de passe `Secret123` :

```bash
(sleep 2; wget -q -O /dev/null http://alice:Secret123@serveur/) & sudo tcpdump -i eth0 -n -A -c 1 "tcp port 80 and tcp[tcpflags] & tcp-push != 0"
```

```text
tcpdump: verbose output suppressed, use -v[v]... for full protocol decode
listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes
03:28:20.433922 IP 192.168.1.10.57856 > 192.168.1.20.80: Flags [P.], seq 357318649:357318762, ack 4126288981, win 4015, options [nop,nop,TS val 156543847 ecr 4121849165], length 113: HTTP: GET / HTTP/1.1
E.....@.@......
.......P.L?...,U...........
	T.g..mMGET / HTTP/1.1
Host: serveur
User-Agent: Wget
Connection: close
Authorization: Basic YWxpY2U6U2VjcmV0MTIz


1 packet captured
3 packets received by filter
0 packets dropped by kernel
```

Les premières lignes illisibles sont les en-têtes IP et TCP (des octets binaires, affichés par des `.`). Puis vient la requête HTTP, **en clair**. Le mot de passe n'est même pas chiffré : il est seulement codé en [base64](/cours/securite/01-bases/01-introduction#encoder-n-est-pas-chiffrer), ce qui se défait en une commande :

```bash
echo YWxpY2U6U2VjcmV0MTIz | base64 -d; echo
```

```text
alice:Secret123
```

Un formulaire de connexion classique, envoyé en `POST` sur HTTP, n'est pas mieux protégé :

```bash
(sleep 2; wget -q -O /dev/null --post-data "login=alice&mdp=Secret123" http://serveur/connexion 2>/dev/null) & sudo tcpdump -i eth0 -n -A -c 1 "tcp dst port 80 and tcp[tcpflags] & tcp-push != 0"
```

```text
tcpdump: verbose output suppressed, use -v[v]... for full protocol decode
listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes
03:28:26.020466 IP 192.168.1.10.34974 > 192.168.1.20.80: Flags [P.], seq 3453613939:3453614113, ack 2712710208, win 4015, options [nop,nop,TS val 3880418793 ecr 1652819278], length 174: HTTP: POST /connexion HTTP/1.1
E.....@.@......
.......P...s...@.....C.....
.J}.b..NPOST /connexion HTTP/1.1
Host: serveur
User-Agent: Wget
Connection: close
Content-Type: application/x-www-form-urlencoded
Content-Length: 25

login=alice&mdp=Secret123
1 packet captured
1 packet received by filter
0 packets dropped by kernel
```

(Le serveur du labo n'a pas de page `/connexion` et répond par une erreur, mais c'est trop tard : le mot de passe est déjà passé sur le réseau.)

## Enregistrer une capture

Sur un vrai réseau, on ne sait pas quand le paquet intéressant passera. On enregistre tout dans un fichier **pcap** avec `-w`, puis on l'analyse tranquillement avec `-r`. Ici, `timeout 6` arrête tcpdump au bout de 6 secondes :

```bash
sudo timeout 6 tcpdump -i eth0 -n -w http.pcap tcp port 80 & sleep 2; wget -q -O /dev/null http://alice:Secret123@serveur/; sleep 5
```

```text
tcpdump: listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144
12 packets captured
12 packets received by filter
0 packets dropped by kernel
```

```bash
tcpdump -r http.pcap -A | grep Authorization
```

```text
reading from file http.pcap, link-type EN10MB (Ethernet), snapshot length 262144
Authorization: Basic YWxpY2U6U2VjcmV0MTIz
```

Relire un fichier ne demande pas `sudo`. 12 paquets pour une seule page : 3 pour ouvrir la connexion TCP, la requête, la réponse en deux morceaux (en-têtes, puis page), 3 accusés de réception, et 3 pour la fermer (voir [TCP](/cours/reseaux/02-transport/01-tcp-udp)).

:::info Wireshark
Le format pcap est universel. Sur ton PC, **Wireshark** ouvre ces fichiers dans une interface graphique : il décode chaque protocole couche par couche, et « Suivre le flux TCP » reconstitue toute une conversation. C'est l'outil de référence pour apprendre les réseaux.
:::

## SSH : rien à lire

Faisons la même expérience avec SSH, en se connectant **par mot de passe** à `serveur` (`etudiant` / `etudiant`) pendant la capture :

```bash
sudo timeout 8 tcpdump -i eth0 -n -w ssh.pcap tcp port 22 & sleep 2; DROPBEAR_PASSWORD=etudiant ssh -y -y etudiant@serveur hostname; sleep 6
```

```text
tcpdump: listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144
ssh: Caution, skipping hostkey check for serveur

serveur
27 packets captured
27 packets received by filter
0 packets dropped by kernel
```

Cherchons le mot `etudiant`, qui est à la fois l'identifiant et le mot de passe :

```bash
tcpdump -r ssh.pcap -A 2>/dev/null | grep -c etudiant
```

```text
0
```

Aucune trace. Les seuls textes lisibles sont ceux du tout début, **avant** que le chiffrement soit en place : la version du logiciel, et la liste des algorithmes proposés pour l'échange de clés.

```bash
tcpdump -r ssh.pcap -A 2>/dev/null | grep -a -o "SSH-2.0-[a-z_0-9.]*"
tcpdump -r ssh.pcap -A 2>/dev/null | grep -a -o "curve25519[a-z0-9@.-]*" | head -3
```

```text
SSH-2.0-dropbear_2022.83
SSH-2.0-dropbear_2022.83
SSH-2.0-dropbear_2022.83
SSH-2.0-dropbear_2022.83
curve25519-sha256
curve25519-sha256@libssh.org
curve25519-sha256
```

`curve25519-sha256`, c'est l'échange [Diffie-Hellman](/cours/securite/01-bases/05-chiffrement-asymetrique#l-echange-de-cles-diffie-hellman) X25519. Tout ce qui suit, nom d'utilisateur et mot de passe compris, est chiffré.

## TLS : on voit le nom, pas le contenu

Et en HTTPS ? Avec le serveur nginx de la leçon [TLS et HTTPS](/cours/securite/02-protocoles/02-tls-https#un-serveur-https-dans-le-labo) démarré sur `serveur`, on envoie **la même** requête avec le même en-tête `Authorization`, mais dans TLS :

```bash
sudo timeout 8 tcpdump -i eth0 -n -w tls.pcap tcp port 443 & sleep 2; printf "GET / HTTP/1.1\r\nHost: serveur.lan\r\nAuthorization: Basic YWxpY2U6U2VjcmV0MTIz\r\nConnection: close\r\n\r\n" | openssl s_client -quiet -connect serveur:443 -servername serveur.lan -CAfile ~/pki/ca.crt > /dev/null 2>&1; sleep 6
tcpdump -r tls.pcap -A 2>/dev/null | grep -c Authorization
tcpdump -r tls.pcap -A 2>/dev/null | grep -a -c "serveur.lan"
```

```text
0
1
```

L'en-tête `Authorization` est introuvable. Mais le nom `serveur.lan` apparaît **une fois** : c'est le **SNI**, envoyé en clair dans le premier message de la poignée de main (le ClientHello). En TLS 1.3, même le certificat du serveur est chiffré. L'espion sait donc **à quel site** tu te connectes, et combien d'octets vous échangez, mais pas **ce que** vous échangez.

## Se protéger de l'écoute

| En clair (à éviter) | Version chiffrée |
|---|---|
| HTTP (80) | HTTPS (443) |
| Telnet (23) | SSH (22) |
| FTP (21) | SFTP (par SSH) ou FTPS |
| POP3 (110), IMAP (143) | POP3S (995), IMAPS (993) |
| SMTP sans STARTTLS (25) | SMTP avec STARTTLS (587) ou SMTPS (465) |
| DNS (53) | DNS over HTTPS ou over TLS |

Sur un réseau dont tu n'es pas sûr (Wi-Fi public), un **VPN** chiffre tout ton trafic jusqu'à un serveur de confiance : l'espion local ne voit plus qu'une seule connexion chiffrée.

:::tip tcpdump, outil de défense
tcpdump sert surtout aux administrateurs : vérifier qu'un service envoie bien quelque chose, qu'un pare-feu bloque ce qu'il doit bloquer, repérer une machine qui envoie du trafic suspect. Prends le réflexe : quand « ça ne marche pas » sur le réseau, `sudo tcpdump -n -i eth0 port X` dit si les paquets arrivent.
:::

## Récapitulatif

| Notion | À retenir |
|---|---|
| capture | copie des paquets d'une interface ; root obligatoire |
| `tcpdump -i eth0 -n -c N filtre` | afficher N paquets qui passent le filtre |
| `-A` / `-X` | contenu en texte / en hexadécimal |
| `-w f.pcap` / `-r f.pcap` | enregistrer / relire (aussi dans Wireshark) |
| HTTP | tout est lisible, y compris `Authorization: Basic` (simple base64) |
| SSH | seuls la version et les algorithmes sont visibles |
| TLS | le nom du site (SNI) est visible, pas le contenu |
| parade | protocoles chiffrés ; VPN sur un réseau non sûr |

## TP

:::labo TP : un espion sur le réseau
Un programme sur la machine `serveur` se connecte toutes les 3 secondes à une page d'administration hébergée sur `labo`, **en HTTP**, avec authentification basique. Intercepte ses identifiants.

@setup rm -f /home/etudiant/capture.pcap /home/etudiant/mdp.txt /home/etudiant/source.txt && mkdir -p /tmp/admin
@setup ss -tln | grep -q ':8080 ' || httpd -p 8080 -h /tmp/admin
@setup pgrep -f Sup3rS3cret >/dev/null || dans serveur setsid sh -c 'while :; do wget -q -O /dev/null http://admin:Sup3rS3cret@192.168.1.10:8080/admin; sleep 3; done' </dev/null >/dev/null 2>&1 &
- [ ] Enregistre au moins une requête de ce programme dans le fichier `~/capture.pcap` | tcpdump -r /home/etudiant/capture.pcap -A 2>/dev/null | grep -q 'Authorization: Basic'
- [ ] Écris dans `~/mdp.txt` le mot de passe (seulement le mot de passe) qu'il envoie | [ "$(tr -d ' \n' < /home/etudiant/mdp.txt)" = Sup3rS3cret ]
- [ ] Écris dans `~/source.txt` l'adresse IP de la machine qui envoie ces requêtes | [ "$(tr -d ' \n' < /home/etudiant/source.txt)" = 192.168.1.20 ]
:::

:::details Coup de pouce
- Le trafic arrive sur le port 8080 de `labo` : `sudo timeout 10 tcpdump -i eth0 -n -w ~/capture.pcap tcp port 8080`.
- Relis le fichier avec `-A` et cherche l'en-tête `Authorization`, puis décode-le avec `base64 -d`. Le mot de passe est après le `:`.
- L'adresse source est à gauche du `>` dans chaque ligne de `tcpdump -r … -n`.
:::

## QCM

:::quiz Teste-toi
? Pourquoi `tcpdump` demande-t-il `sudo` ?
- [ ] Parce qu'il modifie les paquets
- [x] Parce qu'il lit tout le trafic de l'interface, ce qui est réservé à root
- [ ] Parce qu'il ouvre un port
> Un simple utilisateur ne doit pas pouvoir espionner les autres.

? Que fait l'option `-w capture.pcap` ?
- [ ] Elle affiche les paquets en hexadécimal
- [x] Elle enregistre les paquets dans un fichier, pour les relire avec `-r` ou Wireshark
- [ ] Elle filtre le port 80
> Le format pcap est lisible par tous les outils d'analyse.

? Un en-tête `Authorization: Basic YWRtaW46YWRtaW4=` est capturé sur HTTP. Le mot de passe est…
- [ ] chiffré, il faut la clé du serveur
- [x] simplement codé en base64 : on le lit avec `base64 -d`
- [ ] haché avec SHA-256
> Encoder n'est pas chiffrer. Ici, c'est `admin:admin`.

? Pendant une connexion SSH par mot de passe, que voit l'espion ? (plusieurs réponses)
- [x] Les adresses IP et les ports
- [x] La version du logiciel SSH
- [ ] Le nom d'utilisateur
- [ ] Le mot de passe
> Tout ce qui suit l'échange de clés est chiffré.

? En HTTPS (TLS 1.3), que peut apprendre l'espion ?
- [ ] Les pages visitées et les cookies
- [x] Le nom du site (SNI), les adresses IP et la quantité de données
- [ ] Rien du tout, pas même l'adresse IP
> Le contenu est chiffré, mais les métadonnées restent visibles.

? Quel protocole remplace Telnet ?
- [ ] FTP
- [x] SSH
- [ ] HTTP
> Telnet envoie tout en clair, mot de passe compris.
:::

## Exercices

:::exercise
1. Écris la commande tcpdump qui affiche, sans résolution de noms, les 10 prochains paquets échangés avec `192.168.1.20` sur le port 22.
2. Dans la capture HTTP de la leçon, décode à la main la première partie de `YWxpY2U6U2VjcmV0MTIz` : `YWxp`. (Indice : 4 caractères base64 = 3 octets ; `Y`=24, `W`=22, `x`=49, `p`=41.)
3. Pourquoi 12 paquets pour une seule requête HTTP ?
4. Un collègue dit : « Notre interface d'administration est en HTTP, mais on a mis un mot de passe, donc c'est sécurisé. » Que lui réponds-tu ?
5. En HTTPS, l'espion ne voit pas les pages. Donne deux informations qu'il peut quand même obtenir.
:::

:::details Solutions
1. `sudo tcpdump -i eth0 -n -c 10 host 192.168.1.20 and port 22`.
2. 24, 22, 49, 41 en binaire sur 6 bits : `011000 010110 110001 101001`. Regroupés par 8 : `01100001 01101100 01101001` = `0x61 0x6C 0x69` = `a`, `l`, `i`. Le début de `alice`.
3. 3 paquets pour ouvrir la connexion TCP (SYN, SYN-ACK, ACK) ; 1 pour la requête ; 2 pour la réponse (en-têtes, puis page) ; 3 accusés de réception (ACK) ; 3 pour fermer (FIN du client, FIN du serveur, ACK final). Total : 12. On le voit en relisant la capture avec `tcpdump -r http.pcap -n` : la colonne `Flags` indique `[S]`, `[S.]`, `[.]`, `[P.]`, `[F.]`.
4. Le mot de passe passe **en clair** (en base64) à chaque requête : n'importe qui sur le chemin le lit avec tcpdump. Il faut HTTPS, au minimum un certificat signé par une CA interne.
5. Le nom du site (SNI), les adresses IP, l'heure et la durée de la connexion, la quantité de données échangées.
:::
