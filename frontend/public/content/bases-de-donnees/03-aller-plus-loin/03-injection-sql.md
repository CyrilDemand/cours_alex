## Du SQL dans un programme

Dans une vraie application, ce n'est pas toi qui tapes les requêtes : c'est ton programme Java (ou PHP, Python…), à partir de ce que l'utilisateur saisit dans un formulaire. Par exemple, une page « Rechercher les clients d'une ville » avec un champ texte.

La tentation est de **coller** la saisie dans le texte de la requête :

```java
String sql = "SELECT prenom, nom FROM client WHERE ville = '" + ville + "'";
```

Avec `ville = "Lyon"`, la requête envoyée est `SELECT prenom, nom FROM client WHERE ville = 'Lyon'`. Tout va bien… tant que l'utilisateur est gentil.

## L'attaque : l'injection SQL

Un utilisateur malin tape dans le champ : `Lyon' OR '1'='1`

Le programme colle ce texte tel quel. Voici la requête obtenue :

```sql
SELECT prenom, nom FROM client WHERE ville = 'Lyon' OR '1'='1'
```

L'apostrophe tapée par l'utilisateur a **fermé** le texte `'Lyon'`, et la suite est devenue du **code SQL**. Comme `'1'='1'` est toujours vrai, la condition est vraie pour toutes les lignes : la page affiche **tous** les clients de la boutique.

:::definition Injection SQL
Une **injection SQL** est une attaque où l'utilisateur glisse du code SQL dans une donnée saisie. Si le programme construit ses requêtes en collant les saisies, ce code est exécuté par la base avec les droits de l'application.
:::

C'est l'une des failles les plus connues et les plus exploitées du web. Elle figure depuis toujours dans le classement OWASP des risques de sécurité des applications web (catégorie « Injection »).

### Ce que l'attaquant peut faire

Afficher toutes les lignes n'est que le début.

**Lire d'autres tables.** Avec `UNION`, l'attaquant ajoute les résultats d'une autre requête. En tapant `x' UNION SELECT email, date_inscription FROM client WHERE '1'='1`, la page « clients d'une ville » affiche les e-mails de tout le monde :

```sql
SELECT prenom, nom FROM client WHERE ville = 'x'
UNION SELECT email, date_inscription FROM client WHERE '1'='1'
```

**Se connecter sans mot de passe.** Imagine une table `compte (login, mot_de_passe)` et une page de connexion qui fait :

```java
String sql = "SELECT login FROM compte WHERE login = '" + login
           + "' AND mot_de_passe = '" + mdp + "'";
```

L'attaquant tape `admin' --` comme login et n'importe quoi comme mot de passe :

```sql
SELECT login FROM compte WHERE login = 'admin' --' AND mot_de_passe = 'devine'
```

`--` commence un **commentaire** en SQL : la vérification du mot de passe est ignorée. La requête renvoie `admin`, et l'attaquant est connecté comme administrateur.

**Modifier ou détruire.** Selon le SGBD et le pilote, une saisie comme `'; DROP TABLE client; --` peut exécuter une deuxième instruction.

:::danger Ne jamais coller une saisie dans du SQL
Toute donnée qui vient de l'extérieur (formulaire, URL, fichier, en-tête HTTP, autre programme) est **suspecte**. Elle ne doit **jamais** être concaténée dans le texte d'une requête.
:::

:::note Même sans pirate
La concaténation casse aussi avec des données honnêtes. Une cliente qui habite **L'Isle-Adam** fait planter la page :

```text
SQL envoyé : SELECT prenom, nom FROM client WHERE ville = 'L'Isle-Adam'
Exception in thread "main" org.sqlite.SQLiteException: [SQLITE_ERROR] SQL error or missing database (near "Isle": syntax error)
```
:::

## La solution : la requête préparée

L'idée : envoyer à la base **le code** et **les données** **séparément**. Le code contient des **trous**, notés `?`. Les valeurs sont transmises à part, et la base les traite toujours comme des **valeurs**, jamais comme du code.

:::definition Requête préparée
Une **requête préparée** (*prepared statement*) est une requête SQL compilée à l'avance avec des **paramètres** `?`. On fournit ensuite la valeur de chaque paramètre. Quoi qu'elle contienne (apostrophes, `OR`, `--`…), la valeur ne peut pas changer la structure de la requête.
:::

En Java, avec **JDBC** (*Java Database Connectivity*, la bibliothèque standard pour parler à une base), on utilise `PreparedStatement` au lieu de `Statement` :

```java
String sql = "SELECT prenom, nom FROM client WHERE ville = ?";
try (PreparedStatement ps = cnx.prepareStatement(sql)) {
    ps.setString(1, ville);              // 1 = le premier « ? »
    try (ResultSet rs = ps.executeQuery()) {
        while (rs.next()) {
            System.out.println(rs.getString("prenom") + " " + rs.getString("nom"));
        }
    }
}
```

- `prepareStatement(sql)` : la requête avec ses `?` ;
- `setString(1, ville)`, `setInt(2, …)`, `setDouble`… : la valeur du paramètre n° 1, 2… (on compte à partir de **1**) ;
- `executeQuery()` pour un `SELECT`, `executeUpdate()` pour `INSERT`, `UPDATE`, `DELETE`.

Avec la saisie `Lyon' OR '1'='1`, la base cherche une ville qui s'appelle **exactement** `Lyon' OR '1'='1`. Il n'y en a pas : 0 résultat. L'attaque a échoué.

## Le programme complet

Ce programme compare les deux versions sur la base boutique (un fichier `boutique.db` créé à partir du script `niveau-1.sql` de l'entraînement). Il a été compilé avec `javac` (Java 21) et exécuté avec le pilote SQLite `org.xerial:sqlite-jdbc`.

```java
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

public class RechercheClients {

    // DANGEREUX : la saisie est collée dans le texte de la requête
    static void chercherDangereux(Connection cnx, String ville) throws SQLException {
        String sql = "SELECT prenom, nom FROM client WHERE ville = '" + ville + "'";
        System.out.println("SQL envoyé : " + sql);
        try (Statement st = cnx.createStatement();
             ResultSet rs = st.executeQuery(sql)) {
            while (rs.next()) {
                System.out.println("  " + rs.getString("prenom") + " " + rs.getString("nom"));
            }
        }
    }

    // SÛR : la requête a un trou (?), la saisie est envoyée à part
    static void chercher(Connection cnx, String ville) throws SQLException {
        String sql = "SELECT prenom, nom FROM client WHERE ville = ?";
        try (PreparedStatement ps = cnx.prepareStatement(sql)) {
            ps.setString(1, ville);
            try (ResultSet rs = ps.executeQuery()) {
                int n = 0;
                while (rs.next()) {
                    System.out.println("  " + rs.getString("prenom") + " " + rs.getString("nom"));
                    n++;
                }
                System.out.println("  (" + n + " client(s))");
            }
        }
    }

    public static void main(String[] args) throws SQLException {
        String saisie = args.length > 0 ? args[0] : "Lyon";
        try (Connection cnx = DriverManager.getConnection("jdbc:sqlite:boutique.db")) {
            System.out.println("--- Version dangereuse ---");
            chercherDangereux(cnx, saisie);
            System.out.println("--- Requête préparée ---");
            chercher(cnx, saisie);
        }
    }
}
```

```bash
javac RechercheClients.java
java -cp .:sqlite-jdbc.jar RechercheClients "Lyon"
```

```text
--- Version dangereuse ---
SQL envoyé : SELECT prenom, nom FROM client WHERE ville = 'Lyon'
  Léa Martin
  Chloé Dubois
--- Requête préparée ---
  Léa Martin
  Chloé Dubois
  (2 client(s))
```

```bash
java -cp .:sqlite-jdbc.jar RechercheClients "Lyon' OR '1'='1"
```

```text
--- Version dangereuse ---
SQL envoyé : SELECT prenom, nom FROM client WHERE ville = 'Lyon' OR '1'='1'
  Léa Martin
  Hugo Bernard
  Chloé Dubois
  Nathan Thomas
  Inès Robert
  Lucas Petit
  Manon Durand
  Jules Leroy
--- Requête préparée ---
  (0 client(s))
```

:::tip try-with-resources
`try (Connection cnx = …)` ferme automatiquement la connexion, la requête et le résultat à la fin du bloc, même en cas d'exception. Une connexion oubliée ouverte finit par bloquer la base. Si la syntaxe `try (…)` est nouvelle pour toi, revois les bases du [cours Java](/cours/java).
:::

## Requêtes préparées et transactions

En JDBC, chaque instruction est validée tout de suite (mode *autocommit*). Pour une [transaction](/cours/bases-de-donnees/03-aller-plus-loin/02-transactions), on désactive ce mode, puis on appelle `commit()` ou `rollback()`. Voici une commande complète : baisse du stock **seulement s'il en reste**, création de la commande, puis de sa ligne.

```java
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;

public class PasserCommande {

    static void passerCommande(Connection cnx, int clientId, int produitId, int quantite)
            throws SQLException {
        cnx.setAutoCommit(false); // début de la transaction
        try (PreparedStatement stock = cnx.prepareStatement(
                 "UPDATE produit SET stock = stock - ? WHERE id = ? AND stock >= ?");
             PreparedStatement commande = cnx.prepareStatement(
                 "INSERT INTO commande (date_commande, statut, client_id) VALUES (date('now'), 'en cours', ?)",
                 PreparedStatement.RETURN_GENERATED_KEYS);
             PreparedStatement ligne = cnx.prepareStatement(
                 "INSERT INTO ligne_commande (commande_id, produit_id, quantite, prix_unitaire) "
                 + "SELECT ?, id, ?, prix FROM produit WHERE id = ?")) {

            stock.setInt(1, quantite);
            stock.setInt(2, produitId);
            stock.setInt(3, quantite);
            if (stock.executeUpdate() != 1) {
                throw new SQLException("Stock insuffisant pour le produit " + produitId);
            }

            commande.setInt(1, clientId);
            commande.executeUpdate();
            int commandeId;
            try (var cles = commande.getGeneratedKeys()) {
                cles.next();
                commandeId = cles.getInt(1);
            }

            ligne.setInt(1, commandeId);
            ligne.setInt(2, quantite);
            ligne.setInt(3, produitId);
            ligne.executeUpdate();

            cnx.commit(); // tout est validé ensemble
            System.out.println("Commande " + commandeId + " enregistrée.");
        } catch (SQLException e) {
            cnx.rollback(); // rien n'est gardé
            System.out.println("Commande annulée : " + e.getMessage());
        } finally {
            cnx.setAutoCommit(true);
        }
    }

    public static void main(String[] args) throws SQLException {
        try (Connection cnx = DriverManager.getConnection("jdbc:sqlite:boutique.db")) {
            passerCommande(cnx, 8, 3, 1); // un écran 27 pouces (8 en stock)
            passerCommande(cnx, 8, 5, 1); // un casque audio (0 en stock)
        }
    }
}
```

Sur une base boutique neuve :

```text
Commande 13 enregistrée.
Commande annulée : Stock insuffisant pour le produit 5
```

Après coup, le stock de l'écran est passé de 8 à 7, et celui du casque est resté à 0 : la deuxième commande n'a laissé **aucune** trace.

:::info Et avec Spring ?
Les outils de plus haut niveau utilisent des requêtes préparées pour toi : `JdbcTemplate` de Spring (`jdbc.query("… WHERE ville = ?", mapper, ville)`), ou JPA / Hibernate avec Spring Data. Tu les croiseras dans le [cours Spring Boot](/cours/spring-boot). Le danger revient dès que tu construis une requête **en concaténant** des chaînes, même avec ces outils.
:::

## Les limites des paramètres

Un `?` remplace une **valeur**, jamais un **nom** de table, de colonne ou un mot-clé. Ceci ne fait pas ce qu'on croit :

```java
// NE TRIE PAS par prix : le ? vaut le texte 'prix', une constante identique pour toutes les lignes
PreparedStatement ps = cnx.prepareStatement("SELECT nom, prix FROM produit ORDER BY ?");
ps.setString(1, "prix");
```

Pour un tri choisi par l'utilisateur, on utilise une **liste blanche** : on vérifie que la saisie fait partie des valeurs autorisées avant de l'insérer.

```java
String colonne = switch (choix) {
    case "prix" -> "prix";
    case "nom" -> "nom";
    default -> "id"; // toute autre saisie est ignorée
};
String sql = "SELECT nom, prix FROM produit ORDER BY " + colonne;
```

:::warning Et échapper les apostrophes soi-même ?
Remplacer `'` par `''` dans la saisie bloque l'exemple de ce cours, mais il existe d'autres pièges (encodages, antislash selon le SGBD, nombres non entre apostrophes…). Ne réinvente pas la sécurité : utilise les requêtes préparées.
:::

:::tip Les autres protections
- **Moindre privilège** : le compte utilisé par l'application n'a que les droits nécessaires (pas de `DROP TABLE`).
- **Mots de passe hachés** : on ne stocke jamais un mot de passe en clair (on stocke une empreinte calculée avec bcrypt ou Argon2).
- **Messages d'erreur** : n'affiche pas l'erreur SQL brute à l'utilisateur, elle donne des indices à l'attaquant.
:::

## QCM

:::quiz Teste-toi
? Le programme construit `"… WHERE ville = '" + ville + "'"` et l'utilisateur tape `Lyon' OR '1'='1`. Résultat ?
- [ ] Les clients de Lyon seulement
- [ ] Aucun client
- [x] Tous les clients
> L'apostrophe ferme le texte, et `OR '1'='1'` rend la condition toujours vraie : c'est une injection SQL.

? Dans une requête préparée, que peut remplacer un `?` ? (plusieurs réponses)
- [x] Une valeur dans un `WHERE`
- [x] Une valeur dans un `INSERT … VALUES`
- [ ] Un nom de table
- [ ] Un nom de colonne dans un `ORDER BY`
> Un paramètre est toujours une **valeur**. `ORDER BY ?` est accepté mais trie par une constante, donc ne trie pas. Pour un nom de colonne ou de table, utilise une liste blanche.

? Dans l'attaque `admin' --`, à quoi sert `--` ?
- [ ] À soustraire deux valeurs
- [x] À commencer un commentaire, qui neutralise la suite de la requête (la vérification du mot de passe)
- [ ] À séparer deux instructions
> Tout ce qui suit `--` sur la ligne est ignoré par le SGBD.

? Avec un `PreparedStatement`, comment chercher les produits dont le nom contient `recherche` ?
- [ ] `"… WHERE nom LIKE '%?%'"` puis `setString(1, recherche)`
- [x] `"… WHERE nom LIKE ?"` puis `setString(1, "%" + recherche + "%")`
- [ ] `"… WHERE nom LIKE '%" + recherche + "%'"`
> Les `%` font partie de la valeur. Un `?` entre apostrophes n'est qu'un caractère dans un texte, pas un paramètre. La troisième version est vulnérable.

? `ps.setString(1, ville)` : à quoi correspond le `1` ?
- [ ] À la première colonne du résultat
- [x] Au premier `?` de la requête (on compte à partir de 1)
- [ ] Au nombre de valeurs à transmettre
> Les paramètres JDBC sont numérotés à partir de 1, dans l'ordre des `?`.

? Quelles mesures complètent les requêtes préparées ? (plusieurs réponses)
- [x] Donner au compte de l'application le moins de droits possible
- [x] Stocker les mots de passe hachés (bcrypt, Argon2), jamais en clair
- [ ] Afficher l'erreur SQL complète à l'utilisateur pour l'aider
- [ ] Remplacer soi-même les apostrophes au lieu d'utiliser des paramètres
> Une erreur SQL brute donne des indices à l'attaquant, et l'échappement fait main oublie des cas. Les requêtes préparées restent la protection principale.
:::

## Exercices

:::exercise
1. Ce code est-il vulnérable ? Pourquoi ?
   ```java
   String sql = "SELECT * FROM produit WHERE nom LIKE '%" + recherche + "%'";
   ResultSet rs = cnx.createStatement().executeQuery(sql);
   ```
2. Réécris-le avec un `PreparedStatement`. Où mettre les `%` ?
3. Avec la version dangereuse de `RechercheClients`, quelle requête est envoyée si l'utilisateur tape `x' OR ville IS NULL OR 'a'='b` ? Quel(s) client(s) s'affichent ?
4. Écris en Java, avec un `PreparedStatement`, la mise à jour du prix d'un produit : `UPDATE produit SET prix = ? WHERE id = ?`. Comment savoir si le produit existait ?
5. Un collègue veut paramétrer le nom de la table : `prepareStatement("SELECT COUNT(*) FROM ?")`. Que lui réponds-tu ?
:::

:::details Solutions
1. Oui : `recherche` est collée dans la requête. Avec `recherche = "' OR '1'='1' --"`, la requête devient `… WHERE nom LIKE '%' OR '1'='1' --%'` et renvoie tous les produits (et `UNION` permettrait de lire d'autres tables).
2. Les `%` font partie de la **valeur**, pas de la requête :
   ```java
   PreparedStatement ps = cnx.prepareStatement("SELECT * FROM produit WHERE nom LIKE ?");
   ps.setString(1, "%" + recherche + "%");
   ResultSet rs = ps.executeQuery();
   ```
3. La requête envoyée est `SELECT prenom, nom FROM client WHERE ville = 'x' OR ville IS NULL OR 'a'='b'`. Seule la condition `ville IS NULL` est vraie pour une ligne : **Manon Durand** s'affiche. L'attaquant a bien modifié la logique de la requête.
4. ```java
   try (PreparedStatement ps = cnx.prepareStatement("UPDATE produit SET prix = ? WHERE id = ?")) {
       ps.setDouble(1, nouveauPrix);   // ou setBigDecimal pour des montants exacts
       ps.setInt(2, idProduit);
       int lignes = ps.executeUpdate();
       if (lignes == 0) {
           System.out.println("Aucun produit avec l'id " + idProduit);
       }
   }
   ```
   `executeUpdate()` renvoie le **nombre de lignes modifiées** : 0 si le produit n'existe pas.
5. Que c'est impossible : un `?` ne remplace qu'une **valeur**. Pour choisir une table, il faut une **liste blanche** (un `switch` sur les noms autorisés), jamais la saisie directe.
:::
