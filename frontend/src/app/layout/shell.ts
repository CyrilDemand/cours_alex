import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ContentService } from '../core/content.service';
import { ThemeService } from '../core/theme.service';
import { slugify } from '../core/slugify';

/**
 * Mise en page globale : en-tête, barre latérale et zone de contenu.
 * Dans un cours, la barre latérale affiche son sommaire ; ailleurs, la liste des cours.
 */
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

  private readonly q = computed(() => slugify(this.query()));

  /** Sommaire du cours courant filtré par la recherche (titre, résumé, tags). */
  protected readonly filteredChapters = computed(() => {
    const q = this.q();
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

  /** Liste des cours filtrée par la recherche. */
  protected readonly filteredCourses = computed(() => {
    const q = this.q();
    return this.content
      .courses()
      .filter(
        (c) => !q || slugify([c.title, c.description, ...(c.tags ?? [])].join(' ')).includes(q),
      );
  });

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.sidebarOpen.set(false));
  }
}
