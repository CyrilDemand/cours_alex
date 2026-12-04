## Des lignes aux statistiques

Jusqu'ici, chaque ligne du résultat correspondait à une ligne de la table. Mais le gérant pose d'autres questions :

- « Combien ai-je de clients ? »
- « Quel est le montant de chaque commande ? »
- « Quelle catégorie rapporte le plus ? »

Pour y répondre, il faut **résumer** plusieurs lignes en une seule valeur. C'est le rôle des **fonctions d'agrégat**.

## Les fonctions d'agrégat

:::definition Fonction d'agrégat
Une **fonction d'agrégat** prend **toutes les valeurs** d'une colonne (sur les lignes sélectionnées) et renvoie **une seule** valeur : un nombre, une somme, une moyenne…
:::

| Fonction | Renvoie |
|---|---|
| `COUNT(*)` | le nombre de lignes |
| `COUNT(colonne)` | le nombre de valeurs **non NULL** de la colonne |
| `COUNT(DISTINCT colonne)` | le nombre de valeurs **différentes** (non NULL) |
| `SUM(colonne)` | la somme |
| `AVG(colonne)` | la moyenne |
| `MIN(colonne)`, `MAX(colonne)` | la plus petite, la plus grande valeur |

```sql
SELECT MIN(prix) AS moins_cher, MAX(prix) AS plus_cher,
       ROUND(AVG(prix), 2) AS prix_moyen, SUM(stock) AS stock_total
FROM produit;
```

| moins_cher | plus_cher | prix_moyen | stock_total |
|---:|---:|---:|---:|
| 7.5 | 249 | 52.96 | 264 |

12 produits, **une** ligne de résultat. `ROUND(x, 2)` arrondit à 2 chiffres après la virgule.

### Les trois COUNT

```sql
SELECT COUNT(*) AS nb_clients,
       COUNT(ville) AS nb_villes_renseignees,
       COUNT(DISTINCT ville) AS nb_villes_differentes
FROM client;
```

| nb_clients | nb_villes_renseignees | nb_villes_differentes |
|---:|---:|---:|
| 8 | 7 | 5 |

- 8 clients ;
- 7 ont une ville : `COUNT(ville)` ignore le `NULL` de Manon Durand ;
- 5 villes différentes : Lyon, Paris, Marseille, Lille, Toulouse.

:::note Agrégats et NULL
`SUM`, `AVG`, `MIN`, `MAX` et `COUNT(colonne)` **ignorent** les `NULL`. Seul `COUNT(*)` compte toutes les lignes.
:::

### Avec un WHERE

Le `WHERE` filtre les lignes **avant** le calcul. Combien de produits sont en stock ?

```sql
SELECT COUNT(*) FROM produit WHERE stock > 0;
```

| COUNT(*) |
|---:|
| 10 |

## GROUP BY : un résultat par groupe

« Combien de commandes dans chaque statut ? » On ne veut pas un seul nombre, mais **un nombre par statut**.

```sql
SELECT statut, COUNT(*) AS nb
FROM commande
GROUP BY statut;
```

| statut | nb |
|---|---:|
| annulée | 1 |
| en cours | 4 |
| expédiée | 2 |
| livrée | 5 |

:::definition GROUP BY
`GROUP BY colonne` range les lignes en **paquets** qui ont la même valeur dans cette colonne. Les fonctions d'agrégat sont ensuite calculées **paquet par paquet**. Le résultat a une ligne par paquet.
:::

Ce qui se passe, étape par étape :

```text
Les 12 commandes          Rangées par statut         Comptées
id  statut                                           statut    nb
 1  livrée        ─┐       livrée   : 1 2 3 4 6   →  livrée     5
 2  livrée         │       annulée  : 5           →  annulée    1
 3  livrée         ├──►    expédiée : 7 8         →  expédiée   2
 …                 │       en cours : 9 10 11 12  →  en cours   4
12  en cours      ─┘
```

### Le montant de chaque commande

Le montant d'une commande n'est stocké nulle part : il se **calcule** à partir de ses lignes.

```sql
SELECT commande_id, SUM(quantite * prix_unitaire) AS total
FROM ligne_commande
GROUP BY commande_id
ORDER BY total DESC;
```

| commande_id | total |
|---:|---:|
| 12 | 273.9 |
| 3 | 249 |
| 4 | 104.98 |
| 1 | 104.80000000000001 |
| 7 | 87.3 |
| 11 | 79.9 |
| 6 | 70.9 |
| 9 | 66.5 |
| 10 | 62.7 |
| 8 | 49.99 |
| 5 | 29.99 |
| 2 | 26.9 |

:::warning 104.80000000000001 ?
La commande 1 vaut 79,90 + 24,90 = 104,80 €. Mais SQLite affiche `104.80000000000001`. Ce n'est pas un bug de la requête : SQLite stocke les prix en **virgule flottante binaire**, et `79.9` ou `24.9` n'ont pas d'écriture exacte en binaire (comme 1/3 n'a pas d'écriture exacte en décimal). La petite erreur apparaît à l'addition. Tu peux le vérifier en Java : `System.out.println(79.9 + 24.9);` affiche aussi `104.80000000000001`.

Solutions : arrondir à l'affichage avec `ROUND(…, 2)`, ou stocker les montants en **centimes** dans un entier. PostgreSQL et MySQL, eux, calculent les `DECIMAL` exactement.
:::

### GROUP BY avec une jointure

Le nombre de produits par catégorie, avec le **nom** de la catégorie :

```sql
SELECT c.nom AS categorie, COUNT(p.id) AS nb_produits
FROM categorie c
LEFT JOIN produit p ON p.categorie_id = c.id
GROUP BY c.id, c.nom
ORDER BY nb_produits DESC;
```

| categorie | nb_produits |
|---|---:|
| Informatique | 5 |
| Livres | 4 |
| Jeux vidéo | 3 |
| Musique | 0 |

Deux détails importants :

- le `LEFT JOIN` garde « Musique », qui n'a aucun produit ;
- on compte `COUNT(p.id)` et pas `COUNT(*)` : pour Musique, la ligne existe (avec `p.id` à `NULL`), donc `COUNT(*)` donnerait **1** au lieu de 0.

:::warning La règle d'or du GROUP BY
Dans le `SELECT`, chaque colonne doit être **soit** dans le `GROUP BY`, **soit** dans une fonction d'agrégat. Sinon, quelle valeur afficher pour le paquet ?

```sql
SELECT nom, COUNT(*) FROM produit;
```

| nom | COUNT(*) |
|---|---:|
| Clavier mécanique | 12 |

SQLite accepte et affiche **un nom au hasard** parmi les 12 : le résultat n'a aucun sens. PostgreSQL refuse cette requête avec une erreur (*must appear in the GROUP BY clause*), et c'est mieux ainsi.
:::

## HAVING : filtrer les groupes

« Les commandes de plus de 100 € » : il faut filtrer sur le **total**, qui n'existe qu'**après** le regroupement. `WHERE` ne peut pas le faire :

```sql
SELECT categorie_id, COUNT(*) FROM produit WHERE COUNT(*) > 3 GROUP BY categorie_id;
```

```text
misuse of aggregate: COUNT()
```

On utilise `HAVING`, qui filtre les **groupes** :

```sql
SELECT commande_id, ROUND(SUM(quantite * prix_unitaire), 2) AS total
FROM ligne_commande
GROUP BY commande_id
HAVING total > 100
ORDER BY total DESC;
```

| commande_id | total |
|---:|---:|
| 12 | 273.9 |
| 3 | 249 |
| 4 | 104.98 |
| 1 | 104.8 |

| | Filtre… | Moment | Peut utiliser un agrégat ? |
|---|---|---|:---:|
| `WHERE` | les **lignes** | avant le regroupement | non |
| `HAVING` | les **groupes** | après le regroupement | oui |

:::info HAVING et alias
`HAVING total > 100` (avec l'alias du `SELECT`) marche dans SQLite et MySQL. En PostgreSQL, il faut répéter l'expression : `HAVING SUM(quantite * prix_unitaire) > 100`. Cette forme marche partout.
:::

### Tout ensemble

Les meilleurs clients : montant total dépensé, sans compter les commandes annulées.

```sql
SELECT cl.prenom, cl.nom, ROUND(SUM(lc.quantite * lc.prix_unitaire), 2) AS depense
FROM client cl
JOIN commande co ON co.client_id = cl.id
JOIN ligne_commande lc ON lc.commande_id = co.id
WHERE co.statut <> 'annulée'
GROUP BY cl.id, cl.prenom, cl.nom
ORDER BY depense DESC;
```

| prenom | nom | depense |
|---|---|---:|
| Léa | Martin | 420.3 |
| Inès | Robert | 344.8 |
| Chloé | Dubois | 184.88 |
| Hugo | Bernard | 114.2 |
| Manon | Durand | 62.7 |
| Lucas | Petit | 49.99 |

Nathan Thomas n'apparaît pas : sa seule commande (la 5) est annulée, le `WHERE` l'a écartée avant le regroupement.

## L'ordre complet d'une requête

On **écrit** les clauses dans cet ordre, mais la base les **exécute** dans un autre :

| Ordre d'écriture | Ordre d'exécution | Rôle |
|---|:---:|---|
| `SELECT` | 5 | choisir et calculer les colonnes |
| `FROM … JOIN` | 1 | rassembler les tables |
| `WHERE` | 2 | filtrer les lignes |
| `GROUP BY` | 3 | faire les paquets |
| `HAVING` | 4 | filtrer les paquets |
| `ORDER BY` | 6 | trier |
| `LIMIT` | 7 | couper |

Cet ordre d'exécution explique pourquoi `WHERE` ne connaît pas les agrégats : ils ne sont pas encore calculés.

## QCM

:::quiz Teste-toi
? Sur la table `client` (8 clients, un sans ville), que valent `COUNT(*)` et `COUNT(ville)` ?
- [ ] 8 et 8
- [x] 8 et 7
- [ ] 7 et 7
> `COUNT(*)` compte les lignes, `COUNT(colonne)` ignore les `NULL`.

? Pour garder seulement les commandes dont le **total** dépasse 100 €, on filtre avec :
- [ ] `WHERE SUM(quantite * prix_unitaire) > 100`
- [x] `HAVING SUM(quantite * prix_unitaire) > 100`
> `WHERE` filtre les lignes **avant** le regroupement : il ne connaît pas encore les totaux (erreur `misuse of aggregate`). `HAVING` filtre les groupes.

? `categorie LEFT JOIN produit … GROUP BY categorie` : pour « Musique » (aucun produit), que vaut `COUNT(*)` ?
- [ ] 0
- [x] 1
- [ ] `NULL`
> Le `LEFT JOIN` crée une ligne pour Musique, avec `p.id` à `NULL`. `COUNT(*)` compte cette ligne ; il faut `COUNT(p.id)` pour obtenir 0.

? Quelles fonctions **ignorent** les valeurs `NULL` ? (plusieurs réponses)
- [x] `SUM(colonne)`
- [x] `AVG(colonne)`
- [x] `COUNT(colonne)`
- [ ] `COUNT(*)`
> Toutes les fonctions d'agrégat ignorent les `NULL`, sauf `COUNT(*)`, qui compte les lignes.

? Dans quel ordre la base **exécute**-t-elle les clauses ?
- [ ] `SELECT`, `FROM`, `WHERE`, `GROUP BY`, `HAVING`
- [x] `FROM`, `WHERE`, `GROUP BY`, `HAVING`, `SELECT`, `ORDER BY`
- [ ] `FROM`, `GROUP BY`, `WHERE`, `HAVING`, `SELECT`
> D'abord rassembler les tables, filtrer les lignes, faire les paquets, filtrer les paquets, puis calculer les colonnes et trier.

? La commande 1 vaut 79,90 + 24,90 €, mais SQLite affiche `104.80000000000001`. Pourquoi ?
- [ ] Un bug dans la requête
- [x] Les prix sont stockés en virgule flottante binaire, qui ne représente pas exactement 79,9
- [ ] SQLite ajoute une marge d'erreur volontaire
> Même résultat en Java avec `79.9 + 24.9`. Solutions : `ROUND(…, 2)` à l'affichage, ou stocker des centimes en entier.
:::

## Exercices

:::exercise
Sur la base boutique (niveau 1 de l'[entraînement SQL](/outils/entrainement-sql)) :

1. Quel est le prix moyen des livres (catégorie 2), arrondi au centime ?
2. Affiche le nombre de commandes par statut, du statut le plus fréquent au moins fréquent.
3. Affiche, pour **chaque** client (même ceux qui n'ont rien commandé), son prénom, son nom et son nombre de commandes. Trie par nombre décroissant puis par nom.
4. Affiche le chiffre d'affaires (somme de quantité × prix unitaire) par **nom** de catégorie, sans les commandes annulées, arrondi au centime, du plus grand au plus petit.
5. Affiche les catégories qui ont au moins 4 produits.
6. Quel est le produit vendu en plus grande quantité (toutes commandes confondues) ?
7. Dans la question 3, un élève écrit `COUNT(*)` au lieu de `COUNT(co.id)`. Quel nombre obtient-il pour Jules Leroy ? Pourquoi ?
:::

:::details Solutions
1. ```sql
   SELECT ROUND(AVG(prix), 2) AS prix_moyen FROM produit WHERE categorie_id = 2;
   ```
   **22.57** €.
2. ```sql
   SELECT statut, COUNT(*) AS nb FROM commande GROUP BY statut ORDER BY nb DESC;
   ```
   livrée 5, en cours 4, expédiée 2, annulée 1.
3. ```sql
   SELECT cl.prenom, cl.nom, COUNT(co.id) AS nb_commandes
   FROM client cl
   LEFT JOIN commande co ON co.client_id = cl.id
   GROUP BY cl.id, cl.prenom, cl.nom
   ORDER BY nb_commandes DESC, cl.nom;
   ```

   | prenom | nom | nb_commandes |
   |---|---|---:|
   | Léa | Martin | 3 |
   | Hugo | Bernard | 2 |
   | Chloé | Dubois | 2 |
   | Inès | Robert | 2 |
   | Manon | Durand | 1 |
   | Lucas | Petit | 1 |
   | Nathan | Thomas | 1 |
   | Jules | Leroy | 0 |
4. ```sql
   SELECT cat.nom AS categorie, ROUND(SUM(lc.quantite * lc.prix_unitaire), 2) AS chiffre_affaires
   FROM ligne_commande lc
   JOIN commande co ON co.id = lc.commande_id
   JOIN produit p ON p.id = lc.produit_id
   JOIN categorie cat ON cat.id = p.categorie_id
   WHERE co.statut <> 'annulée'
   GROUP BY cat.id, cat.nom
   ORDER BY chiffre_affaires DESC;
   ```
   Informatique 878.9, Livres 168, Jeux vidéo 129.97.
5. ```sql
   SELECT c.nom, COUNT(p.id) AS nb
   FROM categorie c
   JOIN produit p ON p.categorie_id = c.id
   GROUP BY c.id, c.nom
   HAVING COUNT(p.id) >= 4;
   ```
   Informatique (5) et Livres (4).
6. ```sql
   SELECT p.nom, SUM(lc.quantite) AS quantite_vendue
   FROM ligne_commande lc
   JOIN produit p ON p.id = lc.produit_id
   GROUP BY p.id, p.nom
   ORDER BY quantite_vendue DESC
   LIMIT 1;
   ```
   La **Clé USB 64 Go**, 5 exemplaires (2 dans la commande 4, 3 dans la commande 7).
7. **1** au lieu de 0. Le `LEFT JOIN` crée quand même une ligne pour Jules (avec `co.id` à `NULL`). `COUNT(*)` compte cette ligne ; `COUNT(co.id)` ignore le `NULL`.
:::
