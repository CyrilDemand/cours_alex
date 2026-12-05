# AGENTS.md

Guide pour les agents IA (Claude Code, Codex, Cursor…) qui travaillent sur ce dépôt.
Langue du projet : **français** (contenu, UI, commits, commentaires).

## Le projet

Plateforme de **cours d'informatique pour débutants** (public : étudiant en DUT/BUT informatique).
Plusieurs cours indépendants : Architecture des ordinateurs (binaire, hexa, ASCII, Unicode, fichiers
sous Linux), Développement Java, Clean Code, Spring Boot, Git… Chaque cours a ses chapitres et ses leçons.

Le contenu est le cœur du projet. Il est écrit en **Markdown** et rendu par le front Angular,
avec des composants enrichis : encadrés, accordéons, tableaux, code coloré.
Niveau : débutant. Expliquer chaque terme la première fois, partir d'exemples concrets.

## Structure

```
.
├── frontend/                      Angular 22 (standalone, signals, zoneless)
│   ├── public/content/            ← LE CONTENU
│   │   ├── courses.json           catalogue : la liste des cours (ordre = ordre d'affichage)
│   │   └── <cours>/
│   │       ├── manifest.json      sommaire du cours : chapitres → leçons
│   │       └── <chapitre>/<leçon>.md   une leçon = un fichier Markdown
│   ├── public/sql/                bases d'entraînement SQL (niveau-1..3.sql) + entrainement.json (exercices)
│   ├── src/app/core/sql/          SQLite dans le navigateur (sql.js) : exécution, schéma, MCD, garde-fou d'index
│   ├── src/app/core/              services : contenu, rendu Markdown, thème
│   ├── src/app/layout/            shell : en-tête + barre latérale (cours ou sommaire, recherche)
│   ├── src/app/pages/             home (catalogue), course, lesson, converter, atelier-bdd, entrainement-sql (outils), not-found
│   ├── src/styles/                thème (variables CSS clair/sombre), prose, coloration
│   ├── nginx.conf                 serveur de prod : SPA + proxy /api → backend
│   └── Dockerfile
├── backend/                       Spring Boot 4 / Java 21 (API, optionnelle pour l'instant)
│   ├── src/main/java/fr/cours/archi/
│   └── Dockerfile
├── vm/                            Labo Linux : VM x86 (v86) dans le navigateur, rootfs, build, essayer.mjs
├── docs/CONTENT_GUIDE.md          syntaxe Markdown du cours (encadrés, accordéons…)
├── .claude/agents/                équipe d'agents Claude Code (orchestrateur, dev-front, dev-back…)
└── docker-compose.yml             backend + frontend (nginx) → port ${HTTP_PORT:-8080}
```

## Commandes

| Action | Commande |
|---|---|
| Front en dev (http://localhost:4200) | `cd frontend && npm install && npm start` |
| Build front | `cd frontend && npm run build` |
| Tests front (Vitest) | `cd frontend && npm test -- --watch=false` |
| Vérifier le contenu (manifests, liens) | `cd frontend && npm run check:content` |
| Back en dev (http://localhost:8080) | `cd backend && ./mvnw spring-boot:run` |
| Tests back | `cd backend && ./mvnw verify` |
| Tout en Docker | `docker compose up -d --build` |

En dev, le front n'appelle pas encore le back. Si une page en a besoin, ajouter un
`proxy.conf.json` (`/api` → `http://localhost:8080`) dans `angular.json`.

## Ajouter ou modifier du contenu (cas le plus fréquent)

Nouvelle leçon dans un cours existant :
1. Créer `frontend/public/content/<cours>/<id-chapitre>/<slug>.md`.
2. La déclarer dans `frontend/public/content/<cours>/manifest.json` (`slug`, `title`, `summary`, `minutes`, `tags`).
3. URL de la leçon : `/cours/<cours>/<id-chapitre>/<slug>`.
4. Respecter la syntaxe de [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md).

Nouveau cours :
1. L'ajouter dans `frontend/public/content/courses.json` (`id`, `title`, `description`, `icon` de 1 à 3 caractères, `level`, `tags`).
2. Créer `frontend/public/content/<id>/manifest.json` et au moins une leçon.
3. URL du cours : `/cours/<id>`. Aucun code à modifier.

Règles de contenu :
- Ne **pas** mettre de titre `#` (h1) dans le Markdown : il vient de `title` dans le manifest. Commencer par `##`.
- Les `##` / `###` alimentent le sommaire « Sur cette page ».
- Chaque leçon finit par une section `## Exercices` : un bloc `:::exercise`, puis les solutions dans `:::details Solutions`.
- **Vérifier chaque valeur** (conversion, octet, sortie de commande). Une erreur dans un cours d'archi est grave :
  recalculer, et quand c'est possible exécuter la commande Linux pour copier sa vraie sortie.
- Liens internes en absolu : `/cours/architecture-ordinateurs/02-texte/01-ascii`, `/cours/java`, `/outils/convertisseur`.
- Commandes Linux/réseau des leçons : les exécuter dans la VM du labo (`node vm/essayer.mjs 'cmd'`, voir vm/README.md) et tester chaque TP `:::labo` avant/après.
- Code Java/Spring des leçons : le compiler et l'exécuter pour vérifier les sorties affichées en commentaire.
- Faire des liens entre cours quand c'est pertinent (ex. types primitifs Java ↔ complément à deux).
- Tutoiement, phrases courtes, un concept par section.

## Conventions de code

### Front (Angular)
- Composants **standalone**, fichiers sans suffixe (`lesson.ts`, `lesson.html`, `lesson.scss`), classe `XxxPage` pour les pages.
- État avec les **signals** (`signal`, `computed`, `input()`), données HTTP avec `httpResource`. Pas de `NgModule`, pas de Zone.js.
- Templates avec le control flow `@if` / `@for` / `@let`.
- Pages chargées en lazy via `loadComponent` dans `app.routes.ts`.
- Styles : utiliser les variables CSS de `src/styles/_theme.scss` (`--accent`, `--border`, `--bg-elevated`…), jamais de couleurs en dur, pour garder le thème sombre cohérent.
- Le rendu Markdown est dans `core/markdown.service.ts` (marked + highlight.js). Pour un nouveau type de bloc `:::xxx`, l'ajouter là, le styler dans `_theme.scss` et le documenter dans `docs/CONTENT_GUIDE.md`.
- Nouveau langage de coloration : l'enregistrer dans `markdown.service.ts` (import `highlight.js/lib/languages/...`).
- Formatage : Prettier (`.prettierrc`, largeur 100, quotes simples).

### Back (Spring Boot)
- Java 21, package racine `fr.cours.archi`, contrôleurs REST sous `/api/...` (nginx proxifie `/api/`).
- DTO en `record`, validation `jakarta.validation`.
- Un test `@WebMvcTest` par contrôleur.
- Santé : `/actuator/health` (utilisé par le healthcheck Docker).

## À faire / pistes

- Le back ne sert aujourd'hui qu'un exemple (`POST /api/encode`). Il est prévu pour : quiz avec correction,
  suivi de progression, recherche plein texte, upload d'un fichier pour en afficher le dump hexa.
- Composants interactifs intégrables dans le Markdown (mini-convertisseur dans une leçon, visualiseur d'octets).
- Cours à étoffer : Java (héritage, interfaces, exceptions, tests JUnit), Clean Code (SOLID, tests),
  Spring Boot (Spring Data JPA, tests, sécurité), Git (rebase, pull requests). Idées de cours : SQL, Linux, algorithmique, HTML/CSS.

## Répartition des rôles

Le travail est découpé en cinq rôles, définis pour Claude Code dans `.claude/agents/`
(détails et workflow dans [CLAUDE.md](CLAUDE.md)). Les autres outils peuvent suivre le même découpage :

| Rôle | Périmètre |
|---|---|
| Orchestrateur | découpe, délègue, vérifie ; ne code pas |
| Dev front | `frontend/src/`, config Angular, `nginx.conf` |
| Dev back | `backend/`, `docker-compose.yml` |
| Documentaliste | `frontend/public/content/`, `docs/`, `README.md` |
| Testeur | tests et vérifications ; signale sans corriger |

## Avant de terminer une tâche

- `npm run build` et `npm test -- --watch=false` dans `frontend/` passent.
- `./mvnw verify` dans `backend/` passe si le back a été touché.
- Nouveau contenu : `npm run check:content` passe, la leçon s'affiche, et ses valeurs ont été vérifiées.
