# Les bases de l'informatique

Plateforme de cours pour débuter en BUT informatique : architecture des ordinateurs, Java, Clean Code,
Spring Boot, Git… En ligne sur https://cours.alex.cyrildemand.fr

- **Front** : Angular 22, contenu en Markdown (`frontend/public/content/<cours>/`)
- **Back** : Spring Boot 4 / Java 21 (API, prête pour les futures fonctionnalités)
- **Déploiement** : Docker Compose (nginx + Spring Boot)

## Démarrer

```bash
# Front seul (suffisant pour écrire du contenu)
cd frontend && npm install && npm start      # http://localhost:4200

# Back
cd backend && ./mvnw spring-boot:run          # http://localhost:8080

# Tout en Docker
cp .env.example .env
docker compose up -d --build                  # http://localhost:8080
```

## Écrire une leçon

1. Ajouter `frontend/public/content/<cours>/<chapitre>/<slug>.md`
2. La déclarer dans `frontend/public/content/<cours>/manifest.json`

Nouveau cours : l'ajouter dans `frontend/public/content/courses.json`, puis créer son dossier et son `manifest.json`.

Syntaxe (encadrés, accordéons, tableaux…) : [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md).
Conventions pour les agents IA et les humains : [AGENTS.md](AGENTS.md).
Équipe d'agents Claude Code (orchestrateur, dev front, dev back, testeur, documentaliste) : `claude --agent orchestrateur`, voir [CLAUDE.md](CLAUDE.md).
