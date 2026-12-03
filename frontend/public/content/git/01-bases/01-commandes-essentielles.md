## À quoi sert Git ?

Sans outil, on finit avec des dossiers `projet_v2_final_VRAIMENT_final.zip`. **Git** garde l'historique complet de ton code : tu peux revenir en arrière, voir qui a changé quoi et pourquoi, et travailler à plusieurs sans s'écraser.

:::definition Git, GitHub
- **Git** est un logiciel de **gestion de versions** qui tourne sur ta machine.
- **GitHub** (ou GitLab, Bitbucket…) est un site qui héberge des dépôts Git en ligne, pour les partager et collaborer.

Git fonctionne très bien sans GitHub. L'inverse, non.
:::

## Les trois zones

Un fichier passe par trois zones avant d'entrer dans l'historique :

| Zone | Contenu | Pour y aller |
|---|---|---|
| **Répertoire de travail** | Tes fichiers tels que tu les modifies | — |
| **Index** (*staging area*) | Les changements que tu prépares pour le prochain commit | `git add` |
| **Dépôt** (historique) | Les commits enregistrés | `git commit` |

:::definition Commit
Un **commit** est une photo de ton projet à un instant donné, avec un message qui explique ce qui a changé. Chaque commit a un identifiant unique (un hash SHA-1 en hexadécimal, par exemple `9b832a6…`) et pointe vers le commit précédent.
:::

## Configurer Git (une seule fois)

```bash
git config --global user.name "Ton Nom"
git config --global user.email "ton.email@exemple.fr"
git config --global init.defaultBranch main
```

## Créer un dépôt et faire un premier commit

```bash
mkdir mon-projet && cd mon-projet
git init
echo "# Mon projet" > README.md
git status
```

```text
On branch main

No commits yet

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	README.md
```

```bash
git add README.md
git commit -m "Ajoute le README"
git log --oneline
# 9b832a6 Ajoute le README
```

:::tip git status, tout le temps
`git status` te dit toujours où tu en es : la branche courante, les fichiers modifiés, ceux qui sont dans l'index. En cas de doute, tape `git status`.
:::

## Les commandes du quotidien

| Commande | Effet |
|---|---|
| `git status` | État des fichiers |
| `git add <fichier>` / `git add .` | Ajoute à l'index un fichier, ou tout le dossier |
| `git commit -m "message"` | Enregistre l'index dans l'historique |
| `git log --oneline --graph` | Historique compact |
| `git diff` | Changements pas encore ajoutés à l'index |
| `git diff --staged` | Changements dans l'index, prêts à être commités |
| `git restore <fichier>` | Annule les modifications non commitées d'un fichier |
| `git restore --staged <fichier>` | Retire un fichier de l'index (sans perdre les modifs) |

:::details Écrire un bon message de commit
- Une première ligne courte (50 caractères environ), à l'impératif : « Ajoute la validation de l'email », pas « modifs » ni « fix ».
- Si besoin, une ligne vide puis une explication du **pourquoi**.
- Un commit = un changement cohérent. Mieux vaut trois petits commits qu'un énorme « tout le TP ».
:::

## Les branches

Une **branche** est une ligne de développement parallèle. On crée une branche pour chaque fonctionnalité, sans toucher à `main` tant que ce n'est pas prêt.

```bash
git switch -c feature/login        # crée la branche et s'y place
# … on code, on commit …
git add .
git commit -m "Ajoute la page de login"

git switch main                    # retour sur main
git merge feature/login            # intègre la branche dans main
```

```text
Updating 9b832a6..154f530
Fast-forward
 login.txt | 1 +
 1 file changed, 1 insertion(+)
```

:::note Fast-forward
Ici `main` n'avait pas bougé pendant qu'on travaillait sur la branche : Git a juste « avancé » `main` jusqu'au dernier commit de la branche. Si les deux branches ont évolué, Git crée un **commit de fusion** (*merge commit*).
:::

### Les conflits

Si les deux branches ont modifié **les mêmes lignes** d'un fichier, Git ne peut pas choisir à ta place. Il marque le conflit dans le fichier :

```text
<<<<<<< HEAD
int max = 10;
=======
int max = 20;
>>>>>>> feature/login
```

Pour le résoudre : édite le fichier pour garder la bonne version et supprime les marqueurs, puis `git add` le fichier et `git commit`.

## Travailler avec GitHub

```bash
# Récupérer un dépôt existant
git clone https://github.com/utilisateur/projet.git

# Lier un dépôt local à un dépôt GitHub vide, puis envoyer
git remote add origin https://github.com/utilisateur/projet.git
git push -u origin main

# Ensuite, au quotidien
git pull     # récupère et intègre les changements des autres
git push     # envoie tes commits
```

:::warning Toujours pull avant de push
Si quelqu'un a poussé avant toi, ton `git push` est refusé. Fais `git pull`, règle les éventuels conflits, puis `git push`.
:::

## Le fichier .gitignore

Certains fichiers ne doivent **jamais** être versionnés : les fichiers compilés, les dépendances téléchargées, les réglages de ton IDE et surtout les **mots de passe**.

```text
# .gitignore pour un projet Java / Maven
target/
*.class
.idea/
*.iml
.env
```

:::danger Un secret commité est un secret publié
Si tu commites un mot de passe ou une clé d'API, il reste dans l'historique même après l'avoir supprimé du fichier. Change immédiatement le secret concerné.
:::

## Exercices

:::exercise
1. Quelle est la différence entre `git add` et `git commit` ?
2. Tu as modifié `Main.java` mais tu veux revenir à la version du dernier commit. Quelle commande utiliser ?
3. Dans quel ordre taper les commandes pour : créer une branche `fix/calcul`, y commiter une correction, puis l'intégrer dans `main` ?
4. Ton `git push` est refusé avec le message `rejected … (fetch first)`. Pourquoi, et que faire ?
:::

:::details Solutions
1. `git add` place des changements dans l'**index** (on prépare). `git commit` enregistre le contenu de l'index dans l'**historique** (on valide).
2. `git restore Main.java`. Attention : les modifications sont perdues.
3. `git switch -c fix/calcul` → modifier → `git add .` → `git commit -m "Corrige le calcul de la moyenne"` → `git switch main` → `git merge fix/calcul`.
4. Le dépôt distant contient des commits que tu n'as pas en local. Fais `git pull` (et règle les conflits s'il y en a), puis `git push`.
:::
