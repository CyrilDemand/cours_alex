## Un ordinateur dans un ordinateur

Ouvre le [Labo Linux](/outils/labo-linux) et clique sur « Démarrer ». En quelques secondes, un Linux complet démarre **dans l'onglet de ton navigateur**. Il a son processeur, sa mémoire, son disque, son nom (`labo`). Pourtant, aucune machine de ce type n'existe physiquement : c'est un ordinateur **simulé** par un programme.

C'est l'idée de la **virtualisation** : faire croire à un système d'exploitation qu'il a une machine pour lui tout seul, alors qu'il partage un vrai ordinateur avec d'autres.

:::definition Machine virtuelle (VM)
Une **machine virtuelle** (*virtual machine*, VM) est un ordinateur simulé par un logiciel : processeur, mémoire, disque, carte réseau. On y installe un système d'exploitation complet, comme sur un vrai PC.
:::

Deux mots reviennent tout le temps :

| Terme | Sens | Dans le labo |
|---|---|---|
| **hôte** (*host*) | la vraie machine, et son système | ton PC et ton navigateur |
| **invité** (*guest*) | le système qui tourne dans la VM | le Linux du labo |

## Pourquoi virtualiser ?

- **Mutualiser** : un serveur physique puissant fait tourner 20 VM. Chacune a l'air d'un serveur indépendant, mais on n'achète, n'alimente et ne refroidit qu'une seule machine.
- **Isoler** : si une VM plante ou se fait pirater, les autres continuent.
- **Tester sans risque** : tu casses la VM, tu la recrées. Le labo en est l'exemple : recharge la page et tout est remis à zéro.
- **Faire tourner un autre système** : un Windows dans un Linux, un vieux système pour une vieille application.
- **Sauvegarder et déplacer** : une VM n'est qu'un gros fichier (son disque) et une configuration. On peut la copier, la prendre en photo (*snapshot*) ou la déplacer vers un autre serveur.

C'est la base du **cloud** : quand tu loues un « serveur » chez OVH, AWS ou Scaleway, tu loues presque toujours une VM.

## L'hyperviseur

Le logiciel qui crée et fait tourner les VM s'appelle l'**hyperviseur**. Il partage le processeur, la mémoire et les périphériques entre les VM, et empêche chacune de toucher à celles des autres.

:::definition Hyperviseur
Un **hyperviseur** (ou VMM, *Virtual Machine Monitor*) est le logiciel qui crée, lance et isole les machines virtuelles. Il donne à chaque VM sa part des ressources de l'hôte.
:::

On en distingue deux types, selon ce qu'il y a **sous** l'hyperviseur.

### Type 1 : directement sur le matériel

L'hyperviseur **est** le système de la machine. Il n'y a rien entre lui et le matériel. On l'utilise sur les serveurs, dans les datacenters.

```text
┌───────┐ ┌───────┐ ┌───────┐
│  VM 1 │ │  VM 2 │ │  VM 3 │
└───────┘ └───────┘ └───────┘
┌─────────────────────────────┐
│   Hyperviseur de type 1     │
└─────────────────────────────┘
┌─────────────────────────────┐
│   Matériel (serveur)        │
└─────────────────────────────┘
```

Exemples : **VMware ESXi**, **Proxmox VE** (basé sur Linux et KVM), **Microsoft Hyper-V**, **Xen**.

### Type 2 : une application comme une autre

L'hyperviseur est un **programme** qui tourne dans ton système habituel (Windows, macOS, Linux). C'est ce qu'on utilise sur un PC portable pour tester.

```text
┌───────┐ ┌───────┐
│  VM 1 │ │  VM 2 │   ┌─────────────┐
└───────┘ └───────┘   │ navigateur, │
┌─────────────────┐   │ éditeur…    │
│ Hyperviseur     │   └─────────────┘
│ de type 2       │
└─────────────────┘
┌─────────────────────────────────────┐
│ Système hôte (Windows, macOS, Linux)│
└─────────────────────────────────────┘
┌─────────────────────────────────────┐
│ Matériel (ton PC)                   │
└─────────────────────────────────────┘
```

Exemples : **VirtualBox**, **VMware Workstation**, **Parallels** (Mac).

:::info KVM, un cas à part
**KVM** (*Kernel-based Virtual Machine*) est un module du noyau Linux. Une fois chargé, c'est le noyau Linux lui-même qui joue le rôle d'hyperviseur : on le classe donc en type 1, même si la machine a l'air d'un Linux normal. **QEMU** s'occupe de simuler les périphériques (disque, carte réseau) et s'appuie sur KVM pour le processeur. C'est le duo utilisé par Proxmox et par la plupart des clouds.
:::

| | Type 1 | Type 2 |
|---|---|---|
| Où il tourne | directement sur le matériel | dans un système hôte |
| Performances | meilleures (pas d'intermédiaire) | un peu moins bonnes |
| Usage typique | serveurs, datacenters, cloud | poste de travail, tests, TP |
| Exemples | ESXi, Proxmox VE, Hyper-V, Xen, KVM | VirtualBox, VMware Workstation |

## Virtualisation ou émulation ?

Une VM moderne est **rapide** : la plupart des instructions de l'invité sont exécutées **directement** par le vrai processeur. Le processeur aide l'hyperviseur grâce à des instructions spéciales : **Intel VT-x** et **AMD-V**. C'est la **virtualisation matérielle**. Elle n'est possible que si l'invité utilise le **même type de processeur** que l'hôte (x86 sur x86, ARM sur ARM).

L'**émulation**, elle, imite le processeur **en logiciel** : chaque instruction de l'invité est lue, puis traduite en instructions de l'hôte. C'est plus lent, mais ça permet de faire tourner n'importe quel processeur sur n'importe quel autre.

:::definition Émulation
**Émuler** un processeur, c'est le reproduire par un programme. L'émulateur lit les instructions machine de l'invité une par une (ou par blocs) et fait le travail équivalent avec le vrai processeur.
:::

Le Labo Linux de ce site est un **émulateur** : il s'appelle **v86**. Il imite un vieux PC x86 32 bits, écrit en **WebAssembly** (un format de code que les navigateurs exécutent presque aussi vite que du code natif). Ton processeur peut être un Intel 64 bits, un Apple M3 (ARM) ou celui d'un téléphone : le labo marche partout, parce qu'il n'utilise pas la virtualisation matérielle.

Dans le labo, demande au système quelle machine il croit avoir :

```bash
uname -m
grep -m1 "model name" /proc/cpuinfo
grep -c processor /proc/cpuinfo
free -m
```

```text
i686
model name	: Pentium III (Katmai)
1
              total        used        free      shared  buff/cache   available
Mem:            105           7          73          26          26          71
Swap:             0           0           0
```

- `i686` : un processeur x86 **32 bits** ;
- `Pentium III (Katmai)` : un processeur de 1999, tel que v86 le présente ;
- `1` : un seul cœur ;
- `105` Mo de mémoire utilisable : la page en réserve 128 Mo pour la VM.

Le noyau sait qu'il n'est pas sur une vraie machine. Parmi les capacités annoncées par le processeur (`flags`), il y a `hypervisor` :

```bash
grep -m1 flags /proc/cpuinfo
```

```text
flags		: fpu pse tsc msr pae cx8 sep pge cmov clflush mmx fxsr sse sse2 nx cpuid tsc_known_freq pni popcnt rdrand hypervisor erms
```

:::tip Ton PC sait-il virtualiser ?
Sous Linux, `grep -c -E 'vmx|svm' /proc/cpuinfo` compte les cœurs qui annoncent VT-x (`vmx`) ou AMD-V (`svm`). Un résultat supérieur à 0 veut dire que la virtualisation matérielle est disponible. Si VirtualBox se plaint qu'elle ne l'est pas, il faut souvent l'activer dans le BIOS/UEFI de la machine.
:::

| | Virtualisation matérielle | Émulation |
|---|---|---|
| Processeur de l'invité | le même que l'hôte | n'importe lequel |
| Vitesse | proche du natif | bien plus lente |
| Exemples | KVM, VirtualBox, Hyper-V | v86 (le labo), QEMU sans KVM |

## Le coût d'une VM

Une VM contient un système **complet** : son noyau, ses services, sa mémoire réservée. Pour faire tourner une petite application web, il faut donc :

- démarrer un système entier (de quelques secondes à une minute) ;
- réserver de la mémoire pour ce système, même s'il ne fait presque rien ;
- stocker un disque de plusieurs Go.

Avec dix applications, tu as dix noyaux et dix systèmes à mettre à jour. C'est là que les **conteneurs** entrent en jeu : ils isolent les applications **sans** dupliquer le système. C'est le sujet de la [leçon suivante](/cours/conteneurs/01-virtualisation/02-conteneurs-linux).

:::note Le labo utilise déjà des conteneurs
Le réseau du labo compte quatre machines (`labo`, `serveur`, `routeur`, `distant`), mais il n'y a qu'**une** VM. Les trois autres « machines » sont des conteneurs faits à la main avec les mêmes outils du noyau que Docker. Tu le vérifieras dans la leçon suivante.
:::

## Récapitulatif

| Notion | À retenir |
|---|---|
| VM | un ordinateur simulé, avec son propre système complet |
| hôte / invité | la vraie machine / le système dans la VM |
| hyperviseur type 1 | directement sur le matériel (ESXi, Proxmox, Hyper-V, KVM) |
| hyperviseur type 2 | application dans un système hôte (VirtualBox, VMware Workstation) |
| virtualisation matérielle | le vrai processeur exécute l'invité, aidé par VT-x / AMD-V |
| émulation | le processeur est imité en logiciel (v86, le labo) |

## TP

:::labo TP : interroger la machine virtuelle
Démarre le labo et fais parler la VM. Chaque réponse va dans un fichier de ton dossier personnel.

@setup rm -f /home/etudiant/vm-archi.txt /home/etudiant/vm-cpu.txt /home/etudiant/vm-memoire.txt /home/etudiant/vm-flags.txt
- [ ] Écris l'architecture du processeur (sortie de `uname -m`) dans `~/vm-archi.txt` | [ "$(cat /home/etudiant/vm-archi.txt)" = "$(uname -m)" ]
- [ ] Écris le **nombre** de processeurs dans `~/vm-cpu.txt` (un seul nombre) | [ "$(cat /home/etudiant/vm-cpu.txt)" = "$(grep -c ^processor /proc/cpuinfo)" ]
- [ ] Écris la mémoire totale en Mo (colonne `total` de `free -m`, un seul nombre) dans `~/vm-memoire.txt` | [ "$(cat /home/etudiant/vm-memoire.txt)" = "$(free -m | awk '/^Mem:/ {print $2}')" ]
- [ ] Enregistre la ligne `flags` de `/proc/cpuinfo` dans `~/vm-flags.txt` | grep -qw hypervisor /home/etudiant/vm-flags.txt
:::

## QCM

:::quiz Teste-toi
? Dans une machine virtuelle, comment appelle-t-on le système qui tourne **dans** la VM ?
- [ ] l'hôte
- [x] l'invité
- [ ] l'hyperviseur
> L'hôte est la vraie machine. L'invité (*guest*) est le système installé dans la VM.

? VirtualBox installé sur ton PC Windows est un hyperviseur…
- [ ] de type 1
- [x] de type 2
- [ ] ce n'est pas un hyperviseur
> Il tourne comme une application dans un système hôte : c'est un type 2.

? Lesquels sont des hyperviseurs de type 1 ? (plusieurs réponses)
- [x] VMware ESXi
- [x] Proxmox VE
- [ ] VirtualBox
- [x] Hyper-V
> ESXi, Proxmox (KVM) et Hyper-V tournent directement sur le matériel. VirtualBox est un type 2.

? À quoi servent Intel VT-x et AMD-V ?
- [ ] À émuler un processeur ARM
- [x] À aider le processeur à exécuter directement le code des VM
- [ ] À chiffrer le disque des VM
> Ce sont les instructions de virtualisation matérielle. Sans elles, les VM sont beaucoup plus lentes.

? Pourquoi le Labo Linux marche-t-il aussi sur un Mac à processeur ARM ?
- [ ] Parce que macOS est un Linux
- [x] Parce que v86 **émule** le processeur x86 en logiciel
- [ ] Parce que le labo tourne sur le serveur du site
> L'émulation imite le processeur : l'invité x86 tourne sur n'importe quel vrai processeur.

? Quel est le principal défaut d'une VM pour faire tourner une petite application ?
- [ ] Elle ne peut pas avoir de réseau
- [x] Elle embarque un système complet : noyau, mémoire réservée, disque de plusieurs Go
- [ ] Elle ne peut faire tourner que Windows
> Chaque VM a son propre noyau et ses services. Les conteneurs évitent cette duplication.

? Que dit `uname -m` dans le labo ?
- [ ] `x86_64`
- [x] `i686`
- [ ] `aarch64`
> Le labo émule un PC x86 32 bits.
:::

## Exercices

:::exercise
1. Pour chaque situation, choisis entre hyperviseur de type 1 et de type 2 : (a) l'IUT installe 3 serveurs pour héberger 60 VM d'étudiants ; (b) tu veux tester une Debian sur ton portable sans toucher à ton Windows ; (c) un hébergeur loue des serveurs virtuels.
2. Ton PC a un processeur x86 64 bits. Tu veux faire tourner (a) une Ubuntu x86 64 bits et (b) un système pour Raspberry Pi (processeur ARM). Dans quel cas peux-tu utiliser la virtualisation matérielle ? Que faut-il dans l'autre cas ?
3. Une entreprise fait tourner 10 petites applications web, chacune dans sa VM de 2 Go de mémoire. Chaque application n'utilise que 200 Mo. Combien de mémoire est réservée ? Combien sert vraiment aux applications ? Que penses-tu de ce gaspillage ?
4. Dans le labo, `uname -r` donne la version du noyau. Ce noyau est-il celui de ton PC ? Pourquoi ?
5. Cite trois avantages des VM pour un enseignant qui prépare des TP.
:::

:::details Solutions
1. (a) type 1 (des serveurs dédiés, par exemple Proxmox) ; (b) type 2 (VirtualBox ou VMware Workstation sur ton portable) ; (c) type 1 (KVM, ESXi… dans le datacenter).
2. (a) oui : même famille de processeur (x86), VT-x ou AMD-V peut être utilisé. (b) non : le processeur est différent, il faut **émuler** l'ARM (par exemple avec QEMU sans KVM), ce qui sera beaucoup plus lent.
3. 10 × 2 Go = 20 Go réservés ; 10 × 200 Mo = 2 Go utilisés par les applications. Le reste sert surtout à faire tourner dix systèmes complets. C'est la motivation des conteneurs : un seul noyau partagé.
4. Non. Le labo affiche `6.8.12` : c'est le noyau de la VM, chargé par v86. Une VM a **son propre noyau**, indépendant de celui de l'hôte (qui peut d'ailleurs être Windows ou macOS).
5. Par exemple : chaque étudiant a sa machine et peut tout casser sans gêner les autres ; on remet tout à zéro en un clic (snapshot ou recréation) ; tout le monde a exactement le même environnement ; on peut simuler un réseau de plusieurs machines sur un seul PC.
:::
