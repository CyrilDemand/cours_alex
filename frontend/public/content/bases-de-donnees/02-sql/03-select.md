## Poser une question à la base

« Quels produits coûtent moins de 30 € ? », « Quels clients habitent Lyon ? » : chaque question devient une requête `SELECT`. C'est de loin l'instruction SQL la plus utilisée.

:::tip Teste au fur et à mesure
Ouvre l'[entraînement SQL](/outils/entrainement-sql), niveau 1 « La petite boutique », et tape chaque requête de la leçon (Ctrl+Entrée pour exécuter). Tu dois obtenir exactement les mêmes résultats.
:::

## SELECT … FROM : choisir les colonnes

```sql
SELECT nom, prenom, ville FROM client;
```

- `SELECT` : **quelles colonnes** afficher, séparées par des virgules ;
- `FROM` : **dans quelle table**.

L'étoile `*` veut dire « toutes les colonnes » :

```sql
SELECT * FROM client;
```

| id | nom | prenom | email | ville | date_inscription |
|---:|---|---|---|---|---|
| 1 | Martin | Léa | lea.martin@mail.fr | Lyon | 2025-01-12 |
| 2 | Bernard | Hugo | hugo.bernard@mail.fr | Paris | 2025-02-03 |
| 3 | Dubois | Chloé | chloe.dubois@mail.fr | Lyon | 2025-03-21 |
| 4 | Thomas | Nathan | nathan.thomas@mail.fr | Marseille | 2025-04-08 |
| 5 | Robert | Inès | ines.robert@mail.fr | Paris | 2025-05-30 |
| 6 | Petit | Lucas | lucas.petit@mail.fr | Lille | 2025-06-14 |
| 7 | Durand | Manon | manon.durand@mail.fr | NULL | 2025-09-02 |
| 8 | Leroy | Jules | jules.leroy@mail.fr | Toulouse | 2025-10-19 |

:::note SELECT * : pour explorer seulement
`SELECT *` est pratique pour découvrir une table. Dans un programme, liste plutôt les colonnes dont tu as besoin : c'est plus lisible, plus rapide, et ça ne casse pas si on ajoute une colonne.
:::

### Calculer et renommer une colonne

On peut afficher un **calcul**, et lui donner un nom avec `AS` (un **alias**) :

```sql
SELECT nom, prix, stock, prix * stock AS valeur_stock
FROM produit
WHERE categorie_id = 2;
```

| nom | prix | stock | valeur_stock |
|---|---:|---:|---:|
| Le Petit Prince | 7.5 | 30 | 225 |
| Apprendre SQL | 32 | 12 | 384 |
| Clean Code | 38.9 | 5 | 194.5 |
| Dune | 11.9 | 22 | 261.8 |

La colonne `valeur_stock` n'existe pas dans la table : elle est calculée à la volée.

:::info 79.9 et pas 79.90 ?
SQLite stocke les prix comme des nombres à virgule flottante : `79.90` s'affiche `79.9`, et `249.00` s'affiche `249`. C'est le même nombre. PostgreSQL ou MySQL afficheraient `79.90` pour une colonne `DECIMAL(8,2)`.
:::

### DISTINCT : enlever les doublons

```sql
SELECT DISTINCT ville FROM client;
```

| ville |
|---|
| Lyon |
| Paris |
| Marseille |
| Lille |
| NULL |
| Toulouse |

8 clients, mais 6 lignes : Lyon et Paris n'apparaissent qu'une fois.

## WHERE : filtrer les lignes

`WHERE` garde seulement les lignes pour lesquelles la condition est vraie.

```sql
SELECT nom, prix FROM produit WHERE prix < 30;
```

| nom | prix |
|---|---:|
| Souris sans fil | 24.9 |
| Clé USB 64 Go | 12.5 |
| Le Petit Prince | 7.5 |
| Dune | 11.9 |
| Mystère au manoir | 29.99 |

Les opérateurs de comparaison :

| Opérateur | Sens | Exemple |
|---|---|---|
| `=` | égal (un seul `=`, pas `==`) | `ville = 'Lyon'` |
| `<>` (ou `!=`) | différent | `statut <> 'annulée'` |
| `<`, `<=`, `>`, `>=` | inférieur, supérieur… | `prix >= 50` |

Les dates au format `AAAA-MM-JJ` se comparent comme du texte, et l'ordre alphabétique est aussi l'ordre chronologique :

```sql
SELECT id, date_commande, statut
FROM commande
WHERE date_commande >= '2025-11-01'
ORDER BY date_commande;
```

| id | date_commande | statut |
|---:|---|---|
| 7 | 2025-11-02 | expédiée |
| 8 | 2025-11-08 | expédiée |
| 9 | 2025-11-15 | en cours |
| 10 | 2025-11-20 | en cours |
| 11 | 2025-11-22 | en cours |
| 12 | 2025-11-25 | en cours |

### AND, OR, NOT

On combine les conditions comme en Java (`&&`, `||`, `!`), mais avec des mots :

```sql
SELECT nom, prix, stock FROM produit WHERE categorie_id = 1 AND stock > 10;
```

| nom | prix | stock |
|---|---:|---:|
| Clavier mécanique | 79.9 | 15 |
| Souris sans fil | 24.9 | 40 |
| Clé USB 64 Go | 12.5 | 100 |

:::warning AND passe avant OR
Comme `&&` avant `||` en Java, `AND` est évalué **avant** `OR`. Comparons :

```sql
SELECT nom, prix FROM produit WHERE categorie_id = 1 OR categorie_id = 3 AND prix < 30;
```

Cette requête renvoie **6** lignes : tous les produits informatiques (même l'écran à 249 €), plus les jeux à moins de 30 €. Elle se lit `categorie_id = 1 OR (categorie_id = 3 AND prix < 30)`.

Avec des parenthèses, on obtient ce qu'on voulait (« informatique ou jeux, à moins de 30 € ») :

```sql
SELECT nom, prix FROM produit WHERE (categorie_id = 1 OR categorie_id = 3) AND prix < 30;
```

| nom | prix |
|---|---:|
| Souris sans fil | 24.9 |
| Clé USB 64 Go | 12.5 |
| Mystère au manoir | 29.99 |

Dans le doute, mets des parenthèses.
:::

### IN, BETWEEN, LIKE

Trois raccourcis très utiles :

| Opérateur | Sens | Équivaut à |
|---|---|---|
| `ville IN ('Paris', 'Lille')` | dans la liste | `ville = 'Paris' OR ville = 'Lille'` |
| `prix BETWEEN 30 AND 60` | entre (bornes **comprises**) | `prix >= 30 AND prix <= 60` |
| `nom LIKE 'C%'` | ressemble au motif | — |

```sql
SELECT nom, prix FROM produit WHERE prix BETWEEN 30 AND 60;
```

| nom | prix |
|---|---:|
| Casque audio | 59 |
| Apprendre SQL | 32 |
| Clean Code | 38.9 |
| Pixel Quest | 49.99 |
| Galaxy Racer | 39.99 |

Dans un motif `LIKE`, `%` remplace **n'importe quelle suite** de caractères (même vide) et `_` remplace **exactement un** caractère :

```sql
SELECT nom FROM produit WHERE nom LIKE 'C%';
```

| nom |
|---|
| Clavier mécanique |
| Clé USB 64 Go |
| Casque audio |
| Clean Code |

:::note Majuscules et LIKE
Dans SQLite, `LIKE` ignore la casse, mais **seulement pour les lettres sans accent** : `'cle' LIKE 'CLE'` est vrai, `'clé' LIKE 'CLÉ'` est faux. Dans PostgreSQL, `LIKE` respecte toujours la casse (`ILIKE` l'ignore). L'égalité `=` respecte la casse partout : `'Lyon' = 'lyon'` est faux.
:::

## ORDER BY : trier

Sans `ORDER BY`, l'ordre des lignes **n'est pas garanti**. Pour trier :

```sql
SELECT nom, prix FROM produit ORDER BY prix DESC LIMIT 3;
```

| nom | prix |
|---|---:|
| Écran 27 pouces | 249 |
| Clavier mécanique | 79.9 |
| Casque audio | 59 |

- `ASC` (par défaut) : croissant ; `DESC` : décroissant ;
- `LIMIT n` : garder seulement les `n` premières lignes. Ici : le **top 3** des produits les plus chers.

On peut trier sur plusieurs colonnes : d'abord par ville, puis par nom à ville égale.

```sql
SELECT nom, prenom, ville FROM client ORDER BY ville, nom;
```

| nom | prenom | ville |
|---|---|---|
| Durand | Manon | NULL |
| Petit | Lucas | Lille |
| Dubois | Chloé | Lyon |
| Martin | Léa | Lyon |
| Thomas | Nathan | Marseille |
| Bernard | Hugo | Paris |
| Robert | Inès | Paris |
| Leroy | Jules | Toulouse |

Dans SQLite, `NULL` est trié en premier en ordre croissant (PostgreSQL le met en dernier).

:::info LIMIT selon le SGBD
`LIMIT` marche dans SQLite, PostgreSQL et MySQL. Le standard SQL écrit `FETCH FIRST 3 ROWS ONLY` (PostgreSQL, Oracle) ; SQL Server écrit `SELECT TOP 3 …`. Pour sauter des lignes (pagination) : `LIMIT 3 OFFSET 3` donne les lignes 4 à 6.
:::

## Le piège du NULL

Manon Durand n'a pas de ville. Cherchons les clients sans ville :

```sql
SELECT nom, prenom FROM client WHERE ville = NULL;
```

**Aucune ligne.** Pourtant Manon est bien là !

:::definition NULL
`NULL` signifie « valeur **inconnue** ». Ce n'est ni `0`, ni le texte vide `''`. Et une comparaison avec une valeur inconnue donne un résultat **inconnu** : `ville = NULL` n'est ni vrai ni faux. Comme `WHERE` ne garde que les lignes où la condition est **vraie**, la ligne est écartée.
:::

Pour tester `NULL`, il existe un opérateur spécial : `IS NULL` (et `IS NOT NULL`).

```sql
SELECT nom, prenom FROM client WHERE ville IS NULL;
```

| nom | prenom |
|---|---|
| Durand | Manon |

Le piège inverse est encore plus sournois. « Les clients qui n'habitent pas Lyon » :

```sql
SELECT nom, prenom FROM client WHERE ville <> 'Lyon';
```

| nom | prenom |
|---|---|
| Bernard | Hugo |
| Thomas | Nathan |
| Robert | Inès |
| Petit | Lucas |
| Leroy | Jules |

5 lignes, alors qu'il y a 8 clients dont 2 à Lyon. **Manon a disparu** : `NULL <> 'Lyon'` est inconnu, pas vrai. Si tu veux l'inclure : `WHERE ville <> 'Lyon' OR ville IS NULL`.

:::tip Remplacer NULL à l'affichage
`COALESCE(a, b)` renvoie `a` s'il n'est pas `NULL`, sinon `b` :

```sql
SELECT nom, prenom, COALESCE(ville, 'inconnue') AS ville FROM client WHERE id >= 6;
```

| nom | prenom | ville |
|---|---|---|
| Petit | Lucas | Lille |
| Durand | Manon | inconnue |
| Leroy | Jules | Toulouse |
:::

## L'ordre d'écriture

Les clauses s'écrivent **toujours dans cet ordre** :

```sql
SELECT colonnes
FROM table
WHERE condition
ORDER BY colonnes
LIMIT n;
```

On ajoutera `JOIN` (après `FROM`) dans la [leçon suivante](/cours/bases-de-donnees/02-sql/04-jointures), puis `GROUP BY` et `HAVING` (entre `WHERE` et `ORDER BY`) dans la leçon sur les [agrégats](/cours/bases-de-donnees/02-sql/05-agregats).

## QCM

:::quiz Teste-toi
? Combien de lignes renvoie `SELECT * FROM client WHERE ville = NULL;` sur la boutique ?
- [ ] 1 (Manon Durand)
- [x] 0
- [ ] 8
> Une comparaison avec `NULL` donne « inconnu », jamais « vrai ». Il faut écrire `ville IS NULL`.

? Combien de clients renvoie `WHERE ville <> 'Lyon'` (8 clients, 2 à Lyon, 1 sans ville) ?
- [ ] 6
- [x] 5
- [ ] 8
> Manon Durand disparaît : `NULL <> 'Lyon'` est inconnu. Pour l'inclure : `OR ville IS NULL`.

? Comment SQL lit-il `WHERE categorie_id = 1 OR categorie_id = 3 AND prix < 30` ?
- [ ] `(categorie_id = 1 OR categorie_id = 3) AND prix < 30`
- [x] `categorie_id = 1 OR (categorie_id = 3 AND prix < 30)`
> `AND` est évalué avant `OR`, comme `&&` avant `||` en Java. Sur la boutique, la requête renvoie 6 lignes au lieu de 3. Mets des parenthèses.

? Quelles conditions sont équivalentes à `prix BETWEEN 30 AND 60` ? (plusieurs réponses)
- [x] `prix >= 30 AND prix <= 60`
- [ ] `prix >= 30 OR prix <= 60`
- [x] `NOT (prix < 30 OR prix > 60)`
> `BETWEEN` inclut les deux bornes. Avec `OR`, presque tout passe : un prix de 500 vérifie `prix >= 30`.

? Sans `ORDER BY`, dans quel ordre arrivent les lignes ?
- [ ] Toujours par clé primaire croissante
- [ ] Toujours dans l'ordre d'insertion
- [x] Dans un ordre non garanti, choisi par la base
> Souvent l'ordre semble logique, mais rien ne le garantit : il peut changer avec un index ou une autre version du SGBD.

? Quels noms correspondent au motif `LIKE 'C_é%'` ?
- [ ] « Clavier mécanique »
- [x] « Clé USB 64 Go »
- [ ] « Casque audio »
> `_` remplace exactement un caractère, `%` une suite quelconque : il faut « C », un caractère, puis « é ». Seul « Clé… » convient.
:::

## Exercices

:::exercise
Sur la base boutique (niveau 1 de l'[entraînement SQL](/outils/entrainement-sql)) :

1. Affiche le nom et le prix des jeux vidéo (catégorie 3), du moins cher au plus cher.
2. Affiche le prénom, le nom et la date d'inscription des clients inscrits **avant le 1er juillet 2025**.
3. Affiche les produits dont il reste moins de 10 exemplaires, triés par stock croissant puis par nom.
4. Affiche les commandes qui ne sont **ni** livrées **ni** annulées.
5. Affiche les 3 produits les plus chers **hors informatique** (catégorie 1).
6. Affiche les clients qui n'habitent pas Paris, **y compris** ceux dont la ville est inconnue. Combien sont-ils ?
7. Sans l'exécuter : combien de lignes renvoie `SELECT * FROM client WHERE ville = 'Lyon' OR ville <> 'Lyon';` ? Pourquoi pas 8 ?
:::

:::details Solutions
1. ```sql
   SELECT nom, prix FROM produit WHERE categorie_id = 3 ORDER BY prix;
   ```
   Mystère au manoir (29.99), Galaxy Racer (39.99), Pixel Quest (49.99).
2. ```sql
   SELECT prenom, nom, date_inscription FROM client WHERE date_inscription < '2025-07-01';
   ```
   6 clients : Léa Martin, Hugo Bernard, Chloé Dubois, Nathan Thomas, Inès Robert, Lucas Petit.
3. ```sql
   SELECT nom, stock FROM produit WHERE stock < 10 ORDER BY stock, nom;
   ```

   | nom | stock |
   |---|---:|
   | Casque audio | 0 |
   | Galaxy Racer | 0 |
   | Clean Code | 5 |
   | Mystère au manoir | 7 |
   | Écran 27 pouces | 8 |
4. ```sql
   SELECT id, date_commande, statut FROM commande WHERE statut NOT IN ('livrée', 'annulée');
   ```
   6 commandes : 7 et 8 (expédiées), 9 à 12 (en cours).
5. ```sql
   SELECT nom, prix FROM produit WHERE categorie_id <> 1 ORDER BY prix DESC LIMIT 3;
   ```
   Pixel Quest (49.99), Galaxy Racer (39.99), Clean Code (38.9).
6. ```sql
   SELECT prenom, nom, ville FROM client WHERE ville <> 'Paris' OR ville IS NULL;
   ```
   **6** clients (les 8 moins Hugo Bernard et Inès Robert), dont Manon Durand avec `NULL`.
7. **7** lignes. Pour Manon, `ville = 'Lyon'` et `ville <> 'Lyon'` sont tous les deux *inconnus* : `inconnu OR inconnu` reste inconnu, la ligne est écartée.
:::
