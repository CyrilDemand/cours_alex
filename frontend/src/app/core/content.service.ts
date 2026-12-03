import { Injectable, computed, inject } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import {
  Catalog,
  Chapter,
  CourseInfo,
  CourseManifest,
  LessonMeta,
  LessonPosition,
  LessonRef,
} from './content.models';

export const CONTENT_BASE = '/content';

/**
 * Accès au contenu : catalogue des cours (courses.json) et sommaire du cours courant
 * (<cours>/manifest.json). Le cours courant est déduit de l'URL `/cours/:course/...`.
 */
@Injectable({ providedIn: 'root' })
export class ContentService {
  private readonly router = inject(Router);

  readonly catalog = httpResource<Catalog>(() => `${CONTENT_BASE}/courses.json`);

  readonly courses = computed<CourseInfo[]>(() =>
    this.catalog.hasValue() ? this.catalog.value().courses : [],
  );

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Identifiant du cours affiché, ou `null` hors d'un cours (catalogue, outils…). */
  readonly courseId = computed<string | null>(() => {
    const [first, second] = this.url().split(/[?#]/)[0].split('/').filter(Boolean);
    return first === 'cours' && second ? second : null;
  });

  /** Segment `:chapter` de l'URL courante (pour ouvrir le bon accordéon du sommaire). */
  readonly chapterId = computed<string | null>(() => {
    const parts = this.url().split(/[?#]/)[0].split('/').filter(Boolean);
    return parts[0] === 'cours' && parts.length >= 4 ? parts[2] : null;
  });

  readonly course = computed<CourseInfo | undefined>(() =>
    this.courses().find((c) => c.id === this.courseId()),
  );

  readonly manifest = httpResource<CourseManifest>(() => {
    const id = this.courseId();
    return id ? `${CONTENT_BASE}/${id}/manifest.json` : undefined;
  });

  readonly chapters = computed<Chapter[]>(() =>
    this.courseId() && this.manifest.hasValue() ? this.manifest.value().chapters : [],
  );

  /** Toutes les leçons du cours courant, dans l'ordre. */
  readonly flatLessons = computed<LessonPosition[]>(() =>
    this.chapters().flatMap((chapter) => chapter.lessons.map((lesson) => ({ chapter, lesson }))),
  );

  courseUrl(courseId: string): string {
    return `/cours/${courseId}`;
  }

  lessonUrl(
    chapter: Chapter | string,
    lesson: LessonMeta | string,
    courseId = this.courseId(),
  ): string {
    const c = typeof chapter === 'string' ? chapter : chapter.id;
    const l = typeof lesson === 'string' ? lesson : lesson.slug;
    return `/cours/${courseId}/${c}/${l}`;
  }

  markdownUrl(courseId: string, chapterId: string, slug: string): string {
    return `${CONTENT_BASE}/${courseId}/${chapterId}/${slug}.md`;
  }

  find(chapterId: string, slug: string): LessonRef | undefined {
    const all = this.flatLessons();
    const i = all.findIndex((x) => x.chapter.id === chapterId && x.lesson.slug === slug);
    if (i < 0) return undefined;
    return { ...all[i], prev: all[i - 1], next: all[i + 1] };
  }
}
