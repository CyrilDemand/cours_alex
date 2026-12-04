## Pourquoi une base de données ?

Imagine une petite boutique en ligne. Elle vend des claviers, des livres et des jeux vidéo. Chaque jour, des clients s'inscrivent et passent des commandes.

Au début, tout tient dans un tableur : une feuille « Clients », une feuille « Commandes ». Puis les ennuis arrivent :

- deux vendeurs modifient le fichier en même temps, et l'un écrase le travail de l'autre ;
- un client change d'adresse e-mail, et il faut la corriger dans 15 cellules ;
- quelqu'un tape « Lyon » dans une cellule et « lyon » dans une autre ;
- le site web doit afficher les commandes d'un client **en direct**, mais il ne sait pas lire un fichier Excel ouvert sur un poste.

Une **base de données** règle tous ces problèmes.

:::definition Base de données
Une **base de données** (BDD) est un ensemble de données **organisées** et **reliées entre elles**, stockées de façon à être retrouvées, modifiées et partagées facilement par plusieurs programmes et plusieurs personnes.
:::

## Le SGBD : le logiciel qui garde la base

Tu ne lis jamais les fichiers d'une base toi-même. Tu passes par un logiciel spécialisé.

:::definition SGBD
Un **SGBD** (Système de Gestion de Base de Données) est le logiciel qui stocke les données sur le disque et répond aux demandes des programmes. Il vérifie les règles (pas deux clients avec le même e-mail…), gère les accès simultanés et protège les données en cas de panne.
:::

Les SGBD que tu croiseras le plus :

| SGBD | Type | Où on le trouve |
|---|---|---|
| **PostgreSQL** | serveur, libre | applications web, entreprises |
| **MySQL** / **MariaDB** | serveur, libre | sites web (WordPress…), hébergeurs |
| **Oracle**, **SQL Server** | serveur, payant | grandes entreprises, banques |
| **SQLite** | un simple fichier, pas de serveur | téléphones, navigateurs, applis de bureau |

Tous parlent le même langage : **SQL** (*Structured Query Language*, langage de requêtes structuré). Chaque SGBD a quelques variantes, mais l'essentiel de ce que tu vas apprendre marche partout.

:::info SQLite dans ton navigateur
Les exemples de ce cours utilisent **SQLite**. C'est le SGBD le plus installé au monde : il y en a un dans chaque smartphone. Sur ce site, SQLite tourne directement **dans ton navigateur** (compilé en WebAssembly) : tu peux tester toutes les requêtes dans l'[entraînement SQL](/outils/entrainement-sql) sans rien installer.
:::

## Table, ligne, colonne

Dans une base **relationnelle** (le type le plus courant), les données sont rangées dans des **tables**. Voici la table `client` de notre boutique :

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

:::definition Table, ligne, colonne
- Une **table** regroupe des informations sur un même type de chose : des clients, des produits, des commandes.
- Une **colonne** (ou *attribut*, ou *champ*) est une information précise : le nom, la ville. Toutes les valeurs d'une colonne ont le même **type** (texte, nombre, date…).
- Une **ligne** (ou *enregistrement*, ou *tuple*) décrit **une** chose : un client précis.
:::

La table `client` a donc **6 colonnes** et **8 lignes**.

Remarque la ville de Manon Durand : `NULL`. Ce n'est pas le texte « NULL ». C'est une valeur spéciale qui veut dire **« on ne sait pas »**. Elle n'a pas donné sa ville. On reviendra sur ce piège dans la leçon sur [SELECT](/cours/bases-de-donnees/02-sql/03-select).

## La clé primaire : identifier chaque ligne

Deux clients peuvent s'appeler « Martin Léa ». Deux clients peuvent habiter Lyon. Comment la base fait-elle la différence ?

Chaque ligne reçoit un **identifiant unique** : la colonne `id`.

:::definition Clé primaire
La **clé primaire** (*primary key*, PK) est la colonne (ou le groupe de colonnes) dont la valeur identifie **une seule** ligne de la table. Elle est **unique** et **jamais vide** (jamais `NULL`). Le SGBD refuse toute ligne qui ne respecte pas ça.
:::

Si tu essaies d'ajouter un deuxième client avec l'`id` 1, SQLite refuse :

```sql
INSERT INTO client (id, nom, prenom, email, ville, date_inscription)
VALUES (1, 'Moreau', 'Emma', 'emma.moreau@mail.fr', 'Nantes', '2025-11-30');
```

```text
UNIQUE constraint failed: client.id
```

:::tip Pourquoi pas l'e-mail comme clé primaire ?
L'e-mail est unique, mais il **peut changer**. Une clé primaire ne doit jamais changer, car d'autres tables y font référence. On préfère un numéro sans signification (`1`, `2`, `3`…), donné automatiquement par la base. On parle de **clé artificielle** (ou *surrogate key*).
:::

## Les tables sont reliées

La boutique a cinq tables. Voici la table `commande` :

| id | date_commande | statut | client_id |
|---:|---|---|---:|
| 1 | 2025-09-03 | livrée | 1 |
| 2 | 2025-09-10 | livrée | 2 |
| 3 | 2025-09-15 | livrée | 1 |
| 4 | 2025-10-02 | livrée | 3 |
| 5 | 2025-10-05 | annulée | 4 |
| 6 | 2025-10-20 | livrée | 5 |
| 7 | 2025-11-02 | expédiée | 2 |
| 8 | 2025-11-08 | expédiée | 6 |
| 9 | 2025-11-15 | en cours | 1 |
| 10 | 2025-11-20 | en cours | 7 |
| 11 | 2025-11-22 | en cours | 3 |
| 12 | 2025-11-25 | en cours | 5 |

La commande n° 3 ne recopie pas le nom ni l'e-mail du client. Elle contient seulement `client_id = 1`. Pour savoir qui l'a passée, on va chercher la ligne `id = 1` dans `client` : c'est Léa Martin.

:::definition Clé étrangère
Une **clé étrangère** (*foreign key*, FK) est une colonne qui contient la clé primaire d'une **autre** table. Elle crée le lien entre les deux tables. Ici, `commande.client_id` fait référence à `client.id`.
:::

C'est tout l'intérêt du modèle **relationnel** : chaque information est écrite **une seule fois**, et les tables se font référence. Si Léa change d'e-mail, on modifie une seule cellule.

La base refuse aussi un lien vers un client qui n'existe pas :

```sql
INSERT INTO commande (id, date_commande, statut, client_id)
VALUES (13, '2025-12-01', 'en cours', 42);
```

```text
FOREIGN KEY constraint failed
```

## La base « boutique » en entier

Tout le cours utilise cette même base. Garde ce résumé sous la main.

| Table | Contenu | Lignes | Clé primaire | Clés étrangères |
|---|---|---:|---|---|
| `client` | les clients inscrits | 8 | `id` | — |
| `categorie` | Informatique, Livres, Jeux vidéo, Musique | 4 | `id` | — |
| `produit` | les articles en vente (nom, prix, stock) | 12 | `id` | `categorie_id` → `categorie` |
| `commande` | une commande d'un client à une date | 12 | `id` | `client_id` → `client` |
| `ligne_commande` | quel produit, en quelle quantité, dans quelle commande | 21 | (`commande_id`, `produit_id`) | `commande_id` → `commande`, `produit_id` → `produit` |

Remarque la clé primaire de `ligne_commande` : elle est formée de **deux** colonnes. Une commande contient plusieurs produits, un produit apparaît dans plusieurs commandes, mais le couple (commande, produit) n'apparaît qu'une fois. On parle de **clé primaire composée**.

:::tip Voir la base en vrai
- Dans l'[entraînement SQL](/outils/entrainement-sql), le niveau 1 « La petite boutique » charge exactement cette base. Tu peux y taper `SELECT * FROM client;`.
- Dans l'[atelier BDD](/outils/atelier-bdd), charge l'exemple « boutique » : le schéma des tables et le modèle conceptuel se dessinent tout seuls.
:::

## La suite du cours

Avant d'écrire la moindre requête, il faut **décider quelles tables créer**. C'est la **modélisation** :

1. le [modèle conceptuel (MCD)](/cours/bases-de-donnees/01-modeliser/02-mcd) : un dessin des données, sans parler de tables ;
2. le [modèle relationnel (MLD)](/cours/bases-de-donnees/01-modeliser/03-mcd-vers-mld) : la traduction en tables et clés ;
3. la [normalisation](/cours/bases-de-donnees/01-modeliser/04-normalisation) : vérifier qu'aucune donnée n'est en double.

Ensuite, le chapitre [SQL](/cours/bases-de-donnees/02-sql/01-create-table) t'apprend à créer, remplir et interroger les tables.

## QCM

:::quiz Teste-toi
? Qu'est-ce qu'un SGBD ?
- [ ] Un fichier tableur partagé sur un serveur
- [x] Le logiciel qui stocke les données, applique les règles et répond aux requêtes
- [ ] Le langage utilisé pour interroger une base
- [ ] Une table qui contient toutes les autres
> Le SGBD (PostgreSQL, MySQL, SQLite…) gère la base. Le langage pour lui parler, c'est SQL.

? Dans la table `client`, la ville de Manon Durand vaut `NULL`. Que signifie cette valeur ?
- [ ] Le texte « NULL »
- [ ] La chaîne vide `''`
- [x] La valeur est inconnue (non renseignée)
- [ ] Le nombre 0
> `NULL` n'est ni un texte, ni une chaîne vide, ni zéro : c'est l'absence de valeur connue.

? Quelles propriétés une clé primaire doit-elle respecter ? (plusieurs réponses)
- [x] Sa valeur est unique dans la table
- [x] Elle n'est jamais `NULL`
- [ ] Ce doit être une adresse e-mail
- [ ] Elle doit changer quand le client déménage
> Unique et jamais vide. Elle doit aussi rester stable : on préfère un numéro sans signification à un e-mail, qui peut changer.

? Que contient la colonne `commande.client_id` ?
- [ ] Le nom et le prénom du client, recopiés
- [x] La clé primaire (`id`) d'un client existant
- [ ] Le nombre de commandes du client
> C'est une clé étrangère : elle pointe vers `client.id`. La base refuse une valeur qui ne correspond à aucun client.

? La clé primaire de `ligne_commande` est (`commande_id`, `produit_id`). Laquelle de ces paires de lignes est autorisée ?
- [ ] `(4, 10)` et `(4, 10)`
- [x] `(4, 10)` et `(8, 10)`
- [ ] Aucune : une clé primaire ne peut pas avoir deux colonnes
> Une clé primaire composée interdit seulement deux fois le **même couple**. Le même produit peut apparaître dans deux commandes différentes.
:::

## Exercices

:::exercise
1. Dans la table `produit`, que représente une ligne ? Et une colonne ?
2. Quelle est la clé primaire de la table `commande` ? Quelle est sa clé étrangère, et vers quelle table pointe-t-elle ?
3. Qui a passé la commande n° 8 ? Utilise les deux tableaux de la leçon.
4. Pourquoi ne pas utiliser le **nom** du client comme clé primaire ?
5. Dans la table `ligne_commande`, la clé primaire est (`commande_id`, `produit_id`). Peut-on avoir deux lignes `(4, 10)` ? Deux lignes `(4, 10)` et `(8, 10)` ?
6. Un client nommé Jules Leroy apparaît dans `client`, mais dans aucune ligne de `commande`. Est-ce un problème pour la base ?
:::

:::details Solutions
1. Une ligne = **un** produit précis (par exemple le clavier mécanique). Une colonne = une information sur tous les produits (le prix, le stock…).
2. Clé primaire : `id`. Clé étrangère : `client_id`, qui pointe vers `client.id`.
3. La commande 8 a `client_id = 6`. Dans `client`, l'`id` 6 est **Lucas Petit**, de Lille.
4. Deux clients peuvent avoir le même nom (homonymes), et un nom peut changer (mariage, faute de frappe). Une clé primaire doit être unique et stable.
5. Deux lignes `(4, 10)` : **non**, le couple serait en double. `(4, 10)` et `(8, 10)` : **oui**, ce sont deux couples différents (le même produit dans deux commandes).
6. Non. Un client peut exister sans avoir encore commandé. C'est la clé étrangère de `commande` qui doit pointer vers un client existant, pas l'inverse.
:::
