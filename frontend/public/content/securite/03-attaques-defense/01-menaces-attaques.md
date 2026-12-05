## Penser comme un attaquant

Pour protéger un système, il faut savoir comment on l'attaque. Dans [l'introduction](/cours/securite/01-bases/01-introduction#le-vocabulaire-du-risque), on a distingué la **menace** (qui veut nuire), la **vulnérabilité** (la faiblesse) et l'**attaque** (l'action qui exploite la faiblesse). Cette leçon fait le tour des attaques les plus courantes, et pour chacune, de la parade.

Une attaque suit souvent les mêmes étapes :

1. **Reconnaissance** : quelles machines, quels services, quelles versions, qui travaille là ?
2. **Accès** : deviner un mot de passe, piéger un utilisateur, exploiter une faille.
3. **Installation** : garder l'accès, monter en privilèges (devenir root).
4. **Action** : voler des données, chiffrer les disques contre rançon, rebondir vers d'autres machines.

:::danger Le cadre légal
Tout ce qui suit se pratique **uniquement** sur tes machines, ou sur celles qu'on t'a explicitement autorisé à tester, comme le labo. En France, accéder ou tenter d'accéder sans droit à un système informatique est un délit (articles 323-1 et suivants du Code pénal), même « pour voir ».
:::

## La reconnaissance : le scan de ports

Avant d'attaquer un serveur, on cherche ses **portes** : les [ports](/cours/reseaux/02-transport/02-ports-sockets) TCP sur lesquels un service écoute. Chaque service ouvert est une cible possible.

:::definition Scan de ports
Un **scan de ports** essaie d'ouvrir une connexion TCP sur une série de ports d'une machine. Si la connexion aboutit, le port est **ouvert** : un service écoute. Si la machine répond par un refus, il est **fermé**. Si rien ne revient, il est sans doute **filtré** par un pare-feu.
:::

Dans le labo, BusyBox fournit `pscan`, qui teste les ports 1 à 1024 :

```bash
pscan serveur
```

```text
Scanning serveur ports 1 to 1024
 Port	Proto	State	Service
    7	tcp	open	echo
   22	tcp	open	ssh
   80	tcp	open	http
1021 closed, 3 open, 0 timed out (or blocked) ports
```

En 5 secondes, on sait que `serveur` fait tourner un service *echo*, SSH et un serveur web. Le nom du service vient du fichier `/etc/services`, qui associe les numéros de ports courants à un nom.

On peut aussi tester un port à la fois avec `nc -z` (`-z` : se connecter sans rien envoyer) :

```bash
nc -z -v serveur 22; echo $?
```

```text
serveur (192.168.1.20:22) open
0
```

Et en faire une boucle sur une liste de ports intéressants (`-w1` : attendre au plus 1 seconde) :

```bash
for p in 21 22 23 25 53 80 443 3306 8080; do nc -z -w1 serveur $p && echo "$p ouvert"; done
```

```text
22 ouvert
80 ouvert
```

(Le port 53, le DNS de `serveur`, n'apparaît pas : il écoute en UDP, et `nc -z` teste TCP.)

:::info nmap
Sur Debian, l'outil de référence est **nmap** (`sudo apt install nmap`) : `nmap serveur` scanne les 1 000 ports les plus courants, `nmap -sV serveur` devine en plus le logiciel et sa version. Les attaquants l'utilisent… et les administrateurs aussi, pour vérifier ce que leurs serveurs exposent.
:::

**Parade** : n'ouvrir que les services nécessaires, et filtrer le reste avec un [pare-feu](/cours/reseaux/04-services-securite/04-pare-feu). Un service qui n'écoute pas ne peut pas être attaqué.

## La force brute en ligne

On a vu la force brute « hors ligne » dans la leçon sur les [mots de passe](/cours/securite/01-bases/03-mots-de-passe#la-force-brute-et-la-longueur) : l'attaquant a volé les empreintes et calcule chez lui. La force brute **en ligne** consiste à essayer des mots de passe directement sur le service : SSH, formulaire de connexion, FTP…

Le port 22 de `serveur` est ouvert. Essayons un petit dictionnaire sur le compte `bob`. Le client SSH du labo lit le mot de passe dans la variable `DROPBEAR_PASSWORD`, ce qui permet de l'automatiser (`-y -y` : ne pas vérifier la clé du serveur) :

```bash
printf "%s\n" 123456 password azerty soleil bob alice > dico.txt
for m in $(cat dico.txt); do
  echo "essai : $m"
  if DROPBEAR_PASSWORD=$m ssh -y -y bob@serveur true 2>/dev/null; then echo "TROUVÉ : $m"; break; fi
done
```

```text
essai : 123456
essai : password
essai : azerty
essai : soleil
essai : bob
TROUVÉ : bob
```

Un mot de passe égal au nom du compte tombe en quelques secondes. Les robots qui balaient Internet font exactement cela, sans arrêt, avec des listes de millions de mots de passe.

### Ce que voit le serveur

Les tentatives laissent des traces dans le journal système, `/var/log/messages` (lisible avec `sudo`) :

```bash
sudo grep "Bad password attempt" /var/log/messages | head -3
```

```text
Dec  5 03:24:45 labo authpriv.warn dropbear[19]: Bad password attempt for 'bob' from 192.168.1.10:56716
Dec  5 03:24:45 labo authpriv.warn dropbear[19]: Bad password attempt for 'bob' from 192.168.1.10:56716
Dec  5 03:24:45 labo authpriv.warn dropbear[19]: Bad password attempt for 'bob' from 192.168.1.10:56716
```

Combien d'échecs, et d'où viennent-ils ? On reprend les [filtres](/cours/linux/03-processus-filtres/03-filtres) : `awk` prend le dernier champ (`$NF`, l'adresse et le port), `cut` garde l'adresse, `uniq -c` compte.

```bash
sudo grep -c "Bad password attempt" /var/log/messages
sudo grep "Bad password attempt" /var/log/messages | awk '{print $NF}' | cut -d: -f1 | sort | uniq -c
```

```text
40
     40 192.168.1.10
```

40 échecs pour 4 mots faux : le client du labo réessaie le même mot de passe jusqu'à ce que le serveur coupe, après 10 échecs (`Max auth tries reached`). Une seule adresse, `192.168.1.10` (la machine `labo`), en quelques secondes : c'est la signature d'une attaque.

**Parades** :

- des mots de passe longs et uniques, ou mieux, l'[authentification par clé](/cours/securite/02-protocoles/03-ssh#durcir-le-serveur-ssh) seulement ;
- limiter le nombre d'essais (`MaxAuthTries`) ;
- bannir automatiquement les adresses insistantes avec **fail2ban** (voir [Sécuriser un serveur](/cours/securite/03-attaques-defense/03-securiser-serveur)) ;
- l'authentification à deux facteurs sur les sites web.

## L'hameçonnage (phishing)

Pourquoi attaquer un serveur bien protégé, quand on peut **demander** le mot de passe à quelqu'un ? L'**ingénierie sociale** exploite la confiance, la peur ou l'urgence des humains. Sa forme la plus courante est l'**hameçonnage**.

:::definition Hameçonnage (phishing)
Un message (mail, SMS, appel) qui se fait passer pour un organisme de confiance (banque, IUT, livreur, service informatique) pour pousser la victime à donner ses identifiants, ses coordonnées bancaires, ou à ouvrir une pièce jointe piégée.
:::

Exemple typique :

```text
De : Service informatique <support@iut-informatique-securite.com>
Objet : URGENT - Votre compte ENT sera supprimé dans 24h

Bonjour,
Suite à une mise à jour de sécurité, vous devez confirmer votre mot de passe
avant demain, sinon votre compte sera définitivement supprimé.
Confirmer mon compte : https://ent-iut.connexion-securisee.com/login
```

| Indice | Ici |
|---|---|
| l'expéditeur n'est pas le domaine officiel | `iut-informatique-securite.com` au lieu du domaine de l'IUT |
| l'urgence et la menace | « dans 24h », « définitivement supprimé » |
| le lien mène ailleurs | le vrai domaine est `connexion-securisee.com` ; `ent-iut.` n'est qu'un sous-domaine choisi par l'attaquant |
| on demande un mot de passe | aucun service informatique sérieux ne le demande par mail |

:::tip Lire une adresse web
Le **domaine** se lit juste avant le premier `/`, en partant de la droite : dans `https://ent-iut.connexion-securisee.com/login`, c'est `connexion-securisee.com`. Le cadenas HTTPS ne prouve rien ici : l'attaquant a très bien pu obtenir un certificat **pour son propre domaine**. Le cadenas dit « la connexion est chiffrée », pas « ce site est honnête ».
:::

**Parades** : la vigilance (ne jamais cliquer sous la pression, retaper soi-même l'adresse du site), un gestionnaire de mots de passe (il ne remplit pas le formulaire sur un faux domaine), l'authentification à deux facteurs, et les **clés d'accès** (*passkeys*), liées au vrai domaine et donc inutilisables sur un site imitant.

## L'homme du milieu

On l'a croisé à chaque leçon : dans une attaque de l'**homme du milieu** (*man-in-the-middle*, **MITM**), l'attaquant se place entre deux machines, relaie leurs messages, et peut les lire ou les modifier.

Comment se met-on « au milieu » ?

- un faux point d'accès Wi-Fi, avec le même nom que celui du café (`Free WiFi Gare`) ;
- l'**empoisonnement ARP** : sur un réseau local, l'attaquant annonce « l'adresse IP du routeur, c'est mon adresse MAC » (voir [Ethernet et ARP](/cours/reseaux/01-bases/02-ethernet-mac)), et tout le trafic passe par lui ;
- un faux serveur DNS, qui répond avec la mauvaise adresse IP.

Sur une connexion **en clair** (HTTP, Telnet, FTP), l'attaquant lit tout : tu le verras avec tcpdump dans la leçon suivante, [Écouter le réseau](/cours/securite/03-attaques-defense/02-ecouter-reseau).

**Parades** : chiffrer **et authentifier**. TLS vérifie le [certificat](/cours/securite/02-protocoles/02-tls-https#les-erreurs-de-certificat-dans-le-navigateur), SSH vérifie la [clé d'hôte](/cours/securite/02-protocoles/03-ssh#known-hosts-la-memoire-du-client). Le chiffrement seul ne suffit pas : contre un homme du milieu, on chiffre très bien… avec l'attaquant. Et il ne faut jamais accepter une alerte de certificat ou de clé d'hôte sans comprendre pourquoi.

## Les injections

Une **injection** se produit quand un programme mélange des **données** fournies par l'utilisateur avec du **code** (une requête SQL, une commande shell, du HTML), sans les séparer. L'attaquant écrit des données qui se font passer pour du code.

### L'injection de commande

Voici un petit script, `ping.sh`, qui teste si une machine répond. Il demande une adresse et la colle dans une commande :

```bash
cat ping.sh
```

```text
#!/bin/sh
# ping.sh : teste si une machine répond
printf "Adresse à tester : "
read ip
sh -c "ping -c 1 -W 1 $ip"
```

Utilisé normalement, avec `192.168.1.20`, il fonctionne :

```text
PING 192.168.1.20 (192.168.1.20): 56 data bytes
64 bytes from 192.168.1.20: seq=0 ttl=64 time=1.505 ms

--- 192.168.1.20 ping statistics ---
1 packets transmitted, 1 packets received, 0% packet loss
round-trip min/avg/max = 1.505/1.505/1.505 ms
```

Mais si on répond `192.168.1.99; id; head -3 /etc/passwd` :

```text
PING 192.168.1.99 (192.168.1.99): 56 data bytes

--- 192.168.1.99 ping statistics ---
1 packets transmitted, 0 packets received, 100% packet loss
uid=1000(etudiant) gid=1000(etudiant) groups=4(adm),27(sudo),1000(etudiant)
root:x:0:0:root:/root:/bin/bash
daemon:x:1:1:daemon:/usr/sbin:/bin/false
www-data:x:33:33:www-data:/srv/www:/bin/false
```

Le `;` termine la commande `ping`, et le shell exécute les commandes suivantes. Si ce script tournait derrière une page web, avec les droits du serveur, l'attaquant pourrait lancer **n'importe quelle commande** sur le serveur.

### L'injection SQL

C'est la même idée dans une requête SQL : un formulaire de connexion qui construit `SELECT … WHERE login = '` + saisie + `'`, et l'attaquant tape `' OR '1'='1`. Tout est expliqué, avec des exemples à essayer, dans la leçon [L'injection SQL](/cours/bases-de-donnees/03-aller-plus-loin/03-injection-sql) du cours Bases de données.

Dans une page web, l'injection de code JavaScript s'appelle **XSS** (*Cross-Site Scripting*) : un commentaire contenant `<script>…</script>` qui s'exécute chez tous les visiteurs.

**Parade**, pour toutes les injections : ne **jamais** construire du code en collant des données. Utiliser les mécanismes qui séparent code et données : les requêtes préparées (`PreparedStatement` en Java), les arguments séparés plutôt qu'une chaîne pour le shell (`ping -c 1 -- "$ip"`, sans `sh -c`), l'échappement du HTML. Et **valider** les entrées : une adresse IP ne contient que des chiffres et des points.

## Le déni de service

:::definition Déni de service (DoS, DDoS)
Une attaque par **déni de service** (*Denial of Service*, **DoS**) vise la **disponibilité** : rendre un service inutilisable en le saturant (trop de requêtes, trop de connexions ouvertes, trop de trafic). Quand des milliers de machines attaquent en même temps, on parle de **DDoS** (*Distributed*).
:::

Les machines qui attaquent sont souvent des ordinateurs, caméras ou box piratés, réunis en **botnet** (réseau de machines zombies) et loués à l'heure. Certaines attaques dépassent plusieurs térabits par seconde.

**Parades** : limiter le débit par client (*rate limiting*), absorber le trafic avec un CDN ou un service anti-DDoS (Cloudflare, OVH…), et prévoir de la redondance. Un pare-feu local ne suffit pas contre une attaque qui sature la connexion elle-même.

:::warning Pas de DoS dans le labo
Ne lance pas d'attaque de saturation, même sur ta propre machine du labo : la VM tourne dans ton navigateur, et c'est lui que tu satureras.
:::

## Les logiciels malveillants

| Nom | Ce qu'il fait |
|---|---|
| **virus** | s'accroche à un fichier ou programme et se propage quand on l'exécute |
| **ver** (*worm*) | se propage tout seul par le réseau, en exploitant une faille |
| **cheval de Troie** (*trojan*) | se fait passer pour un logiciel utile ; ouvre un accès à l'attaquant |
| **rançongiciel** (*ransomware*) | chiffre tous les fichiers et demande une rançon pour la clé |
| **logiciel espion** (*spyware*), **enregistreur de frappe** (*keylogger*) | vole les données, les mots de passe tapés |

Les rançongiciels utilisent… le [chiffrement hybride](/cours/securite/01-bases/05-chiffrement-asymetrique#le-chiffrement-hybride) de ce cours : une clé AES par fichier, chiffrée avec la clé publique de l'attaquant. Sans sa clé privée, impossible de déchiffrer. La seule vraie parade : des **sauvegardes** déconnectées, et des systèmes à jour.

## Récapitulatif

| Attaque | Principe | Parade principale |
|---|---|---|
| scan de ports | trouver les services ouverts | fermer l'inutile, pare-feu |
| force brute en ligne | essayer des mots de passe sur le service | clés SSH, limite d'essais, fail2ban |
| hameçonnage | tromper l'humain | vigilance, 2FA, gestionnaire de mots de passe |
| homme du milieu | s'intercaler entre deux machines | TLS / SSH avec vérification du certificat ou de la clé |
| injection | des données interprétées comme du code | requêtes préparées, validation, pas de `sh -c` |
| déni de service | saturer le service | limitation de débit, anti-DDoS |
| logiciel malveillant | exécuter du code de l'attaquant | mises à jour, moindre privilège, sauvegardes |

## TP

:::labo TP : reconnaissance et force brute
Un administrateur a ouvert un service inhabituel sur `serveur`, et créé un compte `stagiaire` avec un mot de passe faible. Joue l'auditeur. Un dictionnaire t'attend dans `~/dico.txt`.

@setup rm -f /home/etudiant/ports.txt /home/etudiant/secret.txt /home/etudiant/stagiaire.txt /home/etudiant/echecs.txt
@setup printf '%s\n' 123456 password azerty motdepasse chocolat bonjour soleil iloveyou > /home/etudiant/dico.txt && chown etudiant:etudiant /home/etudiant/dico.txt
@setup grep -q '^stagiaire:' /etc/passwd || adduser -D -s /bin/bash stagiaire
@setup echo 'stagiaire:chocolat' | chpasswd >/dev/null 2>&1
@setup printf '#!/bin/sh\necho "Service de test. Mot secret : girafe"\n' > /usr/local/bin/banniere && chmod 755 /usr/local/bin/banniere
@setup dans serveur ss -tln | grep -q ':1010 ' || dans serveur setsid nc -lk -p 1010 -e /usr/local/bin/banniere </dev/null >/dev/null 2>&1 &
- [ ] Scanne les ports TCP 1 à 1024 de `serveur` et écris les numéros des ports ouverts dans `~/ports.txt`, un par ligne | [ "$(sort -n /home/etudiant/ports.txt | tr -s ' \n' ' ' | sed 's/ $//')" = "7 22 80 1010" ]
- [ ] Connecte-toi au port inhabituel avec `nc` et écris le mot secret dans `~/secret.txt` | [ "$(tr -d ' \n' < /home/etudiant/secret.txt)" = girafe ]
- [ ] Trouve le mot de passe SSH de `stagiaire` sur `serveur` par force brute et écris-le dans `~/stagiaire.txt` | [ "$(tr -d ' \n' < /home/etudiant/stagiaire.txt)" = chocolat ]
- [ ] Côté défense : compte dans `/var/log/messages` les tentatives échouées sur le compte `stagiaire`, et écris ce nombre dans `~/echecs.txt` | n=$(grep -c "Bad password attempt for 'stagiaire'" /var/log/messages); [ "$n" -gt 0 ] && [ "$(tr -d ' \n' < /home/etudiant/echecs.txt)" = "$n" ]
:::

:::details Coup de pouce
- `pscan serveur`, puis recopie la colonne `Port` (ou `pscan serveur | awk '$3 == "open" {print $1}' > ~/ports.txt`).
- `nc serveur PORT` affiche ce que le service envoie.
- Reprends la boucle de la leçon avec `stagiaire@serveur` et `~/dico.txt`.
- `sudo grep -c "Bad password attempt for 'stagiaire'" /var/log/messages`.
:::

## QCM

:::quiz Teste-toi
? Que cherche un scan de ports ?
- [ ] Les mots de passe des utilisateurs
- [x] Les services qui écoutent sur une machine
- [ ] Les adresses MAC du réseau
> Chaque port ouvert est un service, donc une cible possible.

? Dans le journal, 300 lignes `Bad password attempt` venant de la même IP en une minute. C'est…
- [ ] un utilisateur qui a oublié son mot de passe
- [x] une attaque par force brute
- [ ] un déni de service
> Un humain ne fait pas 5 essais par seconde.

? Le lien `https://moncompte-banque.verification-client.net/` mène au domaine…
- [ ] moncompte-banque
- [x] verification-client.net
- [ ] banque.net
> Le domaine se lit à droite, juste avant le premier `/`.

? Un site de phishing a un cadenas HTTPS valide. C'est possible ?
- [x] Oui : l'attaquant a un certificat pour son propre domaine
- [ ] Non : les CA refusent les sites malveillants
- [ ] Non : le cadenas garantit que le site est honnête
> Le cadenas prouve seulement que la connexion est chiffrée avec le propriétaire du domaine affiché.

? Quelle est la meilleure parade contre l'injection de commande dans `sh -c "ping -c 1 $ip"` ?
- [ ] Interdire le caractère `;` seulement
- [x] Ne pas passer par `sh -c`, donner l'adresse comme argument séparé, et valider qu'elle ne contient que des chiffres et des points
- [ ] Lancer le script en root
> Bloquer un seul caractère ne suffit pas : `|`, `&&`, `$( )` font la même chose.

? Une attaque DDoS vise surtout…
- [ ] la confidentialité
- [ ] l'intégrité
- [x] la disponibilité
> Le but est de rendre le service inaccessible.

? Quelle protection est la plus efficace contre un rançongiciel ?
- [ ] Un antivirus seul
- [ ] Payer la rançon
- [x] Des sauvegardes régulières, dont une copie déconnectée
> Avec une sauvegarde hors d'atteinte, on restaure sans rien payer.
:::

## Exercices

:::exercise
1. `pscan` indique `1021 closed, 3 open, 0 timed out (or blocked) ports`. Que signifierait un grand nombre de ports `timed out (or blocked)` ?
2. Écris une boucle bash qui teste avec `nc -z` les ports 20 à 30 de `serveur` et affiche ceux qui sont ouverts.
3. Dans la leçon, 4 mots de passe faux ont produit 40 lignes `Bad password attempt`. Combien de lignes produirait un dictionnaire de 1 000 mots si aucun n'est le bon ? Combien de temps, à environ 2,5 secondes par mot ?
4. Classe chaque situation : (a) un mail « votre colis est bloqué, payez 1,99 € » ; (b) un formulaire où `' OR '1'='1` permet de se connecter ; (c) un Wi-Fi `Free WiFi Gare` créé par un inconnu ; (d) 10 000 machines qui envoient des requêtes à un site.
5. Corrige le script `ping.sh` pour qu'il ne soit plus vulnérable.
6. Pourquoi un chiffrement sans authentification ne protège-t-il pas contre l'homme du milieu ?
:::

:::details Solutions
1. Que les paquets vers ces ports ne reçoivent **aucune** réponse : un pare-feu les jette (politique `DROP`). Un port fermé répond par un refus ; un port filtré ne répond pas du tout.
2. `for p in $(seq 20 30); do nc -z -w1 serveur $p && echo "$p ouvert"; done` affiche `22 ouvert`.
3. 10 lignes par mot faux : **10 000 lignes**. Environ 1 000 × 2,5 = 2 500 secondes, soit **42 minutes**. Lent pour un humain, rapide pour un robot qui tourne jour et nuit sur des milliers de serveurs.
4. (a) hameçonnage (par SMS on dit aussi *smishing*) ; (b) injection SQL ; (c) homme du milieu (faux point d'accès) ; (d) déni de service distribué (DDoS).
5. Valider l'entrée et ne pas passer par `sh -c` :
   ```bash
   #!/bin/sh
   printf "Adresse à tester : "
   read ip
   case "$ip" in
     *[!0-9.]*|"") echo "Adresse invalide"; exit 1 ;;
   esac
   ping -c 1 -W 1 -- "$ip"
   ```
   Le `case` refuse tout ce qui contient autre chose que des chiffres et des points, et `"$ip"` entre guillemets reste **un seul argument**, jamais interprété comme une commande.
6. Si on ne vérifie pas **avec qui** on chiffre, l'attaquant fait deux connexions chiffrées : une avec toi (en se faisant passer pour le serveur), une avec le vrai serveur. Il déchiffre et rechiffre au passage. C'est pourquoi TLS vérifie un certificat et SSH une clé d'hôte.
:::
