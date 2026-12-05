# Guide de rédaction du contenu

Les leçons sont des fichiers Markdown (GitHub Flavored Markdown) dans `frontend/public/content/<cours>/`,
déclarés dans le `manifest.json` du cours. Ce guide liste tout ce que le rendu sait afficher.

## Catalogue des cours (`content/courses.json`)

```json
{
  "id": "java",
  "title": "Développement Java",
  "description": "Une ou deux phrases affichées sur la carte du cours.",
  "icon": "J",
  "level": "Débutant",
  "tags": ["java", "poo"]
}
```

- `id` = nom du dossier du cours dans `content/`.
- `icon` : 1 à 3 caractères affichés dans la pastille (`01`, `J`, `{}`…).

## Manifest d'un cours (`content/<cours>/manifest.json`)

```json
{
  "id": "02-texte",
  "title": "Encoder du texte",
  "description": "Du caractère à l'octet.",
  "lessons": [
    {
      "slug": "01-ascii",
      "title": "La table ASCII",
      "summary": "Une phrase affichée sous le titre.",
      "minutes": 15,
      "tags": ["ascii", "encodage"]
    }
  ]
}
```

- `id` = nom du dossier du chapitre, `slug` = nom du fichier sans `.md`. Préfixer par un numéro (`01-`, `02-`) pour garder l'ordre lisible.
- La recherche de la barre latérale porte sur le titre du chapitre, le titre, le résumé et les tags.

## Titres

Pas de `#` : le titre h1 vient du manifest. Utiliser `##` (sections) et `###` (sous-sections),
qui forment le sommaire de droite. Les ids d'ancre sont générés automatiquement (`## Le BOM` → `#le-bom`).

## Encadrés

```markdown
:::note Titre optionnel
Contenu **Markdown** quelconque.
:::
```

| Type | Couleur | Titre par défaut | Usage |
|---|---|---|---|
| `note` | bleu | Note | Remarque, précision |
| `info` | cyan | Info | Culture, contexte |
| `tip` | vert | Astuce | Raccourci, méthode pratique |
| `warning` | orange | Attention | Piège fréquent |
| `danger` | rouge | Danger | Commande destructrice, erreur grave |
| `definition` | violet | Définition | Définition d'un terme |
| `example` | turquoise | Exemple | Exemple détaillé |
| `exercise` | rose | Exercice | Énoncé d'exercice |

## Accordéons

```markdown
:::details Solution
Contenu replié par défaut.
:::

:::details-open Tableau de référence
Contenu déplié par défaut.
:::
```

## QCM

Un bloc `:::quiz` affiche un questionnaire interactif, corrigé dans la page (rien n'est envoyé au serveur).

```markdown
:::quiz Testez-vous
? Que garantit une clé primaire ?
- [ ] Que la colonne est indexée en texte
- [x] Que chaque ligne est identifiée de façon unique
- [ ] Que la table ne contient pas de NULL dans toutes ses colonnes
> La clé primaire identifie chaque ligne : deux lignes ne peuvent pas avoir la même valeur.

? Lesquelles sont des commandes de modification de données ? (plusieurs réponses)
- [x] `INSERT`
- [x] `UPDATE`
- [ ] `SELECT`
> INSERT ajoute, UPDATE modifie, SELECT ne fait que lire.
:::
```

| Ligne | Rôle |
|---|---|
| `:::quiz Titre` | début du bloc ; titre facultatif (« QCM » par défaut) |
| `? …` | une question (Markdown inline autorisé : gras, `code`…) |
| `- [ ] …` / `- [x] …` | un choix faux / juste |
| `> …` | explication affichée après la réponse (facultative, plusieurs lignes `>` possibles) |

- **Une seule** bonne réponse : l'élève clique sur un choix, la correction est immédiate.
- **Plusieurs** bonnes réponses : cases à cocher et bouton « Valider ». Un badge « plusieurs réponses »
  s'affiche, sauf si la question l'écrit déjà.
- Score en bas du bloc (« Score : 3 / 5 ») et bouton « Recommencer ». Le QCM n'apparaît pas dans le
  sommaire : mets-le sous un titre `## QCM` (avant `## Exercices`).

## TP sur la VM Linux (`:::labo`)

Un bloc `:::labo` est un TP corrigé automatiquement sur le **Labo Linux** : une vraie VM Linux qui
tourne dans le navigateur (voir `vm/README.md` et la page `/outils/labo-linux`). Rien n'est
téléchargé tant que l'élève n'a pas cliqué sur « Démarrer le labo » (environ 10 Mo).

```markdown
:::labo TP : un dossier privé
Tu vas créer un dossier que seuls toi et ton groupe pouvez ouvrir.

@setup rm -rf /home/etudiant/tp
@setup printf 'un\ndeux\ntrois\n' > /home/etudiant/liste.txt
- [ ] Crée le dossier `/home/etudiant/tp` | test -d /home/etudiant/tp
- [ ] Donne-lui les droits `rwxr-x---` (750) | [ "$(stat -c %a /home/etudiant/tp)" = 750 ]
- [ ] Écris dans `tp/compte.txt` le résultat de `wc -l < liste.txt | tr -d ' '` | [ "$(tr -d ' ' < /home/etudiant/tp/compte.txt)" = 3 ]
- [ ] Vérifie que le web tourne sur `serveur` | dans serveur ss -tln | grep -q ':80 '
:::
```

| Ligne | Rôle |
|---|---|
| `:::labo Titre` | début du bloc ; titre facultatif (« Travaux pratiques » par défaut) |
| texte libre | introduction en Markdown (facultative, plusieurs paragraphes possibles) ; à mettre **avant** les étapes |
| `@setup commande` | préparation, exécutée en root quand l'élève démarre le TP (0 à n lignes) |
| `- [ ] Énoncé \| vérification` | une étape : énoncé en Markdown inline, puis la commande shell qui la vérifie |

**Le séparateur** entre l'énoncé et la vérification est la **première** occurrence de ` | `
(espace, barre, espace) qui n'est **pas dans du code inline** `` `…` `` de l'énoncé. Donc :

- la commande de vérification peut contenir autant de pipes que tu veux (`dans serveur ss -tln | grep -q ':80 '`) ;
- l'énoncé peut montrer un pipe, à condition qu'il soit entre backticks (`` `wc -l < liste.txt | tr -d ' '` ``) ;
- un `|` sans espaces autour (`a|b`) n'est jamais un séparateur ;
- une étape sans ` | ` est affichée mais pas vérifiée (elle ne compte pas dans le score).

Comment ça s'exécute :

- Les lignes `@setup` sont regroupées en un seul script bash, dans l'ordre, précédé de `set -e` : la
  première commande qui échoue arrête la préparation (message d'erreur dans le bloc). Elles tournent
  une fois par démarrage de la VM.
- Chaque vérification est un script bash exécuté **en root**, dans `/root`, sur la machine `labo`
  (délai maximal : 20 s). Code de sortie 0 = étape réussie ✓, sinon ✗. Mets des **chemins absolus**
  (`/home/etudiant/…`) : l'élève travaille en tant que `etudiant`.
- Pour vérifier sur une autre machine du réseau : `dans serveur <commande>` (ou `routeur`, `distant`).
- « Vérifier mes réponses » coche chaque étape et affiche le score (« 3 / 4 étapes »).
  « Réinitialiser » redémarre la VM de zéro et relance les `@setup`.
- Si une page contient plusieurs blocs `:::labo`, ils partagent la même VM : le terminal se déplace
  dans le bloc où l'élève a cliqué. La VM s'arrête quand on quitte la leçon.
- Le bloc n'apparaît pas dans le sommaire : mets-le sous un titre `## TP` ou `## Exercices`.
- Teste tes commandes avant de les publier : `node vm/essayer.mjs --agent 'ta vérification; echo $?'`.

## Simulateur Kafka (`:::kafka`)

Un bloc `:::kafka` intègre dans la leçon le simulateur de la page `/outils/simulateur-kafka` :
producteur, partitions (cases numérotées par offset, une couleur par clé), consumer groups,
brokers et journal des événements. Les étapes sont **vérifiées en direct** après chaque action de
l'élève (pas de bouton « Vérifier ») et le score s'affiche (« 2 / 4 étapes »). Tout se passe dans
le navigateur ; « Réinitialiser » remet le simulateur dans l'état de départ du bloc.

```markdown
:::kafka TP : la clé décide de la partition
Texte d'intro en Markdown (facultatif, avant les étapes).

@topic commandes 3
@brokers 3
@groupe facturation 0
@groupe stock 0
- [ ] Envoie 3 messages avec la clé `client-1` | cle client-1 >= 3
- [ ] Vérifie qu'ils sont tous dans la même partition | cle-partitions client-1 == 1
- [ ] Ajoute 2 consumers au groupe `facturation` | consumers facturation == 2
- [ ] Fais tout lire au groupe | lag facturation == 0
:::
```

| Ligne | Rôle |
|---|---|
| `:::kafka Titre` | début du bloc ; titre facultatif (« Simulateur » par défaut) |
| texte libre | introduction en Markdown (facultative), **avant** les étapes |
| `@topic <nom> <partitions>` | le topic (un seul par bloc ; défaut `commandes 3` ; 1 à 8 partitions) |
| `@brokers <n>` | nombre de brokers, 1 à 5 (défaut 1) ; facteur de réplication = min(3, n) |
| `@groupe <nom> <consumers>` | un consumer group créé au départ avec n consumers (0 à n lignes) |
| `- [ ] Énoncé \| vérification` | une étape ; même règle de séparateur ` \| ` que `:::labo` |

Une vérification s'écrit `<mesure> <op> <entier>`, avec `op` parmi `==`, `>=`, `<=`, `>`, `<` :

| Mesure | Valeur |
|---|---|
| `messages` | messages écrits dans le topic |
| `partition <i>` | messages dans la partition i |
| `cle <k>` | messages de clé k |
| `cle-partitions <k>` | nombre de partitions distinctes contenant la clé k |
| `groupes` | nombre de consumer groups |
| `consumers <g>` | consumers du groupe g |
| `inactifs <g>` | consumers du groupe g sans aucune partition |
| `lus <g>` | messages lus par g (somme des offsets commités) |
| `lag <g>` | messages restant à lire par g (somme des lags) |
| `rebalances <g>` | rééquilibrages du groupe g (les consumers de `@groupe` ne comptent pas) |
| `brokers-actifs` | brokers en marche |
| `leaders-changes` | élections de leader dues à un broker arrêté (ou relancé sur une partition hors ligne) |

Une mesure inconnue ou une vérification mal écrite ne réussit jamais ; un groupe inconnu vaut 0.
Une étape sans ` | ` est affichée mais ne compte pas dans le score.

Comportement du simulateur (fidèle à Kafka, pour que les résultats coïncident avec un vrai cluster) :

- **Avec clé** : partition = `toPositive(murmur2(utf8(clé))) % partitions`, le calcul du client
  Java. Avec 3 partitions : `client-1` → 0, `client-2` → 1, `client-3` → 2.
- **Sans clé** : tour de rôle simple sur les partitions qui ont un leader (le vrai client remplit
  une partition par lot avant de changer : c'est dit dans l'aide du simulateur).
- **Groupes** : stratégie *range* (partitions consécutives, les premiers consumers en reçoivent une
  de plus) ; consumers en trop inactifs ; chaque ajout ou retrait = un rééquilibrage. « Lire » : chaque
  consumer lit (et commite) un message ; « Tout lire » vide le lag du groupe. Deux groupes lisent
  les mêmes messages indépendamment.
- **Brokers** : réplicas de la partition p = brokers p+1, p+2, p+3 (modulo n), le premier est leader.
  Arrêter un broker le retire des ISR ; s'il était leader, le premier réplica restant dans l'ISR
  devient leader. Sans réplica synchronisé, la partition est hors ligne (ni écriture ni lecture).
  Relancer un broker le remet dans l'ISR, sans lui rendre le rôle de leader.
- Le bloc n'apparaît pas dans le sommaire : mets-le sous un titre `## TP` ou `## Exercices`.

## Imbrication

Le bloc extérieur prend **plus de `:`** que le bloc intérieur :

```markdown
::::details Exemple complet
Du texte…

:::tip
Un encadré dans un accordéon.
:::
::::
```

## Tableaux

Tableaux GFM classiques ; ils défilent horizontalement sur mobile. Aligner les nombres à droite avec `---:`.

```markdown
| Décimal | Hexa |
|---:|:---:|
| 255 | `FF` |
```

## Code

Blocs avec langage : `bash`, `sh`, `c`, `java`, `python`, `json`, `sql`, `asm` (x86), `yaml`, `dockerfile`, `nginx`, `ini`, `ruby`, `text`.
Utiliser `text` pour les dumps (`xxd`, `od`) et les calculs posés.

## Liens

- Vers une leçon : `[ASCII](/cours/architecture-ordinateurs/02-texte/01-ascii)`
- Vers un cours : `[Java](/cours/java)`
- Vers une section : `[le BOM](/cours/architecture-ordinateurs/02-texte/02-unicode-utf8#le-bom)` ou `[plus haut](#le-bom)`
- Vers l'outil : `[convertisseur](/outils/convertisseur)`

## Images

Les placer dans `frontend/public/content/<cours>/<chapitre>/img/` et les référencer en absolu :
`![Schéma](/content/architecture-ordinateurs/01-representation/img/octet.svg)`. Préférer le SVG.

## Modèle de leçon

```markdown
## Pourquoi ce sujet ?

Accroche concrète.

:::definition Terme
Définition courte.
:::

## Notion principale

Explication, tableau, exemple en `bash`.

:::warning Piège
…
:::

## Exercices

:::exercise
1. …
2. …
:::

:::details Solutions
1. …
2. …
:::
```
