import { Injectable, computed } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { Chapter, CourseManifest, LessonMeta, LessonRef } from './content.models';

export const CONTENT_BASE = '/content';

/** Charge le sommaire du cours (manifest.json) et le met à disposition de toute l'app. */
@Injectable({ providedIn: 'root' })
export class ContentService {
  readonly manifest = httpResource<CourseManifest>(() => `${CONTENT_BASE}/manifest.json`);

  readonly chapters = computed<Chapter[]>(() =>
    this.manifest.hasValue() ? this.manifest.value().chapters : [],
  );

  /** Liste à plat de toutes les leçons, dans l'ordre du cours. */
  readonly flatLessons = computed(() =>
    this.chapters().flatMap((chapter) => chapter.lessons.map((lesson) => ({ chapter, lesson }))),
  );

  lessonUrl(chapter: Chapter | string, lesson: LessonMeta | string): string {
    const c = typeof chapter === 'string' ? chapter : chapter.id;
    const l = typeof lesson === 'string' ? lesson : lesson.slug;
    return `/cours/${c}/${l}`;
  }

  markdownUrl(chapterId: string, slug: string): string {
    return `${CONTENT_BASE}/${chapterId}/${slug}.md`;
  }

  find(chapterId: string, slug: string): LessonRef | undefined {
    const all = this.flatLessons();
    const i = all.findIndex((x) => x.chapter.id === chapterId && x.lesson.slug === slug);
    if (i < 0) return undefined;
    return { ...all[i], prev: all[i - 1], next: all[i + 1] };
  }
}
