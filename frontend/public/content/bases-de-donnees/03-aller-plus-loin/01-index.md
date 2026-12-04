## Pourquoi une requête est-elle lente ?

Sur la petite boutique (8 clients), toutes les requêtes sont instantanées. Mais une vraie boutique en ligne a des **millions** de clients et des **dizaines de millions** de commandes. Et là, une requête toute simple peut prendre une minute :

```sql
SELECT COUNT(*) FROM client WHERE ville = 'Brest';
```

Pour répondre, la base n'a pas le choix : elle lit les clients **un par un**, du premier au dernier, et regarde la ville de chacun. Avec 2,5 millions de clients, c'est 2,5 millions de lectures.

C'est comme chercher un mot dans un livre de 1 000 pages **sans index** : il faut tout feuilleter.

## L'index : le sommaire d'une colonne

À la fin d'un livre technique, l'**index** donne pour chaque mot les pages où il apparaît, **par ordre alphabétique**. On trouve « transaction » en quelques secondes, sans lire le livre.

:::definition Index
Un **index** est une structure rangée à part, qui contient les valeurs d'une colonne **triées**, avec pour chacune l'emplacement des lignes correspondantes. Grâce au tri, la base trouve une valeur sans parcourir toute la table.
:::

Dans un index trié, on cherche comme dans un dictionnaire : on ouvre au milieu, on regarde si le mot est avant ou après, on recommence dans la bonne moitié… C'est la **recherche dichotomique**. Chaque étape divise le nombre de candidats par deux.

| Lignes dans la table | Lecture complète (une par une) | Recherche dans un index trié (≈ log₂) |
|---:|---:|---:|
| 8 | 8 | 3 |
| 1 000 | 1 000 | 10 |
| 2 500 000 | 2 500 000 | 22 |
| 30 000 000 | 30 000 000 | 25 |

Passer de 2,5 millions de lectures à environ 22 étapes : voilà ce que change un index. (En vrai, les SGBD utilisent une structure appelée **B-arbre**, encore plus efficace sur disque, mais l'idée est la même.)

## Lire le plan d'exécution

Avant d'exécuter une requête, le SGBD choisit **comment** il va s'y prendre : c'est le **plan d'exécution**. On peut le demander en ajoutant `EXPLAIN QUERY PLAN` devant la requête (SQLite) :

```sql
EXPLAIN QUERY PLAN SELECT * FROM client WHERE ville = 'Lyon';
```

```text
SCAN client
```

```sql
EXPLAIN QUERY PLAN SELECT * FROM client WHERE id = 3;
```

```text
SEARCH client USING INTEGER PRIMARY KEY (rowid=?)
```

Deux mots à connaître :

| Dans le plan | Signification | Coût |
|---|---|---|
| `SCAN table` | lecture de **toute** la table, ligne par ligne | proportionnel au nombre de lignes |
| `SEARCH table USING INDEX …` | saut direct aux bonnes lignes grâce à un index | quelques étapes, même sur des millions de lignes |

:::tip L'onglet « Plan d'exécution »
Dans l'[entraînement SQL](/outils/entrainement-sql), l'onglet « Plan d'exécution » affiche et explique le plan de ta requête. Habitue-toi à le regarder : c'est le premier réflexe quand une requête est lente.
:::

:::info Dans les autres SGBD
PostgreSQL et MySQL utilisent `EXPLAIN` (sans `QUERY PLAN`). Les mots changent (`Seq Scan` et `Index Scan` chez PostgreSQL, `type: ALL` et `type: ref` chez MySQL), mais l'idée est la même. `EXPLAIN ANALYZE` (PostgreSQL) exécute en plus la requête et donne les temps réels.
:::

## Les index que tu as déjà

Tu as créé des index sans le savoir :

- la **clé primaire** est toujours indexée : `WHERE id = 3` donne un `SEARCH` ;
- une colonne **UNIQUE** est indexée aussi (la base en a besoin pour vérifier l'unicité) :

```sql
EXPLAIN QUERY PLAN SELECT * FROM client WHERE email = 'lea.martin@mail.fr';
```

```text
SEARCH client USING INDEX sqlite_autoindex_client_1 (email=?)
```

`sqlite_autoindex_client_1` est l'index créé automatiquement par SQLite pour la contrainte `UNIQUE` de `email`.

:::warning Les clés étrangères ne sont pas indexées
`commande.client_id` est une clé étrangère, mais SQLite et PostgreSQL ne l'indexent **pas** automatiquement (MySQL, si). Sur la boutique :

```sql
EXPLAIN QUERY PLAN SELECT * FROM commande WHERE client_id = 1;
```

```text
SCAN commande
```

Or on fait des jointures dessus tout le temps. Indexer ses clés étrangères est presque toujours une bonne idée.
:::

## Créer un index

```sql
CREATE INDEX idx_client_ville ON client (ville);
```

- `idx_client_ville` : le nom de l'index (l'habitude : `idx_table_colonne`) ;
- `ON client (ville)` : la table et la colonne indexée.

La même requête qu'au début change de plan :

```sql
EXPLAIN QUERY PLAN SELECT * FROM client WHERE ville = 'Lyon';
```

```text
SEARCH client USING INDEX idx_client_ville (ville=?)
```

Tu n'as **rien** changé à la requête. C'est le SGBD qui décide tout seul d'utiliser l'index.

Pour le supprimer : `DROP INDEX idx_client_ville;`. Pour lister les index d'une table dans SQLite : `PRAGMA index_list('client');`.

### L'index couvrant

Parfois, la base n'a même pas besoin de lire la table : tout ce qu'elle cherche est **dans** l'index.

```sql
EXPLAIN QUERY PLAN SELECT ville, COUNT(*) FROM client GROUP BY ville;
```

```text
SCAN client USING COVERING INDEX idx_client_ville
```

Elle parcourt tout l'index (`SCAN`), mais l'index ne contient que les villes, déjà triées : c'est beaucoup plus léger que la table entière. On parle d'**index couvrant**.

## Quand l'index ne sert à rien

Un index trié aide seulement si la base peut s'en servir **comme d'un dictionnaire**. Avec l'index `idx_client_ville` :

| Requête | Plan | Pourquoi |
|---|---|---|
| `WHERE ville = 'Lyon'` | `SEARCH` | on cherche une valeur précise |
| `WHERE ville LIKE '%on'` | `SCAN` | « finit par on » : impossible de chercher dans un dictionnaire par la fin des mots |
| `WHERE lower(ville) = 'lyon'` | `SCAN` | l'index contient `ville`, pas `lower(ville)` |

### Index sur plusieurs colonnes : l'ordre compte

La clé primaire de `ligne_commande` est `(commande_id, produit_id)`. Son index est trié **d'abord** par commande, **puis** par produit, comme un annuaire trié par nom puis par prénom.

```sql
EXPLAIN QUERY PLAN SELECT * FROM ligne_commande WHERE commande_id = 4;
```

```text
SEARCH ligne_commande USING INDEX sqlite_autoindex_ligne_commande_1 (commande_id=?)
```

```sql
EXPLAIN QUERY PLAN SELECT * FROM ligne_commande WHERE produit_id = 2;
```

```text
SCAN ligne_commande
```

Chercher par `produit_id` seul, c'est chercher dans un annuaire tous les gens qui s'appellent « Léa » : l'ordre alphabétique des noms ne t'aide pas. Il faudrait un index qui **commence** par `produit_id`.

## Le prix d'un index

Si les index accélèrent tout, pourquoi ne pas indexer toutes les colonnes ?

- **Les écritures ralentissent** : à chaque `INSERT`, `UPDATE` ou `DELETE`, la base doit aussi mettre à jour chaque index de la table.
- **La place** : un index est une copie triée de la colonne. Sur une grosse table, ça se compte en gigaoctets.
- **La création prend du temps** : indexer 90 millions de lignes peut prendre plusieurs minutes, pendant lesquelles la table peut être bloquée en écriture.

:::tip Quoi indexer ?
- Les **clés étrangères** (elles servent aux jointures).
- Les colonnes souvent utilisées dans les `WHERE`, les `JOIN` et les `ORDER BY` **des requêtes fréquentes**.
- Les colonnes **sélectives** : un index sur `statut` (5 valeurs possibles pour 30 millions de commandes) aide peu, car chaque valeur correspond à des millions de lignes.

Et toujours : mesurer avec le plan d'exécution avant et après.
:::

## Mise en pratique : la grande marketplace

Le niveau 3 de l'[entraînement SQL](/outils/entrainement-sql) simule une marketplace avec **2,5 millions de clients** et **30 millions de commandes**. Comme sur un vrai serveur, une requête trop longue est **annulée** au bout de 5 secondes.

À raison d'environ 400 000 lignes lues par seconde (l'ordre de grandeur retenu par l'outil), un `SCAN client` coûte 2 500 000 / 400 000 ≈ **6 secondes** : annulé. Un `SCAN commande`, 30 000 000 / 400 000 = **75 secondes**.

Sur la base de l'entraînement, la requête du début donne :

```sql
EXPLAIN QUERY PLAN SELECT COUNT(*) FROM client WHERE ville = 'Brest';
```

```text
SCAN client
```

Annulée. On crée l'index, et on recommence :

```sql
CREATE INDEX idx_client_ville ON client (ville);
EXPLAIN QUERY PLAN SELECT COUNT(*) FROM client WHERE ville = 'Brest';
```

```text
SEARCH client USING COVERING INDEX idx_client_ville (ville=?)
```

Instantané, et la réponse est `858` (sur l'échantillon de la base d'entraînement).

:::note Partir de la colonne indexée
Souvent, pas besoin de créer d'index : il suffit de **réécrire** la requête pour partir d'une colonne déjà indexée. Par exemple, pour retrouver les commandes d'un client, filtre sur son e-mail (indexé, car `UNIQUE`) plutôt que sur son nom (pas d'index). C'est l'esprit des exercices du niveau 3.
:::

## QCM

:::quiz Teste-toi
? Dans un plan d'exécution SQLite, que signifie `SCAN client` ?
- [x] La base lit toute la table `client`, ligne par ligne
- [ ] La base utilise un index pour trouver les clients
- [ ] La base vérifie les contraintes de `client`
> `SCAN` = lecture complète, coûteuse sur une grosse table. `SEARCH … USING INDEX` = saut direct aux bonnes lignes.

? Dans SQLite, quelles colonnes sont indexées **automatiquement** ? (plusieurs réponses)
- [x] La clé primaire
- [x] Une colonne `UNIQUE`
- [ ] Une clé étrangère
- [ ] Une colonne avec un `CHECK`
> SQLite (comme PostgreSQL) n'indexe pas les clés étrangères : c'est à toi de le faire. MySQL (InnoDB), lui, les indexe.

? `ligne_commande` a un index sur (`commande_id`, `produit_id`). Quel plan pour `WHERE produit_id = 2` ?
- [ ] `SEARCH` avec cet index
- [x] `SCAN ligne_commande`
> Un index composé est trié d'abord par sa **première** colonne. Chercher par la seconde seule, c'est chercher un prénom dans un annuaire trié par nom.

? Avec un index sur `client (ville)`, quelles conditions provoquent quand même un `SCAN` ? (plusieurs réponses)
- [ ] `ville = 'Lyon'`
- [x] `ville LIKE '%on'`
- [x] `lower(ville) = 'lyon'`
> Un index trié ne sert pas pour une recherche par la fin du mot, ni sur une expression calculée à partir de la colonne.

? Quels sont les coûts d'un index ? (plusieurs réponses)
- [x] Les `INSERT`, `UPDATE` et `DELETE` sont plus lents
- [x] Il occupe de la place sur le disque
- [ ] Les recherches par clé primaire deviennent plus lentes
- [x] Sa création sur une très grosse table peut prendre plusieurs minutes
> Chaque écriture doit aussi mettre à jour les index. C'est pour ça qu'on n'indexe pas toutes les colonnes.

? Environ combien d'étapes faut-il pour trouver une valeur par recherche dichotomique parmi 2,5 millions de valeurs triées ?
- [ ] 2 500 000
- [ ] 1 250 000
- [x] 22
> Chaque étape divise par deux : log₂(2 500 000) ≈ 21,3, donc 22 étapes au plus.
:::

## Exercices

:::exercise
Sur la base boutique (niveau 1 de l'[entraînement SQL](/outils/entrainement-sql)), sans index ajouté :

1. Pour chaque requête, prévois `SCAN` ou `SEARCH`, puis vérifie avec `EXPLAIN QUERY PLAN` :
   - a. `SELECT * FROM produit WHERE id = 7;`
   - b. `SELECT * FROM client WHERE nom = 'Petit';`
   - c. `SELECT * FROM client WHERE email = 'hugo.bernard@mail.fr';`
   - d. `SELECT * FROM ligne_commande WHERE commande_id = 9;`
   - e. `SELECT * FROM produit WHERE categorie_id = 2;`
2. Crée un index qui permet de chercher rapidement un client par son nom. Vérifie que la requête 1.b fait maintenant un `SEARCH`.
3. Avec cet index, `WHERE nom LIKE 'P%'` utilise-t-il l'index dans SQLite ? Et `WHERE nom >= 'P' AND nom < 'Q'` ?
4. Quel index créerais-tu pour accélérer la jointure `produit JOIN categorie ON categorie.id = produit.categorie_id` quand on filtre sur une catégorie ?
5. Un collègue propose d'indexer `commande.statut` sur la marketplace (5 statuts différents, 30 millions de commandes, dont 56 067 « livrée » sur l'échantillon de 60 000). Bonne idée ?
6. Fais les exercices « Les clients de Brest » et « Les ventes d'un produit » du niveau 3 de l'[entraînement SQL](/outils/entrainement-sql).
:::

:::details Solutions
1. a. `SEARCH produit USING INTEGER PRIMARY KEY (rowid=?)` : clé primaire.
   b. `SCAN client` : `nom` n'a pas d'index.
   c. `SEARCH client USING INDEX sqlite_autoindex_client_1 (email=?)` : `email` est `UNIQUE`.
   d. `SEARCH ligne_commande USING INDEX sqlite_autoindex_ligne_commande_1 (commande_id=?)` : `commande_id` est la **première** colonne de la clé primaire.
   e. `SCAN produit` : la clé étrangère `categorie_id` n'est pas indexée.
2. ```sql
   CREATE INDEX idx_client_nom ON client (nom);
   EXPLAIN QUERY PLAN SELECT * FROM client WHERE nom = 'Petit';
   ```
   ```text
   SEARCH client USING INDEX idx_client_nom (nom=?)
   ```
3. `LIKE 'P%'` donne `SCAN client` : dans SQLite, `LIKE` ignore la casse, alors que l'index est trié en respectant la casse ; SQLite ne peut pas s'en servir (sauf réglages particuliers). `nom >= 'P' AND nom < 'Q'` donne `SEARCH client USING INDEX idx_client_nom (nom>? AND nom<?)` : une plage de valeurs dans un index trié, c'est facile.
4. `CREATE INDEX idx_produit_categorie ON produit (categorie_id);` (côté clé étrangère : `categorie.id` est déjà indexé comme clé primaire).
5. Mauvaise idée pour chercher les commandes livrées : c'est l'immense majorité des lignes, l'index ne ferait presque rien gagner, et il ralentirait chacune des millions d'insertions. Il pourrait aider pour un statut **rare** (« en cours », 1 000 sur 60 000), mais il vaut souvent mieux combiner avec une colonne plus sélective (la date, le client).
6. Voir les indices et solutions dans l'outil : `CREATE INDEX idx_client_ville ON client (ville);` et `CREATE INDEX idx_ligne_commande_produit ON ligne_commande (produit_id);`.
:::
