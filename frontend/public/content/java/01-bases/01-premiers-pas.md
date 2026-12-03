## Comment marche Java

Java est un langage **compilé puis interprété** :

1. Tu écris du code source dans un fichier `.java`.
2. Le compilateur `javac` le transforme en **bytecode** (fichier `.class`), un langage intermédiaire indépendant du processeur.
3. La **JVM** (*Java Virtual Machine*) exécute ce bytecode sur n'importe quelle machine : Windows, Linux, Mac.

:::definition JDK, JRE, JVM
- **JVM** : la machine virtuelle qui exécute le bytecode.
- **JRE** : la JVM et les bibliothèques standard, ce qu'il faut pour *lancer* un programme.
- **JDK** : le JRE et les outils de développement (`javac`, `jar`, le débogueur…), ce qu'il faut pour *développer*. Installe un JDK, version 21 ou plus récente.
:::

:::info Le lien avec l'architecture
Les fichiers `.class` commencent tous par les octets `CA FE BA BE`. Va voir avec `xxd -l 4 Main.class` ! Plus d'infos dans la leçon sur [le boutisme](/cours/architecture-ordinateurs/01-representation/04-boutisme).
:::

## Le programme minimal

```java
public class Main {
    public static void main(String[] args) {
        System.out.println("Bonjour !");
    }
}
```

```bash
javac Main.java   # compile → Main.class
java Main         # exécute → Bonjour !
java Main.java    # raccourci : compile et lance en une commande (Java 11+)
```

| Élément | Rôle |
|---|---|
| `public class Main` | Tout code Java vit dans une classe. Le fichier doit s'appeler `Main.java`. |
| `public static void main(String[] args)` | Le point d'entrée : la JVM appelle cette méthode au démarrage. |
| `System.out.println(...)` | Affiche une ligne dans la console. |
| `;` | Termine chaque instruction. |
| `{ }` | Délimitent un bloc (classe, méthode, `if`…). |

## Variables et types

Java est **typé statiquement** : chaque variable a un type, fixé à la déclaration.

```java
int age = 19;
double moyenne = 12.5;
boolean admis = moyenne >= 10;
char initiale = 'A';
String prenom = "Alex";

System.out.println(prenom + " a " + age + " ans, admis : " + admis);
// Alex a 19 ans, admis : true
```

### Les types primitifs

| Type | Taille | Valeurs | Exemple |
|---|---:|---|---|
| `byte` | 8 bits | −128 à 127 | `byte b = 42;` |
| `short` | 16 bits | −32 768 à 32 767 | |
| `int` | 32 bits | environ ±2,1 milliards | `int n = 1_000_000;` |
| `long` | 64 bits | environ ±9,2 × 10¹⁸ | `long big = 5_000_000_000L;` |
| `float` | 32 bits | décimal, environ 7 chiffres significatifs | `float f = 1.5f;` |
| `double` | 64 bits | décimal, environ 15 chiffres significatifs | `double d = 3.14;` |
| `boolean` | — | `true` / `false` | |
| `char` | 16 bits | un caractère UTF-16 | `char c = 'é';` |

:::tip Lien avec le cours d'archi
Ces tailles sont fixes en Java, quel que soit le processeur. Et les entiers sont en **complément à deux** : `Integer.MAX_VALUE + 1` donne un nombre négatif. Voir [entiers signés](/cours/architecture-ordinateurs/01-representation/03-entiers-signes).
:::

`String` n'est **pas** un type primitif, c'est une classe (d'où la majuscule). Avec `var`, le compilateur devine le type : `var total = 0;` déclare un `int`.

### Les opérateurs

```java
System.out.println(7 / 2);     // 3    division entière entre deux int
System.out.println(7 / 2.0);   // 3.5  dès qu'un des deux est décimal
System.out.println(7 % 2);     // 1    reste de la division (modulo)
System.out.println((int) 'A'); // 65   un char est un nombre (code du caractère)
```

:::warning Le piège de la division entière
`int moyenne = (12 + 15) / 2;` donne **13**, pas 13,5. Pour un résultat décimal, au moins un des opérandes doit être un `double` : `(12 + 15) / 2.0`.
:::

## Conditions

```java
if (moyenne >= 16) {
    System.out.println("Très bien");
} else if (moyenne >= 10) {
    System.out.println("Admis");
} else {
    System.out.println("Rattrapage");
}
```

| Opérateur | Sens |
|---|---|
| `==` `!=` | égal, différent (pour les primitifs) |
| `<` `<=` `>` `>=` | comparaisons |
| `&&` `\|\|` `!` | et, ou, non |

Le `switch` moderne (Java 14+) renvoie une valeur :

```java
String mention = switch ((int) moyenne) {
    case 10, 11 -> "Passable";
    case 12, 13 -> "Assez bien";
    default -> moyenne >= 14 ? "Bien" : "Insuffisant";
};
```

:::danger Comparer des String : equals, pas ==
`==` compare les **références** (est-ce le même objet en mémoire ?), pas le contenu.

```java
String a = new String("java");
String b = "java";
System.out.println(a == b);       // false !
System.out.println(a.equals(b));  // true
```

Pour tout objet (`String`, `Integer`, tes classes…), utilise **`.equals()`**.
:::

## Boucles

```java
// for : quand on connaît le nombre de tours
int total = 0;
for (int i = 1; i <= 5; i++) {
    total += i;
}
System.out.println(total); // 15

// while : tant qu'une condition est vraie
int n = 100;
while (n > 1) {
    n = n / 2;
}

// for-each : parcourir un tableau ou une liste
int[] notes = {12, 8, 15};
for (int note : notes) {
    System.out.println(note);
}
```

## Méthodes

Une méthode regroupe des instructions sous un nom, avec des paramètres et éventuellement une valeur de retour.

```java
static double moyenne(int[] notes) {
    int somme = 0;
    for (int note : notes) {
        somme += note;
    }
    return (double) somme / notes.length;
}

public static void main(String[] args) {
    System.out.println(moyenne(new int[] {12, 8, 15})); // 11.666666666666666
}
```

:::details Pourquoi `static` ?
Une méthode `static` appartient à la classe, pas à un objet : on peut l'appeler sans faire de `new`. C'est pratique pour débuter, mais en programmation objet la plupart des méthodes ne sont **pas** statiques. On voit ça dans la [leçon suivante](/cours/java/01-bases/02-classes-objets).
:::

## Exercices

:::exercise
1. Qu'affiche `System.out.println(10 / 4 + 10 % 4);` ?
2. Écrire une boucle qui affiche les nombres pairs de 0 à 20.
3. Écrire une méthode `static boolean estBissextile(int annee)`. Une année est bissextile si elle est divisible par 4 mais pas par 100, ou si elle est divisible par 400.
4. Pourquoi `byte b = 200;` ne compile-t-il pas ?
:::

:::details Solutions
1. `10 / 4` = 2 (division entière), `10 % 4` = 2 → **4**.
2. ```java
   for (int i = 0; i <= 20; i += 2) {
       System.out.println(i);
   }
   ```
3. ```java
   static boolean estBissextile(int annee) {
       return (annee % 4 == 0 && annee % 100 != 0) || annee % 400 == 0;
   }
   ```
4. Un `byte` va de −128 à 127. Le compilateur refuse 200, qui ne tient pas. Il faudrait forcer avec `(byte) 200`, qui donne… −56.
:::
