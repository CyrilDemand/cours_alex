## Pourquoi la sécurité ?

Imagine ton compte sur l'ENT de l'IUT. Trois choses peuvent mal tourner :

- quelqu'un **lit** tes notes ou tes messages sans y être autorisé ;
- quelqu'un **modifie** une note dans la base de données ;
- le site est **en panne** le jour où tu dois rendre ton projet.

Ces trois problèmes sont différents, et on ne s'en protège pas avec les mêmes outils. La sécurité informatique commence par nommer clairement ce qu'on veut protéger.

## Les objectifs : confidentialité, intégrité, disponibilité

On résume les objectifs de la sécurité par trois lettres : **CIA** en anglais (*Confidentiality, Integrity, Availability*), **DIC** en français.

:::definition Confidentialité
Seules les personnes autorisées peuvent **lire** l'information. Exemple : personne d'autre que toi ne voit ton mot de passe quand tu te connectes.
:::

:::definition Intégrité
L'information n'a **pas été modifiée**, ni par accident, ni par un attaquant. Exemple : le fichier que tu télécharges est exactement celui que l'éditeur a publié.
:::

:::definition Disponibilité
Le service et les données sont **accessibles** quand on en a besoin. Exemple : le site de l'IUT répond le jour de la rentrée.
:::

On ajoute presque toujours deux autres objectifs :

:::definition Authentification
**Prouver qui on est** : un utilisateur à un serveur (mot de passe, clé), ou un serveur à un utilisateur (certificat). Sans authentification, la confidentialité ne veut rien dire : on chiffrerait des secrets… pour un imposteur.
:::

:::definition Non-répudiation
L'auteur d'une action **ne peut pas nier** l'avoir faite. Exemple : un contrat signé électroniquement. On l'obtient avec la signature numérique et les journaux (*logs*).
:::

| Objectif | Question | Une attaque qui le vise | Un outil qui le protège |
|---|---|---|---|
| Confidentialité | Qui peut lire ? | écoute du réseau | [chiffrement](/cours/securite/01-bases/04-chiffrement-symetrique) |
| Intégrité | A-t-on modifié ? | fichier piégé | [hachage](/cours/securite/01-bases/02-hachage), [signature](/cours/securite/01-bases/05-chiffrement-asymetrique) |
| Disponibilité | Est-ce accessible ? | déni de service | redondance, [sauvegardes](/cours/securite/03-attaques-defense/03-securiser-serveur) |
| Authentification | Qui es-tu ? | vol de mot de passe | [mots de passe hachés](/cours/securite/01-bases/03-mots-de-passe), [clés SSH](/cours/securite/02-protocoles/03-ssh), [certificats](/cours/securite/02-protocoles/01-certificats) |
| Non-répudiation | Qui l'a fait ? | « ce n'est pas moi » | signature, journaux |

## Le vocabulaire du risque

Prenons le serveur web de l'IUT, avec un compte `admin` dont le mot de passe est `admin`.

:::definition Actif
Ce qui a de la **valeur** et qu'on veut protéger : les données des étudiants, le serveur, la réputation de l'IUT.
:::

:::definition Vulnérabilité
Une **faiblesse** du système : un mot de passe trop simple, un logiciel pas à jour, un port ouvert inutile, un formulaire qui ne vérifie pas ce qu'on y tape.
:::

:::definition Menace
Une **cause possible** de dommage : un pirate qui essaie des mots de passe, un employé mécontent, une inondation de la salle serveur.
:::

:::definition Attaque
L'**action** concrète qui exploite une vulnérabilité : ici, essayer `admin` / `admin` sur la page de connexion. On dit qu'une attaque *exploite* une vulnérabilité.
:::

Le **risque** combine les trois : la probabilité qu'une menace exploite une vulnérabilité, et la gravité (l'**impact**) si ça arrive. Une **contre-mesure** réduit le risque : imposer un mot de passe solide, mettre à jour, fermer le port.

| Terme | Dans l'exemple |
|---|---|
| actif | les données des étudiants |
| vulnérabilité | mot de passe `admin` / `admin` |
| menace | des robots qui testent les mots de passe courants |
| attaque | la connexion avec `admin` / `admin` |
| impact | fuite des notes et des adresses |
| contre-mesure | mot de passe fort, connexion par clé, blocage après 5 échecs |

:::note Pas de sécurité absolue
Aucun système n'est sûr à 100 %. Le but est de rendre l'attaque **plus coûteuse** que ce qu'elle rapporte, et de **détecter** les attaques pour réagir. On parle de **défense en profondeur** : plusieurs couches de protection, pour qu'une seule faille ne suffise pas.
:::

## La cryptographie

La **cryptographie** est la science des secrets. C'est la boîte à outils mathématique de la sécurité. Quelques mots à connaître :

| Terme | Sens |
|---|---|
| **texte clair** (*plaintext*) | le message lisible |
| **chiffré** (*ciphertext*) | le message rendu illisible |
| **clé** | le secret qui permet de chiffrer ou de déchiffrer |
| **chiffrer** | transformer le clair en chiffré, avec une clé |
| **déchiffrer** | retrouver le clair, **avec** la clé |
| **décrypter** | retrouver le clair **sans** la clé : c'est ce que fait l'attaquant |
| **algorithme** (ou chiffre) | la méthode de calcul : AES, RSA… |

:::warning « Crypter » n'existe pas
On dit **chiffrer**, pas « crypter ». « Crypter » voudrait dire chiffrer sans connaître la clé, ce qui n'a pas de sens. Et **décrypter**, c'est casser un chiffrement : un mot d'attaquant.
:::

La cryptographie moderne fournit trois familles d'outils, que tu verras une par une :

| Famille | Ce qu'elle fait | Leçon |
|---|---|---|
| hachage | calcule une empreinte, sans clé, impossible à inverser | [Le hachage](/cours/securite/01-bases/02-hachage) |
| chiffrement symétrique | une seule clé partagée pour chiffrer et déchiffrer | [AES](/cours/securite/01-bases/04-chiffrement-symetrique) |
| chiffrement asymétrique | une clé publique et une clé privée ; sert aussi à signer | [RSA, Ed25519](/cours/securite/01-bases/05-chiffrement-asymetrique) |

## Un premier chiffre : César

Jules César chiffrait ses messages en **décalant** chaque lettre dans l'alphabet. Avec un décalage de 3 : A devient D, B devient E… et X, Y, Z reviennent au début (A, B, C).

```text
clair   : A B C D E F G H I J K L M N O P Q R S T U V W X Y Z
chiffré : D E F G H I J K L M N O P Q R S T U V W X Y Z A B C
```

La commande `tr` (*translate*) remplace chaque caractère de la première liste par celui de la seconde. `A-Z` est l'alphabet, `D-ZA-C` l'alphabet décalé de 3 :

```bash
echo "BONJOUR" | tr "A-Z" "D-ZA-C"
```

```text
ERQMRXU
```

Pour déchiffrer, on fait la transformation inverse :

```bash
echo "ERQMRXU" | tr "D-ZA-C" "A-Z"
```

```text
BONJOUR
```

Ici, l'**algorithme** est « décaler les lettres » et la **clé** est le décalage : 3.

### Casser César : la force brute

Il n'y a que 25 décalages possibles. Un attaquant peut tous les essayer : c'est une attaque par **force brute** (essayer toutes les clés). En bash :

```bash
A=ABCDEFGHIJKLMNOPQRSTUVWXYZ
for i in $(seq 1 25); do echo "$i: $(echo "ERQMRXU" | tr A-Z "${A:$i}${A:0:$i}")"; done
```

```text
1: FSRNSYV
2: GTSOTZW
3: HUTPUAX
4: IVUQVBY
5: JWVRWCZ
6: KXWSXDA
7: LYXTYEB
8: MZYUZFC
9: NAZVAGD
10: OBAWBHE
11: PCBXCIF
12: QDCYDJG
13: REDZEKH
14: SFEAFLI
15: TGFBGMJ
16: UHGCHNK
17: VIHDIOL
18: WJIEJPM
19: XKJFKQN
20: YLKGLRO
21: ZMLHMSP
22: ANMINTQ
23: BONJOUR
24: CPOKPVS
25: DQPLQWT
```

`${A:$i}` est l'alphabet à partir de la lettre n° `i`, `${A:0:$i}` ses `i` premières lettres : collées, elles donnent l'alphabet décalé de `i`. La ligne 23 est lisible : avancer de 23, c'est reculer de 3. Le message est cassé en une fraction de seconde.

:::tip La leçon de César
Une bonne clé doit être choisie parmi **énormément** de possibilités. AES-256 a 2²⁵⁶ clés possibles, un nombre à 78 chiffres : les essayer toutes prendrait plus de temps que l'âge de l'Univers, même avec tous les ordinateurs du monde.
:::

### Le principe de Kerckhoffs

César comptait sur le secret de sa **méthode**. Mauvaise idée : une méthode finit toujours par être connue.

:::definition Principe de Kerckhoffs (1883)
La sécurité d'un chiffrement doit reposer **uniquement sur le secret de la clé**, pas sur le secret de l'algorithme. L'algorithme peut être public.
:::

C'est pour cela que les algorithmes modernes (AES, RSA, SHA-256) sont **publics** et étudiés par des milliers de chercheurs. Un algorithme « maison » gardé secret est presque toujours faible. Méfie-toi d'un produit qui se vante d'un « chiffrement propriétaire secret ».

## Encoder n'est pas chiffrer

Tu croiseras souvent le **Base64**. C'est un **encodage** : une façon d'écrire des octets quelconques avec 64 caractères affichables (lettres, chiffres, `+`, `/`). Il n'y a **aucune clé** :

```bash
printf "etudiant:etudiant" | base64
echo ZXR1ZGlhbnQ6ZXR1ZGlhbnQ= | base64 -d; echo
```

```text
ZXR1ZGlhbnQ6ZXR1ZGlhbnQ=
etudiant:etudiant
```

N'importe qui décode en une commande. Base64 sert à transporter des données binaires dans du texte (mails, clés, certificats), jamais à cacher quelque chose. Tu verras dans la leçon sur [tcpdump](/cours/securite/03-attaques-defense/02-ecouter-reseau) qu'un site HTTP envoie les mots de passe… en Base64.

| Opération | Clé ? | Réversible ? | Exemple |
|---|---|---|---|
| encodage | non | oui, par tout le monde | Base64, [ASCII](/cours/architecture-ordinateurs/02-texte/01-ascii), [hexadécimal](/cours/architecture-ordinateurs/01-representation/02-hexadecimal) |
| hachage | non | **non** | SHA-256 |
| chiffrement | **oui** | oui, avec la clé | AES, RSA |

## Récapitulatif

| Notion | À retenir |
|---|---|
| CIA / DIC | confidentialité, intégrité, disponibilité (+ authentification, non-répudiation) |
| vulnérabilité / menace / attaque | faiblesse / cause possible / action qui exploite la faiblesse |
| risque | probabilité × impact ; on le réduit avec des contre-mesures |
| chiffrer / déchiffrer / décrypter | avec la clé / avec la clé / sans la clé (attaquant) |
| force brute | essayer toutes les clés ; d'où des clés très nombreuses |
| Kerckhoffs | seule la clé est secrète, l'algorithme est public |
| Base64 | un encodage, pas une protection |

## TP

:::labo TP : casser un message de César
Tu as intercepté un message chiffré avec César, dans `~/intercepte.txt`. Tu ne connais pas le décalage.

@setup echo "YLUKLG-CVBZ KLCHUA SH ZHSSL I204 H TPKP" > /home/etudiant/intercepte.txt
@setup rm -f /home/etudiant/clair.txt /home/etudiant/decalage.txt /home/etudiant/reponse.txt
- [ ] Essaie les 25 décalages possibles (force brute) et écris le message en clair dans `~/clair.txt` | grep -q "RENDEZ-VOUS DEVANT LA SALLE B204 A MIDI" /home/etudiant/clair.txt
- [ ] Écris dans `~/decalage.txt` le décalage qui a servi à **chiffrer** (un nombre entre 1 et 25) | [ "$(tr -d ' \n' < /home/etudiant/decalage.txt)" = 7 ]
- [ ] Chiffre `REPONSE OK` avec le même décalage et écris le résultat dans `~/reponse.txt` | grep -q "^YLWVUZL VR$" /home/etudiant/reponse.txt
:::

## QCM

:::quiz Teste-toi
? Un pirate modifie le montant d'un virement pendant son transfert. Quel objectif est attaqué ?
- [ ] La confidentialité
- [x] L'intégrité
- [ ] La disponibilité
> Le message a été **modifié**. Il n'a pas forcément été lu par d'autres, et le service fonctionne toujours.

? Un site est saturé de requêtes et ne répond plus. Quel objectif est attaqué ?
- [ ] La confidentialité
- [ ] L'intégrité
- [x] La disponibilité
> C'est un déni de service : les données ne sont ni lues ni modifiées, mais plus accessibles.

? « Le logiciel du serveur n'a pas été mis à jour depuis 3 ans. » C'est…
- [ ] une menace
- [x] une vulnérabilité
- [ ] une attaque
> C'est une faiblesse du système. La menace serait un pirate, l'attaque l'exploitation de la faille.

? Quel mot désigne le fait de retrouver un message clair **sans** connaître la clé ?
- [ ] Déchiffrer
- [x] Décrypter
- [ ] Crypter
> Déchiffrer, c'est avec la clé. « Crypter » n'est pas un terme correct.

? Pourquoi le chiffre de César est-il facile à casser ?
- [ ] Parce que son algorithme est public
- [x] Parce qu'il n'y a que 25 clés possibles
- [ ] Parce qu'il ne chiffre que les majuscules
> On peut toutes les essayer : c'est la force brute. Que l'algorithme soit public n'est pas un problème (Kerckhoffs).

? Que dit le principe de Kerckhoffs ?
- [ ] Il faut garder l'algorithme secret
- [x] Seule la clé doit être secrète
- [ ] Il faut changer de clé chaque jour
> Un bon algorithme reste sûr même quand tout le monde le connaît.

? `ZXR1ZGlhbnQ=` est du Base64. Est-ce une protection ?
- [ ] Oui, il faut la clé pour le lire
- [x] Non, c'est un simple encodage que tout le monde peut décoder
- [ ] Oui, c'est un hachage
> `base64 -d` suffit. Il n'y a pas de clé.
:::

## Exercices

:::exercise
1. Pour chaque situation, donne l'objectif de sécurité touché (C, I ou D) : a) un portable volé contient des fiches clients non chiffrées ; b) un virus efface les fichiers d'un serveur sans sauvegarde ; c) un attaquant remplace le fichier à télécharger d'un site par une version piégée.
2. Une entreprise laisse son serveur SSH ouvert sur Internet avec le compte `root` et le mot de passe `root`. Identifie l'actif, la vulnérabilité, la menace, l'attaque, et propose deux contre-mesures.
3. Chiffre `LINUX` avec César et un décalage de 13 (on appelle ce cas **ROT13**). Que se passe-t-il si tu chiffres le résultat une deuxième fois avec le même décalage ? Vérifie avec `tr A-Z N-ZA-M`.
4. Pourquoi un « algorithme de chiffrement maison » gardé secret est-il une mauvaise idée ?
5. Un collègue « protège » le mot de passe d'une base de données en l'écrivant en Base64 dans un fichier de configuration. Qu'en penses-tu ?
:::

:::details Solutions
1. a) Confidentialité (les fiches peuvent être lues) ; b) disponibilité (les données ne sont plus accessibles ; on peut aussi parler d'intégrité) ; c) intégrité (le fichier a été modifié).
2. Actif : le serveur et ses données. Vulnérabilité : connexion root autorisée avec un mot de passe trivial. Menace : les robots qui balaient Internet en essayant des mots de passe. Attaque : se connecter en `root`/`root`. Contre-mesures : interdire la connexion root par SSH, n'accepter que les clés, filtrer par pare-feu, bloquer après plusieurs échecs (voir [Sécuriser un serveur](/cours/securite/03-attaques-defense/03-securiser-serveur)).
3. `echo LINUX | tr A-Z N-ZA-M` donne `YVAHK`. Rechiffrer `YVAHK` redonne `LINUX` : avec 26 lettres, décaler deux fois de 13 revient à décaler de 26, donc à ne rien faire. ROT13 est son propre inverse.
4. Il n'a pas été étudié par des spécialistes, donc il a probablement des failles, et il finira par être connu (rétro-ingénierie, fuite). D'après Kerckhoffs, la sécurité doit reposer sur la clé seulement.
5. Ce n'est pas une protection : n'importe qui décode le Base64 avec `base64 -d`. Il faut plutôt protéger le fichier par ses droits (`chmod 600`, voir [les droits](/cours/linux/02-utilisateurs-droits/02-droits-rwx)) ou utiliser un gestionnaire de secrets.
:::
