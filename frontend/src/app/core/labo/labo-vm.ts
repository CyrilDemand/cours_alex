import { Injectable, signal } from '@angular/core';
import type { V86 } from 'v86';
import type { Terminal } from '@xterm/xterm';
import type { FitAddon } from '@xterm/addon-fit';
import { AgentResult, parseDone, runCommand } from './labo-protocol';

/** arrêtée → téléchargement → démarrage → prête (ou erreur). */
export type LaboEtat = 'arretee' | 'telechargement' | 'demarrage' | 'prete' | 'erreur';

interface Images {
  bios: ArrayBuffer;
  vgaBios: ArrayBuffer;
  bzimage: ArrayBuffer;
  initrd: ArrayBuffer;
}

interface Attente {
  resolve: (r: AgentResult) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const FICHIERS = [
  ['bios', '/vm/seabios.bin'],
  ['vgaBios', '/vm/vgabios.bin'],
  ['bzimage', '/vm/bzImage'],
  ['initrd', '/vm/initramfs.cpio.xz'],
] as const;

/** Délai maximal de démarrage (le boot prend ~5 à 10 s sur un PC récent). */
const DELAI_BOOT_MS = 120_000;

/**
 * La VM Linux du labo (v86, dans le navigateur) : une seule par page.
 *
 * - `demarrer(hote)` télécharge (une fois) puis démarre la VM, et monte le terminal dans `hote` ;
 * - `monter(hote)` déplace le terminal dans un autre élément (plusieurs blocs :::labo) ;
 * - `run(script)` exécute un script en root via l'agent des TP (port série 1), en file d'attente ;
 * - `reset()` redémarre la VM de zéro ; `arreter()` libère tout (à appeler en quittant la page).
 *
 * v86 et xterm.js sont chargés par import dynamique : rien n'est téléchargé avant le clic.
 */
@Injectable({ providedIn: 'root' })
export class LaboVm {
  readonly etat = signal<LaboEtat>('arretee');
  /** Avancement du démarrage, de 0 à 1. */
  readonly progression = signal(0);
  readonly erreur = signal('');
  /** Numéro du démarrage en cours : change à chaque (re)démarrage de la VM. */
  readonly generation = signal(0);

  private vm?: V86;
  private term?: Terminal;
  private fit?: FitAddon;
  private conteneur?: HTMLDivElement;
  private resizeObs?: ResizeObserver;
  private images?: Images;
  private V86Ctor?: typeof V86;
  /** Incrémenté par arreter() : les démarrages en cours devenus obsolètes s'interrompent. */
  private session = 0;
  private enCours?: Promise<void>;
  private hote?: HTMLElement;
  private prete?: Promise<void>;
  private signalerPrete?: () => void;
  private signalerEchec?: (e: Error) => void;
  private ligneAgent = '';
  private prochainId = 0;
  private attentes = new Map<number, Attente>();
  private file: Promise<unknown> = Promise.resolve();
  private sortie: number[] = [];
  private flushPrevu = false;
  private tailleEnvoyee = '';
  private timerTaille?: ReturnType<typeof setTimeout>;
  private timerProgression?: ReturnType<typeof setInterval>;

  /** Démarre la VM si besoin, monte le terminal dans `hote`, et attend qu'elle soit prête. */
  demarrer(hote: HTMLElement): Promise<void> {
    this.hote = hote;
    if (this.etat() === 'prete') {
      this.monter(hote);
      return Promise.resolve();
    }
    if (this.etat() !== 'arretee' && this.etat() !== 'erreur' && this.enCours) {
      this.monter(hote);
      return this.enCours;
    }
    const session = ++this.session;
    this.etat.set('telechargement');
    this.erreur.set('');
    this.progression.set(0);
    this.enCours = (async () => {
      try {
        chargerCss('/vm/xterm.css');
        const [{ V86 }, { Terminal }, { FitAddon }] = await Promise.all([
          chargerV86(),
          import('@xterm/xterm'),
          import('@xterm/addon-fit'),
          this.telecharger(),
        ]);
        if (session !== this.session) return;
        this.V86Ctor = V86;
        if (!this.term) this.creerTerminal(Terminal, FitAddon);
        // Le terminal a pu être demandé ailleurs pendant le téléchargement : dernier hôte demandé.
        this.monter(this.hote ?? hote);
        await this.booter(session);
      } catch (e) {
        if (session === this.session) this.echec(e);
        throw e;
      }
    })();
    return this.enCours;
  }

  /** Déplace le terminal dans `hote` (sans redémarrer la VM). */
  monter(hote: HTMLElement): void {
    this.hote = hote;
    if (!this.conteneur) return;
    if (this.conteneur.parentElement !== hote) hote.appendChild(this.conteneur);
    if (this.term && !this.term.element) this.term.open(this.conteneur);
    this.ajuster();
    this.term?.focus();
  }

  /** Promesse résolue quand l'agent a dit READY. */
  attendrePrete(): Promise<void> {
    if (this.etat() === 'prete') return Promise.resolve();
    if (this.prete) return this.prete;
    if (this.enCours && this.etat() === 'telechargement') return this.enCours;
    return Promise.reject(new Error('La VM n’est pas démarrée.'));
  }

  /** Exécute `script` (bash, en root, dans /root) sur la machine « labo », via l'agent. */
  run(script: string, delaiMs = 30_000): Promise<AgentResult> {
    const tache = this.file.then(() => this.executer(script, delaiMs));
    this.file = tache.catch(() => undefined);
    return tache;
  }

  /** Redémarre la VM de zéro (tout ce que l'élève a fait est perdu). */
  reset(): Promise<void> {
    if (!this.images || !this.V86Ctor) return Promise.resolve();
    const session = ++this.session;
    this.detruireVm('La VM a été réinitialisée.');
    this.term?.reset();
    this.enCours = this.booter(session);
    return this.enCours;
  }

  /** Arrête la VM et libère le terminal (en quittant la page). */
  arreter(): void {
    this.session++;
    this.detruireVm('La VM a été arrêtée.');
    this.resizeObs?.disconnect();
    this.resizeObs = undefined;
    this.term?.dispose();
    this.term = undefined;
    this.fit = undefined;
    this.conteneur?.remove();
    this.conteneur = undefined;
    this.hote = undefined;
    this.enCours = undefined;
    this.etat.set('arretee');
    this.progression.set(0);
  }

  // --- Interne ---------------------------------------------------------------------------

  private async telecharger(): Promise<void> {
    if (this.images) return;
    const reponses = await Promise.all(
      FICHIERS.map(async ([, url]) => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`Téléchargement impossible : ${url} (${r.status})`);
        return r;
      }),
    );
    const totaux = reponses.map((r) => +(r.headers.get('content-length') ?? 0));
    const recus = totaux.map(() => 0);
    const total = totaux.reduce((a, b) => a + b, 0) || 7_600_000;
    const buffers = await Promise.all(
      reponses.map(async (r, i) => {
        if (!r.body) return r.arrayBuffer();
        const morceaux: Uint8Array[] = [];
        const lecteur = r.body.getReader();
        for (;;) {
          const { done, value } = await lecteur.read();
          if (done) break;
          morceaux.push(value);
          recus[i] += value.length;
          // Téléchargement = 70 % de la barre, le démarrage le reste.
          this.progression.set(Math.min(0.7, (0.7 * recus.reduce((a, b) => a + b, 0)) / total));
        }
        const out = new Uint8Array(morceaux.reduce((a, m) => a + m.length, 0));
        let pos = 0;
        for (const m of morceaux) {
          out.set(m, pos);
          pos += m.length;
        }
        return out.buffer;
      }),
    );
    const [bios, vgaBios, bzimage, initrd] = buffers;
    this.images = { bios, vgaBios, bzimage, initrd };
  }

  private creerTerminal(TerminalCtor: typeof Terminal, FitAddonCtor: typeof FitAddon): void {
    const css = getComputedStyle(document.documentElement);
    const couleur = (nom: string, defaut: string) => css.getPropertyValue(nom).trim() || defaut;
    this.term = new TerminalCtor({
      fontFamily: couleur('--font-mono', 'monospace'),
      fontSize: window.innerWidth < 640 ? 12 : 14,
      cursorBlink: true,
      convertEol: false,
      scrollback: 2000,
      theme: {
        background: couleur('--term-bg', '#0b1120'),
        foreground: couleur('--term-fg', '#e5e9f0'),
        cursor: couleur('--term-fg', '#e5e9f0'),
      },
    });
    this.fit = new FitAddonCtor();
    this.term.loadAddon(this.fit);
    // Ce que l'élève tape part sur le port série 0, en octets UTF-8.
    this.term.onData((d) => this.vm?.serial_send_bytes(0, new TextEncoder().encode(d)));
    this.conteneur = document.createElement('div');
    this.conteneur.className = 'labo-term';
    this.resizeObs = new ResizeObserver(() => this.ajuster());
    this.resizeObs.observe(this.conteneur);
  }

  private ajuster(): void {
    if (!this.term?.element || !this.conteneur?.isConnected) return;
    try {
      this.fit?.fit();
    } catch {
      return;
    }
    // Nouvelle taille : on la transmet au shell (stty sur la console) quand la VM est prête.
    const taille = `${this.term.cols}x${this.term.rows}`;
    if (this.etat() !== 'prete' || taille === this.tailleEnvoyee) return;
    clearTimeout(this.timerTaille);
    this.timerTaille = setTimeout(() => {
      if (!this.term || this.etat() !== 'prete') return;
      const { cols, rows } = this.term;
      this.tailleEnvoyee = `${cols}x${rows}`;
      this.run(
        `stty -F /dev/ttyS0 cols ${cols} rows ${rows}; echo ${cols} > /run/cols; echo ${rows} > /run/rows`,
      ).catch(() => undefined);
    }, 400);
  }

  private booter(session: number): Promise<void> {
    const images = this.images!;
    this.etat.set('demarrage');
    this.progression.set(Math.max(this.progression(), 0.7));
    this.generation.update((g) => g + 1);
    this.ajuster();
    const cols = this.term?.cols ?? 80;
    const rows = this.term?.rows ?? 24;
    this.tailleEnvoyee = `${cols}x${rows}`;
    this.prete = new Promise<void>((resolve, reject) => {
      this.signalerPrete = resolve;
      this.signalerEchec = reject;
    });
    this.prete.catch(() => undefined);
    const copie = (b: ArrayBuffer) => ({ buffer: b.slice(0) });
    const vm = new this.V86Ctor!({
      wasm_path: '/vm/v86.wasm',
      bios: copie(images.bios),
      vga_bios: copie(images.vgaBios),
      bzimage: copie(images.bzimage),
      initrd: copie(images.initrd),
      cmdline: `console=ttyS0 quiet labo.cols=${cols} labo.rows=${rows} labo.date=${Math.floor(Date.now() / 1000)}`,
      memory_size: 128 * 1024 * 1024,
      autostart: true,
      disable_keyboard: true,
      disable_mouse: true,
      uart1: true,
      // Disque vide de 32 Mo (/dev/sda) pour les TP de partitionnement
      hda: { buffer: new ArrayBuffer(32 * 1024 * 1024) },
    });
    this.vm = vm;
    this.ligneAgent = '';
    vm.add_listener('serial0-output-byte', (b) => this.ecrire(b));
    vm.add_listener('serial1-output-byte', (b) => this.recevoirAgent(b));

    // Barre de progression pendant le boot : estimée au temps (~8 s), plafonnée à 95 %.
    const debut = Date.now();
    clearInterval(this.timerProgression);
    this.timerProgression = setInterval(() => {
      const t = (Date.now() - debut) / 8000;
      this.progression.set(0.7 + 0.25 * (1 - Math.exp(-2 * t)));
      if (Date.now() - debut > DELAI_BOOT_MS && session === this.session) {
        this.echec(new Error('La VM ne démarre pas (délai dépassé).'));
      }
    }, 200);
    return this.prete;
  }

  private ecrire(octet: number): void {
    this.sortie.push(octet);
    if (this.flushPrevu) return;
    this.flushPrevu = true;
    setTimeout(() => {
      this.flushPrevu = false;
      const data = new Uint8Array(this.sortie);
      this.sortie = [];
      this.term?.write(data);
    }, 10);
  }

  private recevoirAgent(octet: number): void {
    if (octet !== 0x0a) {
      this.ligneAgent += String.fromCharCode(octet);
      return;
    }
    const ligne = this.ligneAgent.replace(/\r$/, '');
    this.ligneAgent = '';
    if (ligne === 'READY') {
      clearInterval(this.timerProgression);
      this.progression.set(1);
      this.etat.set('prete');
      this.signalerPrete?.();
      return;
    }
    const done = parseDone(ligne);
    if (!done) return;
    const attente = this.attentes.get(done.id);
    if (!attente) return;
    clearTimeout(attente.timer);
    this.attentes.delete(done.id);
    attente.resolve({ code: done.code, sortie: done.sortie });
  }

  private async executer(script: string, delaiMs: number): Promise<AgentResult> {
    await this.attendrePrete();
    const vm = this.vm;
    if (!vm) throw new Error('La VM n’est pas démarrée.');
    const id = ++this.prochainId;
    return new Promise<AgentResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.attentes.delete(id);
        reject(new Error('La commande n’a pas répondu à temps.'));
      }, delaiMs);
      this.attentes.set(id, { resolve, reject, timer });
      vm.serial_send_bytes(1, new TextEncoder().encode(runCommand(id, script)));
    });
  }

  private detruireVm(raison: string): void {
    clearInterval(this.timerProgression);
    clearTimeout(this.timerTaille);
    for (const a of this.attentes.values()) {
      clearTimeout(a.timer);
      a.reject(new Error(raison));
    }
    this.attentes.clear();
    this.signalerEchec?.(new Error(raison));
    this.signalerPrete = this.signalerEchec = undefined;
    this.prete = undefined;
    this.sortie = [];
    const vm = this.vm;
    this.vm = undefined;
    vm?.destroy().catch(() => undefined);
  }

  private echec(e: unknown): void {
    const message = e instanceof Error ? e.message : String(e);
    this.detruireVm(message);
    this.erreur.set(message);
    this.etat.set('erreur');
  }
}

/**
 * v86 n'est pas empaqueté par Angular (il contient du code Node que esbuild ne sait pas résoudre
 * pour le navigateur) : il est copié tel quel dans /vm/ (angular.json) et chargé à la demande.
 */
function chargerV86(): Promise<{ V86: typeof V86 }> {
  const url = '/vm/libv86.mjs';
  return import(/* @vite-ignore */ url);
}

function chargerCss(href: string): void {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}
