#!/usr/bin/env node
// Lance la VM du labo dans Node (sans navigateur) et y tape des commandes.
// Sert à vérifier les sorties recopiées dans les cours.
//
//   node vm/essayer.mjs 'ls -l' 'ip -br a'            # en tant qu'etudiant, sur la machine labo
//   node vm/essayer.mjs --agent 'id; ls /root'          # script exécuté en root par l'agent des TP
//
// Prérequis : cd frontend && npm install (pour node_modules/v86).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const front = path.join(ici, '..', 'frontend');
const { V86 } = await import(path.join(front, 'node_modules/v86/build/libv86.mjs'));
const lire = (f) => {
  const b = fs.readFileSync(path.join(front, f));
  return { buffer: b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
};

const args = process.argv.slice(2);
const agent = args[0] === '--agent' ? args.splice(0, 2)[1] : null;
const vm = new V86({
  wasm_path: path.join(front, 'node_modules/v86/build/v86.wasm'),
  bios: lire('public/vm/seabios.bin'),
  vga_bios: lire('public/vm/vgabios.bin'),
  bzimage: lire('public/vm/bzImage'),
  initrd: lire('public/vm/initramfs.cpio.xz'),
  cmdline: `console=ttyS0 quiet labo.cols=100 labo.rows=40 labo.date=${Math.floor(Date.now() / 1000)}`,
  memory_size: 128 * 1024 * 1024,
  autostart: true,
  disable_keyboard: true,
  disable_mouse: true,
  uart1: true,
  hda: { buffer: new ArrayBuffer(32 * 1024 * 1024) }, // disque vide de 32 Mo (/dev/sda)
});

const dec = new TextDecoder();
let sortie = [];
let canal = '';
vm.add_listener('serial0-output-byte', (b) => sortie.push(b));
vm.add_listener('serial1-output-byte', (b) => (canal += String.fromCharCode(b)));
const texte = () => dec.decode(new Uint8Array(sortie));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const propre = (s) => s.replace(/\r/g, '').replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').replace(/ +\n/g, '\n');
const invite = /([$#] |password: |Password: |\(y\/n\) )$/;

const t0 = Date.now();
while (!invite.test(texte())) {
  await pause(100);
  if (Date.now() - t0 > 120000) throw new Error('la VM ne démarre pas');
}
for (const commande of args) {
  sortie = [];
  vm.serial_send_bytes(0, new TextEncoder().encode(commande + '\n'));
  const t = Date.now();
  while (!invite.test(propre(texte()).trimEnd() + ' ') && Date.now() - t < 20000) await pause(100);
  await pause(150);
  // On retire l'écho de la commande et la nouvelle invite
  const lignes = propre(texte()).split('\n');
  lignes.pop();
  console.log('$ ' + commande);
  console.log(lignes.slice(1).join('\n'));
}
if (agent !== null) {
  vm.serial_send_bytes(1, new TextEncoder().encode(`RUN 1 ${Buffer.from(agent).toString('base64')}\n`));
  const t = Date.now();
  while (!/DONE 1 /.test(canal) && Date.now() - t < 30000) await pause(100);
  const m = canal.match(/DONE 1 (\d+) (\S*)/);
  console.log(`[agent, code ${m?.[1]}]`);
  console.log(Buffer.from(m?.[2] ?? '', 'base64').toString());
}
vm.destroy();
process.exit(0);
