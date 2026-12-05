## Quand un serveur ne suffit plus

Ton application a du succès. Un seul serveur ne tient plus la charge le jour des inscriptions. Et le jour où il tombe en panne, plus personne ne peut travailler. Deux problèmes, une même solution : faire tourner **plusieurs exemplaires** de l'application, et placer devant eux un reverse proxy qui distribue les requêtes.

:::definition Répartition de charge
La **répartition de charge** (*load balancing*) consiste à distribuer les requêtes entre plusieurs serveurs qui font le même travail. Le programme qui distribue s'appelle un **répartiteur de charge** (*load balancer*). nginx en est un.
:::

:::definition Redondance
La **redondance**, c'est avoir plusieurs éléments capables de faire le même travail, pour que la panne de l'un ne bloque pas le service. Un élément sans remplaçant, dont la panne arrête tout, est un **point unique de défaillance** (*SPOF*, *Single Point Of Failure*).
:::

```text
                              ┌──▶ serveur 1  127.0.0.1:3001
 clients ──▶ nginx :80 ───────┼──▶ serveur 2  127.0.0.1:3002
         (répartiteur)        └┄┄▶ secours    127.0.0.1:3003  (seulement si 1 et 2 sont en panne)
```

## Monter en charge : vertical ou horizontal

Il y a deux façons de rendre un service plus puissant.

| | Verticale (*scale up*) | Horizontale (*scale out*) |
|---|---|---|
| Principe | une machine **plus grosse** : plus de processeurs, de mémoire | **plus de machines** identiques, derrière un répartiteur |
| Exemple | passer de 4 à 16 Go de mémoire | passer de 1 à 4 serveurs d'application |
| Avantage | rien à changer dans l'application | presque sans limite ; une panne n'arrête pas tout |
| Limite | il existe une machine maximale ; souvent un arrêt pour changer de machine ; toujours un SPOF | l'application doit le supporter (voir [les sessions](#et-les-sessions)) |

Les gros sites combinent les deux, mais c'est la montée en charge horizontale qui apporte aussi la redondance.

## Trois serveurs d'application

Dans le labo, trois `httpd` jouent trois exemplaires de l'application. Chacun dit qui il est, pour qu'on voie qui répond :

```bash
for n in 1 2 3; do sudo mkdir -p /srv/app$n; echo "Réponse du serveur $n" | sudo tee /srv/app$n/index.html >/dev/null; done
httpd -p 127.0.0.1:3001 -h /srv/app1
httpd -p 127.0.0.1:3002 -h /srv/app2
httpd -p 127.0.0.1:3003 -h /srv/app3
wget -qO- http://127.0.0.1:3003/
```

```text
Réponse du serveur 3
```

Dans la réalité, ce seraient trois **machines** différentes (`192.168.1.21`, `.22`, `.23`…), pour qu'une panne matérielle n'emporte pas tout. Ici, des ports différents suffisent pour comprendre.

## Le bloc upstream

Crée `/etc/nginx/sites-available/applis` :

```nginx
upstream applis {
    server 127.0.0.1:3001;
    server 127.0.0.1:3002;
    server 127.0.0.1:3003 backup;
}

log_format repartition '$remote_addr "$request" $status -> $upstream_addr';

server {
    listen 80;
    server_name _;
    access_log /var/log/nginx/repartition.log repartition;

    location / {
        proxy_pass http://applis;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

| Élément | Sens |
|---|---|
| `upstream applis { … }` | un **groupe** de serveurs, nommé `applis` |
| `server 127.0.0.1:3001;` | un membre du groupe |
| `backup` | serveur de **secours** : il ne reçoit rien tant qu'un serveur normal fonctionne |
| `proxy_pass http://applis;` | transmettre au **groupe** au lieu d'une seule adresse |
| `log_format repartition '…'` | un format de journal maison ; `$upstream_addr` = le ou les serveurs contactés |
| `access_log … repartition;` | écrire ce journal-là, dans ce format |

Les blocs `upstream` et `log_format` se placent à côté des blocs `server`, pas dedans. Active le site et démarre nginx (sans autre site activé) :

```bash
sudo ln -s /etc/nginx/sites-available/applis /etc/nginx/sites-enabled/
sudo nginx -t && sudo nginx
```

## Le tourniquet (round-robin)

Envoie quatre requêtes :

```bash
for i in 1 2 3 4; do wget -qO- http://localhost/; done
sudo cat /var/log/nginx/repartition.log
```

```text
Réponse du serveur 1
Réponse du serveur 2
Réponse du serveur 1
Réponse du serveur 2
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3001
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3002
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3001
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3002
```

Chacun son tour : c'est le **round-robin** (*tourniquet*), la méthode par défaut. Le serveur 3, de secours, ne reçoit rien. Le client, lui, ne voit qu'une seule adresse : depuis `serveur`, `wget http://192.168.1.10/` donne exactement la même alternance.

### Les poids

Si le serveur 1 est deux fois plus puissant, donne-lui un **poids** (*weight*) de 2 :

```nginx
    server 127.0.0.1:3001 weight=2;
```

```bash
sudo nginx -t && sudo nginx -s reload
for i in 1 2 3 4 5 6; do wget -qO- http://localhost/; done
```

```text
Réponse du serveur 1
Réponse du serveur 2
Réponse du serveur 1
Réponse du serveur 1
Réponse du serveur 2
Réponse du serveur 1
```

Quatre requêtes sur six pour le serveur 1, deux pour le serveur 2.

### Les autres méthodes

| Directive (dans `upstream`) | Choix du serveur |
|---|---|
| *(rien)* | round-robin, éventuellement pondéré par `weight` |
| `least_conn;` | celui qui a le **moins de connexions** en cours ; utile si certaines requêtes sont longues |
| `ip_hash;` | toujours le **même serveur pour une même IP** de client (voir [les sessions](#et-les-sessions)) |

## La panne d'un serveur : la bascule

Remets le poids normal (`server 127.0.0.1:3001;`, puis `sudo nginx -s reload`). Puis « débranche » le serveur 2 et vide le journal (`truncate -s 0` ramène un fichier à 0 octet) :

```bash
pkill -f "httpd -p 127.0.0.1:3002"
sudo truncate -s 0 /var/log/nginx/repartition.log
for i in 1 2 3 4; do wget -qO- http://localhost/; done
sudo cat /var/log/nginx/repartition.log
```

```text
Réponse du serveur 1
Réponse du serveur 1
Réponse du serveur 1
Réponse du serveur 1
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3001
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3002, 127.0.0.1:3001
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3001
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3001
```

Aucune erreur pour le client : quatre réponses `200`. Regarde la deuxième ligne : nginx a essayé le serveur 2 (`127.0.0.1:3002`), a reçu un refus, et a **aussitôt réessayé** la même requête sur le serveur 1. Ensuite, il ne lui envoie plus rien. Le journal d'erreurs garde la trace de la panne :

```bash
sudo tail -n 1 /var/log/nginx/error.log
```

```text
2026/12/05 03:13:46 [error] 318#0: *31 connect() failed (111: Connection refused) while connecting to upstream, client: 127.0.0.1, server: _, request: "GET / HTTP/1.1", upstream: "http://127.0.0.1:3002/", host: "localhost"
```

C'est la **bascule** (*failover*) : le service continue, avec un serveur de moins.

### Le serveur de secours

Débranche aussi le serveur 1 :

```bash
pkill -f "httpd -p 127.0.0.1:3001"
sudo truncate -s 0 /var/log/nginx/repartition.log
for i in 1 2 3; do wget -qO- http://localhost/; done
sudo cat /var/log/nginx/repartition.log
```

```text
Réponse du serveur 3
Réponse du serveur 3
Réponse du serveur 3
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3001, 127.0.0.1:3003
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3003
127.0.0.1 "GET / HTTP/1.1" 200 -> 127.0.0.1:3003
```

Les deux serveurs normaux sont en panne : le serveur de secours (`backup`) prend le relais. Le secours peut être une machine plus modeste, ou une simple page « maintenance en cours ». Et si lui aussi tombe (`pkill -f "httpd -p 127.0.0.1:3003"`), il n'y a plus personne :

```text
wget: server returned error: HTTP/1.1 502 Bad Gateway
```

### Le retour à la normale

Relance les serveurs 1 et 2, attends 10 secondes, puis redemande :

```bash
httpd -p 127.0.0.1:3001 -h /srv/app1
httpd -p 127.0.0.1:3002 -h /srv/app2
sleep 10
for i in 1 2 3 4; do wget -qO- http://localhost/; done
```

```text
Réponse du serveur 1
Réponse du serveur 1
Réponse du serveur 2
Réponse du serveur 1
```

Les serveurs 1 et 2 ont repris le travail, sans rien recharger. Le partage n'est pas encore parfaitement égal : après une panne, nginx redonne sa part à un serveur **progressivement**.

:::definition max_fails et fail_timeout
Un serveur est déclaré **indisponible** après `max_fails` échecs (1 par défaut) en `fail_timeout` secondes (10 par défaut). nginx le laisse alors de côté pendant `fail_timeout` secondes, puis réessaie avec une vraie requête. Exemple : `server 127.0.0.1:3001 max_fails=3 fail_timeout=30s;`.
:::

:::warning Une vérification passive
nginx (la version libre) ne découvre la panne qu'en **envoyant une vraie requête** au serveur mort. Il réessaie alors la requête ailleurs, et le client ne voit rien. Mais la requête a pris plus de temps, et si le serveur ne refuse pas la connexion mais met longtemps à répondre, le client attend. Les répartiteurs comme HAProxy font en plus des vérifications **actives** : ils interrogent chaque serveur toutes les quelques secondes (*health check*) et le retirent avant qu'un client ne tombe dessus.
:::

## Et les sessions ?

Une application qui garde des informations **en mémoire** entre deux requêtes (le panier, l'utilisateur connecté : la **session**) pose problème. Si la première requête va au serveur 1 et la deuxième au serveur 2, le serveur 2 ne connaît pas l'utilisateur : il est déconnecté.

Trois solutions :

| Solution | Principe | Défaut |
|---|---|---|
| Application **sans état** (*stateless*) | rien en mémoire : l'information est dans un jeton (JWT) envoyé à chaque requête, ou dans la base de données | à prévoir dès la conception |
| Session **partagée** | les sessions sont rangées dans un stockage commun (Redis, base de données) | un composant de plus |
| **Affinité** (*sticky session*) | un client va toujours au même serveur : `ip_hash;` | si ce serveur tombe, ses clients perdent leur session ; répartition inégale |

La première est la plus robuste : c'est ce que permettent les API REST de [Spring Boot](/cours/spring-boot) avec des jetons.

## Et si c'est le répartiteur qui tombe ?

On a supprimé le SPOF côté application, mais nginx en est devenu un ! Pour le répartiteur lui-même, on utilise deux machines et une **adresse IP flottante** (*virtual IP*). L'outil **keepalived** (protocole **VRRP**) fait que l'une des deux porte l'adresse ; si elle s'arrête de répondre, l'autre la reprend en une ou deux secondes. Les clients ne voient pas la différence. Chez un hébergeur cloud, c'est le répartiteur de charge de l'hébergeur qui joue ce rôle.

## D'autres répartiteurs : HAProxy et Traefik

nginx n'est pas le seul. Deux autres outils sont très répandus. (Ils ne sont pas dans le labo : cette partie est à lire.)

### HAProxy

**HAProxy** (*High Availability Proxy*) est un répartiteur de charge pur : il ne sert pas de fichiers, il ne fait que distribuer, mais il le fait très bien (vérifications actives, statistiques détaillées, TCP et HTTP). Sa configuration, dans `/etc/haproxy/haproxy.cfg` :

```text
defaults
    mode http
    timeout connect 5s
    timeout client  30s
    timeout server  30s

frontend web
    bind *:80
    default_backend applis

backend applis
    balance roundrobin
    option httpchk GET /
    server app1 192.168.1.21:3000 check
    server app2 192.168.1.22:3000 check
    server secours 192.168.1.23:3000 check backup
```

| HAProxy | Équivalent nginx |
|---|---|
| `frontend` : ce qui reçoit les clients (`bind *:80`) | `server { listen 80; }` |
| `backend` : un groupe de serveurs | `upstream` |
| `balance roundrobin` / `leastconn` / `source` | round-robin / `least_conn` / `ip_hash` |
| `check` + `option httpchk GET /` | (pas d'équivalent libre) : vérification **active** toutes les 2 secondes |
| `backup` | `backup` |

### Traefik

**Traefik** est un reverse proxy pensé pour les **conteneurs**. Au lieu d'un fichier de configuration écrit à la main, il lit la liste des conteneurs Docker qui tournent, et des **étiquettes** (*labels*) posées sur eux :

```yaml
services:
  traefik:
    image: traefik:v3.1
    command:
      - --providers.docker=true
      - --providers.docker.exposedbydefault=false
      - --entrypoints.web.address=:80
    ports:
      - "80:80"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro

  appli:
    image: mon-appli
    labels:
      - traefik.enable=true
      - traefik.http.routers.appli.rule=Host(`app.exemple.fr`)
      - traefik.http.services.appli.loadbalancer.server.port=3000
```

Lance trois exemplaires de l'application avec `docker compose up -d --scale appli=3` : Traefik les découvre tout seul et répartit entre eux, sans qu'on touche à sa configuration. Il sait aussi obtenir des certificats Let's Encrypt automatiquement. Les conteneurs et Docker Compose sont expliqués dans le cours [Conteneurs](/cours/conteneurs), et la leçon [Compose en vrai](/cours/conteneurs/04-compose/02-compose-projet) place un reverse proxy devant ce site.

| Outil | Points forts | Usage typique |
|---|---|---|
| nginx | serveur web **et** reverse proxy, très répandu | sites, API, fichiers statiques |
| HAProxy | répartition pure, vérifications actives, très performant | gros trafic, TCP (bases de données…) |
| Traefik | configuration automatique depuis Docker ou Kubernetes | plateformes de conteneurs |
| Caddy | HTTPS automatique, configuration très courte | petits serveurs, auto-hébergement |

## TP

:::labo TP : trois serveurs, un répartiteur
Trois exemplaires de l'application tournent déjà : `127.0.0.1:3001`, `3002` et `3003` (dossiers `/srv/app1` à `/srv/app3`). Place nginx devant eux. Ils ont été lancés par root : pour arrêter le serveur 1, tape `sudo pkill -f 'httpd -p 127.0.0.1:3001'`.

@setup nginx -s stop 2>/dev/null || true
@setup sleep 1
@setup pkill -f '127[.]0[.]0[.]1:300' || true
@setup rm -f /etc/nginx/sites-enabled/* /home/etudiant/bascule.txt
@setup for n in 1 2 3; do mkdir -p /srv/app$n; echo "Réponse du serveur $n" > /srv/app$n/index.html; httpd -p 127.0.0.1:300$n -h /srv/app$n; done
- [ ] Crée un groupe `upstream` avec les serveurs 3001 et 3002, et un site qui le publie sur le port 80 : les deux serveurs répondent | r=$(for i in 1 2 3 4; do wget -qO- http://127.0.0.1/; done); echo "$r" | grep -q 'serveur 1' && echo "$r" | grep -q 'serveur 2'
- [ ] Ajoute le serveur 3003 au groupe comme serveur de secours : il ne reçoit rien tant que 1 et 2 fonctionnent | grep -Eq 'server +127.0.0.1:3003 +backup' /etc/nginx/sites-enabled/* && ! (for i in 1 2 3 4 5 6; do wget -qO- http://127.0.0.1/; done | grep -q 'serveur 3')
- [ ] Donne au serveur 1 un poids de 2 : sur 6 requêtes, il en reçoit 4 | grep -Eq 'server +127.0.0.1:3001 +weight=2' /etc/nginx/sites-enabled/* && [ "$(for i in 1 2 3 4 5 6; do wget -qO- http://127.0.0.1/; done | grep -c 'serveur 1')" -ge 4 ]
- [ ] Arrête les serveurs 1 et 2, puis enregistre trois réponses dans `/home/etudiant/bascule.txt` avec `for i in 1 2 3; do wget -qO- http://localhost/; done > ~/bascule.txt` : c'est le secours qui répond. Relance ensuite les serveurs 1 et 2, et attends 10 secondes avant de vérifier | [ "$(grep -c 'serveur 3' /home/etudiant/bascule.txt)" = 3 ] && ss -tln | grep -q '127.0.0.1:3001 ' && ss -tln | grep -q '127.0.0.1:3002 '
:::

## QCM

:::quiz Teste-toi
? Quelle est la méthode de répartition par défaut de nginx ?
- [x] Le round-robin : chacun son tour
- [ ] Le serveur le moins chargé
- [ ] Toujours le premier serveur
> `least_conn` et `ip_hash` existent, mais il faut les demander.

? Que fait `backup` sur une ligne `server` ?
- [ ] Il sauvegarde les requêtes sur ce serveur
- [x] Ce serveur ne reçoit des requêtes que si tous les serveurs normaux sont indisponibles
- [ ] Il reçoit une copie de chaque requête

? Le serveur 2 tombe. Que voit un client dont la requête lui était destinée ?
- [ ] Une erreur 502
- [x] Une réponse normale : nginx réessaie la requête sur un autre serveur
- [ ] Une erreur 404
> Le journal montre `127.0.0.1:3002, 127.0.0.1:3001` : deux tentatives, une seule réponse pour le client.

? Passer de 4 Go à 32 Go de mémoire sur le serveur, c'est une montée en charge…
- [x] verticale
- [ ] horizontale
> Horizontale = ajouter des machines.

? Pourquoi une application qui garde ses sessions en mémoire pose-t-elle problème derrière un répartiteur ?
- [ ] Parce que nginx efface la mémoire
- [x] Parce que la requête suivante peut arriver sur un autre serveur, qui ne connaît pas la session
- [ ] Parce que les sessions ralentissent le round-robin

? Qu'est-ce qu'un SPOF ?
- [ ] Un protocole de répartition
- [x] Un élément dont la panne arrête tout le service
- [ ] Un serveur de secours

? Quel outil découvre tout seul les conteneurs Docker et leur envoie le trafic, d'après leurs étiquettes ?
- [ ] HAProxy
- [x] Traefik
- [ ] keepalived
:::

## Exercices

:::exercise
1. Écris le bloc `upstream` d'une application qui tourne sur `10.0.0.11:8080`, `10.0.0.12:8080` et `10.0.0.13:8080`, ce dernier étant deux fois plus puissant que les autres.
2. Avec trois serveurs de même poids, tous en marche, comment se répartissent 9 requêtes ? Et si le serveur 2 tombe ?
3. Un site a deux serveurs d'application derrière un seul nginx, sur une seule machine. Combien de SPOF vois-tu ? Que proposes-tu ?
4. Dans le journal `repartition.log`, une ligne se termine par `-> 127.0.0.1:3001, 127.0.0.1:3002`. Que s'est-il passé ?
5. Une boutique en ligne perd le panier de ses clients depuis qu'elle a deux serveurs. Explique pourquoi, et propose deux solutions.
6. Traduis l'`upstream` de la leçon (avec le secours) en `backend` HAProxy.
:::

:::details Solutions
1. 
```nginx
upstream appli {
    server 10.0.0.11:8080;
    server 10.0.0.12:8080;
    server 10.0.0.13:8080 weight=2;
}
```
2. Trois chacun (1, 2, 3, 1, 2, 3…). Si le serveur 2 tombe : la première requête qui lui est destinée est réessayée sur un autre serveur, puis il est écarté ; toutes les requêtes se partagent entre 1 et 3.
3. Au moins deux : nginx (un seul répartiteur) et la machine elle-même (une panne de courant ou de disque arrête nginx **et** les deux serveurs). Il faut des machines séparées pour les serveurs d'application, et deux répartiteurs avec une IP flottante (keepalived). La base de données, si elle est unique, est un troisième SPOF.
4. nginx a d'abord envoyé la requête au serveur 3001, qui a échoué (arrêté, refus de connexion, ou délai dépassé), puis l'a réessayée sur 3002, qui a répondu.
5. Les paniers sont gardés en mémoire (session) sur le serveur qui a reçu la requête. La requête suivante arrive sur l'autre serveur, qui ne les connaît pas. Solutions : ranger les sessions dans un stockage partagé (Redis, base de données) ; ou rendre l'application sans état (panier en base, jeton envoyé à chaque requête) ; en dépannage, l'affinité `ip_hash;`.
6. 
```text
backend applis
    balance roundrobin
    server app1 127.0.0.1:3001 check
    server app2 127.0.0.1:3002 check
    server secours 127.0.0.1:3003 check backup
```
:::
