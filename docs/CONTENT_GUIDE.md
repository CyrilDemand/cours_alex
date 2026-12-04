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

Blocs avec langage : `bash`, `sh`, `c`, `java`, `python`, `json`, `sql`, `asm` (x86), `text`.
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
