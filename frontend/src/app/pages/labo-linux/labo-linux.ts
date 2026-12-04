import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LaboVm } from '../../core/labo/labo-vm';

/** Outil : un vrai Linux (v86) dans le navigateur, avec un terminal et un petit réseau. */
@Component({
  selector: 'app-labo-linux-page',
  imports: [RouterLink],
  templateUrl: './labo-linux.html',
  styleUrl: './labo-linux.scss',
})
export class LaboLinuxPage {
  protected readonly vm = inject(LaboVm);
  private readonly hote = viewChild.required<ElementRef<HTMLElement>>('hote');

  protected readonly pourcent = computed(() => Math.round(this.vm.progression() * 100));
  protected readonly enCours = computed(
    () => this.vm.etat() === 'telechargement' || this.vm.etat() === 'demarrage',
  );
  protected readonly reinitialisation = signal(false);

  protected readonly machines = [
    { nom: 'labo', ip: '192.168.1.10', role: 'ta machine (celle du terminal)' },
    {
      nom: 'serveur',
      ip: '192.168.1.20',
      role: 'web (80), ssh (22), echo (7), DNS (53, zone .lan)',
    },
    { nom: 'routeur', ip: '192.168.1.254 et 10.0.0.254', role: 'relie les deux réseaux, ssh' },
    { nom: 'distant', ip: '10.0.0.5', role: 'web (8080), ssh' },
  ];

  protected readonly utilisateurs = [
    { nom: 'etudiant', mdp: 'etudiant', note: 'toi, membre du groupe sudo' },
    { nom: 'alice', mdp: 'alice', note: '' },
    { nom: 'bob', mdp: 'bob', note: '' },
    { nom: 'root', mdp: 'root', note: 'administrateur' },
  ];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.vm.arreter());
  }

  protected demarrer(): void {
    this.vm.demarrer(this.hote().nativeElement).catch(() => undefined);
  }

  protected async reinitialiser(): Promise<void> {
    this.reinitialisation.set(true);
    try {
      await this.vm.reset();
    } catch {
      // L'erreur est affichée via vm.erreur().
    } finally {
      this.reinitialisation.set(false);
    }
  }
}
