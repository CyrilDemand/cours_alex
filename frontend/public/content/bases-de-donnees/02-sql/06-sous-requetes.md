## Une question qui en cache une autre

« Quels produits coûtent **plus cher que la moyenne** ? »

Pour y répondre, il faut deux étapes :

1. calculer le prix moyen ;
2. garder les produits dont le prix est supérieur.

On pourrait lancer deux requêtes et recopier le résultat de la première dans la seconde :

```sql
SELECT ROUND(AVG(prix), 2) FROM produit;   -- 52.96
SELECT nom, prix FROM produit WHERE prix > 52.96;
```

Mais si un prix change, la valeur recopiée devient fausse. Mieux : on **imbrique** la première requête dans la seconde.

:::definition Sous-requête
Une **sous-requête** est un `SELECT` écrit **entre parenthèses** à l'intérieur d'une autre requête. La base l'exécute et utilise son résultat comme une valeur, une liste ou une table.
:::

## Sous-requête qui renvoie une valeur

```sql
SELECT nom, prix
FROM produit
WHERE prix > (SELECT AVG(prix) FROM produit);
```

| nom | prix |
|---|---:|
| Clavier mécanique | 79.9 |
| Écran 27 pouces | 249 |
| Casque audio | 59 |

La sous-requête `(SELECT AVG(prix) FROM produit)` renvoie **une seule valeur** (environ 52,96). On peut donc l'utiliser partout où l'on mettrait un nombre : avec `>`, `=`, `<`…

On peut même l'utiliser dans le `SELECT`, pour afficher l'écart de chaque jeu vidéo à la moyenne :

```sql
SELECT nom, prix, ROUND(prix - (SELECT AVG(prix) FROM produit), 2) AS ecart
FROM produit
WHERE categorie_id = 3;
```

| nom | prix | ecart |
|---|---:|---:|
| Pixel Quest | 49.99 | -2.97 |
| Galaxy Racer | 39.99 | -12.97 |
| Mystère au manoir | 29.99 | -22.97 |

:::warning Une seule valeur attendue
Avec `=`, `<`, `>`, la sous-requête doit renvoyer **une seule ligne et une seule colonne**. Si elle en renvoie plusieurs, PostgreSQL et MySQL s'arrêtent avec une erreur (*more than one row returned by a subquery*). SQLite, lui, prend silencieusement la **première** ligne :

```sql
SELECT nom, prenom FROM client WHERE id = (SELECT client_id FROM commande);
```

| nom | prenom |
|---|---|
| Martin | Léa |

Un seul client sur les sept qui ont commandé : la requête « marche » mais elle est fausse. Si la sous-requête peut renvoyer plusieurs lignes, utilise `IN`.
:::

## Sous-requête qui renvoie une liste : IN

Les clients qui ont une commande en cours :

```sql
SELECT nom, prenom
FROM client
WHERE id IN (SELECT client_id FROM commande WHERE statut = 'en cours');
```

| nom | prenom |
|---|---|
| Martin | Léa |
| Dubois | Chloé |
| Robert | Inès |
| Durand | Manon |

La sous-requête renvoie la liste `1, 7, 3, 5` (les `client_id` des commandes 9 à 12). `IN` garde les clients dont l'`id` est dans cette liste.

:::tip IN ou JOIN ?
On aurait pu écrire une [jointure](/cours/bases-de-donnees/02-sql/04-jointures). Mais si un client avait **deux** commandes en cours, la jointure l'afficherait deux fois, alors que `IN` l'affiche une seule fois. Pour une question « existe-t-il… ? », la sous-requête est souvent plus naturelle.
:::

### NOT IN : ce qui n'est pas dans la liste

Les clients qui n'ont jamais commandé :

```sql
SELECT nom, prenom FROM client WHERE id NOT IN (SELECT client_id FROM commande);
```

| nom | prenom |
|---|---|
| Leroy | Jules |

Les produits jamais commandés :

```sql
SELECT nom FROM produit WHERE id NOT IN (SELECT produit_id FROM ligne_commande);
```

| nom |
|---|
| Galaxy Racer |

:::danger NOT IN et NULL
Si la liste contient un seul `NULL`, `NOT IN` ne renvoie **plus rien** :

```sql
SELECT nom FROM client WHERE ville NOT IN ('Lyon', NULL);
```

**0 ligne.** Pour Paris par exemple, la base se demande : « Paris ≠ Lyon **et** Paris ≠ inconnu ? ». Comme on ne sait pas si Paris est différent d'une valeur inconnue, la réponse est inconnue, et la ligne est écartée ([souviens-toi du NULL](/cours/bases-de-donnees/02-sql/03-select#le-piege-du-null)).

Ici, `client_id` est `NOT NULL`, donc pas de souci. Sinon, ajoute `WHERE colonne IS NOT NULL` dans la sous-requête, ou utilise `NOT EXISTS`.
:::

## EXISTS : y a-t-il au moins une ligne ?

`EXISTS (sous-requête)` est vrai si la sous-requête renvoie **au moins une ligne**. Ce qu'elle renvoie n'a pas d'importance : on écrit souvent `SELECT 1`.

Les clients qui ont une commande expédiée :

```sql
SELECT nom, prenom
FROM client c
WHERE EXISTS (
  SELECT 1 FROM commande co
  WHERE co.client_id = c.id AND co.statut = 'expédiée'
);
```

| nom | prenom |
|---|---|
| Bernard | Hugo |
| Petit | Lucas |

Remarque `co.client_id = c.id` : la sous-requête utilise `c`, la ligne **en cours** de la requête principale. Elle est donc ré-évaluée pour chaque client. C'est une sous-requête **corrélée**.

## Sous-requête corrélée

Le produit le plus cher **de chaque catégorie** :

```sql
SELECT p.nom, p.prix, p.categorie_id
FROM produit p
WHERE p.prix = (
  SELECT MAX(p2.prix) FROM produit p2 WHERE p2.categorie_id = p.categorie_id
);
```

| nom | prix | categorie_id |
|---|---:|---:|
| Écran 27 pouces | 249 | 1 |
| Clean Code | 38.9 | 2 |
| Pixel Quest | 49.99 | 3 |

Pour chaque produit `p`, la sous-requête calcule le prix maximum de **sa** catégorie, puis on compare. Les alias `p` et `p2` sont indispensables pour distinguer les deux utilisations de la table `produit`.

:::note Corrélée = plus lente
Une sous-requête corrélée est ré-exécutée pour chaque ligne. Sur 12 produits, aucune importance. Sur des millions de lignes, cela peut devenir très lent, sauf si un [index](/cours/bases-de-donnees/03-aller-plus-loin/01-index) aide la base.
:::

## Sous-requête dans le FROM

Une sous-requête peut aussi servir de **table temporaire**. Le panier moyen (montant moyen d'une commande) se calcule en deux étapes : le total de chaque commande, puis la moyenne de ces totaux.

```sql
SELECT ROUND(AVG(total), 2) AS panier_moyen
FROM (
  SELECT commande_id, SUM(quantite * prix_unitaire) AS total
  FROM ligne_commande
  GROUP BY commande_id
);
```

| panier_moyen |
|---:|
| 100.57 |

On ne peut pas écrire `AVG(SUM(…))` : deux agrégats ne s'imbriquent pas. La sous-requête dans le `FROM` règle le problème.

:::info Alias obligatoire ailleurs
SQLite accepte une sous-requête sans nom dans le `FROM`. PostgreSQL (avant la version 16) et MySQL exigent un alias : `FROM (SELECT …) AS totaux`. Mets-en toujours un, c'est plus lisible.
:::

## WITH : nommer une sous-requête

Quand une sous-requête devient longue, ou qu'on en a besoin deux fois, on lui donne un nom avec `WITH` (une **CTE**, *Common Table Expression*). Les commandes dont le total dépasse le panier moyen :

```sql
WITH totaux AS (
  SELECT commande_id, SUM(quantite * prix_unitaire) AS total
  FROM ligne_commande
  GROUP BY commande_id
)
SELECT commande_id, ROUND(total, 2) AS total
FROM totaux
WHERE total > (SELECT AVG(total) FROM totaux);
```

| commande_id | total |
|---:|---:|
| 1 | 104.8 |
| 3 | 249 |
| 4 | 104.98 |
| 12 | 273.9 |

Se lit de haut en bas : « soit `totaux` la table des totaux par commande ; garde celles au-dessus de la moyenne ». `WITH` marche dans SQLite, PostgreSQL, MySQL 8+ et tous les SGBD récents.

## Résumé

| Forme | La sous-requête renvoie | Exemple |
|---|---|---|
| `col > (SELECT …)` | une valeur | plus cher que la moyenne |
| `col IN (SELECT …)` | une liste (une colonne) | clients ayant une commande en cours |
| `col NOT IN (SELECT …)` | une liste, **sans NULL** | clients sans commande |
| `EXISTS (SELECT …)` | peu importe : au moins une ligne ? | clients ayant une commande expédiée |
| `FROM (SELECT …) AS t` | une table | panier moyen |
| `WITH t AS (SELECT …)` | une table nommée | commandes au-dessus de la moyenne |

## QCM

:::quiz Teste-toi
? Combien de lignes renvoie `SELECT nom FROM client WHERE ville NOT IN ('Lyon', NULL);` ?
- [ ] 5
- [ ] 6
- [x] 0
> Pour chaque ville, « différent de `NULL` » est inconnu, donc toute la condition `NOT IN` est inconnue. Une liste qui contient `NULL` rend `NOT IN` inutilisable.

? `WHERE id = (SELECT client_id FROM commande)` : la sous-requête renvoie 12 lignes. Que fait SQLite ?
- [ ] Il compare `id` aux 12 valeurs, comme `IN`
- [x] Il prend silencieusement la **première** valeur
- [ ] Il renvoie une erreur
> SQLite prend la première ligne (PostgreSQL et MySQL renvoient une erreur). Si plusieurs lignes sont possibles, utilise `IN`.

? Quand `EXISTS (sous-requête)` est-il vrai ?
- [ ] Quand la sous-requête renvoie une valeur non `NULL`
- [x] Quand la sous-requête renvoie au moins une ligne
- [ ] Quand la sous-requête renvoie exactement une ligne
> Le contenu des lignes ne compte pas, d'où l'habitude d'écrire `SELECT 1`.

? Quelles requêtes trouvent les clients **sans** commande ? (plusieurs réponses)
- [x] `WHERE id NOT IN (SELECT client_id FROM commande)`
- [x] `WHERE NOT EXISTS (SELECT 1 FROM commande co WHERE co.client_id = c.id)`
- [x] `LEFT JOIN commande co ON co.client_id = c.id WHERE co.id IS NULL`
- [ ] `JOIN commande co ON co.client_id = c.id WHERE co.id IS NULL`
> Les trois premières renvoient Jules Leroy (ici `client_id` n'est jamais `NULL`, donc `NOT IN` est sûr). Le `JOIN` interne ne renvoie rien.

? Qu'est-ce qu'une sous-requête **corrélée** ?
- [ ] Une sous-requête placée dans le `FROM`
- [x] Une sous-requête qui utilise une colonne de la requête principale, et qui est donc réévaluée pour chaque ligne
- [ ] Une sous-requête nommée avec `WITH`
> Exemple : `WHERE p.prix = (SELECT MAX(p2.prix) FROM produit p2 WHERE p2.categorie_id = p.categorie_id)`.

? Pour calculer la moyenne des totaux de commande, `SELECT AVG(SUM(quantite * prix_unitaire)) …` :
- [ ] Fonctionne avec un `GROUP BY commande_id`
- [x] Échoue : deux agrégats ne s'imbriquent pas ; il faut une sous-requête dans le `FROM` (ou un `WITH`)
> SQLite répond `misuse of aggregate function SUM()`. On calcule d'abord les totaux dans une sous-requête, puis leur moyenne.
:::

## Exercices

:::exercise
Sur la base boutique (niveau 1 de l'[entraînement SQL](/outils/entrainement-sql)) :

1. Affiche les produits **moins chers** que le prix moyen, du plus cher au moins cher. Combien sont-ils ?
2. Affiche les produits plus chers que **le plus cher des livres** (catégorie 2).
3. Affiche le prénom et le nom des clients qui ont passé une commande en **novembre 2025**, triés par nom, chacun une seule fois.
4. Affiche les clients qui n'ont **aucune** commande livrée.
5. Avec une sous-requête dans le `WHERE` (sans `GROUP BY`), affiche les clients qui ont passé **au moins 2** commandes.
6. Avec `NOT EXISTS`, affiche les catégories dont **aucun** produit n'est en rupture de stock (`stock = 0`). Le résultat contient « Musique » : pourquoi ?
:::

:::details Solutions
1. ```sql
   SELECT nom, prix FROM produit
   WHERE prix < (SELECT AVG(prix) FROM produit)
   ORDER BY prix DESC;
   ```
   **9** produits, de Pixel Quest (49.99) au Petit Prince (7.5).
2. ```sql
   SELECT nom, prix FROM produit
   WHERE prix > (SELECT MAX(prix) FROM produit WHERE categorie_id = 2);
   ```
   Le livre le plus cher est Clean Code (38.9). Résultat : Clavier mécanique, Écran 27 pouces, Casque audio, Pixel Quest, Galaxy Racer.
3. ```sql
   SELECT prenom, nom FROM client
   WHERE id IN (SELECT client_id FROM commande
                WHERE date_commande BETWEEN '2025-11-01' AND '2025-11-30')
   ORDER BY nom;
   ```
   Hugo Bernard, Chloé Dubois, Manon Durand, Léa Martin, Lucas Petit, Inès Robert. (Léa a une seule commande en novembre, mais même avec deux, `IN` ne la montrerait qu'une fois.)
4. ```sql
   SELECT prenom, nom FROM client
   WHERE id NOT IN (SELECT client_id FROM commande WHERE statut = 'livrée');
   ```
   Nathan Thomas, Lucas Petit, Manon Durand, Jules Leroy.
5. ```sql
   SELECT cl.prenom, cl.nom FROM client cl
   WHERE (SELECT COUNT(*) FROM commande co WHERE co.client_id = cl.id) >= 2;
   ```
   Léa Martin, Hugo Bernard, Chloé Dubois, Inès Robert.
6. ```sql
   SELECT c.nom FROM categorie c
   WHERE NOT EXISTS (
     SELECT 1 FROM produit p WHERE p.categorie_id = c.id AND p.stock = 0
   );
   ```
   Livres et Musique. Musique n'a **aucun** produit, donc aucun produit en rupture : la condition « il n'existe pas de produit en rupture » est vraie. C'est logique, mais souvent surprenant.
:::
