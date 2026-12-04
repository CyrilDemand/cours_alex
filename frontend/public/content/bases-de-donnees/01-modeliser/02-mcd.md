## Dessiner avant de construire

Un architecte ne coule pas le béton avant d'avoir fait les plans. Pour une base de données, c'est pareil : avant de créer les tables, on **dessine** les données et leurs liens.

En France, la méthode la plus enseignée s'appelle **Merise**. Elle passe par trois étapes :

| Étape | Question | Résultat |
|---|---|---|
| **MCD** (modèle conceptuel des données) | *Quelles* informations, et quels liens entre elles ? | un schéma avec des rectangles et des ellipses |
| **MLD** (modèle logique des données) | Comment les ranger dans des *tables* ? | la liste des tables, clés primaires et clés étrangères |
| **MPD** (modèle physique des données) | Quel *code SQL* pour ce SGBD ? | des `CREATE TABLE` |

Cette leçon porte sur le MCD. Il ne parle **pas** de tables ni de SQL : on décrit le monde réel, comme on l'expliquerait au gérant de la boutique.

:::info Et UML ?
Tu verras aussi des **diagrammes de classes UML** pour modéliser des données. Les idées sont les mêmes (classes ≈ entités, multiplicités ≈ cardinalités), seule la notation change. Si tu as suivi [les classes en Java](/cours/java/01-bases/02-classes-objets), une entité ressemble beaucoup à une classe qui n'a que des attributs.
:::

## Partir d'un texte

Le gérant de la boutique te décrit son activité :

> « Des **clients** s'inscrivent sur le site avec leur nom, prénom, e-mail et ville. Un client **passe** des **commandes**. Chaque commande a une date et un statut (en cours, expédiée, livrée, annulée). Une commande **contient** un ou plusieurs **produits**, chacun en une certaine quantité et à un certain prix. Chaque produit a un nom, un prix et un stock, et **appartient** à une **catégorie** (Informatique, Livres…). »

Une bonne méthode : souligne les **noms communs** (ce sont souvent des entités ou des propriétés) et les **verbes** (ce sont souvent des associations).

## Les entités

:::definition Entité
Une **entité** est un type de « chose » du monde réel sur laquelle on veut garder des informations : un client, un produit, une commande. On la dessine par un **rectangle** avec son nom en majuscules.
:::

Dans le texte, on trouve 4 entités : **CLIENT**, **COMMANDE**, **PRODUIT**, **CATEGORIE**.

:::definition Propriété, identifiant
- Une **propriété** (ou *attribut*) est une information sur l'entité : le nom, le prix, la date.
- L'**identifiant** est la propriété qui distingue chaque occurrence de l'entité : deux clients différents n'ont jamais le même. On le place en premier et on le **souligne**.
:::

Une **occurrence** est un exemplaire concret de l'entité : « Léa Martin, de Lyon » est une occurrence de CLIENT.

```text
┌──────────────────┐
│ CLIENT           │   ← nom de l'entité
├──────────────────┤
│ id_client        │   ← identifiant (souligné sur papier)
│ nom              │
│ prenom           │   ← propriétés
│ email            │
│ ville            │
│ date_inscription │
└──────────────────┘
```

:::warning Une propriété = une valeur simple
Une propriété contient **une** valeur. Pas de liste ! « produits commandés : clavier, souris » n'est pas une propriété de COMMANDE : c'est un lien vers une autre entité (PRODUIT). On verra pourquoi dans la [normalisation](/cours/bases-de-donnees/01-modeliser/04-normalisation).
:::

## Les associations

:::definition Association
Une **association** est un lien entre des entités. Elle porte un **verbe** (PASSER, CONTENIR, APPARTENIR) et se dessine par une **ellipse** reliée aux entités concernées.
:::

Dans le texte :

- un client **passe** une commande → association **PASSER** entre CLIENT et COMMANDE ;
- une commande **contient** des produits → association **CONTENIR** entre COMMANDE et PRODUIT ;
- un produit **appartient** à une catégorie → association **APPARTENIR** entre PRODUIT et CATEGORIE.

### Une association peut avoir des propriétés

La **quantité** d'un produit : est-ce une propriété de COMMANDE ? Non, une commande contient plusieurs produits, chacun avec sa quantité. De PRODUIT ? Non plus, le même clavier est commandé 1 fois ici, 3 fois là.

La quantité dépend **à la fois** de la commande et du produit. Elle appartient donc à l'association CONTENIR. Même chose pour le prix unitaire payé (le prix du produit peut changer après la commande).

## Les cardinalités

Il reste la question la plus importante : **combien** ?

- Un client peut-il passer plusieurs commandes ? Aucune ?
- Une commande peut-elle appartenir à deux clients ?

:::definition Cardinalité
Une **cardinalité** est un couple **minimum,maximum** écrit sur chaque patte d'une association, du côté de l'entité. Elle répond à la question : « pour **une** occurrence de cette entité, combien de fois participe-t-elle à l'association, au minimum et au maximum ? »
:::

Il n'existe que quatre cardinalités courantes :

| Cardinalité | Se lit | Exemple |
|:---:|---|---|
| **0,1** | zéro ou un | un employé a 0 ou 1 voiture de fonction |
| **1,1** | exactement un | une commande est passée par 1 seul client |
| **0,n** | zéro, un ou plusieurs | un client passe 0, 1 ou plusieurs commandes |
| **1,n** | au moins un | une commande contient au moins 1 produit |

`n` veut dire « plusieurs, sans limite fixée ».

### Lire une cardinalité

On part de l'entité, on traverse l'association, et on lit la cardinalité **collée à l'entité de départ** :

```text
CLIENT ──0,n── ( PASSER ) ──1,1── COMMANDE
```

- **Un** client passe **au minimum 0** et **au maximum n** commandes. (Jules Leroy est inscrit mais n'a encore rien commandé : le minimum est bien 0.)
- **Une** commande est passée par **au minimum 1** et **au maximum 1** client. (Une commande sans client n'a pas de sens, et elle n'est jamais partagée.)

:::tip La question à se poser
Pour chaque patte, fais une phrase qui commence par « **Un(e)** » au singulier : « Un produit appartient à combien de catégories ? » La réponse donne le maximum. Puis : « Peut-il n'en avoir aucune ? » La réponse donne le minimum.
:::

## Le MCD complet de la boutique

```text
┌──────────────────┐               ┌─────────────────┐                   ┌─────────────────┐
│ CLIENT           │               │ COMMANDE        │                   │ PRODUIT         │
├──────────────────┤ 0,n     1,1   ├─────────────────┤ 1,n          0,n  ├─────────────────┤
│ id_client        ├──( PASSER )───┤ id_commande     ├───( CONTENIR )────┤ id_produit      │
│ nom              │               │ date_commande   │     quantite      │ nom             │
│ prenom           │               │ statut          │     prix_unitaire │ prix            │
│ email            │               └─────────────────┘                   │ stock           │
│ ville            │                                                     └────────┬────────┘
│ date_inscription │                                                              │ 1,1
└──────────────────┘                                                        ( APPARTENIR )
                                                                                  │ 0,n
                                                                         ┌────────┴────────┐
                                                                         │ CATEGORIE       │
                                                                         ├─────────────────┤
                                                                         │ id_categorie    │
                                                                         │ nom             │
                                                                         └─────────────────┘
```

Les phrases qui le justifient :

| Association | Patte | Cardinalité | Phrase |
|---|---|:---:|---|
| PASSER | CLIENT | 0,n | Un client passe 0 ou plusieurs commandes. |
| PASSER | COMMANDE | 1,1 | Une commande est passée par exactement 1 client. |
| CONTENIR | COMMANDE | 1,n | Une commande contient au moins 1 produit. |
| CONTENIR | PRODUIT | 0,n | Un produit est dans 0 ou plusieurs commandes. |
| APPARTENIR | PRODUIT | 1,1 | Un produit appartient à exactement 1 catégorie. |
| APPARTENIR | CATEGORIE | 0,n | Une catégorie regroupe 0 ou plusieurs produits. |

Dans la vraie base, la catégorie « Musique » n'a encore aucun produit, et le jeu « Galaxy Racer » n'a jamais été commandé : les minimums à 0 sont nécessaires.

:::tip Le dessiner automatiquement
Dans l'[atelier BDD](/outils/atelier-bdd), charge l'exemple « boutique » : l'atelier dessine le MCD à partir des tables, avec les cardinalités. Les boîtes se déplacent à la souris.
:::

## Le dictionnaire des données

Avant le MCD, on liste souvent toutes les informations dans un **dictionnaire des données** : un tableau avec le nom, la signification, le type et un exemple.

| Propriété | Signification | Type | Exemple |
|---|---|---|---|
| `email` | adresse e-mail du client, unique | texte (100) | `lea.martin@mail.fr` |
| `date_commande` | jour où la commande est passée | date | `2025-09-03` |
| `prix` | prix de vente actuel, en euros | nombre décimal | `79.90` |
| `quantite` | nombre d'exemplaires d'un produit dans une commande | entier > 0 | `2` |

Il évite les doublons (« mail » et « courriel » pour la même chose) et les propriétés calculables. Le **montant total** d'une commande, par exemple, ne se stocke pas : il se calcule à partir des quantités et des prix (on le fera en SQL avec [SUM](/cours/bases-de-donnees/02-sql/05-agregats)).

## Les erreurs classiques

:::warning Pièges fréquents
- **Mettre une clé étrangère dans le MCD.** COMMANDE n'a pas de propriété `id_client` : le lien est porté par l'association PASSER. Les clés étrangères n'apparaissent qu'au [MLD](/cours/bases-de-donnees/01-modeliser/03-mcd-vers-mld).
- **Inverser les cardinalités.** La cardinalité se lit du côté de l'entité de départ. Relis toujours avec une phrase « Un(e)… ».
- **Une entité sans identifiant.** Chaque entité en a un.
- **Stocker une valeur calculable** (total, âge, nombre de commandes).
:::

## QCM

:::quiz Teste-toi
? Dans la méthode Merise, quel modèle décrit les données **sans parler de tables** ?
- [x] Le MCD
- [ ] Le MLD
- [ ] Le MPD
> Le MCD (conceptuel) décrit le monde réel avec des entités et des associations. Le MLD parle de tables et de clés, le MPD de code SQL.

? « Une commande est passée par un et un seul client. » Quelle cardinalité écrit-on du côté COMMANDE de l'association PASSER ?
- [ ] 0,n
- [ ] 1,n
- [x] 1,1
- [ ] 0,1
> Minimum 1 (une commande a toujours un client), maximum 1 (jamais deux). La cardinalité se lit depuis l'entité de départ.

? Côté CLIENT de PASSER, la cardinalité est 0,n. Que signifie le **0** ?
- [ ] Un client a au plus zéro commande
- [x] Un client peut n'avoir passé aucune commande
- [ ] Une commande peut n'avoir aucun client
> Le minimum répond à « peut-il n'en avoir aucune ? ». Jules Leroy est inscrit mais n'a rien commandé : le minimum vaut bien 0.

? Où placer la propriété `quantite` d'un produit dans une commande ?
- [ ] Dans l'entité COMMANDE
- [ ] Dans l'entité PRODUIT
- [x] Sur l'association CONTENIR
> La quantité dépend à la fois de la commande et du produit : elle appartient à l'association qui les relie.

? Lesquelles sont des erreurs dans un MCD ? (plusieurs réponses)
- [x] Ajouter une propriété `id_client` dans l'entité COMMANDE
- [x] Stocker le montant total d'une commande alors qu'il se calcule
- [x] Une entité sans identifiant
- [ ] Une association qui porte des propriétés
> Les clés étrangères n'apparaissent qu'au MLD, une valeur calculable ne se stocke pas, et chaque entité a un identifiant. Une association peut tout à fait porter des propriétés (comme CONTENIR).
:::

## Exercices

:::exercise
**La bibliothèque.** Une médiathèque veut gérer ses prêts :

> « Un **livre** a un ISBN, un titre et une année de parution. Il est écrit par un ou plusieurs **auteurs** (nom, prénom). Un auteur a écrit au moins un livre. La médiathèque possède des **exemplaires** de chaque livre (numéro d'inventaire, état) ; un livre peut ne pas avoir encore d'exemplaire. Un **adhérent** (numéro, nom, e-mail) **emprunte** des exemplaires : on note la date d'emprunt et la date de retour. »

1. Liste les entités et leur identifiant.
2. Liste les associations (avec un verbe).
3. Donne les cardinalités de chaque patte en justifiant par une phrase.
4. Où placer la date d'emprunt ? Pourquoi ?
5. Pour la boutique, le gérant ajoute : « un client peut laisser **un avis** (note de 1 à 5, commentaire) sur un produit ». Ajoute ce qu'il faut au MCD.
:::

:::details Solutions
1. **LIVRE** (<u>isbn</u>, titre, annee), **AUTEUR** (<u>id_auteur</u>, nom, prenom), **EXEMPLAIRE** (<u>num_inventaire</u>, etat), **ADHERENT** (<u>num_adherent</u>, nom, email).
2. **ECRIRE** (AUTEUR – LIVRE), **POSSEDER** ou **CORRESPONDRE** (EXEMPLAIRE – LIVRE), **EMPRUNTER** (ADHERENT – EXEMPLAIRE).
3. Cardinalités :

   | Association | Patte | Card. | Phrase |
   |---|---|:---:|---|
   | ECRIRE | LIVRE | 1,n | Un livre est écrit par au moins un auteur. |
   | ECRIRE | AUTEUR | 1,n | Un auteur a écrit au moins un livre. |
   | CORRESPONDRE | EXEMPLAIRE | 1,1 | Un exemplaire correspond à exactement un livre. |
   | CORRESPONDRE | LIVRE | 0,n | Un livre a 0 ou plusieurs exemplaires. |
   | EMPRUNTER | ADHERENT | 0,n | Un adhérent fait 0 ou plusieurs emprunts. |
   | EMPRUNTER | EXEMPLAIRE | 0,n | Un exemplaire est emprunté 0 ou plusieurs fois (au fil du temps). |

4. Sur l'association **EMPRUNTER**, comme `date_emprunt` et `date_retour` : elles dépendent à la fois de l'adhérent et de l'exemplaire. Ce n'est ni une propriété de l'adhérent (il emprunte plusieurs fois), ni de l'exemplaire (il est emprunté par plusieurs personnes).
5. Une association **DONNER_AVIS** entre CLIENT (0,n) et PRODUIT (0,n), avec les propriétés `note` et `commentaire`. Un client donne 0 ou plusieurs avis ; un produit reçoit 0 ou plusieurs avis. (Si un client peut donner plusieurs avis sur le même produit, on en fait plutôt une entité AVIS avec son propre identifiant et sa date.)
:::
