# CLAUDE.md

Toutes les instructions du projet sont dans [AGENTS.md](AGENTS.md), partagé avec les autres agents IA.

@AGENTS.md

## Spécifique à Claude Code

- Pour vérifier visuellement une page, lancer `npm start` dans `frontend/` puis faire une capture avec Playwright.
- Pour écrire du contenu, exécuter les commandes Linux citées (`xxd`, `od`, `printf`…) et recopier leur sortie réelle plutôt que de l'inventer.

## L'équipe d'agents (`.claude/agents/`)

Le dépôt définit cinq sous-agents Claude Code. Chacun a un rôle, un périmètre de fichiers et une
checklist de fin.

| Agent | Rôle | Fichiers dont il est responsable |
|---|---|---|
| `orchestrateur` | découpe la demande, délègue, vérifie, résume | aucun (il ne code pas) |
| `dev-front` | Angular : pages, composants, rendu Markdown, styles | `frontend/src/`, config Angular, `nginx.conf` |
| `dev-back` | Spring Boot : API `/api/...`, données, tests back | `backend/`, `docker-compose.yml` |
| `documentaliste` | rédige les cours et vérifie chaque valeur | `frontend/public/content/`, `docs/`, `README.md` |
| `testeur` | build, tests, `check:content`, captures, relecture | les tests uniquement ; il signale, il ne corrige pas |

### Lancer l'équipe

```bash
claude --agent orchestrateur
```

La session principale devient l'orchestrateur : elle ne peut que lire et déléguer aux quatre
autres agents. Exemple de demande : « Ajoute un cours SQL avec un chapitre sur les jointures ».

Sans `--agent`, une session normale peut aussi utiliser les agents : `/agents` les liste, et on
peut en demander un explicitement (« utilise le documentaliste pour… »).

### Workflow

1. **Orchestrateur** : comprend la demande, fixe le contrat (URL et JSON d'API, nom d'un bloc
   Markdown…) et découpe en tâches, une par agent.
2. **Agents métier** en parallèle quand les tâches sont indépendantes :
   - nouveau contenu : `documentaliste` ;
   - nouveau bloc Markdown : `dev-front` puis `documentaliste` ;
   - fonctionnalité complète : `dev-back` et `dev-front` en parallèle sur le même contrat ;
   - bug : `testeur` écrit le test qui échoue, puis l'agent responsable corrige.
3. **Testeur** : verdict `OK` ou `À CORRIGER`. En cas de problème, l'orchestrateur renvoie la
   correction au bon agent, puis repasse par le testeur.
4. **Orchestrateur** : résume ce qui a été fait et vérifié.

Règles : un fichier n'a qu'un responsable ; rien n'est fini sans le rapport du testeur ; les
sous-agents ne lancent pas d'autres agents, c'est l'orchestrateur qui fait les relais.

Pour modifier un agent, éditer son fichier dans `.claude/agents/` (frontmatter `name`,
`description`, `tools`, puis les instructions en Markdown).
