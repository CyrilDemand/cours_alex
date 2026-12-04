## Du dessin aux tables

Le [MCD](/cours/bases-de-donnees/01-modeliser/02-mcd) décrit le monde réel avec des entités et des associations. Mais un SGBD relationnel ne connaît que des **tables**. Il faut traduire.

Bonne nouvelle : la traduction est **mécanique**. Quatre règles suffisent dans presque tous les cas. Le résultat s'appelle le **MLD** (modèle logique des données), ou **schéma relationnel**.

## La notation du MLD

On écrit une ligne par table :

- le nom de la table, puis ses colonnes entre parenthèses ;
- la clé primaire est <u>soulignée</u> ;
- une clé étrangère est précédée d'un `#`.

Exemple : commande (<u>id</u>, date_commande, statut, #client_id)

Se lit : « la table `commande` a pour clé primaire `id`, et `client_id` est une clé étrangère (vers `client`). »

:::info Pas de souligné au clavier ?
Dans un fichier texte, on remplace souvent le souligné par des majuscules ou par `PK`. L'important est que la clé primaire soit repérable.
:::

## Règle 1 : une entité devient une table

Chaque entité devient une table. Ses propriétés deviennent des colonnes. Son identifiant devient la **clé primaire**.

Résultat pour la boutique :

- client (<u>id</u>, nom, prenom, email, ville, date_inscription)
- commande (<u>id</u>, date_commande, statut)
- produit (<u>id</u>, nom, prix, stock)
- categorie (<u>id</u>, nom)

Il manque encore les liens. C'est le rôle des règles suivantes.

## Règle 2 : un lien « 1,1 — n » devient une clé étrangère

Regarde l'association PASSER :

```text
CLIENT ──0,n── ( PASSER ) ──1,1── COMMANDE
```

Une commande a **un seul** client (1,1). Il suffit donc d'ajouter **une colonne** dans `commande` pour noter ce client : c'est la clé étrangère `client_id`.

:::definition Règle de la clé étrangère
Pour une association avec **1,1** (ou 0,1) d'un côté et **0,n** (ou 1,n) de l'autre : on ajoute dans la table du côté **1,1** une clé étrangère vers la table de l'autre côté. L'association disparaît.
:::

L'astuce pour ne pas se tromper : la clé étrangère va du côté où le **maximum vaut 1**. Une commande pointe vers **son** client. L'inverse est impossible : un client a plusieurs commandes, on ne peut pas toutes les mettre dans une seule colonne.

Même règle pour APPARTENIR (un produit a 1,1 catégorie) :

- commande (<u>id</u>, date_commande, statut, #client_id)
- produit (<u>id</u>, nom, prix, stock, #categorie_id)

### Et si le minimum vaut 0 ?

Avec **0,1** au lieu de 1,1, le lien est facultatif : la clé étrangère peut être vide (`NULL`).

Exemple dans la base du [niveau 2 de l'entraînement](/outils/entrainement-sql) : un employé a 0 ou 1 manager, et le manager est lui-même un employé. C'est une association **réflexive** (une entité reliée à elle-même) :

- employe (<u>id</u>, nom, prenom, poste, salaire, #departement_id, #manager_id)

Le grand patron n'a pas de manager : son `manager_id` vaut `NULL`.

## Règle 3 : un lien « n — n » devient une table de liaison

Regarde CONTENIR :

```text
COMMANDE ──1,n── ( CONTENIR ) ──0,n── PRODUIT
                   quantite
                   prix_unitaire
```

Une commande contient **plusieurs** produits, un produit est dans **plusieurs** commandes. Impossible de mettre une seule clé étrangère d'un côté ou de l'autre. On crée une **nouvelle table**.

:::definition Table de liaison
Pour une association avec un maximum **n des deux côtés**, on crée une **table de liaison** (ou *table d'association*). Elle contient une clé étrangère vers chaque table reliée. Sa clé primaire est formée de **ces clés étrangères**. Les propriétés de l'association deviennent ses colonnes.
:::

- ligne_commande (<u>#commande_id, #produit_id</u>, quantite, prix_unitaire)

Chaque ligne de cette table dit : « dans telle commande, il y a tel produit, en telle quantité, à tel prix ». Voici les lignes de la commande n° 4 :

| commande_id | produit_id | quantite | prix_unitaire |
|---:|---:|---:|---:|
| 4 | 4 | 2 | 12.5 |
| 4 | 10 | 1 | 49.99 |
| 4 | 12 | 1 | 29.99 |

La commande 4 contient donc 2 clés USB (produit 4), 1 Pixel Quest (produit 10) et 1 Mystère au manoir (produit 12).

:::note Pourquoi stocker prix_unitaire ?
Le prix est déjà dans `produit`. Mais il peut changer demain (soldes, hausse). La commande doit garder le prix **payé ce jour-là**. Ce n'est donc pas un doublon : c'est une autre information.
:::

## Règle 4 : un lien « 1,1 — 0,1 »

Plus rare : un lien un-pour-un. Par exemple, un employé a 0 ou 1 badge, et un badge appartient à exactement 1 employé.

On met la clé étrangère dans la table du côté **1,1** (le badge), et on la déclare **unique** pour empêcher deux badges d'avoir le même employé :

- badge (<u>id</u>, date_emission, #employe_id) avec `employe_id` unique

## Le MLD complet de la boutique

- client (<u>id</u>, nom, prenom, email, ville, date_inscription)
- categorie (<u>id</u>, nom)
- produit (<u>id</u>, nom, prix, stock, #categorie_id)
- commande (<u>id</u>, date_commande, statut, #client_id)
- ligne_commande (<u>#commande_id, #produit_id</u>, quantite, prix_unitaire)

On le dessine souvent avec une boîte par table et une flèche de chaque clé étrangère vers la clé primaire visée :

```text
┌─────────────────────┐     ┌──────────────────┐     ┌───────────────────┐     ┌──────────────────┐
│ client              │     │ commande         │     │ ligne_commande    │     │ produit          │
├─────────────────────┤     ├──────────────────┤     ├───────────────────┤     ├──────────────────┤
│ PK id               │◄─┐  │ PK id            │◄────┤ PK FK commande_id │  ┌─►│ PK id            │
│    nom              │  │  │    date_commande │     │ PK FK produit_id  ├──┘  │    nom           │
│    prenom           │  │  │    statut        │     │    quantite       │     │    prix          │
│    email            │  └──┤ FK client_id     │     │    prix_unitaire  │     │    stock         │
│    ville            │     └──────────────────┘     └───────────────────┘  ┌──┤ FK categorie_id  │
│    date_inscription │                                                     │  └──────────────────┘
└─────────────────────┘                              ┌───────────────────┐  │
                                                     │ categorie         │  │
                                                     ├───────────────────┤  │
                                                     │ PK id             │◄─┘
                                                     │    nom            │
                                                     └───────────────────┘

```

:::tip Vérifier dans l'atelier
L'[atelier BDD](/outils/atelier-bdd) affiche côte à côte le MCD et le MLD de ta base, avec cette notation texte. Crée une table `commande` avec une clé étrangère vers `client` : la flèche et l'association apparaissent aussitôt.
:::

## Du MLD au code SQL

La dernière étape (le **MPD**, modèle physique) traduit chaque ligne du MLD en `CREATE TABLE`. Voici le code réel de la base boutique pour deux tables :

```sql
CREATE TABLE commande (
  id            INTEGER PRIMARY KEY,
  date_commande DATE        NOT NULL,
  statut        VARCHAR(20) NOT NULL DEFAULT 'en cours',
  client_id     INTEGER     NOT NULL REFERENCES client(id)
);

CREATE TABLE ligne_commande (
  commande_id   INTEGER      NOT NULL REFERENCES commande(id),
  produit_id    INTEGER      NOT NULL REFERENCES produit(id),
  quantite      INTEGER      NOT NULL CHECK (quantite > 0),
  prix_unitaire DECIMAL(8,2) NOT NULL,
  PRIMARY KEY (commande_id, produit_id)
);
```

Tu reconnais les règles : `client_id` (règle 2), la clé primaire composée de `ligne_commande` (règle 3). Le `NOT NULL` sur `client_id` traduit le minimum **1** de « 1,1 ». Le détail de chaque mot-clé est dans la leçon [CREATE TABLE](/cours/bases-de-donnees/02-sql/01-create-table).

## Résumé des règles

| Dans le MCD | Dans le MLD |
|---|---|
| Entité | Table ; identifiant → clé primaire |
| Association **1,1 — x,n** | Clé étrangère dans la table côté 1,1, `NOT NULL` |
| Association **0,1 — x,n** | Clé étrangère dans la table côté 0,1, peut être `NULL` |
| Association **x,n — x,n** | Table de liaison : PK = les deux clés étrangères, + propriétés de l'association |
| Association **1,1 — 0,1** | Clé étrangère `UNIQUE` dans la table côté 1,1 |

## QCM

:::quiz Teste-toi
? Association « COMMANDE 1,1 — PASSER — 0,n CLIENT ». Que devient-elle dans le MLD ?
- [x] Une clé étrangère `client_id` dans la table `commande`
- [ ] Une clé étrangère `commande_id` dans la table `client`
- [ ] Une table de liaison `passer`
> La clé étrangère va du côté où le maximum vaut 1 : une commande pointe vers **son** client. Un client a plusieurs commandes, une seule colonne ne suffirait pas.

? Une association avec un maximum **n des deux côtés** devient :
- [ ] Une clé étrangère dans la plus grosse des deux tables
- [x] Une table de liaison dont la clé primaire est formée des deux clés étrangères
- [ ] Deux clés étrangères, une dans chaque table
> Ni l'une ni l'autre table ne peut stocker « plusieurs » valeurs dans une colonne : on crée une table à part, comme `ligne_commande`.

? Dans la notation commande (<u>id</u>, date_commande, statut, #client_id), que signifie le `#` ?
- [ ] La colonne est la clé primaire
- [x] La colonne est une clé étrangère
- [ ] La colonne est un nombre
> La clé primaire est soulignée ; le `#` marque une clé étrangère.

? Quelles colonnes de `ligne_commande` sont des clés étrangères ? (plusieurs réponses)
- [x] `commande_id`
- [x] `produit_id`
- [ ] `quantite`
- [ ] `prix_unitaire`
> Les deux clés étrangères forment ensemble la clé primaire. `quantite` et `prix_unitaire` sont les propriétés de l'association CONTENIR.

? Un employé a **0,1** manager. Comment se traduit le minimum 0 ?
- [ ] On ne crée pas de clé étrangère
- [x] La clé étrangère `manager_id` peut valoir `NULL`
- [ ] On crée une table de liaison
> 0,1 = lien facultatif : clé étrangère sans `NOT NULL`. Le PDG a un `manager_id` à `NULL`.
:::

## Exercices

:::exercise
1. Traduis en MLD le MCD de la bibliothèque (solution de l'exercice de la [leçon précédente](/cours/bases-de-donnees/01-modeliser/02-mcd#exercices)) :
   - LIVRE (<u>isbn</u>, titre, annee), AUTEUR (<u>id_auteur</u>, nom, prenom), EXEMPLAIRE (<u>num_inventaire</u>, etat), ADHERENT (<u>num_adherent</u>, nom, email) ;
   - ECRIRE : LIVRE 1,n — AUTEUR 1,n ;
   - CORRESPONDRE : EXEMPLAIRE 1,1 — LIVRE 0,n ;
   - EMPRUNTER : ADHERENT 0,n — EXEMPLAIRE 0,n, avec date_emprunt et date_retour.
2. Pour EMPRUNTER, la clé primaire (`num_adherent`, `num_inventaire`) pose un problème. Lequel ? Propose une correction.
3. Dans la boutique, on veut noter pour chaque client **une** adresse de livraison préférée parmi ses adresses. Un client a 0 ou plusieurs adresses ; une adresse appartient à un seul client. Écris les tables.
4. Un élève propose : client (<u>id</u>, nom, prenom, email, ville, date_inscription, #commande_id). Qu'est-ce qui ne va pas ?
:::

:::details Solutions
1. MLD de la bibliothèque :
   - livre (<u>isbn</u>, titre, annee)
   - auteur (<u>id</u>, nom, prenom)
   - ecrire (<u>#isbn, #auteur_id</u>) — table de liaison (n,n)
   - exemplaire (<u>num_inventaire</u>, etat, #isbn) — clé étrangère côté 1,1, `NOT NULL`
   - adherent (<u>num_adherent</u>, nom, email)
   - emprunt (<u>#num_adherent, #num_inventaire</u>, date_emprunt, date_retour) — table de liaison avec les propriétés
2. Avec cette clé, un adhérent ne peut emprunter **qu'une seule fois** le même exemplaire dans toute sa vie ! Correction : ajouter `date_emprunt` à la clé primaire (<u>#num_adherent, #num_inventaire, date_emprunt</u>), ou donner à l'emprunt son propre identifiant : emprunt (<u>id</u>, date_emprunt, date_retour, #num_adherent, #num_inventaire).
3. adresse (<u>id</u>, rue, code_postal, ville, #client_id) et client (<u>id</u>, nom, …, #adresse_preferee_id). `client_id` est `NOT NULL` (une adresse a 1,1 client) ; `adresse_preferee_id` peut être `NULL` (0,1 : un client n'a pas forcément d'adresse).
4. Un client a **plusieurs** commandes : une seule colonne `commande_id` ne peut en noter qu'une. La clé étrangère doit aller de l'autre côté, dans `commande` (côté 1,1) : commande (<u>id</u>, …, #client_id).
:::
