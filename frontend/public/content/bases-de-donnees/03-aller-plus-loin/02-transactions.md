## Le problème : une opération en plusieurs requêtes

Jules Leroy (client 8) achète l'écran 27 pouces (produit 3, 249 €). Pour la base, cela fait **trois** écritures :

1. créer la commande dans `commande` ;
2. ajouter la ligne dans `ligne_commande` ;
3. retirer 1 au stock de l'écran dans `produit`.

Imagine que le serveur plante juste après l'étape 2. La commande existe, mais le stock n'a pas bougé : la boutique croit avoir encore 8 écrans alors qu'il en reste 7. Ou l'inverse : le stock a baissé, mais la commande n'existe pas. Dans les deux cas, la base est **incohérente**.

Il faudrait pouvoir dire : « ces trois écritures, c'est **tout ou rien** ».

:::definition Transaction
Une **transaction** est un groupe d'instructions SQL que le SGBD traite comme **une seule** opération : soit elles réussissent **toutes** et sont enregistrées ensemble, soit **aucune** n'est appliquée.
:::

## BEGIN, COMMIT, ROLLBACK

Trois mots-clés suffisent :

| Instruction | Effet |
|---|---|
| `BEGIN` | ouvre une transaction |
| `COMMIT` | valide : toutes les modifications deviennent définitives |
| `ROLLBACK` | annule : la base revient exactement à l'état d'avant le `BEGIN` |

### Une transaction validée

```sql
SELECT id, nom, stock FROM produit WHERE id IN (3, 7);
```

| id | nom | stock |
|---:|---|---:|
| 3 | Écran 27 pouces | 8 |
| 7 | Apprendre SQL | 12 |

```sql
BEGIN;
UPDATE produit SET stock = stock - 1 WHERE id = 3;
INSERT INTO commande (id, date_commande, statut, client_id)
VALUES (13, '2025-12-02', 'en cours', 8);
INSERT INTO ligne_commande (commande_id, produit_id, quantite, prix_unitaire)
VALUES (13, 3, 1, 249.00);
COMMIT;
```

```sql
SELECT id, nom, stock FROM produit WHERE id IN (3, 7);
```

| id | nom | stock |
|---:|---|---:|
| 3 | Écran 27 pouces | 7 |
| 7 | Apprendre SQL | 12 |

Les trois écritures sont enregistrées ensemble.

### Une transaction annulée

Jules veut maintenant le livre « Apprendre SQL » (produit 7). Mais le programme se trompe de numéro de commande (14, qui n'existe pas) :

```sql
BEGIN;
UPDATE produit SET stock = stock - 1 WHERE id = 7;
SELECT id, nom, stock FROM produit WHERE id = 7;
```

| id | nom | stock |
|---:|---|---:|
| 7 | Apprendre SQL | 11 |

Le stock a baissé… pour l'instant. Puis :

```sql
INSERT INTO ligne_commande (commande_id, produit_id, quantite, prix_unitaire)
VALUES (14, 7, 1, 32.00);
```

```text
FOREIGN KEY constraint failed
```

Le programme détecte l'erreur et annule tout :

```sql
ROLLBACK;
SELECT id, nom, stock FROM produit WHERE id = 7;
```

| id | nom | stock |
|---:|---|---:|
| 7 | Apprendre SQL | 12 |

Le stock est revenu à 12 : c'est comme si le `UPDATE` n'avait jamais eu lieu.

:::warning Une erreur n'annule pas tout toute seule
Dans SQLite (et MySQL), une instruction qui échoue est annulée, **mais pas la transaction** : le `UPDATE` précédent reste en attente. C'est à **toi** (ou à ton programme) de lancer `ROLLBACK`. PostgreSQL est plus strict : après une erreur, il refuse toute autre instruction jusqu'au `ROLLBACK` (*current transaction is aborted*).
:::

### Sans BEGIN : le mode « autocommit »

Jusqu'ici, tu n'as jamais écrit `BEGIN`. Par défaut, chaque instruction est sa **propre** transaction, validée immédiatement : c'est le mode **autocommit**. Pratique pour une requête isolée, dangereux pour une opération en plusieurs étapes.

:::tip Le filet de sécurité
Avant un `UPDATE` ou un `DELETE` délicat, ouvre une transaction :

```sql
BEGIN;
DELETE FROM ligne_commande WHERE commande_id = 5;
SELECT COUNT(*) FROM ligne_commande;   -- vérifie le résultat
-- tout va bien ? COMMIT;   une catastrophe ? ROLLBACK;
```
:::

## Les garanties ACID

Les SGBD relationnels promettent quatre propriétés pour chaque transaction, résumées par l'acronyme **ACID** :

| Lettre | Propriété | Ce que ça garantit | Dans la boutique |
|:---:|---|---|---|
| **A** | **Atomicité** | tout ou rien | jamais de commande sans baisse de stock, ni l'inverse |
| **C** | **Cohérence** | la base passe d'un état valide à un autre état valide : toutes les contraintes sont respectées | impossible de valider une ligne qui pointe vers une commande inexistante |
| **I** | **Isolation** | deux transactions simultanées ne se marchent pas dessus : chacune se déroule comme si elle était seule | deux clients qui achètent en même temps ne lisent pas un stock à moitié modifié |
| **D** | **Durabilité** | une fois le `COMMIT` confirmé, les données survivent à une panne | une coupure de courant juste après le `COMMIT` ne fait pas disparaître la commande |

:::info Comment c'est possible ?
- L'**atomicité** et la **durabilité** reposent sur un **journal** : avant de modifier les données, le SGBD écrit ce qu'il va faire dans un fichier à part. Après une panne, il relit le journal pour terminer ou annuler proprement.
- L'**isolation** repose sur des **verrous** (une transaction bloque les lignes qu'elle modifie) ou sur des **versions** (chaque transaction voit une photo cohérente de la base).
:::

## Isolation : le dernier casque

Il reste **un** casque audio en stock (imaginons). Deux clients cliquent sur « Acheter » à la même seconde. Chaque programme fait :

```text
1. lire le stock                      → 1
2. si stock > 0 : stock = stock - 1, créer la commande
```

Sans isolation, l'enchaînement peut être :

```text
Client A : lit le stock  → 1
Client B : lit le stock  → 1
Client A : stock = 0, crée sa commande
Client B : stock = -1, crée sa commande     ← un casque vendu deux fois !
```

C'est une **concurrence d'accès**. Deux protections, à combiner :

- faire le test **dans** la modification, en une seule instruction atomique : `UPDATE produit SET stock = stock - 1 WHERE id = 5 AND stock > 0;` puis vérifier qu'**une** ligne a été modifiée ;
- ajouter une contrainte : `CHECK (stock >= 0)`. Dans la vraie base boutique, elle n'existe pas : `UPDATE produit SET stock = stock - 20 WHERE id = 8;` passe sans erreur et le stock de « Clean Code » devient **-15**. Avec la contrainte, la base refuserait, et la transaction serait annulée.

:::note Syntaxe selon le SGBD
`BEGIN;` marche dans SQLite, PostgreSQL et MySQL. On voit aussi `BEGIN TRANSACTION;` (SQLite, SQL Server) et `START TRANSACTION;` (standard SQL, MySQL, PostgreSQL). En Java avec JDBC, on écrit `connexion.setAutoCommit(false)`, puis `connexion.commit()` ou `connexion.rollback()` : voir la leçon sur les [requêtes préparées](/cours/bases-de-donnees/03-aller-plus-loin/03-injection-sql).
:::

## QCM

:::quiz Teste-toi
? Quelle lettre d'ACID garantit le « tout ou rien » ?
- [x] A, atomicité
- [ ] C, cohérence
- [ ] I, isolation
- [ ] D, durabilité
> L'atomicité : toutes les instructions de la transaction sont appliquées, ou aucune.

? Dans SQLite : `BEGIN;` puis un `UPDATE` réussi, puis un `INSERT` refusé (clé étrangère), puis `COMMIT;`. Que devient l'`UPDATE` ?
- [ ] Il est annulé automatiquement à cause de l'erreur
- [x] Il est validé : seule l'instruction en erreur a été annulée
- [ ] Le `COMMIT` échoue
> SQLite n'annule que l'instruction fautive. C'est au programme de lancer `ROLLBACK` en cas d'erreur. PostgreSQL, lui, bloque la transaction jusqu'au `ROLLBACK`.

? Que signifie le mode **autocommit** ?
- [ ] Les transactions sont validées toutes les 5 secondes
- [x] Chaque instruction est sa propre transaction, validée immédiatement
- [ ] Le SGBD fait un `ROLLBACK` automatique en cas d'erreur
> C'est le mode par défaut tant qu'on n'a pas écrit `BEGIN` (ou appelé `setAutoCommit(false)` en JDBC).

? Deux clients achètent le dernier casque en même temps. Quelles protections évitent de le vendre deux fois ? (plusieurs réponses)
- [x] `UPDATE produit SET stock = stock - 1 WHERE id = 5 AND stock > 0`, puis vérifier qu'une ligne a été modifiée
- [x] Une contrainte `CHECK (stock >= 0)`
- [ ] Lire le stock dans une requête, puis le diminuer plus tard dans une autre, sans transaction
- [ ] Ajouter un `ORDER BY` à la requête
> Le test et la modification doivent se faire en une seule opération atomique, et la contrainte bloque en dernier recours. Lire puis écrire séparément laisse passer la concurrence.

? Que répond SQLite à un deuxième `BEGIN;` alors qu'une transaction est déjà ouverte ?
- [ ] Il ouvre une transaction imbriquée
- [x] `cannot start a transaction within a transaction`
- [ ] Il valide la première transaction et en ouvre une nouvelle
> SQLite n'imbrique pas les transactions avec `BEGIN` (il existe `SAVEPOINT` pour ça).
:::

## Exercices

:::exercise
Pars de la base boutique d'origine (niveau 1 de l'[entraînement SQL](/outils/entrainement-sql), mode libre, bouton « Réinitialiser »).

1. Jules Leroy (client 8) achète 2 souris sans fil (produit 2, 24,90 € pièce). Écris la transaction complète (commande n° 13 datée du 2025-12-03, sa ligne, la mise à jour du stock). Quel est le stock de la souris après le `COMMIT` ?
2. Lance `BEGIN;`, puis `DELETE FROM ligne_commande;`, puis `SELECT COUNT(*) FROM ligne_commande;`. Que vaut le compte ? Lance `ROLLBACK;` et recompte.
3. Pour chaque situation, donne la lettre ACID concernée :
   - a. Le serveur redémarre juste après un `COMMIT` : la commande est bien là.
   - b. Une transaction qui violerait une clé étrangère ne peut pas être validée.
   - c. Pendant qu'Inès passe commande, Hugo consulte le catalogue et ne voit jamais un état à moitié modifié.
   - d. Le virement est débité **et** crédité, ou ni l'un ni l'autre.
4. Que répond SQLite si tu tapes `BEGIN;` deux fois de suite ? Et `ROLLBACK;` alors qu'aucune transaction n'est ouverte ?
5. Écris une instruction qui retire 1 au stock du casque audio (produit 5) **seulement s'il en reste**. Sur la base d'origine, combien de lignes sont modifiées ? Pourquoi ?
:::

:::details Solutions
1. ```sql
   BEGIN;
   INSERT INTO commande (id, date_commande, statut, client_id) VALUES (13, '2025-12-03', 'en cours', 8);
   INSERT INTO ligne_commande (commande_id, produit_id, quantite, prix_unitaire) VALUES (13, 2, 2, 24.90);
   UPDATE produit SET stock = stock - 2 WHERE id = 2;
   COMMIT;
   ```
   Le stock passe de 40 à **38**.
2. Après le `DELETE`, le compte vaut **0**. Après le `ROLLBACK`, il revaut **21** : rien n'a été supprimé.
3. a. **D** (durabilité). b. **C** (cohérence). c. **I** (isolation). d. **A** (atomicité).
4. `cannot start a transaction within a transaction` : SQLite n'imbrique pas les transactions. Et `cannot rollback - no transaction is active`.
5. `UPDATE produit SET stock = stock - 1 WHERE id = 5 AND stock > 0;` modifie **0** ligne : le casque audio est déjà en rupture (`stock = 0`), la condition est fausse. Le programme sait alors que l'achat est impossible.
:::
