## Une boutique qui grandit

Imagine une boutique en ligne. Au début, tout est dans une seule application : quand un client valide son panier, le code enregistre la commande, retire les articles du stock et envoie un mail de confirmation.

Puis la boutique grandit. L'équipe découpe l'application en **services** séparés, chacun avec son code et sa base de données :

- le service **commandes** reçoit les commandes ;
- le service **stock** tient à jour les quantités ;
- le service **notifications** envoie les mails ;
- plus tard : **facturation**, **statistiques**, **fidélité**…

:::definition Service (ou microservice)
Un **service** est un petit programme indépendant qui s'occupe d'une seule partie du métier. On parle de **microservices** quand une application est découpée en beaucoup de petits services qui communiquent par le réseau.
:::

Question : comment le service commandes prévient-il les autres qu'une commande vient d'arriver ?

## Solution 1 : chacun appelle tout le monde

Première idée : le service commandes appelle directement les autres, par exemple avec une requête HTTP vers leur API (voir [ta première API Spring Boot](/cours/spring-boot/01-demarrer/01-premiere-api)).

```text
                 ┌──────────────► stock          POST /stock/retirer
                 │
commandes ───────┼──────────────► notifications  POST /mails
                 │
                 └──────────────► facturation    POST /factures
```

Ça marche, mais :

| Problème | Ce qui se passe |
|---|---|
| **Couplage** | Le service commandes doit connaître l'adresse et l'API de chaque autre service. Ajouter « statistiques » oblige à modifier le code de commandes. |
| **Panne en cascade** | Si notifications est en panne, l'appel échoue. Faut-il refuser la commande du client parce qu'un mail ne part pas ? |
| **Lenteur** | Le client attend que les trois appels soient terminés avant d'avoir sa réponse. |
| **Pics de charge** | Pendant les soldes, 1 000 commandes par seconde arrivent d'un coup sur le service stock, qui n'en traite que 200. |

:::definition Appel synchrone
Un appel est **synchrone** quand l'appelant attend la réponse avant de continuer, comme un coup de téléphone. Un échange **asynchrone** ressemble plutôt à un SMS : tu l'envoies, et tu continues ta journée ; le destinataire le lira quand il pourra.
:::

## Solution 2 : publier un événement

Autre idée : le service commandes ne prévient **personne** en particulier. Il écrit simplement un fait dans un journal partagé : « la commande cmd-42 a été passée par client-1 ». Ce fait s'appelle un **événement**.

Les autres services lisent ce journal, chacun à son rythme, et réagissent :

```text
                        journal « commandes »
commandes ──écrit──►  ┌───┬───┬───┬───┬───┬───┐
                      │ 0 │ 1 │ 2 │ 3 │ 4 │ 5 │ ...
                      └───┴───┴───┴───┴───┴───┘
                            ▲       ▲       ▲
                            │       │       │
                          stock  notifs  facturation   (chacun lit tout, à son rythme)
```

:::definition Événement
Un **événement** décrit **quelque chose qui s'est passé**, au passé : « commande passée », « paiement accepté », « stock épuisé ». On ne peut pas le refuser : c'est un fait. Il se distingue d'une **commande** au sens « ordre » (« envoie ce mail »), qui demande à quelqu'un de faire une action.
:::

Reprenons les problèmes :

| Problème | Avec un journal d'événements |
|---|---|
| Couplage | Commandes ne connaît pas ses lecteurs. Ajouter « statistiques » = un nouveau lecteur, sans toucher à commandes. |
| Panne | Si notifications est en panne, les événements l'attendent dans le journal. Il les lira en redémarrant. |
| Lenteur | Commandes écrit un événement (quelques millisecondes) et répond tout de suite au client. |
| Pics de charge | Le journal sert de tampon : stock lit à 200 par seconde, les autres attendent leur tour. |

:::warning Le prix à payer
Tout n'est plus instantané : le mail part quelques millisecondes (ou minutes, en cas de panne) après la commande. On parle de **cohérence à terme** : au bout d'un moment, tous les services sont à jour. Pour un virement bancaire qui doit être validé avant de répondre, un appel synchrone reste parfois le bon choix.
:::

## Apache Kafka

**Apache Kafka** est ce journal d'événements partagé. Il a été créé chez LinkedIn, puis confié à la fondation Apache en 2011. Il est utilisé aujourd'hui par un très grand nombre d'entreprises pour faire circuler des événements entre leurs services : commandes, clics, paiements, positions GPS, journaux d'applications…

Les mots de base, que tu vas retrouver partout :

:::definition Le vocabulaire de Kafka
- **Message** (ou *record*) : un événement stocké dans Kafka. Il a une **clé** (facultative), une **valeur** (le contenu) et un horodatage.
- **Topic** : un journal qui regroupe les messages d'un même sujet. Exemple : le topic `commandes`.
- **Producer** : un programme qui **écrit** des messages dans un topic. Ici, le service commandes.
- **Consumer** : un programme qui **lit** les messages d'un topic. Ici, stock et notifications.
- **Broker** : un serveur Kafka. Il stocke les topics sur son disque et répond aux producers et aux consumers.
- **Cluster** : plusieurs brokers qui travaillent ensemble.
:::

Ce qui rend Kafka différent d'une simple file d'attente :

- **Les messages ne sont pas effacés quand on les lit.** Ils restent dans le topic (7 jours par défaut). Deux services peuvent donc lire les mêmes messages, et un nouveau service peut relire tout l'historique.
- **Chaque lecteur retient où il en est**, comme un marque-page dans un livre. Ce marque-page s'appelle l'**offset** (on le détaille dans [la leçon suivante](/cours/kafka/01-fondamentaux/02-topics-partitions-offsets)).
- **Il encaisse de gros débits** : un topic est découpé en morceaux répartis sur plusieurs serveurs.

:::info File de messages ou journal ?
Dans une **file de messages** classique (RabbitMQ, ActiveMQ…), un message lu est en général retiré de la file : il est livré à **un seul** destinataire. Dans Kafka, le message reste : c'est un **journal** qu'on peut relire. Les deux outils sont utiles ; Kafka brille quand plusieurs services doivent réagir aux mêmes événements, ou quand on veut garder l'historique.
:::

## Le trajet d'une commande

Voici ce qui se passe quand client-1 commande un clavier :

1. Le service commandes enregistre la commande, puis **produit** un message dans le topic `commandes` : clé `client-1`, valeur `{"id":"cmd-1","produit":"clavier","quantite":1}`.
2. Le broker range le message à la fin du journal et répond « c'est noté ».
3. Le service commandes répond au client : « Commande reçue ».
4. Le service stock, qui lit le topic en boucle, reçoit le message et retire un clavier du stock.
5. De son côté, le service notifications reçoit **le même message** et envoie le mail.

Stock et notifications ne se connaissent pas, et ne connaissent pas commandes : ils connaissent seulement le topic.

## TP

Ce TP utilise le **simulateur Kafka** : un faux Kafka qui tourne dans ta page, pour voir les messages bouger. Tu installeras un vrai Kafka sur ton PC dans [le chapitre 3](/cours/kafka/03-kafka-en-pratique/01-installer-kafka).

:::kafka TP : un message, plusieurs lecteurs
Le topic `commandes` existe déjà. Les services stock et notifications sont représentés par deux **consumer groups** qui ont chacun un consumer. Tu verras les groupes en détail plus tard : pour l'instant, retiens qu'un groupe = un service.

@topic commandes 3
@groupe stock 1
@groupe notifications 1
- [ ] Envoie au moins 4 commandes dans le topic | messages >= 4
- [ ] Fais lire tous les messages au groupe `stock` | lus stock >= 4
- [ ] Fais lire tous les messages au groupe `notifications` : ce sont les mêmes, ils n'ont pas disparu | lus notifications >= 4
- [ ] Ajoute un troisième service : crée le groupe `facturation` | groupes >= 3
- [ ] Fais lire l'historique au groupe `facturation`, arrivé après les autres | lus facturation >= 4
:::

## QCM

:::quiz Pourquoi Kafka ?
? Dans Kafka, que devient un message après qu'un consumer l'a lu ?
- [ ] Il est supprimé du topic
- [x] Il reste dans le topic ; d'autres consumers peuvent le lire
- [ ] Il est déplacé dans un topic « lus »
> Kafka est un journal : les messages restent jusqu'à la fin de leur durée de rétention (7 jours par défaut), qu'ils aient été lus ou non.

? Comment appelle-t-on le programme qui écrit des messages dans un topic ?
- [x] Un producer
- [ ] Un consumer
- [ ] Un broker
> Le producer produit, le consumer consomme, le broker stocke.

? Lequel est un événement (au sens de Kafka) ?
- [ ] « Envoie un mail à client-1 »
- [x] « La commande cmd-42 a été payée »
- [ ] « Donne-moi le stock des claviers »
> Un événement décrit un fait passé. Les deux autres sont un ordre et une question.

? Le service notifications est en panne pendant 10 minutes. Que se passe-t-il avec Kafka ? (plusieurs réponses)
- [x] Le service commandes continue d'accepter les commandes
- [x] Les messages attendent dans le topic
- [ ] Les commandes passées pendant la panne sont perdues pour notifications
- [x] Au redémarrage, notifications lit les messages qu'il a manqués
> Le topic sert de tampon : le producer ne dépend pas de la santé des consumers.

? Qu'est-ce qu'un broker ?
- [ ] Un message en erreur
- [ ] Une bibliothèque Java pour lire des messages
- [x] Un serveur Kafka qui stocke les topics
> Plusieurs brokers forment un cluster.
:::

## Exercices

:::exercise
1. Donne le producer et les consumers dans cette situation : à chaque paiement accepté, le service paiements prévient la comptabilité et le service de livraison.
2. Classe en « événement » ou « ordre » : *Colis expédié*, *Rembourse le client*, *Mot de passe modifié*, *Calcule la TVA*.
3. La boutique veut ajouter un service **fidélité** qui donne des points à chaque commande. Que faut-il modifier dans le service commandes, avec des appels HTTP directs ? Et avec Kafka ?
4. Ton binôme propose de remplacer **tous** les appels HTTP par Kafka, y compris « vérifier que la carte bancaire est valide avant de confirmer la commande ». Bonne idée ?
:::

:::details Solutions
1. Producer : le service paiements (il écrit « paiement accepté » dans un topic `paiements`). Consumers : la comptabilité et la livraison.
2. Événements : *Colis expédié*, *Mot de passe modifié* (des faits passés). Ordres : *Rembourse le client*, *Calcule la TVA*.
3. Avec HTTP : ajouter un appel vers fidélité dans le code de commandes, le tester, le redéployer. Avec Kafka : rien. Le service fidélité lit le topic `commandes`, et peut même relire l'historique encore présent pour donner les points des derniers jours.
4. Non. La boutique a besoin de la réponse (carte valide ou non) **avant** de répondre au client : c'est une question qui attend une réponse, un appel synchrone convient mieux. Kafka sert à diffuser ce qui s'est passé, pas à poser des questions.
:::
