## Pourquoi s'embêter ?

Un code est **lu bien plus souvent qu'il n'est écrit** : par tes coéquipiers, par ton prof, et par toi dans six mois, quand tu auras tout oublié. Un code qui « marche » mais que personne ne comprend coûte cher : chaque modification devient lente et risquée.

:::definition Clean code
Un code **propre** se lit comme une prose claire : on comprend *ce qu'il fait* sans effort, et on peut le modifier sans peur de tout casser. L'expression vient du livre *Clean Code* de Robert C. Martin (2008).
:::

## 1. Bien nommer

Le nom d'une variable, d'une méthode ou d'une classe doit dire **à quoi elle sert**. Si tu as besoin d'un commentaire pour expliquer un nom, c'est que le nom est mauvais.

| ❌ À éviter | ✅ Mieux | Pourquoi |
|---|---|---|
| `int d;` | `int joursDepuisInscription;` | Le nom dit ce que contient la variable |
| `List<User> list1;` | `List<User> utilisateursActifs;` | On sait ce qu'il y a dedans |
| `void traiter()` | `void envoyerFactureParMail()` | Un verbe précis pour une méthode |
| `boolean flag;` | `boolean estConnecte;` | Un booléen se lit comme une question |
| `class Manager` | `class GestionnaireDeStock` | Un nom concret pour une classe |

:::tip Conventions Java
- Classes : `PascalCase` (`CompteBancaire`).
- Méthodes et variables : `camelCase` (`calculerTotal`, `prixUnitaire`).
- Constantes : `UPPER_SNAKE_CASE` (`TAUX_TVA`).
- Booléens : `est…`, `a…`, `peut…` (`estVide`, `aDesErreurs`).
:::

## 2. Des fonctions courtes qui font une seule chose

Une méthode de 80 lignes fait forcément plusieurs choses. Découpe-la en petites méthodes bien nommées : la méthode principale se lit alors comme un résumé.

```java
// ❌ Avant : tout est mélangé
public void inscrire(String email, String motDePasse) {
    if (email == null || !email.contains("@")) {
        throw new IllegalArgumentException("Email invalide");
    }
    if (motDePasse.length() < 12) {
        throw new IllegalArgumentException("Mot de passe trop court");
    }
    String hash = BCrypt.hashpw(motDePasse, BCrypt.gensalt());
    utilisateurs.save(new Utilisateur(email, hash));
    mailer.send(email, "Bienvenue !", "Merci pour ton inscription.");
}
```

```java
// ✅ Après : chaque étape a un nom
public void inscrire(String email, String motDePasse) {
    verifierEmail(email);
    verifierMotDePasse(motDePasse);
    Utilisateur utilisateur = creerUtilisateur(email, motDePasse);
    envoyerMailDeBienvenue(utilisateur);
}
```

:::note Le bon niveau
Une méthode doit rester à **un seul niveau d'abstraction** : soit elle orchestre des étapes (comme `inscrire`), soit elle fait un détail technique (comme hacher un mot de passe). Pas les deux à la fois.
:::

## 3. Pas de nombres magiques

Un nombre au milieu du code ne dit pas d'où il vient.

```java
// ❌ 0.2 ? 3 ? Pourquoi ?
double total = prix * 1.2;
if (tentatives > 3) { bloquer(); }

// ✅ Une constante nommée explique et se change à un seul endroit
private static final double TAUX_TVA = 0.20;
private static final int TENTATIVES_MAX = 3;

double total = prix * (1 + TAUX_TVA);
if (tentatives > TENTATIVES_MAX) { bloquer(); }
```

## 4. Ne pas se répéter (DRY)

**DRY**, pour *Don't Repeat Yourself* : si la même logique apparaît à plusieurs endroits, un jour tu la corrigeras à un endroit et pas à l'autre. Mets-la dans une méthode.

```java
// ❌ Le même calcul copié-collé
double prixPanier = article1.prix() * article1.quantite() * 1.2;
double prixCommande = ligne.prix() * ligne.quantite() * 1.2;

// ✅ Une seule source de vérité
double prixTTC(double prix, int quantite) {
    return prix * quantite * (1 + TAUX_TVA);
}
```

## 5. Sortir tôt plutôt qu'imbriquer

Les `if` imbriqués forment une « pyramide » difficile à suivre. Traite les cas particuliers **en premier** et sors de la méthode.

```java
// ❌ Pyramide
double remise(Client client) {
    if (client != null) {
        if (client.estFidele()) {
            if (client.panier() > 100) {
                return 0.10;
            }
        }
    }
    return 0;
}

// ✅ Retours anticipés (early return)
double remise(Client client) {
    if (client == null || !client.estFidele()) return 0;
    if (client.panier() <= 100) return 0;
    return 0.10;
}
```

## 6. Commenter le *pourquoi*, pas le *quoi*

Le code dit déjà **ce qu'il fait**. Un commentaire sert à expliquer ce que le code ne peut pas dire : une raison, une contrainte, un piège.

```java
// ❌ Inutile : répète le code
i++; // incrémente i

// ✅ Utile : explique une décision
// L'API de la banque refuse plus de 50 requêtes/s : on attend entre deux appels.
Thread.sleep(20);
```

:::warning Code commenté
Ne laisse pas de vieux code en commentaire « au cas où ». Git s'en souvient pour toi : supprime-le.
:::

## Récapitulatif

| Principe | En une phrase |
|---|---|
| Nommage | Le nom dit à quoi ça sert, sans commentaire |
| Fonctions courtes | Une méthode = une seule chose, un seul niveau |
| Pas de nombres magiques | Toute valeur importante a un nom |
| DRY | Chaque logique existe à un seul endroit |
| Early return | Les cas particuliers d'abord, le cas normal ensuite |
| Commentaires | Expliquer le pourquoi, jamais le quoi |

:::details-open Pour aller plus loin
- *Clean Code*, Robert C. Martin : le classique.
- Les principes **SOLID**, pour la conception orientée objet (un futur chapitre de ce cours).
- Un outil d'analyse comme **SonarLint** dans ton IDE signale automatiquement beaucoup de ces problèmes.
:::

## Exercices

:::exercise Refactoriser
Réécris ce code en appliquant les principes de la leçon :

```java
public double calc(List<double[]> l) {
    double t = 0;
    for (double[] x : l) {
        if (x != null) {
            if (x[1] > 0) {
                t = t + x[0] * x[1];
            }
        }
    }
    if (t > 50) {
        t = t * 0.95;
    }
    return t;
}
```

Indice : `x[0]` est un prix, `x[1]` une quantité. Au-delà de 50 €, on applique 5 % de remise.
:::

:::details Une solution possible
```java
record LignePanier(double prix, int quantite) {}

private static final double SEUIL_REMISE = 50;
private static final double TAUX_REMISE = 0.05;

public double totalPanier(List<LignePanier> lignes) {
    double total = sousTotal(lignes);
    return appliquerRemise(total);
}

private double sousTotal(List<LignePanier> lignes) {
    double total = 0;
    for (LignePanier ligne : lignes) {
        if (ligne == null || ligne.quantite() <= 0) continue;
        total += ligne.prix() * ligne.quantite();
    }
    return total;
}

private double appliquerRemise(double total) {
    if (total <= SEUIL_REMISE) return total;
    return total * (1 - TAUX_REMISE);
}
```

Ce qui a changé : un `record` à la place d'un `double[]` illisible, des noms explicites, des constantes pour 50 et 5 %, une méthode par étape, un `continue` à la place des `if` imbriqués.
:::
