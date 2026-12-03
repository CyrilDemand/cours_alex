## Classe et objet

:::definition Classe / objet
Une **classe** est un plan de construction : elle décrit des **attributs** (les données) et des **méthodes** (les actions).
Un **objet** (ou *instance*) est un exemplaire concret construit à partir de ce plan, avec `new`.
:::

```java
public class Etudiant {
    // Attributs : l'état de chaque objet
    private final String nom;
    private final List<Double> notes = new ArrayList<>();

    // Constructeur : appelé par new, il initialise l'objet
    public Etudiant(String nom) {
        this.nom = nom;
    }

    // Méthodes : le comportement
    public String getNom() {
        return nom;
    }

    public void ajouterNote(double note) {
        if (note < 0 || note > 20) {
            throw new IllegalArgumentException("Note invalide : " + note);
        }
        notes.add(note);
    }

    public double moyenne() {
        if (notes.isEmpty()) {
            return 0;
        }
        double somme = 0;
        for (double n : notes) {
            somme += n;
        }
        return somme / notes.size();
    }
}
```

```java
Etudiant alex = new Etudiant("Alex");
alex.ajouterNote(14);
alex.ajouterNote(9.5);
System.out.println(alex.getNom() + " : " + alex.moyenne()); // Alex : 11.75
```

:::note this
`this` désigne l'objet courant. `this.nom = nom;` veut dire « l'attribut `nom` de cet objet reçoit le paramètre `nom` ».
:::

## L'encapsulation

Les attributs sont `private` : on ne peut pas les modifier depuis l'extérieur de la classe. On passe par des méthodes, qui peuvent **vérifier** ce qu'on leur donne.

```java
alex.notes.add(42.0);  // ❌ ne compile pas : notes est private
alex.ajouterNote(42);  // ✅ compile, mais lève une exception : la note est refusée
```

| Mot-clé | Visible depuis |
|---|---|
| `private` | la classe seulement |
| *(rien)* | les classes du même package |
| `protected` | le package et les classes filles |
| `public` | partout |

:::tip Règle simple
Attributs **`private`**, méthodes utiles aux autres **`public`**. Ajoute `final` à un attribut qui ne doit jamais changer après le constructeur.
:::

## Les records : des classes de données en une ligne

Pour un objet qui ne fait que **porter des données immuables** (un point, une adresse, un DTO…), Java 16+ propose les `record` :

```java
record Point(int x, int y) {}

Point p = new Point(2, 3);
System.out.println(p);                        // Point[x=2, y=3]
System.out.println(p.x());                    // 2
System.out.println(p.equals(new Point(2, 3))); // true
```

Le compilateur génère tout seul le constructeur, les accesseurs `x()` et `y()`, `equals`, `hashCode` et `toString`.

## Les collections

Les tableaux (`int[]`) ont une taille fixe. Au quotidien, on utilise les **collections** du package `java.util`.

| Interface | Implémentation courante | Rôle |
|---|---|---|
| `List<E>` | `ArrayList` | Suite ordonnée, accès par index, doublons autorisés |
| `Set<E>` | `HashSet` | Ensemble sans doublons |
| `Map<K, V>` | `HashMap` | Associe une clé à une valeur (dictionnaire) |

```java
List<String> prenoms = new ArrayList<>();
prenoms.add("Lina");
prenoms.add("Alex");
prenoms.get(0);        // "Lina"
prenoms.size();        // 2

Map<String, Integer> stock = new HashMap<>();
stock.put("clavier", 4);
stock.put("souris", 10);
stock.get("clavier");               // 4
stock.getOrDefault("écran", 0);     // 0 (clé absente)

List<String> fixe = List.of("Zoé", "Alex", "Lina"); // liste non modifiable
```

:::warning Types génériques : des objets seulement
On écrit `List<Integer>`, pas `List<int>` : les collections ne contiennent que des objets. Java convertit automatiquement `int` ↔ `Integer` (c'est l'*autoboxing*).
:::

:::details Bonus : les streams
Les streams permettent d'enchaîner des traitements sur une collection :

```java
List<String> noms = List.of("Zoé", "Alex", "Lina");
List<String> tries = noms.stream()
        .filter(n -> n.length() > 3)
        .sorted()
        .toList();
// [Alex, Lina]
```
:::

## Exercices

:::exercise
1. Écrire une classe `CompteBancaire` avec un solde privé, une méthode `deposer(double montant)` et une méthode `retirer(double montant)` qui refuse de passer en négatif.
2. Transformer `class Produit { String nom; double prix; }` en `record`.
3. Avec une `Map<String, Integer>`, compter le nombre d'occurrences de chaque mot dans `"le chat et le chien et le rat"`.
:::

:::details Solutions
1. ```java
   public class CompteBancaire {
       private double solde;

       public void deposer(double montant) {
           if (montant <= 0) throw new IllegalArgumentException("Montant invalide");
           solde += montant;
       }

       public void retirer(double montant) {
           if (montant > solde) throw new IllegalStateException("Solde insuffisant");
           solde -= montant;
       }

       public double getSolde() {
           return solde;
       }
   }
   ```
2. `record Produit(String nom, double prix) {}`
3. ```java
   Map<String, Integer> compte = new HashMap<>();
   for (String mot : "le chat et le chien et le rat".split(" ")) {
       compte.merge(mot, 1, Integer::sum);
   }
   // le=3, et=2, chat=1, chien=1, rat=1 (l'ordre d'affichage d'une HashMap n'est pas garanti)
   ```
:::
