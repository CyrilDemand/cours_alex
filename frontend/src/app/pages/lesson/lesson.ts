import {
  ApplicationRef,
  Component,
  EnvironmentInjector,
  afterRenderEffect,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { httpResource } from '@angular/common/http';
import { DomSanitizer, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { MarkdownService } from '../../core/markdown.service';
import { handleQuizClick } from '../../core/quiz';
import { LaboVm } from '../../core/labo/labo-vm';
import { afficherEtatLabo, handleLaboClick } from '../../core/labo/labo-block';

/** Affiche une leçon : `/cours/:course/:chapter/:lesson` → `public/content/<course>/<chapter>/<lesson>.md`. */
@Component({
  selector: 'app-lesson-page',
  imports: [RouterLink],
  templateUrl: './lesson.html',
  styleUrl: './lesson.scss',
})
export class LessonPage {
  readonly course = input.required<string>();
  readonly chapter = input.required<string>();
  readonly lesson = input.required<string>();

  protected readonly content = inject(ContentService);
  private readonly markdown = inject(MarkdownService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  /** VM Linux des blocs :::labo (démarrée seulement au clic sur « Démarrer le labo »). */
  private readonly labo = inject(LaboVm);
  private readonly appRef = inject(ApplicationRef);
  private readonly envInjector = inject(EnvironmentInjector);
  /** Simulateurs des blocs :::kafka montés dans la leçon affichée. */
  private demonterKafka?: () => void;
  private jetonKafka = 0;
  private readonly prose = viewChild<ElementRef<HTMLElement>>('prose');

  protected readonly ref = computed(() => this.content.find(this.chapter(), this.lesson()));

  protected readonly source = httpResource.text(() =>
    this.content.markdownUrl(this.course(), this.chapter(), this.lesson()),
  );

  protected readonly rendered = computed(() => {
    if (!this.source.hasValue()) return undefined;
    const { html, toc } = this.markdown.render(this.source.value());
    // Le contenu provient uniquement des fichiers Markdown du dépôt : on lui fait confiance.
    return { html: this.sanitizer.bypassSecurityTrustHtml(html), toc };
  });

  constructor() {
    effect(() => {
      const ref = this.ref();
      if (ref)
        this.title.setTitle(`${ref.lesson.title} — ${this.content.course()?.title ?? 'Cours'}`);
    });
    // Nouvelle leçon affichée : la VM de la leçon précédente (et son terminal) est arrêtée.
    effect(() => {
      this.rendered();
      untracked(() => this.labo.arreter());
    });
    // Progression du démarrage de la VM dans le bloc :::labo actif.
    effect(() => {
      const etat = this.labo.etat();
      const progression = this.labo.progression();
      const el = this.prose()?.nativeElement;
      if (el) afficherEtatLabo(el, etat, progression);
    });
    // Blocs :::kafka : le simulateur (chargé à la demande) est monté une fois le HTML affiché.
    afterRenderEffect(() => {
      this.rendered();
      const el = this.prose()?.nativeElement;
      untracked(() => this.monterKafka(el));
    });
    inject(DestroyRef).onDestroy(() => {
      this.labo.arreter();
      this.jetonKafka++;
      this.demonterKafka?.();
    });
  }

  private monterKafka(el: HTMLElement | undefined): void {
    this.demonterKafka?.();
    this.demonterKafka = undefined;
    const jeton = ++this.jetonKafka;
    if (!el?.querySelector('[data-kafka]')) return;
    void import('../../core/kafka/kafka-block').then((m) => {
      if (jeton !== this.jetonKafka) return;
      this.demonterKafka = m.monterBlocsKafka(el, this.appRef, this.envInjector);
    });
  }

  /**
   * Clics dans le contenu : QCM interactifs, et liens internes du Markdown qui passent par le
   * routeur (pas de rechargement complet).
   */
  protected onContentClick(event: MouseEvent): void {
    // QCM (:::quiz) : choix, Valider, Recommencer.
    if (handleQuizClick(event.target as Element)) return;
    // TP sur la VM Linux (:::labo) : Démarrer, Vérifier, Réinitialiser.
    if (handleLaboClick(event.target as Element, this.labo)) return;
    const link = (event.target as HTMLElement).closest('a');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || link.target) return;
    const href = link.getAttribute('href') ?? '';
    if (href.startsWith('#')) {
      event.preventDefault();
      this.scrollTo(href.slice(1));
    } else if (href.startsWith('/')) {
      event.preventDefault();
      this.router.navigateByUrl(href);
    }
  }

  protected scrollTo(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    history.replaceState(null, '', `${location.pathname}#${id}`);
  }
}
