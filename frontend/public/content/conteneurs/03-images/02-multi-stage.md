## Le problème des langages compilés

Avec Python, l'image contient l'interpréteur et ton code, et c'est tout. Avec Java, c'est différent : pour **compiler** il faut le **JDK** (*Java Development Kit* : le compilateur `javac`, l'outil `jar`, Maven…), mais pour **exécuter** il suffit du **JRE** (*Java Runtime Environment* : la machine virtuelle `java`). Revois [la compilation Java](/cours/java) si besoin.

Si on compile dans l'image qui sert ensuite à exécuter, l'image de production embarque le compilateur, les sources, les outils de build… qui ne servent plus à rien.

## Un serveur Java dans une image

Notre exemple : un petit serveur web en Java, sans framework, grâce à la classe `HttpServer` fournie avec le JDK.

```java
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;

public class Bonjour {
    public static void main(String[] args) throws Exception {
        HttpServer serveur = HttpServer.create(new InetSocketAddress(8080), 0);
        serveur.createContext("/", echange -> {
            byte[] corps = ("Bonjour depuis Java " + Runtime.version().feature() + " !\n")
                    .getBytes(StandardCharsets.UTF_8);
            echange.sendResponseHeaders(200, corps.length);
            echange.getResponseBody().write(corps);
            echange.close();
        });
        serveur.start();
        System.out.println("Serveur Java prêt sur le port 8080");
    }
}
```

### Version naïve : tout dans une image

```dockerfile
FROM eclipse-temurin:21-jdk-alpine
WORKDIR /src
COPY Bonjour.java .
RUN javac Bonjour.java && jar --create --file bonjour.jar --main-class Bonjour *.class
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "bonjour.jar"]
```

`eclipse-temurin` est une distribution libre et gratuite de Java (par la fondation Eclipse) ; le tag `21-jdk-alpine` veut dire « Java 21, le JDK complet, sur Alpine ». Le `RUN` compile (`javac`) puis emballe les `.class` dans un fichier `.jar` exécutable (`jar --create … --main-class Bonjour`).

```bash
docker build -f Dockerfile.simple -t bonjour-java:simple .
docker run --rm --entrypoint ls bonjour-java:simple
docker run --rm --entrypoint javac bonjour-java:simple -version
```

```text
Bonjour.class
Bonjour.java
bonjour.jar
javac 21.0.13.1
```

(`-f` indique un autre nom de Dockerfile que `Dockerfile`.) Ça marche, mais l'image contient les sources, les `.class` intermédiaires et tout le JDK.

## Le multi-stage : construire dans une image, livrer dans une autre

:::definition Build multi-stage
Un Dockerfile **multi-stage** (multi-étapes) contient **plusieurs `FROM`**. Chaque `FROM` commence une nouvelle étape, avec sa propre image de base. Une étape peut copier des fichiers produits par une étape précédente (`COPY --from=…`). **Seule la dernière étape** devient l'image finale : les autres ne servent qu'à fabriquer.
:::

```dockerfile
# --- Étape 1 : compiler (image avec le JDK) ---
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /src
COPY Bonjour.java .
RUN javac Bonjour.java && jar --create --file bonjour.jar --main-class Bonjour *.class

# --- Étape 2 : exécuter (image avec seulement le JRE) ---
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /src/bonjour.jar app.jar
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Ce qui est nouveau :

| Ligne | Sens |
|---|---|
| `FROM … AS build` | donne un **nom** à l'étape (`build`) |
| `FROM eclipse-temurin:21-jre-alpine` | deuxième étape, repart **de zéro** sur une image qui n'a que le JRE |
| `COPY --from=build /src/bonjour.jar app.jar` | copie **un seul fichier** depuis l'étape `build`, pas depuis ton PC |
| `RUN addgroup -S app && adduser -S app -G app` puis `USER app` | crée un utilisateur système `app` et l'utilise (pas de root) |

```bash
docker build -t bonjour-java:1.0 .
```

```text
#6 [build 1/4] FROM docker.io/library/eclipse-temurin:21-jdk-alpine@sha256:c07bb82e…
#7 [build 2/4] WORKDIR /src
#8 [stage-1 1/4] FROM docker.io/library/eclipse-temurin:21-jre-alpine@sha256:5d7689f4…
#9 [stage-1 2/4] WORKDIR /app
#10 [build 3/4] COPY Bonjour.java .
#11 [build 4/4] RUN javac Bonjour.java && jar --create --file bonjour.jar --main-class Bonjour *.class
#12 [stage-1 3/4] RUN addgroup -S app && adduser -S app -G app
#12 DONE 0.3s
#11 DONE 1.2s
#13 [stage-1 4/4] COPY --from=build /src/bonjour.jar app.jar
```

(Digests raccourcis.) Les étapes sont nommées `build` et `stage-1` (la seconde n'a pas de nom). Remarque que Docker avance **les deux étapes en parallèle** : il crée l'utilisateur pendant que `javac` compile. Il n'attend que pour le `COPY --from=build`.

### Le résultat

```bash
docker images bonjour-java
```

```text
IMAGE                 ID             DISK USAGE   CONTENT SIZE   EXTRA
bonjour-java:1.0      5273a96ad6f4        295MB         76.7MB
bonjour-java:simple   1e598c433dbf        562MB          186MB
```

**Deux fois plus légère** (et 2,4 fois moins à télécharger). Et dedans :

```bash
docker run -d --name java1 -p 8080:8080 bonjour-java:1.0
curl -s http://localhost:8080
docker exec java1 whoami
docker exec java1 ls -l
docker exec java1 javac -version
```

```text
bb4aae516b5bad4853f52bcf29ae6a6e40b3655e3ecb4a0b53c6a6874ac5817b
Bonjour depuis Java 21 !
app
total 4
-rw-r--r-- 1 root root 1610 Dec  5 03:07 app.jar
OCI runtime exec failed: exec failed: unable to start container process: exec: "javac": executable file not found in $PATH
```

Un seul fichier de 1 610 octets, un utilisateur sans droits, et pas de compilateur. Moins de choses dans l'image, c'est aussi **moins de failles possibles** : un attaquant qui entrerait dans le conteneur n'aurait même pas de `javac` sous la main.

:::tip Pas seulement pour Java
Le multi-stage sert à tous les langages qui ont une étape de construction : Go, Rust, C (on compile avec `gcc`, on livre un binaire), et aussi le JavaScript d'un site (on compile avec Node, on livre des fichiers statiques). C'est ce que fait ce site, juste en dessous.
:::

## Les Dockerfile de ce site

Ce site lui-même tourne dans deux conteneurs. Voici leurs vrais Dockerfile, tels qu'ils sont dans le dépôt.

### Le back : Spring Boot (`backend/Dockerfile`)

Le back est une application [Spring Boot](/cours/spring-boot) (voir [ta première API REST](/cours/spring-boot/01-demarrer/01-premiere-api)), construite avec **Maven**, l'outil qui télécharge les dépendances Java et fabrique le `.jar`.

```dockerfile
# --- Build Maven -------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q package -DskipTests

# --- Runtime -----------------------------------------------------------------
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /app/target/*.jar app.jar
USER app
EXPOSE 8080
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health | grep -q UP || exit 1
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
```

Tu sais maintenant lire presque toutes les lignes :

1. **Étape `build`**, sur une image qui contient Maven et le JDK 21.
2. `COPY pom.xml` **seul**, puis `mvn dependency:go-offline` : Maven télécharge toutes les dépendances listées dans `pom.xml`. C'est la [règle d'or du cache](/cours/conteneurs/03-images/01-dockerfile#l-ordre-des-instructions-compte) : tant que `pom.xml` ne change pas, ce téléchargement (le plus long) reste en cache.
3. `COPY src` puis `mvn package -DskipTests` : compile et produit `target/<nom>-<version>.jar`, sans relancer les tests (ils tournent ailleurs, avec `./mvnw verify`). `-B -q` : mode non interactif et silencieux.
4. **Étape finale** sur le JRE Alpine, avec un utilisateur `app`, et seulement le `.jar` (`*.jar` évite d'écrire la version dans le Dockerfile).
5. `ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"` : la JVM pourra utiliser jusqu'à 75 % de la mémoire **accordée au conteneur** (elle lit la limite du cgroup, voir [les cgroups](/cours/conteneurs/01-virtualisation/02-conteneurs-linux#les-cgroups-limiter-les-ressources)).
6. `HEALTHCHECK` : toutes les 30 secondes, Docker interroge `/actuator/health` ; si la réponse ne contient pas `UP`, le conteneur est marqué *unhealthy*. On l'exploite avec [Compose](/cours/conteneurs/04-compose/02-compose-projet).
7. `ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]` : la forme exec ne remplace **pas** les variables (`$JAVA_OPTS` resterait tel quel). On passe donc par `sh -c` pour que le shell remplace `$JAVA_OPTS`… puis `exec` **remplace** le shell par `java`. Résultat : `java` est bien le PID 1 et reçoit `SIGTERM` (le [piège du PID 1](/cours/conteneurs/03-images/01-dockerfile#forme-exec-et-forme-shell-le-piege-du-pid-1) est évité).

Le point 7 se vérifie sur notre `bonjour-java`, en lui donnant le même `ENV` et le même `ENTRYPOINT` :

```bash
docker run -d --name jo bonjour-java:opts
docker exec jo ps -o pid,args
```

```text
PID   COMMAND
    1 java -XX:MaxRAMPercentage=75 -jar app.jar
   26 ps -o pid,args
```

`sh` a disparu, `java` est le PID 1, et la variable a bien été remplacée. Avec `docker run -e JAVA_OPTS="-Xmx64m" …`, le PID 1 devient `java -Xmx64m -jar app.jar` : on règle la JVM sans reconstruire l'image.

### Le front : Angular servi par nginx (`frontend/Dockerfile`)

```dockerfile
# --- Build Angular -----------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- Serveur statique nginx --------------------------------------------------
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
```

- L'étape `build` utilise **Node.js** : `npm ci` installe les dépendances (des centaines de Mo dans `node_modules`), `npm run build` compile le TypeScript d'Angular en quelques fichiers HTML, CSS et JavaScript dans `dist/frontend/browser`.
- L'étape finale est un simple **nginx** : un serveur web qui envoie des fichiers (voir le cours [Services web](/cours/services-web/01-serveur-web/02-site-statique)). Ni Node, ni `node_modules`, ni le code TypeScript : seulement le résultat compilé et la configuration `nginx.conf`.
- Pas de `CMD` : l'image `nginx` en a déjà un (lancer nginx), qui est **hérité**.

:::info Pourquoi deux images différentes à la fin ?
Le back a besoin d'une JVM qui tourne en permanence ; le front n'est qu'un ensemble de fichiers, qu'un serveur web très léger sait envoyer. Chacun prend la plus petite image qui lui suffit.
:::

## Les tags

Une image peut avoir **plusieurs noms**. `docker tag` en ajoute un, sans rien copier :

```bash
docker tag bonjour:1.3 bonjour:latest
docker images bonjour
```

```text
IMAGE             ID             DISK USAGE   CONTENT SIZE   EXTRA
…
bonjour:1.3       831088692df4       74.2MB         18.1MB
bonjour:latest    831088692df4       74.2MB         18.1MB
…
```

Même `ID` : c'est **la même image** sous deux étiquettes. Une convention courante pour une application en version 1.3.2 :

| Tag | Pointe vers… | Qui l'utilise ? |
|---|---|---|
| `1.3.2` | cette version exacte, pour toujours | la production (reproductible) |
| `1.3` | la dernière 1.3.x | qui veut les correctifs automatiquement |
| `1` | la dernière 1.x.x | |
| `latest` | la dernière version tout court | les essais |

C'est le système de **versionnage sémantique** (`MAJEUR.MINEUR.CORRECTIF`). Les images officielles le suivent : `nginx:1.29-alpine` (dans le Dockerfile du front) reçoit les correctifs de sécurité de nginx 1.29 sans changer de version mineure.

## Les registres : docker push et docker pull

Pour qu'un serveur (ou un collègue) utilise ton image, tu l'envoies dans un **registre**. Le nom complet d'une image contient l'adresse du registre :

```text
ghcr.io/moncompte/bonjour:1.3
└──┬──┘ └───┬────┘ └──┬──┘ └┬┘
registre  compte     nom   tag
```

Sans registre dans le nom, c'est Docker Hub (`docker.io`) ; et pour les images officielles, le compte est `library` : `nginx:alpine` est en fait `docker.io/library/nginx:alpine`. Tu as vu ce nom complet dans la sortie de `docker build` (`load metadata for docker.io/library/python:3.12-alpine`).

### Essai avec un registre sur ta machine

Le registre de Docker est lui-même… une image, `registry`. On en lance un sur le port 5000, et on y envoie `bonjour:1.3` :

```bash
docker run -d --name registre -p 5000:5000 registry:2
docker tag bonjour:1.3 localhost:5000/bonjour:1.3
docker push localhost:5000/bonjour:1.3
```

```text
a5b6f1c3e98f63bf4d8a50c49f26050ba58cb65d8b96648cca914bfa0f69aa73
The push refers to repository [localhost:5000/bonjour]
a1ed0f1eb742: Pushed
44136fa355b3: Pushed
aa121b1b1cdb: Pushed
…
113b91713f05: Pushed
0035b4d4e2a6: Pushed
1.3: digest: sha256:831088692df41f0990b038d157ab830abb44cf2571ec20bc0d8fbc7459cfefb3 size: 856
```

Pour envoyer, on **renomme** l'image avec l'adresse du registre (`localhost:5000/…`), puis `docker push` envoie chaque couche. Le registre a une API web, qu'on peut interroger avec `curl` :

```bash
curl -s http://localhost:5000/v2/_catalog
curl -s http://localhost:5000/v2/bonjour/tags/list
```

```text
{"repositories":["bonjour"]}
{"name":"bonjour","tags":["1.3"]}
```

N'importe quelle machine qui peut joindre ce registre peut maintenant faire `docker pull` (ou directement `docker run`) de `<adresse>:5000/bonjour:1.3`.

### Sur un vrai registre

Pour Docker Hub ou GitHub, il faut d'abord un compte, et s'identifier :

```bash
docker login ghcr.io                     # demande l'identifiant et un jeton d'accès
docker tag bonjour:1.3 ghcr.io/moncompte/bonjour:1.3
docker push ghcr.io/moncompte/bonjour:1.3
```

:::warning Public ou privé ?
Sur Docker Hub, un dépôt est **public** par défaut : tout le monde peut télécharger ton image… et ce qu'elle contient. Raison de plus pour n'y laisser **aucun secret** (voir [.dockerignore](/cours/conteneurs/03-images/01-dockerfile#le-contexte-et-dockerignore)).
:::

:::info Dans la vraie vie : l'intégration continue
On ne lance presque jamais `docker push` à la main. À chaque `git push`, un service d'**intégration continue** (GitHub Actions, GitLab CI) lance les tests, construit l'image et la pousse dans le registre avec le bon tag. Le serveur de production n'a plus qu'à la télécharger.
:::

## Récapitulatif

| Je veux… | Je fais… |
|---|---|
| compiler sans garder les outils | multi-stage : `FROM … AS build`, puis `FROM` léger et `COPY --from=build` |
| exécuter du Java | image finale `eclipse-temurin:21-jre-alpine` (JRE, pas JDK) |
| une variable dans `ENTRYPOINT` | `["sh", "-c", "exec programme $VAR"]` |
| donner un autre nom à une image | `docker tag source cible` |
| publier | `docker login`, `docker tag … registre/compte/nom:tag`, `docker push …` |

## QCM

:::quiz Teste-toi
? Dans un Dockerfile multi-stage, quelle étape devient l'image finale ?
- [ ] La première
- [x] La dernière
- [ ] Celle qui s'appelle `final`
> Les étapes précédentes ne servent qu'à fabriquer des fichiers qu'on copie avec `COPY --from`.

? Que fait `COPY --from=build /src/app.jar app.jar` ?
- [ ] Copie `app.jar` depuis ton PC
- [x] Copie `app.jar` depuis l'étape nommée `build` du même Dockerfile
- [ ] Télécharge `app.jar` depuis un registre nommé `build`
> `--from` désigne une étape (ou une image) au lieu du contexte de construction.

? Pourquoi l'image finale d'une application Java utilise-t-elle un JRE et pas un JDK ?
- [ ] Le JRE est plus rapide
- [x] Pour exécuter, la JVM suffit : le compilateur et les outils du JDK alourdissent l'image et augmentent la surface d'attaque
- [ ] Le JDK ne fonctionne pas sur Alpine
> 295 Mo au lieu de 562 Mo dans notre exemple.

? Dans `backend/Dockerfile`, pourquoi `COPY pom.xml` puis `RUN mvn dependency:go-offline` **avant** `COPY src` ?
- [x] Pour que le téléchargement des dépendances reste en cache tant que `pom.xml` ne change pas
- [ ] Parce que Maven refuse de compiler sans connexion
- [ ] Pour que l'image finale contienne les dépendances en double
> Même idée que `package.json` puis `npm ci` pour le front.

? Pourquoi `ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]` contient-il `exec` ?
- [ ] Pour lancer Java en arrière-plan
- [x] Pour que `java` remplace `sh` et devienne le PID 1, qui reçoit `SIGTERM`
- [ ] Parce que `sh -c` l'exige
> Sans `exec`, `sh` resterait PID 1 et l'arrêt prendrait 10 secondes.

? `docker tag bonjour:1.3 bonjour:latest` puis `docker images` : combien de place en plus ?
- [x] Aucune : c'est la même image (même ID) sous deux noms
- [ ] 74 Mo : l'image est copiée
- [ ] La taille d'une couche
> Un tag n'est qu'une étiquette.

? Quel est le nom complet de l'image `nginx:alpine` ?
- [ ] `nginx.org/nginx:alpine`
- [x] `docker.io/library/nginx:alpine`
- [ ] `localhost/nginx:alpine`
> Registre par défaut : Docker Hub ; compte des images officielles : `library`.
:::

## Exercices

:::exercise
Ces exercices se font sur une machine avec Docker (pas dans le labo).

1. Construis `bonjour-java:simple` et `bonjour-java:1.0` à partir des Dockerfile de cette leçon. Compare leur taille avec `docker images`. Vérifie que `Bonjour.java` n'est **pas** dans l'image finale.
2. Dans le Dockerfile multi-stage, on remplace `FROM eclipse-temurin:21-jre-alpine` par `FROM alpine:3.20`. Le build réussit-il ? Et le `docker run` ? Pourquoi ?
3. Écris un Dockerfile multi-stage pour `Bonjour.java` **sans fichier `.jar`** : l'étape `build` compile avec `javac -d classes Bonjour.java` (les `.class` vont dans le dossier `classes`), l'image finale ne reçoit que les `.class` et lance `java -cp /app Bonjour`.
4. Dans `frontend/Dockerfile`, pourquoi n'y a-t-il ni `CMD` ni `ENTRYPOINT` ? Que lance le conteneur ?
5. Lance un registre local, pousse-y `alpine:3.20` sous le nom `localhost:5000/mon-alpine:1.0`, supprime l'image locale `localhost:5000/mon-alpine:1.0`, puis lance `docker run --rm localhost:5000/mon-alpine:1.0 echo ok`.
6. Ton application est en version 2.4.1. Quels tags donnerais-tu à l'image ? Et quel tag mettrais-tu dans la configuration du serveur de production ?
:::

:::details Solutions
1. 562 Mo pour `simple`, 295 Mo pour `1.0`. `docker run --rm --entrypoint ls bonjour-java:1.0` n'affiche que `app.jar` : les sources sont restées dans l'étape `build`, qui n'est pas livrée.
2. Le build réussit (copier un `.jar` dans Alpine ne pose aucun problème), mais le lancement échoue : Alpine ne contient pas `java`, donc `ENTRYPOINT ["java", …]` donne `exec: "java": executable file not found in $PATH`. Il faut une image de base qui contient une JVM.
3. ```dockerfile
   FROM eclipse-temurin:21-jdk-alpine AS build
   WORKDIR /src
   COPY Bonjour.java .
   RUN javac -d classes Bonjour.java

   FROM eclipse-temurin:21-jre-alpine
   WORKDIR /app
   COPY --from=build /src/classes/ ./
   EXPOSE 8080
   CMD ["java", "-cp", "/app", "Bonjour"]
   ```
   `-cp /app` (*classpath*) dit à la JVM où chercher les classes. `docker exec … ls` dans le conteneur n'affiche que `Bonjour.class`, et `curl` répond `Bonjour depuis Java 21 !`. Le `.jar` reste plus pratique dès qu'il y a beaucoup de classes et de dépendances.
4. L'image de base `nginx:1.29-alpine` définit déjà un `ENTRYPOINT` (`/docker-entrypoint.sh`, un script de préparation) et un `CMD` (`nginx -g "daemon off;"`), visibles avec `docker image inspect nginx:alpine` : ils sont **hérités** par l'image construite. Le conteneur lance nginx au premier plan.
5. `docker run -d --name registre -p 5000:5000 registry:2`, `docker tag alpine:3.20 localhost:5000/mon-alpine:1.0`, `docker push localhost:5000/mon-alpine:1.0`, `docker rmi localhost:5000/mon-alpine:1.0`, puis `docker run --rm localhost:5000/mon-alpine:1.0 echo ok` : Docker ne trouve pas l'image en local, la télécharge depuis `localhost:5000` et affiche `ok`.
6. `2.4.1`, `2.4`, `2` et `latest` (quatre noms pour la même image). En production, le tag exact `2.4.1` : on sait précisément ce qui tourne, et on revient en arrière en remettant l'ancien numéro.
:::
