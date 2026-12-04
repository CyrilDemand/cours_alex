## Le problème : l'information est découpée

Grâce à la [normalisation](/cours/bases-de-donnees/01-modeliser/04-normalisation), chaque information est écrite une seule fois. Une commande contient `client_id = 1`, pas le nom du client.

Mais le gérant veut voir : « commande 9, du 15 novembre, passée par **Léa Martin** ». Il faut **recoller** la table `commande` et la table `client`. C'est le rôle de la **jointure**.

:::definition Jointure
Une **jointure** (`JOIN`) combine les lignes de deux tables en associant celles qui correspondent, selon une condition. En général, la condition est : « la clé étrangère d'une table = la clé primaire de l'autre ».
:::

## INNER JOIN : les lignes qui correspondent

Les commandes en cours, avec le nom du client :

```sql
SELECT commande.id, commande.date_commande, client.nom, client.prenom
FROM commande
JOIN client ON commande.client_id = client.id
WHERE commande.statut = 'en cours';
```

| id | date_commande | nom | prenom |
|---:|---|---|---|
| 9 | 2025-11-15 | Martin | Léa |
| 10 | 2025-11-20 | Durand | Manon |
| 11 | 2025-11-22 | Dubois | Chloé |
| 12 | 2025-11-25 | Robert | Inès |

Comment le lire :

1. `FROM commande` : on part des commandes ;
2. `JOIN client ON commande.client_id = client.id` : pour chaque commande, on va chercher **la** ligne de `client` dont l'`id` vaut le `client_id` de la commande, et on colle les deux lignes côte à côte ;
3. `WHERE` filtre ensuite, comme d'habitude.

`JOIN` tout court est un raccourci de `INNER JOIN` (jointure **interne**) : une ligne n'apparaît que si elle a une correspondance **des deux côtés**.

:::tip Penser « clé étrangère = clé primaire »
Pour écrire le `ON`, regarde le [MLD](/cours/bases-de-donnees/01-modeliser/03-mcd-vers-mld) : chaque flèche (clé étrangère → clé primaire) est une jointure possible. `commande.client_id → client.id` donne `ON commande.client_id = client.id`.
:::

## Les alias de table

Écrire `commande.date_commande` partout est long. On donne un **alias** court à chaque table, juste après son nom :

```sql
SELECT p.nom AS produit, p.prix, c.nom AS categorie
FROM produit p
JOIN categorie c ON p.categorie_id = c.id
WHERE p.prix > 40;
```

| produit | prix | categorie |
|---|---:|---|
| Clavier mécanique | 79.9 | Informatique |
| Écran 27 pouces | 249 | Informatique |
| Casque audio | 59 | Informatique |
| Pixel Quest | 49.99 | Jeux vidéo |

:::warning Colonne ambiguë
`produit` et `categorie` ont toutes les deux une colonne `nom` et une colonne `id`. Sans préciser la table, SQLite ne sait pas laquelle tu veux :

```sql
SELECT id, nom FROM produit JOIN categorie ON categorie.id = produit.categorie_id;
```

```text
ambiguous column name: id
```

Préfixe toujours les colonnes par leur table (ou son alias) dès qu'il y a une jointure. Et renomme avec `AS` les colonnes qui portent le même nom (`p.nom AS produit, c.nom AS categorie`), sinon le résultat contient deux colonnes `nom`.
:::

## Joindre plusieurs tables

On enchaîne les `JOIN`. Le détail des commandes de Léa Martin (client 1) : il faut `ligne_commande` (quantités), `commande` (le client) et `produit` (le nom).

```sql
SELECT co.id AS commande, p.nom AS produit, lc.quantite, lc.prix_unitaire
FROM ligne_commande lc
JOIN commande co ON lc.commande_id = co.id
JOIN produit p ON lc.produit_id = p.id
WHERE co.client_id = 1
ORDER BY co.id;
```

| commande | produit | quantite | prix_unitaire |
|---:|---|---:|---:|
| 1 | Clavier mécanique | 1 | 79.9 |
| 1 | Souris sans fil | 1 | 24.9 |
| 3 | Écran 27 pouces | 1 | 249 |
| 9 | Casque audio | 1 | 59 |
| 9 | Le Petit Prince | 1 | 7.5 |

Pour traverser une relation n,n (client → produits), on passe forcément par la **table de liaison**. Qui a acheté une souris sans fil ?

```sql
SELECT cl.prenom, cl.nom, p.nom AS produit
FROM client cl
JOIN commande co ON co.client_id = cl.id
JOIN ligne_commande lc ON lc.commande_id = co.id
JOIN produit p ON p.id = lc.produit_id
WHERE p.nom = 'Souris sans fil';
```

| prenom | nom | produit |
|---|---|---|
| Léa | Martin | Souris sans fil |
| Hugo | Bernard | Souris sans fil |
| Inès | Robert | Souris sans fil |

Le chemin suit les flèches du MLD : `client ← commande ← ligne_commande → produit`.

## LEFT JOIN : garder les lignes sans correspondance

Listons chaque client avec ses commandes :

```sql
SELECT c.nom, c.prenom, co.id AS commande
FROM client c
LEFT JOIN commande co ON co.client_id = c.id
ORDER BY c.id;
```

| nom | prenom | commande |
|---|---|---:|
| Martin | Léa | 1 |
| Martin | Léa | 3 |
| Martin | Léa | 9 |
| Bernard | Hugo | 2 |
| Bernard | Hugo | 7 |
| Dubois | Chloé | 4 |
| Dubois | Chloé | 11 |
| Thomas | Nathan | 5 |
| Robert | Inès | 6 |
| Robert | Inès | 12 |
| Petit | Lucas | 8 |
| Durand | Manon | 10 |
| Leroy | Jules | NULL |

Remarque la dernière ligne. Jules Leroy n'a **aucune** commande. Avec un `JOIN` normal, il aurait disparu. Avec `LEFT JOIN`, il est gardé, et les colonnes de `commande` sont remplies avec `NULL`.

:::definition LEFT JOIN
`A LEFT JOIN B` garde **toutes** les lignes de la table de gauche (`A`, celle du `FROM`), même celles qui n'ont aucune correspondance dans `B`. Pour celles-là, les colonnes de `B` valent `NULL`. On dit aussi *jointure externe gauche* (`LEFT OUTER JOIN`).
:::

| | Jules Leroy (0 commande) | Léa Martin (3 commandes) |
|---|---|---|
| `JOIN` | absent | 3 lignes |
| `LEFT JOIN` | 1 ligne, commande `NULL` | 3 lignes |

### Trouver ce qui manque

Le `LEFT JOIN` permet de répondre à « quels clients n'ont **jamais** commandé ? » : on garde les lignes où la partie droite est `NULL`.

```sql
SELECT c.nom, c.prenom
FROM client c
LEFT JOIN commande co ON co.client_id = c.id
WHERE co.id IS NULL;
```

| nom | prenom |
|---|---|
| Leroy | Jules |

Même idée pour les catégories vides :

```sql
SELECT cat.nom, p.nom AS produit
FROM categorie cat
LEFT JOIN produit p ON p.categorie_id = cat.id
WHERE cat.id IN (3, 4);
```

| nom | produit |
|---|---|
| Jeux vidéo | Pixel Quest |
| Jeux vidéo | Galaxy Racer |
| Jeux vidéo | Mystère au manoir |
| Musique | NULL |

:::warning L'ordre compte
`client LEFT JOIN commande` garde tous les **clients**. `commande LEFT JOIN client` garde toutes les **commandes** (et comme chaque commande a un client, c'est ici pareil qu'un `JOIN`). La table à conserver entièrement se met **à gauche**, dans le `FROM`.
:::

:::info RIGHT JOIN et FULL JOIN
`RIGHT JOIN` garde toutes les lignes de la table de droite : c'est un `LEFT JOIN` écrit à l'envers, on l'utilise peu. `FULL JOIN` garde tout des deux côtés. SQLite les accepte depuis la version 3.39 (2022), PostgreSQL depuis toujours ; MySQL n'a pas de `FULL JOIN`.
:::

## La jointure « à l'ancienne »

Tu croiseras parfois cette écriture, avec les tables séparées par des virgules et la condition dans le `WHERE` :

```sql
SELECT client.nom, commande.id
FROM client, commande
WHERE commande.client_id = client.id AND client.ville = 'Paris';
```

| nom | id |
|---|---:|
| Bernard | 2 |
| Robert | 6 |
| Bernard | 7 |
| Robert | 12 |

Elle donne le même résultat qu'un `JOIN … ON`. Mais si tu oublies la condition, tu obtiens **toutes les combinaisons** : chaque produit avec chaque catégorie, soit 12 × 4 = 48 lignes (`SELECT COUNT(*) FROM produit, categorie;` renvoie bien `48`). C'est le **produit cartésien**. Préfère `JOIN … ON` : la condition de jointure est collée à la table, difficile à oublier.

## QCM

:::quiz Teste-toi
? `SELECT … FROM client c JOIN commande co ON co.client_id = c.id` : Jules Leroy (aucune commande) apparaît-il ?
- [ ] Oui, avec une commande `NULL`
- [x] Non
> Un `JOIN` (interne) ne garde que les lignes qui ont une correspondance des deux côtés. Pour le garder, il faut un `LEFT JOIN`.

? Combien de lignes renvoie `client c LEFT JOIN commande co ON co.client_id = c.id` (8 clients, 12 commandes, 1 client sans commande) ?
- [ ] 8
- [ ] 12
- [x] 13
- [ ] 96
> Une ligne par commande (12), plus une ligne pour Jules Leroy avec des colonnes de commande à `NULL`.

? Quelle requête trouve les clients qui n'ont **jamais** commandé ?
- [ ] `… FROM client c JOIN commande co ON co.client_id = c.id WHERE co.id IS NULL`
- [x] `… FROM client c LEFT JOIN commande co ON co.client_id = c.id WHERE co.id IS NULL`
- [ ] `… FROM client c LEFT JOIN commande co ON co.client_id = c.id WHERE co.id IS NOT NULL`
> Seul le `LEFT JOIN` crée des lignes avec la partie droite à `NULL`. Avec un `JOIN`, `co.id` n'est jamais `NULL` : 0 ligne.

? Quelles requêtes donnent chaque commande avec le nom de son client ? (plusieurs réponses)
- [x] `FROM commande co JOIN client cl ON cl.id = co.client_id`
- [x] `FROM commande co, client cl WHERE cl.id = co.client_id`
- [ ] `FROM commande co, client cl`
- [x] `FROM commande co LEFT JOIN client cl ON cl.id = co.client_id`
> Sans condition, la virgule produit toutes les combinaisons (produit cartésien : 12 × 8 = 96 lignes). Le `LEFT JOIN` donne ici le même résultat qu'un `JOIN`, car chaque commande a un client.

? `SELECT id, nom FROM produit JOIN categorie ON categorie.id = produit.categorie_id;` provoque :
- [ ] Le nom du produit, car `produit` est écrit en premier
- [x] L'erreur `ambiguous column name: id`
- [ ] Les deux colonnes `nom`, l'une après l'autre
> Les deux tables ont `id` et `nom`. Préfixe les colonnes (`p.nom`, `c.nom`) et renomme-les avec `AS`.
:::

## Exercices

:::exercise
Sur la base boutique (niveau 1 de l'[entraînement SQL](/outils/entrainement-sql)) :

1. Affiche le nom et le prix des produits de la catégorie « Livres », **en filtrant sur le nom de la catégorie** (pas sur son `id`).
2. Affiche l'`id`, la date et le statut des commandes de Léa Martin, de la plus ancienne à la plus récente, en filtrant sur son nom et son prénom.
3. Affiche le détail de la commande 4 : nom du produit, quantité, prix unitaire et sous-total (quantité × prix unitaire).
4. Quels produits n'ont **jamais** été commandés ?
5. Quels clients ont acheté au moins un **livre** ? Chaque client ne doit apparaître qu'une fois, triés par nom.
6. Que renvoie la requête de la question 5 si on enlève `DISTINCT` ? Pourquoi ?
:::

:::details Solutions
1. ```sql
   SELECT p.nom, p.prix
   FROM produit p
   JOIN categorie c ON c.id = p.categorie_id
   WHERE c.nom = 'Livres';
   ```
   Le Petit Prince (7.5), Apprendre SQL (32), Clean Code (38.9), Dune (11.9).
2. ```sql
   SELECT co.id, co.date_commande, co.statut
   FROM commande co
   JOIN client cl ON cl.id = co.client_id
   WHERE cl.nom = 'Martin' AND cl.prenom = 'Léa'
   ORDER BY co.date_commande;
   ```
   Commandes 1 (2025-09-03, livrée), 3 (2025-09-15, livrée), 9 (2025-11-15, en cours).
3. ```sql
   SELECT p.nom, lc.quantite, lc.prix_unitaire, lc.quantite * lc.prix_unitaire AS sous_total
   FROM ligne_commande lc
   JOIN produit p ON p.id = lc.produit_id
   WHERE lc.commande_id = 4;
   ```

   | nom | quantite | prix_unitaire | sous_total |
   |---|---:|---:|---:|
   | Clé USB 64 Go | 2 | 12.5 | 25 |
   | Pixel Quest | 1 | 49.99 | 49.99 |
   | Mystère au manoir | 1 | 29.99 | 29.99 |
4. ```sql
   SELECT p.nom
   FROM produit p
   LEFT JOIN ligne_commande lc ON lc.produit_id = p.id
   WHERE lc.produit_id IS NULL;
   ```
   Un seul : **Galaxy Racer**.
5. ```sql
   SELECT DISTINCT cl.prenom, cl.nom
   FROM client cl
   JOIN commande co ON co.client_id = cl.id
   JOIN ligne_commande lc ON lc.commande_id = co.id
   JOIN produit p ON p.id = lc.produit_id
   JOIN categorie cat ON cat.id = p.categorie_id
   WHERE cat.nom = 'Livres'
   ORDER BY cl.nom;
   ```
   Hugo Bernard, Manon Durand, Léa Martin, Inès Robert.
6. **7** lignes au lieu de 4 : une ligne par **livre acheté**. Hugo a acheté 2 livres (Le Petit Prince, Dune), Inès 2 (Apprendre SQL, Clean Code), Manon 2 (Clean Code, Dune), Léa 1. La jointure produit une ligne par ligne de commande.
:::
