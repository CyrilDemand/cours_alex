## Faire vivre les données

Les tables sont [créées](/cours/bases-de-donnees/02-sql/01-create-table). Il faut maintenant les remplir et les tenir à jour : un client s'inscrit, un prix change, une commande est annulée.

Trois instructions suffisent :

| Instruction | Effet | Exemple concret |
|---|---|---|
| `INSERT` | ajoute des lignes | un nouveau client s'inscrit |
| `UPDATE` | modifie des lignes existantes | le clavier passe en promo |
| `DELETE` | supprime des lignes | on efface une commande annulée |

Tous les exemples partent de la base boutique d'origine. Tu peux les rejouer dans l'[entraînement SQL](/outils/entrainement-sql) (niveau 1, mode libre) : le bouton « Réinitialiser » remet la base à zéro.

## INSERT : ajouter une ligne

```sql
INSERT INTO client (nom, prenom, email, ville, date_inscription)
VALUES ('Moreau', 'Emma', 'emma.moreau@mail.fr', 'Nantes', '2025-12-01');
```

- après `INSERT INTO`, le nom de la table puis **la liste des colonnes** que tu remplis ;
- après `VALUES`, les valeurs **dans le même ordre** ;
- les textes et les dates sont entre **apostrophes simples** `'…'`, les nombres non.

On n'a pas donné d'`id` : SQLite l'a choisi tout seul (plus grand `id` existant + 1).

```sql
SELECT id, nom, prenom, ville FROM client WHERE nom = 'Moreau';
```

| id | nom | prenom | ville |
|---:|---|---|---|
| 9 | Moreau | Emma | Nantes |

:::warning Guillemets simples, pas doubles
En SQL standard, `'Nantes'` est un **texte**, et `"Nantes"` est un **nom de colonne**. Prends l'habitude des apostrophes simples. Et pour mettre une apostrophe dans un texte, on la double : `'L''Île-d''Yeu'`.
:::

### Les colonnes oubliées

Une colonne absente de la liste reçoit sa valeur **par défaut** (`DEFAULT`), ou `NULL` s'il n'y en a pas. Exemple avec un produit sans stock précisé :

```sql
INSERT INTO produit (nom, prix, categorie_id) VALUES ('Vinyle Daft Punk', 34.90, 4);
SELECT * FROM produit WHERE categorie_id = 4;
```

| id | nom | prix | stock | categorie_id |
|---:|---|---:|---:|---:|
| 13 | Vinyle Daft Punk | 34.9 | 0 | 4 |

Le stock vaut `0` grâce à `DEFAULT 0`.

:::tip Toujours nommer les colonnes
On peut écrire `INSERT INTO categorie VALUES (5, 'Papeterie');` sans liste de colonnes. C'est fragile : si quelqu'un ajoute une colonne à la table, la requête casse, ou pire, remplit la mauvaise colonne. Nomme toujours les colonnes.
:::

### Plusieurs lignes d'un coup

```sql
INSERT INTO categorie (nom) VALUES ('Papeterie'), ('Jardin');
```

Deux catégories sont créées, avec les `id` 5 et 6.

### Quand la base refuse

Les [contraintes](/cours/bases-de-donnees/02-sql/01-create-table#les-contraintes) sont vérifiées à chaque `INSERT`. Un e-mail déjà utilisé :

```sql
INSERT INTO client (nom, prenom, email, ville, date_inscription)
VALUES ('Moreau', 'Emma', 'lea.martin@mail.fr', 'Nantes', '2025-11-30');
```

```text
UNIQUE constraint failed: client.email
```

Une commande pour un client qui n'existe pas :

```sql
INSERT INTO commande (date_commande, statut, client_id) VALUES ('2025-12-01', 'en cours', 42);
```

```text
FOREIGN KEY constraint failed
```

Rien n'est écrit : la base reste propre.

## UPDATE : modifier des lignes

Le clavier mécanique (produit 1) passe de 79,90 € à 69,90 € :

```sql
UPDATE produit SET prix = 69.90 WHERE id = 1;
```

- `SET colonne = nouvelle_valeur` : ce qu'on change ;
- `WHERE condition` : **quelles lignes** on change.

Pour changer plusieurs colonnes, on les sépare par des virgules :

```sql
UPDATE client SET ville = 'Lyon', email = 'manon.durand@exemple.fr' WHERE id = 7;
```

### Calculer la nouvelle valeur

La nouvelle valeur peut utiliser l'ancienne. Réapprovisionner de 10 unités tous les produits en rupture :

```sql
UPDATE produit SET stock = stock + 10 WHERE stock = 0;
```

SQLite répond que **3 lignes** ont été modifiées : le casque audio, Galaxy Racer et le vinyle ajouté plus haut.

| id | nom | stock |
|---:|---|---:|
| 5 | Casque audio | 10 |
| 11 | Galaxy Racer | 10 |
| 13 | Vinyle Daft Punk | 10 |

## Le danger : oublier le WHERE

:::danger UPDATE ou DELETE sans WHERE
Sans `WHERE`, l'instruction s'applique à **toutes les lignes** de la table.

```sql
UPDATE produit SET prix = 69.90;   -- TOUS les produits coûtent maintenant 69,90 €
DELETE FROM ligne_commande;        -- toutes les lignes de commande ont disparu
```

Il n'y a pas de Ctrl+Z. Sur une vraie base, ce genre d'erreur se rattrape avec une sauvegarde… si elle existe.
:::

:::tip La méthode sûre
1. Écris d'abord un `SELECT` avec le `WHERE` prévu : `SELECT * FROM produit WHERE stock = 0;`
2. Vérifie que ce sont bien les bonnes lignes.
3. Remplace `SELECT *` par `UPDATE … SET …` ou `DELETE`, **sans toucher au WHERE**.

Encore mieux : fais-le dans une [transaction](/cours/bases-de-donnees/03-aller-plus-loin/02-transactions), pour pouvoir annuler avec `ROLLBACK`.
:::

## DELETE : supprimer des lignes

Le client 8 (Jules Leroy) demande la suppression de son compte. Il n'a passé aucune commande :

```sql
DELETE FROM client WHERE id = 8;
```

Une ligne supprimée. Essayons maintenant avec Léa Martin (client 1), qui a des commandes :

```sql
DELETE FROM client WHERE id = 1;
```

```text
FOREIGN KEY constraint failed
```

La base refuse : sinon, les commandes 1, 3 et 9 pointeraient vers un client qui n'existe plus. Il faut d'abord supprimer (ou réattribuer) ce qui dépend de la ligne, **en partant des feuilles** : les lignes de commande, puis la commande, puis le client.

Exemple : supprimer complètement la commande 5 (annulée).

```sql
DELETE FROM ligne_commande WHERE commande_id = 5;
DELETE FROM commande WHERE id = 5;
SELECT COUNT(*) FROM commande;
```

| COUNT(*) |
|---:|
| 11 |

:::info ON DELETE CASCADE
On peut demander à la base de supprimer automatiquement les lignes dépendantes : `commande_id INTEGER REFERENCES commande(id) ON DELETE CASCADE`. Supprimer la commande supprime alors ses lignes. C'est pratique, mais dangereux : un seul `DELETE` peut effacer beaucoup plus que prévu. Par défaut, la base refuse, et c'est souvent plus sûr.
:::

:::note Supprimer… ou désactiver ?
Dans une vraie application, on supprime rarement un client qui a des commandes : la comptabilité en a besoin. On ajoute plutôt une colonne `actif` ou `date_suppression` et on le « désactive ». C'est la **suppression logique** (*soft delete*).
:::

## QCM

:::quiz Teste-toi
? Que fait `UPDATE produit SET prix = 69.90;` ?
- [ ] Rien, il manque le `WHERE`
- [ ] Une erreur de syntaxe
- [x] Met **tous** les produits à 69,90 €
> Sans `WHERE`, `UPDATE` et `DELETE` s'appliquent à toutes les lignes, sans demander confirmation.

? On insère un produit sans préciser `stock` (déclaré `NOT NULL DEFAULT 0`). Que vaut son stock ?
- [ ] `NULL`
- [x] `0`
- [ ] Erreur `NOT NULL constraint failed`
> Une colonne absente de la liste prend sa valeur `DEFAULT`. Sans `DEFAULT`, elle vaudrait `NULL` (et ici `NOT NULL` refuserait).

? `DELETE FROM client WHERE id = 1;` alors que Léa Martin a des commandes et que les clés étrangères sont actives :
- [ ] Le client et ses commandes sont supprimés
- [ ] Le client est supprimé, ses commandes gardent `client_id = 1`
- [x] La base refuse : `FOREIGN KEY constraint failed`
> Par défaut, on ne peut pas supprimer une ligne encore référencée. Il faudrait `ON DELETE CASCADE` pour supprimer en cascade.

? Quelles habitudes évitent un `DELETE` catastrophique ? (plusieurs réponses)
- [x] Écrire d'abord un `SELECT` avec le même `WHERE` pour voir les lignes visées
- [x] Faire le `DELETE` dans une transaction, pour pouvoir lancer `ROLLBACK`
- [ ] Lancer le `DELETE`, puis vérifier avec un `SELECT`
- [x] Avoir une sauvegarde de la base
> Vérifier **après** coup ne sert à rien : les lignes sont déjà parties.

? En SQL standard, que désigne `"Nantes"` (entre guillemets **doubles**) ?
- [ ] Le texte Nantes
- [x] Un identifiant : un nom de colonne ou de table
- [ ] Un commentaire
> Les textes s'écrivent entre apostrophes simples : `'Nantes'`. SQLite tolère `"Nantes"` comme texte si aucune colonne ne porte ce nom, mais c'est un piège : ne compte pas dessus.
:::

## Exercices

:::exercise
Pars de la base boutique d'origine (niveau 1 de l'[entraînement SQL](/outils/entrainement-sql), mode libre).

1. Ajoute la catégorie « Papeterie », puis un produit « Carnet A5 » à 4,50 €, en stock à 50 exemplaires, dans cette catégorie. Vérifie avec un `SELECT`.
2. Augmente de 10 % le prix de tous les livres (catégorie 2), arrondi au centime (`ROUND(x, 2)`). Quels sont les nouveaux prix ?
3. La commande 7 vient d'être livrée. Mets à jour son statut.
4. Supprime **entièrement** la commande 5 (annulée). Combien reste-t-il de lignes dans `ligne_commande` ?
5. Peut-on supprimer le client 4 (Nathan Thomas) après la question 4 ? Et avant ?
6. Que fait `UPDATE client SET ville = NULL;` ? Pourquoi est-ce sans doute une erreur ?
:::

:::details Solutions
1. ```sql
   INSERT INTO categorie (nom) VALUES ('Papeterie');
   INSERT INTO produit (nom, prix, stock, categorie_id) VALUES ('Carnet A5', 4.50, 50, 5);
   SELECT * FROM produit WHERE categorie_id = 5;
   ```

   | id | nom | prix | stock | categorie_id |
   |---:|---|---:|---:|---:|
   | 13 | Carnet A5 | 4.5 | 50 | 5 |

   La nouvelle catégorie reçoit l'`id` 5 (le plus grand était 4).
2. ```sql
   UPDATE produit SET prix = ROUND(prix * 1.10, 2) WHERE categorie_id = 2;
   SELECT id, nom, prix FROM produit WHERE categorie_id = 2;
   ```

   | id | nom | prix |
   |---:|---|---:|
   | 6 | Le Petit Prince | 8.25 |
   | 7 | Apprendre SQL | 35.2 |
   | 8 | Clean Code | 42.79 |
   | 9 | Dune | 13.09 |
3. `UPDATE commande SET statut = 'livrée' WHERE id = 7;`
4. D'abord les lignes, puis la commande :
   ```sql
   DELETE FROM ligne_commande WHERE commande_id = 5;
   DELETE FROM commande WHERE id = 5;
   SELECT COUNT(*) FROM ligne_commande;
   ```
   Il reste **20** lignes (il y en avait 21, la commande 5 n'en avait qu'une).
5. Après la question 4, **oui** : la commande 5 était sa seule commande, plus rien ne pointe vers lui. Avant, **non** : `FOREIGN KEY constraint failed`.
6. Il n'y a pas de `WHERE` : la ville de **tous** les clients est effacée. Il manque presque sûrement un `WHERE id = …`.
:::
