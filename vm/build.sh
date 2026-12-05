#!/bin/bash
# Assemble l'initramfs du labo Linux (frontend/public/vm/) à partir des binaires compilés.
# Voir vm/README.md pour compiler le noyau et les outils (i386, liés en statique).
set -euo pipefail
ICI=$(cd "$(dirname "$0")" && pwd)
W=${W:-/tmp/vmbuild}            # dossier où les sources ont été compilées
OUT=$ICI/../frontend/public/vm
R=$(mktemp -d)

mkdir -p "$R"/{bin,sbin,usr/bin,usr/sbin,dev,proc,sys,tmp,run,var/log,var/spool/cron/crontabs,mnt,srv,root,opt/tp,etc/nginx/sites-enabled}
cp -a "$ICI"/rootfs/. "$R"/
install -m 755 "$W"/busybox-1.36.1/busybox "$R"/bin/busybox
chroot "$R" /bin/busybox --install -s 2>/dev/null || (
  cd "$R" && for a in $(./bin/busybox --list-full); do [ -e "$a" ] || ln -s /bin/busybox "$a"; done)
install -m 755 "$W"/bash-5.2.21/bash "$R"/bin/bash
install -m 755 "$W"/iproute2-6.1.0/ip/ip "$R"/sbin/ip
install -m 755 "$W"/iproute2-6.1.0/misc/ss "$R"/sbin/ss
rm -f "$R"/bin/ip "$R"/usr/bin/ip
install -m 755 "$W"/iptables-1.8.10/iptables/xtables-legacy-multi "$R"/sbin/xtables-legacy-multi
for n in iptables iptables-save iptables-restore; do ln -sf xtables-legacy-multi "$R"/sbin/$n; done
install -m 755 "$W"/dropbear-2022.83/dropbearmulti "$R"/usr/sbin/dropbearmulti
for n in dropbear dropbearkey; do ln -sf dropbearmulti "$R"/usr/sbin/$n; done
for n in dbclient ssh scp; do ln -sf ../sbin/dropbearmulti "$R"/usr/bin/$n; done
install -m 755 "$W"/ossl/bin/openssl "$R"/usr/bin/openssl
install -m 755 "$W"/nginx-1.24.0/objs/nginx "$R"/usr/sbin/nginx
install -m 755 "$W"/tcpdump-4.99.4/tcpdump "$R"/usr/sbin/tcpdump
mkdir -p "$R"/etc/nginx "$R"/var/log/nginx "$R"/etc/ssl/certs "$R"/etc/ssl/private
cp "$W"/nginx-1.24.0/conf/mime.types "$R"/etc/nginx/
gcc -m32 -static -Os -o "$R"/usr/bin/sudo "$ICI"/src/sudo.c
strip "$R"/usr/bin/openssl "$R"/usr/sbin/nginx "$R"/usr/sbin/tcpdump "$R"/bin/bash "$R"/sbin/ip "$R"/sbin/ss "$R"/sbin/xtables-legacy-multi "$R"/usr/sbin/dropbearmulti "$R"/usr/bin/sudo || true

# Clés d'hôte SSH (les mêmes à chaque build, pour éviter l'alerte « host key changed »)
if [ ! -f "$ICI"/rootfs/etc/dropbear/dropbear_ed25519_host_key ]; then
  "$W"/dropbear-2022.83/dropbearmulti dropbearkey -t ed25519 -f "$ICI"/rootfs/etc/dropbear/dropbear_ed25519_host_key >/dev/null
  cp "$ICI"/rootfs/etc/dropbear/dropbear_ed25519_host_key "$R"/etc/dropbear/
fi

ln -sf /sbin/init "$R"/init
# Propriétaires et droits
chown -R 0:0 "$R"
chown -R 1000:1000 "$R"/home/etudiant
chown -R 1001:1001 "$R"/home/alice
chown -R 1002:1002 "$R"/home/bob
chmod 755 "$R"/home/etudiant
chmod 700 "$R"/home/alice
chmod 750 "$R"/home/bob
chmod 700 "$R"/root
chmod 640 "$R"/etc/shadow
chmod 1777 "$R"/tmp
chmod 600 "$R"/etc/dropbear/*
# setuid root (à faire après chown, qui retire ce bit)
chmod 4755 "$R"/usr/bin/sudo "$R"/bin/busybox

mkdir -p "$OUT"
(cd "$R" && find . | cpio -o -H newc --quiet | xz -9 --check=crc32) > "$OUT"/initramfs.cpio.xz
rm -f "$OUT"/initramfs.cpio.gz
cp "$W"/linux-source-6.8.0/arch/x86/boot/bzImage "$OUT"/bzImage
rm -rf "$R"
ls -la "$OUT"
