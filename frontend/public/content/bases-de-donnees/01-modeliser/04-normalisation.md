## Le grand tableau qui pose problème

Avant d'avoir une vraie base, la boutique notait tout dans **un seul** tableau. Une ligne par produit commandé. En voici un extrait (4 commandes sur 12) :

| num_cde | date | client | email | ville | produit | categorie | qte | prix |
|---:|---|---|---|---|---|---|---:|---:|
| 1 | 2025-09-03 | Martin Léa | lea.martin@mail.fr | Lyon | Clavier mécanique | Informatique | 1 | 79.9 |
| 1 | 2025-09-03 | Martin Léa | lea.martin@mail.fr | Lyon | Souris sans fil | Informatique | 1 | 24.9 |
| 3 | 2025-09-15 | Martin Léa | lea.martin@mail.fr | Lyon | Écran 27 pouces | Informatique | 1 | 249 |
| 4 | 2025-10-02 | Dubois Chloé | chloe.dubois@mail.fr | Lyon | Clé USB 64 Go | Informatique | 2 | 12.5 |
| 4 | 2025-10-02 | Dubois Chloé | chloe.dubois@mail.fr | Lyon | Pixel Quest | Jeux vidéo | 1 | 49.99 |
| 4 | 2025-10-02 | Dubois Chloé | chloe.dubois@mail.fr | Lyon | Mystère au manoir | Jeux vidéo | 1 | 29.99 |
| 9 | 2025-11-15 | Martin Léa | lea.martin@mail.fr | Lyon | Casque audio | Informatique | 1 | 59 |
| 9 | 2025-11-15 | Martin Léa | lea.martin@mail.fr | Lyon | Le Petit Prince | Livres | 1 | 7.5 |

(Ce tableau a été produit par une vraie requête sur la base boutique, qui recolle les cinq tables. Tu sauras l'écrire après la leçon sur les [jointures](/cours/bases-de-donnees/02-sql/04-jointures).)

Il est facile à lire. Mais il est plein de **redondance** : l'e-mail de Léa Martin est écrit **5 fois** sur 8 lignes, la date de la commande 4 est écrite 3 fois, « Informatique » 5 fois.

:::definition Redondance
Une **redondance** est une information écrite plusieurs fois dans la base. Ce n'est pas seulement de la place perdue : c'est une source d'**incohérences**.
:::

## Les trois anomalies

La redondance provoque trois types de bugs, appelés **anomalies** :

| Anomalie | Exemple dans le grand tableau |
|---|---|
| **De modification** | Léa change d'e-mail. Il faut corriger 5 lignes. Si on en oublie une, la base contient deux e-mails différents pour Léa : lequel est le bon ? |
| **D'insertion** | Un nouveau client s'inscrit, mais n'a rien commandé. Impossible de l'ajouter : il faudrait une ligne sans commande ni produit. Même problème pour un nouveau produit jamais vendu. |
| **De suppression** | On supprime la commande 4 (annulée). Les 3 lignes disparaissent. Dans cet extrait, c'était la seule trace du produit « Pixel Quest » et de la cliente Chloé Dubois : la boutique les « oublie ». |

La **normalisation** est une méthode pour découper ce tableau en plusieurs tables, de façon à ce que **chaque information soit écrite une seule fois**. On vérifie trois règles successives, appelées **formes normales** : 1FN, 2FN, 3FN.

:::info MCD bien fait = base normalisée
Si tu as fait un bon [MCD](/cours/bases-de-donnees/01-modeliser/02-mcd) et appliqué les [règles de passage](/cours/bases-de-donnees/01-modeliser/03-mcd-vers-mld), ta base est normalement déjà en 3FN. La normalisation sert surtout à **vérifier** un modèle, ou à réparer une base existante (un vieux fichier Excel, une table mal conçue).
:::

## La dépendance fonctionnelle

Les formes normales reposent sur une seule idée.

:::definition Dépendance fonctionnelle
On dit que **B dépend de A** (et on écrit **A → B**) quand connaître A suffit pour connaître B, sans hésitation possible.
:::

Dans le grand tableau :

- `num_cde → date` : la commande n° 4 a toujours la date 2025-10-02 ;
- `email → client` et `email → ville` : un e-mail correspond à un seul client ;
- `produit → categorie` : « Pixel Quest » est toujours dans « Jeux vidéo » ;
- `(num_cde, produit) → qte` : il faut **les deux** pour connaître la quantité ;
- mais **pas** `client → produit` : Léa a acheté plusieurs produits.

## Première forme normale (1FN)

:::definition 1FN
Une table est en **première forme normale** si :
1. elle a une clé primaire ;
2. chaque case contient **une seule valeur** (valeur *atomique*), pas une liste ;
3. il n'y a pas de colonnes répétées (`produit1`, `produit2`, `produit3`…).
:::

Version **pas en 1FN** du tableau (une ligne par commande) :

| num_cde | client | produits |
|---:|---|---|
| 1 | Martin Léa | Clavier mécanique, Souris sans fil |
| 4 | Dubois Chloé | Clé USB 64 Go, Pixel Quest, Mystère au manoir |

Pourquoi c'est un problème : comment trouver toutes les commandes qui contiennent « Pixel Quest » ? Il faudrait découper le texte. Comment noter la quantité de chaque produit ? Impossible proprement.

**Correction** : une ligne par (commande, produit). C'est exactement le grand tableau du début. Sa clé primaire est le couple **(num_cde, produit)**. Il est en 1FN… mais toujours plein de redondance.

:::warning Les colonnes numérotées
`telephone1`, `telephone2`, `telephone3` : c'est aussi une liste déguisée. Que fais-tu au 4ᵉ numéro ? On crée plutôt une table `telephone (id, numero, #client_id)`.
:::

## Deuxième forme normale (2FN)

:::definition 2FN
Une table est en **deuxième forme normale** si elle est en 1FN et que chaque colonne qui n'est pas dans la clé dépend de **toute** la clé primaire, pas d'une partie seulement.
:::

La 2FN ne concerne que les tables à **clé composée** (plusieurs colonnes). Notre clé est (num_cde, produit). Regardons chaque colonne :

| Colonne | Dépend de… | Toute la clé ? |
|---|---|:---:|
| qte | (num_cde, produit) | oui |
| prix | (num_cde, produit) — le prix payé dans cette commande | oui |
| date, client, email, ville | num_cde seulement | **non** |
| categorie | produit seulement | **non** |

**Correction** : on sort chaque groupe dans sa propre table, avec la partie de clé dont il dépend.

- commande (<u>num_cde</u>, date, client, email, ville)
- produit (<u>produit</u>, categorie)
- ligne_commande (<u>#num_cde, #produit</u>, qte, prix)

La date de la commande 4 n'est plus écrite qu'une fois. On peut ajouter un produit jamais vendu.

## Troisième forme normale (3FN)

:::definition 3FN
Une table est en **troisième forme normale** si elle est en 2FN et qu'aucune colonne hors clé ne dépend d'une **autre colonne hors clé**. (Pas de dépendance « en cascade », dite *transitive*.)
:::

Regarde la table `commande` obtenue :

| num_cde | date | client | email | ville |
|---:|---|---|---|---|
| 1 | 2025-09-03 | Martin Léa | lea.martin@mail.fr | Lyon |
| 3 | 2025-09-15 | Martin Léa | lea.martin@mail.fr | Lyon |
| 9 | 2025-11-15 | Martin Léa | lea.martin@mail.fr | Lyon |

`email` et `ville` ne dépendent pas vraiment de la commande : ils dépendent du **client**. On a `num_cde → client → email`. C'est une dépendance transitive : Léa est encore répétée 3 fois.

**Correction** : on sort le client dans sa propre table, et la commande garde seulement une clé étrangère.

- client (<u>id</u>, nom, prenom, email, ville)
- commande (<u>id</u>, date_commande, #client_id)

Même raisonnement pour `produit (produit, categorie)` : si la catégorie avait d'autres informations (une description, un taux de TVA), on la sortirait dans une table `categorie`. C'est ce que fait la vraie base.

:::tip Le moyen mnémotechnique
Chaque colonne hors clé doit dépendre « **de la clé, de toute la clé, et de rien d'autre que la clé** ».
- de la clé : 1FN (il y a une clé, une valeur par case) ;
- de toute la clé : 2FN ;
- de rien d'autre que la clé : 3FN.
:::

## Le résultat

On retombe exactement sur les cinq tables de la base boutique :

- client (<u>id</u>, nom, prenom, email, ville, date_inscription)
- categorie (<u>id</u>, nom)
- produit (<u>id</u>, nom, prix, stock, #categorie_id)
- commande (<u>id</u>, date_commande, statut, #client_id)
- ligne_commande (<u>#commande_id, #produit_id</u>, quantite, prix_unitaire)

Chaque information est écrite une seule fois. Pour réafficher le grand tableau, on n'a pas besoin de le stocker : une requête avec des [jointures](/cours/bases-de-donnees/02-sql/04-jointures) le reconstruit à la demande.

:::note Et la dénormalisation ?
Dans de très grosses bases, on recopie parfois volontairement une information pour éviter des jointures coûteuses (par exemple le `montant` total stocké dans `commande` dans la base du niveau 3 de l'[entraînement](/outils/entrainement-sql)). C'est la **dénormalisation**. Elle se fait **en connaissance de cause**, après avoir normalisé, et il faut alors garantir que les copies restent à jour.
:::

## QCM

:::quiz Teste-toi
? Une table contient une colonne `sports` avec la valeur « tennis, natation ». Quelle forme normale est violée ?
- [x] La 1FN
- [ ] La 2FN
- [ ] La 3FN
> La 1FN exige une seule valeur par case. Une liste dans une cellule la viole.

? Table (<u>num_cde, produit</u>, qte, date). Pourquoi n'est-elle pas en 2FN ?
- [ ] Parce que `qte` dépend de toute la clé
- [x] Parce que `date` ne dépend que de `num_cde`, une partie de la clé
- [ ] Parce que la clé a deux colonnes, ce qui est interdit
> La 2FN demande que chaque colonne hors clé dépende de **toute** la clé. Une clé composée est autorisée.

? Table commande (<u>id</u>, date, client_id, email_client). Quelle forme normale est violée ?
- [ ] La 1FN
- [ ] La 2FN
- [x] La 3FN
> `email_client` dépend de `client_id`, une colonne hors clé : dépendance transitive (`id → client_id → email_client`). On sort l'e-mail dans la table `client`.

? Quelles anomalies la redondance provoque-t-elle ? (plusieurs réponses)
- [x] Une anomalie de modification (corriger la même info sur plusieurs lignes)
- [x] Une anomalie d'insertion (impossible d'ajouter un client sans commande)
- [x] Une anomalie de suppression (perdre un produit en supprimant une commande)
- [ ] Une anomalie de compilation
> Les trois anomalies classiques sont modification, insertion et suppression. « Compilation » n'a rien à voir avec les données.

? `ligne_commande` stocke `prix_unitaire` alors que `produit` a déjà `prix`. Est-ce une redondance à supprimer ?
- [ ] Oui, c'est une violation de la 2FN
- [x] Non, c'est le prix **payé** dans cette commande, qui dépend de toute la clé
- [ ] Oui, c'est une violation de la 3FN
> `prix` est le prix actuel, qui peut changer ; `prix_unitaire` garde le prix du jour de la commande. Ce sont deux informations différentes.
:::

## Exercices

:::exercise
Une association sportive tient ce tableau :

| num_licence | nom | club | ville_club | sports |
|---:|---|---|---|---|
| 101 | Léa Martin | AS Lyon | Lyon | tennis, natation |
| 102 | Hugo Bernard | Paris Sport | Paris | judo |
| 103 | Chloé Dubois | AS Lyon | Lyon | natation |

1. Pourquoi ce tableau n'est-il pas en 1FN ? Propose une version en 1FN et donne sa clé primaire.
2. Ta version 1FN est-elle en 2FN ? Justifie avec les dépendances fonctionnelles.
3. Normalise jusqu'en 3FN. Écris le résultat en notation MLD.
4. Quelle anomalie aurait-on dans le tableau de départ si le club « AS Lyon » déménage à Villeurbanne ?
5. Dans la vraie base boutique, `ligne_commande` contient `prix_unitaire`, alors que `produit` contient déjà `prix`. Est-ce une violation de la 2FN ? Explique.
:::

:::details Solutions
1. La colonne `sports` contient une **liste** (« tennis, natation »). Version 1FN : une ligne par (licencié, sport) :

   | num_licence | nom | club | ville_club | sport |
   |---:|---|---|---|---|
   | 101 | Léa Martin | AS Lyon | Lyon | tennis |
   | 101 | Léa Martin | AS Lyon | Lyon | natation |
   | 102 | Hugo Bernard | Paris Sport | Paris | judo |
   | 103 | Chloé Dubois | AS Lyon | Lyon | natation |

   Clé primaire : (**num_licence, sport**).
2. Non. `num_licence → nom, club, ville_club` : ces colonnes dépendent d'une **partie** de la clé seulement.
3. On sort d'abord ce qui dépend de `num_licence` (2FN), puis la ville, qui dépend du club et pas du licencié (3FN) :
   - club (<u>id</u>, nom, ville)
   - licencie (<u>num_licence</u>, nom, #club_id)
   - sport (<u>id</u>, nom)
   - pratiquer (<u>#num_licence, #sport_id</u>)
4. Une **anomalie de modification** : il faut changer `ville_club` sur toutes les lignes des licenciés de l'AS Lyon (3 lignes en 1FN). En oublier une rend la base incohérente.
5. Non. `prix` est le prix **actuel** du produit (il dépend du produit seul). `prix_unitaire` est le prix **payé dans cette commande** : il dépend de toute la clé (commande, produit). Ce sont deux informations différentes, même si elles sont souvent égales.
:::
