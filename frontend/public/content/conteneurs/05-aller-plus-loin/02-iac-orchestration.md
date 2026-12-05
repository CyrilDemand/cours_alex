## Décrire au lieu de cliquer

Pour installer un serveur, on peut tout faire à la main : créer la VM dans une interface graphique, s'y connecter en SSH, taper des commandes. Ça marche… une fois. Six mois plus tard, personne ne se souvient de ce qui a été fait, et il faut tout recommencer pour le serveur de test.

Tu as déjà vu l'autre approche : un `Dockerfile` décrit une image, un `compose.yaml` décrit une application. On écrit **ce qu'on veut obtenir** dans un fichier texte, et un outil s'en charge. Cette idée s'étend à toute l'infrastructure.

:::definition Infrastructure as code (IaC)
L'**infrastructure as code** (« l'infrastructure sous forme de code ») consiste à décrire les machines, réseaux, disques, conteneurs… dans des **fichiers texte**, rangés dans Git, qu'un outil applique automatiquement. L'infrastructure devient reproductible, relisible (on fait des revues de code dessus) et versionnée (on sait qui a changé quoi, et on peut revenir en arrière).
:::

Cette leçon présente trois outils très répandus, chacun à un étage différent :

| Outil | Il décrit… | Exemple d'usage |
|---|---|---|
| **Vagrant** | des machines virtuelles de développement | « chaque étudiant a la même VM Ubuntu avec nginx » |
| **Terraform** | une infrastructure complète (VM, réseaux, DNS…) | « 3 serveurs chez un hébergeur, un réseau privé, une adresse IP publique » |
| **Kubernetes** | des conteneurs répartis sur plusieurs machines | « 5 copies de mon API, toujours en marche, mises à jour sans coupure » |

:::note Des exemples à lire
Ces outils ont besoin d'un hyperviseur, d'un compte chez un hébergeur ou d'un cluster : ils ne tournent ni dans le labo ni sur ce site. Les fichiers de cette leçon sont des exemples à lire et à comprendre ; leurs commandes sont décrites sans sortie recopiée. Pour essayer, installe-les sur ton PC en suivant leur documentation officielle.
:::

## Vagrant : des VM de développement reproductibles

**Vagrant** (de la société HashiCorp) pilote un hyperviseur (VirtualBox, libvirt/KVM, VMware… revois [les hyperviseurs](/cours/conteneurs/01-virtualisation/01-machines-virtuelles#l-hyperviseur)) à partir d'un fichier, le `Vagrantfile`. Il part d'une **box** : une image de VM toute prête (Ubuntu, Debian…), téléchargée une fois.

```ruby
Vagrant.configure("2") do |config|
  config.vm.box = "bento/ubuntu-24.04"
  config.vm.hostname = "web"

  # Une adresse sur un réseau privé entre ton PC et la VM
  config.vm.network "private_network", ip: "192.168.56.10"
  # Le port 8080 de ton PC renvoie vers le port 80 de la VM
  config.vm.network "forwarded_port", guest: 80, host: 8080

  config.vm.provider "virtualbox" do |vb|
    vb.memory = 1024
    vb.cpus = 1
  end

  # Commandes lancées au premier démarrage
  config.vm.provision "shell", inline: <<-SHELL
    apt-get update
    apt-get install -y nginx
  SHELL
end
```

Le fichier est écrit en Ruby, mais on n'a pas besoin de connaître Ruby pour le lire : une box, un nom, un réseau, la mémoire, et un script d'installation (le *provisioning*). `forwarded_port` rappelle le `-p 8080:80` de Docker.

| Commande | Effet |
|---|---|
| `vagrant up` | télécharge la box si besoin, crée et démarre la VM, lance le provisioning |
| `vagrant ssh` | ouvre un shell dans la VM (sans configurer SSH toi-même) |
| `vagrant halt` | éteint la VM |
| `vagrant destroy` | supprime la VM |
| `vagrant provision` | relance le script d'installation |

Le dossier du projet est partagé automatiquement dans la VM, sous `/vagrant` : tu modifies ton code avec ton éditeur habituel, il tourne dans la VM.

:::tip Vagrant ou Docker ?
Docker est plus léger et plus rapide pour **une application**. Vagrant sert quand il faut une **vraie machine** : tester un script d'installation de serveur, un noyau différent, un service système (`systemd`), plusieurs machines en réseau pour un TP… ou quand l'application n'existe pas en conteneur.
:::

## Terraform : toute l'infrastructure dans des fichiers

**Terraform** (aussi de HashiCorp ; son équivalent libre s'appelle **OpenTofu**) crée et modifie des **ressources** chez des **fournisseurs** (*providers*) : un hébergeur cloud (AWS, Azure, Google Cloud, OVHcloud, Scaleway…), un DNS, GitHub… et même Docker. On décrit l'état voulu en **HCL** (*HashiCorp Configuration Language*).

Exemple avec le fournisseur Docker : un conteneur nginx, comme `docker run -d --name web -p 8080:80 nginx:alpine`.

```text
terraform {
  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.0"
    }
  }
}

provider "docker" {}

resource "docker_image" "nginx" {
  name         = "nginx:alpine"
  keep_locally = true
}

resource "docker_container" "web" {
  name  = "web"
  image = docker_image.nginx.image_id
  ports {
    internal = 80
    external = 8080
  }
}
```

- `required_providers` : le fournisseur à télécharger (`kreuzwerker/docker`, en version 3.x) ;
- chaque bloc `resource "type" "nom"` décrit **une** ressource ;
- `docker_image.nginx.image_id` : le conteneur **dépend** de l'image. Terraform en déduit l'ordre : l'image d'abord, le conteneur ensuite.

### Le cycle init, plan, apply

| Commande | Effet |
|---|---|
| `terraform init` | télécharge les fournisseurs déclarés |
| `terraform plan` | **compare** les fichiers à ce qui existe, et affiche ce qu'il va faire, sans rien toucher |
| `terraform apply` | affiche le plan, demande confirmation (`yes`), puis l'exécute |
| `terraform destroy` | supprime tout ce qui est décrit |

Le plan marque chaque ressource d'un symbole :

| Symbole | Sens |
|---|---|
| `+` | à créer |
| `~` | à modifier sur place |
| `-` | à supprimer |
| `-/+` | à supprimer puis recréer (le changement ne peut pas se faire sur place) |

Si tu changes `external = 8080` en `8081` et relances `terraform plan`, le conteneur est marqué `-/+` : on ne peut pas changer le port publié d'un conteneur existant, il faut le recréer (comme le fait Compose).

:::definition État (state)
Terraform garde dans un fichier, `terraform.tfstate`, la liste de ce qu'il a créé et des identifiants réels (l'ID du conteneur, de la VM…). C'est grâce à lui qu'il sait quoi modifier au prochain `apply`. Ce fichier contient souvent des secrets : il ne va **pas** dans Git ; en équipe, on le range dans un stockage partagé et protégé.
:::

:::info Et la configuration des serveurs ?
Terraform crée les machines, mais n'installe pas les logiciels **dedans**. Pour ça, on utilise un outil de **gestion de configuration** comme **Ansible** : on décrit dans des fichiers YAML (*playbooks*) les paquets, fichiers et services voulus, et Ansible les applique en SSH sur des dizaines de serveurs à la fois. Ou bien on évite la question : les serveurs ne font tourner que Docker, et tout le reste est dans des images.
:::

## Kubernetes : des conteneurs sur plusieurs machines

### Les limites de Compose

Compose lance des conteneurs sur **une** machine. Si cette machine tombe, tout tombe. Et si ton API a besoin de dix copies pour tenir la charge, il faut plusieurs machines. Il faut alors un **orchestrateur**.

:::definition Orchestrateur
Un **orchestrateur** de conteneurs gère un **cluster** (un groupe de machines, les **nœuds**) comme une seule grosse machine. On lui dit « je veux 5 copies de cette image » ; il choisit sur quels nœuds les lancer, les relance si elles plantent, les déplace si un nœud tombe, et répartit le trafic entre elles.
:::

**Kubernetes** (souvent abrégé **K8s** : K, 8 lettres, s), créé par Google puis confié à une fondation, est l'orchestrateur de référence. Il est proposé « tout prêt » par tous les grands hébergeurs. (Docker a aussi un orchestrateur plus simple, **Swarm**, beaucoup moins utilisé.)

### Les objets de base

| Objet | Rôle | Équivalent approché |
|---|---|---|
| **Pod** | un ou quelques conteneurs qui tournent ensemble sur un même nœud ; la plus petite unité | un conteneur |
| **Deployment** | « je veux N pods identiques à partir de cette image » ; il les recrée et les met à jour | un service Compose avec N copies et `restart` |
| **Service** | une adresse stable et un nom DNS devant un groupe de pods, avec répartition de charge | le nom de service de Compose |
| **Ingress** | les règles d'entrée HTTP : quel nom de domaine va vers quel Service | Traefik et ses labels |

### Un Deployment et un Service

Les objets Kubernetes se décrivent en YAML (on parle de **manifestes**) :

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: bonjour
spec:
  replicas: 3
  selector:
    matchLabels:
      app: bonjour
  template:
    metadata:
      labels:
        app: bonjour
    spec:
      containers:
        - name: bonjour
          image: ghcr.io/moncompte/bonjour:1.3
          ports:
            - containerPort: 8000
          env:
            - name: MESSAGE
              value: "Salut"
          resources:
            limits:
              memory: "128Mi"
              cpu: "500m"
---
apiVersion: v1
kind: Service
metadata:
  name: bonjour
spec:
  selector:
    app: bonjour
  ports:
    - port: 80
      targetPort: 8000
```

Tu y retrouves des choses connues : l'image (avec son registre, voir [docker push](/cours/conteneurs/03-images/02-multi-stage#les-registres-docker-push-et-docker-pull)), le port, une variable d'environnement, des [limites](/cours/conteneurs/05-aller-plus-loin/01-bonnes-pratiques#limiter-les-ressources) (`500m` = 500 millièmes de cœur, soit `--cpus 0.5`). Les nouveautés :

- `replicas: 3` : trois pods identiques ;
- les **labels** `app: bonjour` : le Deployment reconnaît « ses » pods par cette étiquette, et le Service envoie le trafic à tous les pods qui la portent ;
- le Service `bonjour` écoute sur le port 80 et répartit vers le port 8000 des pods ; dans le cluster, les autres applications le joignent par le nom `bonjour`, comme dans Compose.

On envoie ce fichier au cluster avec **`kubectl`**, l'outil en ligne de commande de Kubernetes :

| Commande | Effet |
|---|---|
| `kubectl apply -f bonjour.yaml` | crée ou met à jour les objets décrits (comme `docker compose up -d`) |
| `kubectl get pods` | liste les pods et leur état (comme `docker compose ps`) |
| `kubectl logs <pod>` | journaux d'un pod |
| `kubectl scale deployment bonjour --replicas=5` | passe à 5 copies |
| `kubectl delete -f bonjour.yaml` | supprime les objets |

### Ce que Kubernetes fait pour toi

- **Auto-réparation** : un pod plante ou un nœud tombe ? Le Deployment voit qu'il n'y a plus 3 pods et en recrée un ailleurs.
- **Mise à jour progressive** (*rolling update*) : change l'image en `bonjour:1.4` et réapplique ; Kubernetes remplace les pods un par un, en attendant que chaque nouveau soit prêt (grâce à des tests de santé, comme le [healthcheck](/cours/conteneurs/04-compose/02-compose-projet#attendre-qu-un-service-soit-pret-healthcheck)). Pas de coupure. Si ça se passe mal, `kubectl rollout undo` revient en arrière.
- **Mise à l'échelle** : plus de copies quand la charge monte, éventuellement automatiquement.
- **Secrets et configuration** : des objets `Secret` et `ConfigMap`, montés en fichiers ou en variables.

:::warning Pas pour tous les projets
Kubernetes est puissant, mais complexe à installer, à sécuriser et à surveiller. Pour un site comme celui-ci (deux conteneurs sur un serveur), Docker Compose suffit largement. Kubernetes devient intéressant avec beaucoup de services, plusieurs machines, et une équipe pour s'en occuper.
:::

:::tip Pour essayer sur ton PC
**minikube**, **kind** (*Kubernetes in Docker* : chaque nœud est… un conteneur Docker) ou **k3s** (une version allégée) installent un petit cluster sur une seule machine, suffisant pour apprendre `kubectl`.
:::

## Qui fait quoi ?

Dans une entreprise, ces outils se combinent :

```text
Terraform  ──crée──▶  les machines, le réseau, le cluster Kubernetes chez l'hébergeur
     │
Dockerfile ──construit──▶  les images, poussées dans un registre (intégration continue)
     │
Kubernetes ──lance et surveille──▶  les conteneurs sur les machines du cluster

Vagrant / Docker Compose  ──▶  la même chose en petit, sur le PC du développeur
```

Le point commun : **tout est décrit dans des fichiers, rangés dans Git**. On ne modifie plus un serveur à la main ; on modifie un fichier, on le fait relire, et un outil l'applique.

## Récapitulatif

| Notion | À retenir |
|---|---|
| Infrastructure as code | l'infrastructure décrite dans des fichiers versionnés, appliqués par un outil |
| Vagrant | `Vagrantfile` → VM de développement ; `vagrant up`, `ssh`, `halt`, `destroy` |
| Terraform | fichiers HCL → ressources chez des fournisseurs ; `init`, `plan`, `apply`, `destroy` ; état dans `terraform.tfstate` |
| Ansible | configure le contenu des serveurs, en SSH |
| Orchestrateur | gère des conteneurs sur un cluster de plusieurs machines |
| Kubernetes | Pod, Deployment (N copies), Service (nom stable et répartition), Ingress ; `kubectl apply -f` |

## QCM

:::quiz Teste-toi
? Quel est le principal intérêt de l'infrastructure as code ?
- [ ] Les serveurs vont plus vite
- [x] L'infrastructure est reproductible, relisible et versionnée dans Git
- [ ] On n'a plus besoin de serveurs
> On peut recréer un environnement identique, savoir qui a changé quoi, et revenir en arrière.

? À quoi sert Vagrant ?
- [x] À créer et configurer des machines virtuelles de développement à partir d'un fichier
- [ ] À construire des images Docker
- [ ] À répartir des conteneurs sur plusieurs machines
> Il pilote un hyperviseur comme VirtualBox à partir d'un `Vagrantfile`.

? Que fait `terraform plan` ?
- [ ] Il crée les ressources
- [x] Il affiche ce qui serait créé, modifié ou supprimé, sans rien toucher
- [ ] Il dessine un schéma de l'infrastructure
> On relit le plan avant de lancer `terraform apply`.

? Dans un plan Terraform, que signifie `-/+` devant une ressource ?
- [ ] Elle est inchangée
- [ ] Elle sera modifiée sur place
- [x] Elle sera supprimée puis recréée
> Certains changements (comme le port publié d'un conteneur) ne peuvent pas se faire sur place.

? Pourquoi ne met-on pas `terraform.tfstate` dans un dépôt Git public ?
- [ ] Il est trop gros
- [x] Il contient l'état réel de l'infrastructure, souvent avec des secrets
- [ ] Terraform le supprime à chaque `apply`
> En équipe, on le range dans un stockage partagé et protégé.

? Dans Kubernetes, quel objet garantit qu'il y a toujours 3 copies de ton application ?
- [ ] Un Pod
- [ ] Un Service
- [x] Un Deployment avec `replicas: 3`
> Si un pod disparaît, le Deployment en recrée un.

? Comment un Service Kubernetes sait-il vers quels pods envoyer le trafic ?
- [ ] Par leur adresse IP, écrite dans le manifeste
- [x] Par un sélecteur de labels (`app: bonjour`)
- [ ] Par le nom de l'image
> Tous les pods qui portent le label reçoivent du trafic, même s'ils sont recréés avec une autre adresse.

? Pour un projet étudiant de deux conteneurs sur un seul serveur, quel outil suffit ?
- [x] Docker Compose
- [ ] Kubernetes
- [ ] Terraform
> Kubernetes apporte surtout de la complexité quand il n'y a qu'une machine.
:::

## Exercices

:::exercise
1. Dans le `Vagrantfile` de la leçon, que faut-il changer pour donner 2 Go de mémoire et 2 processeurs à la VM ? Et pour que le site de la VM soit sur le port 8081 de ton PC ?
2. Ajoute au `Vagrantfile` la copie d'un fichier `index.html` du projet vers `/var/www/html/` pendant le provisioning (indice : le dossier du projet est visible dans la VM sous `/vagrant`).
3. Un collègue a modifié à la main, en SSH, la configuration nginx d'un serveur créé avec Terraform et Ansible. Pourquoi est-ce un problème ?
4. Dans l'exemple Terraform, tu remplaces `name = "nginx:alpine"` par `name = "nginx:1.29-alpine"`. Quelles ressources seront touchées par `terraform apply`, et pourquoi ?
5. Fais correspondre chaque notion Docker Compose à son équivalent Kubernetes : `services:` avec `image:`, nom de service (DNS), `docker compose up -d`, `docker compose ps`, Traefik et ses labels.
6. Dans le manifeste Kubernetes de la leçon, que se passe-t-il si un nœud du cluster qui portait un des 3 pods tombe en panne ?
:::

:::details Solutions
1. Dans le bloc `provider "virtualbox"` : `vb.memory = 2048` et `vb.cpus = 2`. Pour le port : `config.vm.network "forwarded_port", guest: 80, host: 8081`. Puis `vagrant reload` pour appliquer (la VM redémarre).
2. Dans le script de provisioning, après l'installation de nginx :
   ```bash
   cp /vagrant/index.html /var/www/html/index.html
   ```
   Puis `vagrant provision` pour relancer le script sur une VM existante.
3. Le serveur ne correspond plus à ce qui est décrit dans les fichiers : la modification n'est ni relue, ni versionnée, et elle sera **écrasée** au prochain passage de l'outil (ou perdue si on recrée le serveur). On appelle ça une **dérive** de configuration. Il fallait modifier le fichier (le playbook Ansible), le faire relire, puis l'appliquer.
4. L'image `docker_image.nginx` change (nouveau nom), donc elle est remplacée ; et le conteneur `docker_container.web`, qui dépend de `docker_image.nginx.image_id`, voit cet identifiant changer : il est supprimé puis recréé (`-/+`). Terraform suit les dépendances entre ressources.
5. `services:` avec `image:` → un **Deployment** (et ses pods) ; nom de service DNS → un **Service** ; `docker compose up -d` → `kubectl apply -f` ; `docker compose ps` → `kubectl get pods` ; Traefik et ses labels → un **Ingress** (Traefik peut d'ailleurs jouer ce rôle dans Kubernetes).
6. Le Deployment constate qu'il n'y a plus que 2 pods en marche au lieu de 3 : Kubernetes recrée le pod manquant sur un autre nœud. Pendant ce temps, le Service n'envoie le trafic qu'aux pods vivants : les utilisateurs ne voient pas la panne.
:::
