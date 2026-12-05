# Labo Linux : la VM qui tourne dans le navigateur

Le labo est un **vrai Linux** (noyau 6.8 i386, BusyBox, bash, iproute2, iptables, dropbear SSH)
émulé dans la page par [v86](https://github.com/copy/v86) (un PC x86 en WebAssembly).
Rien ne tourne sur le serveur : chaque élève a sa VM dans son onglet, et la recharger remet tout à zéro.

## Ce qu'il y a dedans

- Utilisateurs : `etudiant` (mot de passe `etudiant`, groupe `sudo`), `alice`, `bob`, `root` (mot de passe = nom).
- Un réseau de 4 machines, faites avec des *namespaces* Linux (réseau, nom d'hôte, processus) :

```
labo 192.168.1.10 ─┐
serveur 192.168.1.20 ─┼─ switch (pont br0) ── routeur 192.168.1.254 | 10.0.0.254 ── distant 10.0.0.5
                   ┘
```

  `serveur` : web (80), ssh (22), echo (7), DNS (53, zone `.lan`). `distant` : web (8080), ssh.
  `routeur` : routage IPv4/IPv6 activé, ssh. IPv6 : `fd00:1::/64` et `fd00:2::/64`.
  La commande `machine NOM` ouvre un shell sur une autre machine.
- Outils en plus de BusyBox : `openssl`, `nginx` (pas lancé au démarrage, sites dans `/etc/nginx/sites-enabled/`), `tcpdump`.
- Un disque vide de 32 Mo, `/dev/sda`, pour s'entraîner à partitionner (`fdisk`, `mkfs.ext2`, `mount`).
- Fichiers d'exemple dans `/home/etudiant` (`access.log`, `ventes.csv`, `notes.txt`…).
- **Agent des TP** sur le 2e port série (`/dev/ttyS1`) : la page envoie `RUN <id> <script base64>`,
  l'agent l'exécute en root et répond `DONE <id> <code> <sortie base64>`. C'est ainsi que les TP sont
  corrigés automatiquement (voir `usr/local/sbin/tp-agent`).

## Vérifier une sortie pour un cours

```bash
cd frontend && npm install   # une fois, pour node_modules/v86
node ../vm/essayer.mjs 'ls -l' 'ip -br a'          # tapé par etudiant sur « labo »
node ../vm/essayer.mjs --agent 'iptables -L -n'     # exécuté en root par l'agent
```

## Reconstruire l'image

Les fichiers servis sont dans `frontend/public/vm/` (`bzImage`, `initramfs.cpio.xz`, BIOS SeaBIOS).
Pour les refaire (Ubuntu 24.04, `gcc-multilib`, `libcrypt-dev:i386`, `flex`, `bison`, `bc`, `cpio`) :

1. Sources : `linux-source-6.8.0` (paquet Ubuntu), BusyBox 1.36.1, bash 5.2.21, iproute2 6.1.0,
   iptables 1.8.10, dropbear 2022.83, openssl 3.0.13, nginx 1.24.0, libpcap 1.10.4 + tcpdump 4.99.4, dans `$W` (par défaut `/tmp/vmbuild`).
2. Noyau : `make ARCH=i386 tinyconfig`, fusionner `vm/kernel.config`
   (`scripts/kconfig/merge_config.sh -m .config vm/kernel.config`), `make ARCH=i386 olddefconfig bzImage`.
   `CONFIG_COMPAT_32BIT_TIME` est indispensable : sans lui, la glibc statique plante (« futex facility »).
3. Outils compilés en 32 bits et en statique (`-m32 -static`) :
   - BusyBox : `defconfig` + `CONFIG_STATIC=y`, `EXTRA_CFLAGS=-m32`, sans `tc`.
   - bash : `./configure --host=i686-linux-gnu --enable-static-link --without-bash-malloc`.
   - iproute2 : appliquer `vm/patches/iproute2-link-statique.patch` (sinon `ip link add … type veth`
     ne marche pas en statique), retirer SELinux et libelf de `config.mk`, `make SUBDIRS="lib ip misc"`.
   - iptables : `--disable-nftables --enable-static --disable-shared`, puis `make LDFLAGS="-m32 -all-static"`.
   - openssl : `./Configure linux-elf -m32 no-shared no-tests no-async no-engine no-dso no-module -static --prefix=$W/ossl`.
   - nginx : sans rewrite ni gzip, `--with-http_ssl_module --with-stream`, `--with-cc-opt="-m32 -I$W/ossl/include" --with-ld-opt="-m32 -static -L$W/ossl/lib"`.
   - tcpdump : libpcap compilée à côté (`--disable-shared`), puis tcpdump `--without-crypto`, `LDFLAGS="-m32 -static"`.
   - dropbear : `make PROGRAMS="dropbear dbclient dropbearkey scp" MULTI=1 STATIC=1`.
4. `sudo vm/build.sh` assemble `vm/rootfs/` + les binaires dans `initramfs.cpio.xz` (en root, pour les
   propriétaires et le bit setuid de `sudo` et `busybox`).
