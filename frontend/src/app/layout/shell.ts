import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { ContentService } from '../core/content.service';
import { ThemeService } from '../core/theme.service';
import { slugify } from '../core/slugify';

/** Mise en page globale : en-tête, barre latérale (sommaire du cours) et zone de contenu. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly content = inject(ContentService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);

  protected readonly query = signal('');
  protected readonly sidebarOpen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Chapitre de la leçon affichée : son accordéon reste ouvert. */
  protected readonly activeChapter = computed(() => this.url().split('/')[2] ?? '');

  /** Sommaire filtré par la recherche (titre, résumé, tags). */
  protected readonly filtered = computed(() => {
    const q = slugify(this.query());
    const chapters = this.content.chapters();
    if (!q) return chapters;
    return chapters
      .map((c) => ({
        ...c,
        lessons: c.lessons.filter((l) =>
          slugify([c.title, l.title, l.summary ?? '', ...(l.tags ?? [])].join(' ')).includes(q),
        ),
      }))
      .filter((c) => c.lessons.length > 0);
  });

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.sidebarOpen.set(false));
  }
}
