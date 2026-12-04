## SQL, le langage des bases

Tu as [modélisé](/cours/bases-de-donnees/01-modeliser/03-mcd-vers-mld) ta base : tu sais quelles tables créer. Place au code.

:::definition SQL
**SQL** (*Structured Query Language*) est le langage standard pour parler à un SGBD relationnel. On écrit une **requête** (une instruction), le SGBD l'exécute et renvoie un résultat. Une requête se termine par un point-virgule `;`.
:::

SQL se découpe en familles :

| Famille | Rôle | Instructions |
|---|---|---|
| **LDD** (langage de définition des données, *DDL* en anglais) | créer la structure | `CREATE`, `ALTER`, `DROP` |
| **LMD** (langage de manipulation des données, *DML*) | gérer le contenu | `INSERT`, `UPDATE`, `DELETE`, `SELECT` |

Cette leçon porte sur le LDD : créer des tables.

:::tip Les majuscules
Les mots-clés SQL ne sont pas sensibles à la casse : `select` et `SELECT` marchent pareil. L'habitude est d'écrire les **mots-clés en MAJUSCULES** et les noms de tables et colonnes en minuscules, pour bien les distinguer.
:::

## La forme d'un CREATE TABLE

Voici la table `produit` de la base boutique, telle qu'elle est vraiment créée :

```sql
CREATE TABLE produit (
  id           INTEGER PRIMARY KEY,
  nom          VARCHAR(100) NOT NULL,
  prix         DECIMAL(8,2) NOT NULL CHECK (prix >= 0),
  stock        INTEGER      NOT NULL DEFAULT 0,
  categorie_id INTEGER      NOT NULL REFERENCES categorie(id)
);
```

Chaque ligne entre les parenthèses déclare une colonne : **nom**, puis **type**, puis des **contraintes** facultatives. Les lignes sont séparées par des virgules (pas de virgule après la dernière).

## Les types de colonnes

Le type dit quel genre de valeur la colonne contient.

| Type | Contenu | Exemple |
|---|---|---|
| `INTEGER` (ou `INT`) | nombre entier | `15`, `-3` |
| `DECIMAL(p,s)` (ou `NUMERIC`) | nombre décimal exact : `p` chiffres dont `s` après la virgule | `DECIMAL(8,2)` → jusqu'à `999999.99` |
| `REAL`, `DOUBLE PRECISION` | nombre à virgule flottante (approché) | `3.14159` |
| `VARCHAR(n)` | texte de **n caractères maximum** | `VARCHAR(50)` |
| `TEXT` | texte sans limite pratique | une description |
| `DATE` | une date, au format `AAAA-MM-JJ` | `'2025-09-03'` |
| `TIMESTAMP` | date et heure | `'2025-09-03 14:30:00'` |
| `BOOLEAN` | vrai ou faux | `TRUE`, `FALSE` |

:::info Pourquoi DECIMAL pour l'argent ?
Les nombres à virgule flottante (`REAL`, `double` en Java) sont stockés en binaire et ne peuvent pas représenter exactement `0.1`. Pour des montants, on veut des centimes exacts : PostgreSQL, MySQL et Oracle stockent un `DECIMAL` de façon exacte. En Java, l'équivalent est `BigDecimal`.
:::

### SQLite est (trop) souple sur les types

SQLite est particulier : il note le type que tu déclares, mais il est **très tolérant**. Par exemple, il accepte un texte dans une colonne `INTEGER` :

```sql
INSERT INTO produit (nom, prix, stock, categorie_id)
VALUES ('Tapis de souris', 9.90, 'beaucoup', 1);

SELECT nom, stock, typeof(stock), prix, typeof(prix) FROM produit WHERE id IN (1, 13);
```

| nom | stock | typeof(stock) | prix | typeof(prix) |
|---|---:|---|---:|---|
| Clavier mécanique | 15 | integer | 79.9 | real |
| Tapis de souris | beaucoup | text | 9.9 | real |

Deux surprises :

- le stock « beaucoup » est accepté ;
- `DECIMAL(8,2)` est stocké comme un `real` (un flottant) : `79.90` s'affiche `79.9`, et les calculs peuvent donner des arrondis bizarres (tu le verras avec [SUM](/cours/bases-de-donnees/02-sql/05-agregats)).

:::warning SQLite contre PostgreSQL / MySQL
PostgreSQL et MySQL (en mode strict) **refusent** `'beaucoup'` dans une colonne entière, et stockent `DECIMAL` exactement. Avec SQLite, tu peux obtenir le même contrôle en ajoutant `STRICT` à la fin de la table (types autorisés : `INTEGER`, `REAL`, `TEXT`, `BLOB`, `ANY`) :

```sql
CREATE TABLE test_strict (id INTEGER PRIMARY KEY, stock INTEGER NOT NULL) STRICT;
INSERT INTO test_strict (stock) VALUES ('beaucoup');
```

```text
cannot store TEXT value in INTEGER column test_strict.stock
```
:::

## Les contraintes

Une **contrainte** est une règle que le SGBD vérifie à **chaque** ajout ou modification. Si la règle n'est pas respectée, l'instruction est refusée. C'est ta meilleure protection contre les données fausses : même un programme bogué ne pourra pas les écrire.

| Contrainte | Effet |
|---|---|
| `PRIMARY KEY` | clé primaire : valeur unique et non vide |
| `NOT NULL` | la colonne doit toujours avoir une valeur |
| `UNIQUE` | deux lignes ne peuvent pas avoir la même valeur |
| `DEFAULT valeur` | valeur utilisée si on n'en donne pas |
| `CHECK (condition)` | la condition doit être vraie |
| `REFERENCES table(colonne)` | clé étrangère : la valeur doit exister dans l'autre table |

Voyons-les à l'œuvre sur la base boutique.

### NOT NULL

```sql
INSERT INTO produit (nom, categorie_id) VALUES ('Stylo', 1);
```

```text
NOT NULL constraint failed: produit.prix
```

Le prix est obligatoire. Le stock, lui, n'a pas été donné non plus, mais il a une valeur par défaut (`DEFAULT 0`) : pas d'erreur pour lui.

### UNIQUE

Deux catégories ne peuvent pas avoir le même nom :

```sql
INSERT INTO categorie (nom) VALUES ('Livres');
```

```text
UNIQUE constraint failed: categorie.nom
```

### CHECK

Un prix négatif est refusé :

```sql
INSERT INTO produit (nom, prix, categorie_id) VALUES ('Stylo', -2, 1);
```

```text
CHECK constraint failed: prix >= 0
```

### REFERENCES (clé étrangère)

`categorie_id INTEGER NOT NULL REFERENCES categorie(id)` veut dire : la valeur de `categorie_id` doit être l'`id` d'une catégorie qui existe.

Conséquence : on crée les tables **dans l'ordre**. `categorie` avant `produit`, `client` avant `commande`. Et on ne peut pas supprimer une table encore référencée :

```sql
DROP TABLE client;
```

```text
FOREIGN KEY constraint failed
```

:::warning SQLite : activer les clés étrangères
Pour des raisons historiques, SQLite **n'applique pas** les clés étrangères par défaut. Il faut lancer `PRAGMA foreign_keys = ON;` à chaque connexion. Les outils de ce site le font pour toi. PostgreSQL et MySQL (moteur InnoDB) les appliquent toujours.
:::

## Clé primaire composée et UNIQUE sur plusieurs colonnes

Quand une contrainte porte sur **plusieurs colonnes**, on l'écrit après les colonnes, sur sa propre ligne. C'est le cas de la table de liaison `ligne_commande` :

```sql
CREATE TABLE ligne_commande (
  commande_id   INTEGER      NOT NULL REFERENCES commande(id),
  produit_id    INTEGER      NOT NULL REFERENCES produit(id),
  quantite      INTEGER      NOT NULL CHECK (quantite > 0),
  prix_unitaire DECIMAL(8,2) NOT NULL,
  PRIMARY KEY (commande_id, produit_id)
);
```

Autre exemple : une table d'avis où chaque client ne peut noter un produit **qu'une fois** :

```sql
CREATE TABLE avis (
  id          INTEGER PRIMARY KEY,
  note        INTEGER NOT NULL CHECK (note BETWEEN 1 AND 5),
  commentaire TEXT,
  date_avis   DATE    NOT NULL DEFAULT CURRENT_DATE,
  client_id   INTEGER NOT NULL REFERENCES client(id),
  produit_id  INTEGER NOT NULL REFERENCES produit(id),
  UNIQUE (client_id, produit_id)
);
```

Léa (client 1) note le clavier (produit 1), puis essaie une deuxième fois :

```sql
INSERT INTO avis (note, commentaire, client_id, produit_id) VALUES (5, 'Super clavier !', 1, 1);
INSERT INTO avis (note, client_id, produit_id) VALUES (4, 1, 1);
```

```text
UNIQUE constraint failed: avis.client_id, avis.produit_id
```

## L'identifiant automatique

Tu n'as pas envie de choisir toi-même l'`id` de chaque nouveau client. Le SGBD peut le faire. La syntaxe change selon le SGBD :

| SGBD | Syntaxe |
|---|---|
| SQLite | `id INTEGER PRIMARY KEY` (automatique : prend le plus grand `id` + 1) |
| PostgreSQL | `id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY` (ou l'ancien `SERIAL`) |
| MySQL / MariaDB | `id INT AUTO_INCREMENT PRIMARY KEY` |

On en verra l'effet dans la leçon [INSERT](/cours/bases-de-donnees/02-sql/02-insert-update-delete).

## Modifier ou supprimer une table

```sql
-- Ajouter une colonne (les lignes existantes reçoivent NULL)
ALTER TABLE produit ADD COLUMN description TEXT;

-- Renommer une table
ALTER TABLE avis RENAME TO avis_produit;

-- Supprimer une table ET toutes ses données
DROP TABLE avis_produit;
```

Après le `ALTER TABLE … ADD COLUMN`, la colonne existe sur toutes les lignes, vide :

| id | nom | description |
|---:|---|---|
| 1 | Clavier mécanique | NULL |
| 2 | Souris sans fil | NULL |

:::danger DROP TABLE ne demande pas confirmation
`DROP TABLE` efface la table et **toutes** ses lignes, sans « Êtes-vous sûr ? » ni corbeille. Sur une vraie base, on vérifie deux fois le nom de la table, et on a une sauvegarde.
:::

:::tip Essayer dans l'atelier
Dans l'[atelier BDD](/outils/atelier-bdd), tu peux créer tes tables en tapant le SQL **ou** avec un formulaire (nom, type, clé primaire, NOT NULL, UNIQUE, clé étrangère). Le formulaire affiche le `CREATE TABLE` qu'il génère : c'est un bon moyen d'apprendre la syntaxe. Le MCD et le MLD se mettent à jour à chaque table.
:::

## QCM

:::quiz Teste-toi
? Dans SQLite, que se passe-t-il si on n'a **pas** lancé `PRAGMA foreign_keys = ON;` et qu'on insère une commande pour le client 42, qui n'existe pas ?
- [ ] Erreur `FOREIGN KEY constraint failed`
- [x] L'insertion est acceptée
- [ ] SQLite crée automatiquement le client 42
> Par défaut, SQLite n'applique pas les clés étrangères : la ligne est insérée. Il faut activer le pragma à chaque connexion (les outils du site le font).

? Dans une table SQLite **non STRICT**, on insère `'beaucoup'` dans une colonne `INTEGER`. Résultat ?
- [ ] Erreur de type
- [x] Accepté : la valeur est stockée comme texte
- [ ] La valeur est convertie en 0
> SQLite est tolérant sur les types. `STRICT`, PostgreSQL ou MySQL en mode strict refuseraient.

? Avec la table `produit` de la boutique (clés étrangères activées), quelles insertions sont **refusées** ? (plusieurs réponses)
- [x] `INSERT INTO produit (nom, prix, categorie_id) VALUES ('Stylo', -2, 1);`
- [x] `INSERT INTO produit (nom, categorie_id) VALUES ('Stylo', 1);`
- [ ] `INSERT INTO produit (nom, prix, categorie_id) VALUES ('Stylo', 1.5, 1);`
- [x] `INSERT INTO produit (nom, prix, categorie_id) VALUES ('Stylo', 1, 99);`
> Prix négatif : `CHECK`. Prix absent : `NOT NULL`. Catégorie 99 : clé étrangère. La troisième passe : le stock prend sa valeur par défaut, 0.

? Pourquoi préférer `DECIMAL` à `REAL` pour des montants en euros (PostgreSQL, MySQL) ?
- [ ] `DECIMAL` prend moins de place
- [x] `DECIMAL` stocke les décimales exactement, un flottant non
- [ ] `REAL` n'accepte pas les nombres négatifs
> Un flottant binaire ne représente pas exactement 0,1 ou 79,90. Attention : SQLite, lui, stocke quand même un `DECIMAL` comme un flottant.

? Dans quel ordre créer `categorie` et `produit` ?
- [x] `categorie` d'abord, car `produit` y fait référence
- [ ] `produit` d'abord, car c'est la plus grosse table
- [ ] Peu importe
> Une table référencée doit exister avant la table qui la référence. Pour supprimer, c'est l'ordre inverse.
:::

## Exercices

:::exercise
1. Écris le `CREATE TABLE` de la table `client` de la boutique : `id` (clé primaire), `nom` et `prenom` (texte, 50 caractères, obligatoires), `email` (100 caractères, obligatoire, unique), `ville` (50 caractères, facultative), `date_inscription` (date, obligatoire).
2. Écris le `CREATE TABLE` de `commande` : `id`, `date_commande` (obligatoire), `statut` (20 caractères, obligatoire, `'en cours'` par défaut), `client_id` (clé étrangère obligatoire vers `client`).
3. Ajoute à la question 2 une contrainte qui n'autorise que les statuts `'en cours'`, `'expédiée'`, `'livrée'` et `'annulée'`.
4. Dans quel ordre faut-il créer les cinq tables de la boutique ? Et dans quel ordre les supprimer ?
5. Dans la vraie table `produit`, rien n'empêche un stock négatif. Quelle contrainte ajouterais-tu ?
6. Crée (dans l'[atelier BDD](/outils/atelier-bdd)) les tables de la bibliothèque de la [leçon sur le MLD](/cours/bases-de-donnees/01-modeliser/03-mcd-vers-mld#exercices) et vérifie que le MCD dessiné correspond au tien.
:::

:::details Solutions
1. ```sql
   CREATE TABLE client (
     id               INTEGER PRIMARY KEY,
     nom              VARCHAR(50)  NOT NULL,
     prenom           VARCHAR(50)  NOT NULL,
     email            VARCHAR(100) NOT NULL UNIQUE,
     ville            VARCHAR(50),
     date_inscription DATE         NOT NULL
   );
   ```
2. et 3.
   ```sql
   CREATE TABLE commande (
     id            INTEGER PRIMARY KEY,
     date_commande DATE        NOT NULL,
     statut        VARCHAR(20) NOT NULL DEFAULT 'en cours'
                   CHECK (statut IN ('en cours', 'expédiée', 'livrée', 'annulée')),
     client_id     INTEGER     NOT NULL REFERENCES client(id)
   );
   ```
4. Création : `client` et `categorie` (elles ne référencent personne), puis `produit` (→ categorie) et `commande` (→ client), enfin `ligne_commande` (→ commande et produit). Suppression : **l'ordre inverse** (`ligne_commande` d'abord, `client` et `categorie` en dernier).
5. `stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0)`.
6. Par exemple :
   ```sql
   CREATE TABLE livre (isbn VARCHAR(13) PRIMARY KEY, titre VARCHAR(200) NOT NULL, annee INTEGER);
   CREATE TABLE auteur (id INTEGER PRIMARY KEY, nom VARCHAR(50) NOT NULL, prenom VARCHAR(50));
   CREATE TABLE ecrire (
     isbn      VARCHAR(13) NOT NULL REFERENCES livre(isbn),
     auteur_id INTEGER     NOT NULL REFERENCES auteur(id),
     PRIMARY KEY (isbn, auteur_id)
   );
   CREATE TABLE exemplaire (
     num_inventaire INTEGER PRIMARY KEY,
     etat           VARCHAR(20),
     isbn           VARCHAR(13) NOT NULL REFERENCES livre(isbn)
   );
   CREATE TABLE adherent (num_adherent INTEGER PRIMARY KEY, nom VARCHAR(50) NOT NULL, email VARCHAR(100) UNIQUE);
   CREATE TABLE emprunt (
     id             INTEGER PRIMARY KEY,
     date_emprunt   DATE    NOT NULL,
     date_retour    DATE,
     num_adherent   INTEGER NOT NULL REFERENCES adherent(num_adherent),
     num_inventaire INTEGER NOT NULL REFERENCES exemplaire(num_inventaire)
   );
   ```
   L'atelier doit afficher : ECRIRE en association n,n entre LIVRE et AUTEUR, et des associations 1,1 — 0,n pour les clés étrangères.
:::
