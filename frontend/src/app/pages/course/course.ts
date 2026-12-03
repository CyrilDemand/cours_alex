import { Component, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ContentService } from '../../core/content.service';

/** Page d'un cours : présentation et sommaire complet (`/cours/:course`). */
@Component({
  selector: 'app-course-page',
  imports: [RouterLink],
  templateUrl: './course.html',
  styleUrl: './course.scss',
})
export class CoursePage {
  /** Lu dans l'URL ; le ContentService suit le même paramètre. */
  readonly course = input.required<string>();

  protected readonly content = inject(ContentService);
  private readonly title = inject(Title);

  constructor() {
    effect(() => {
      const c = this.content.course();
      if (c) this.title.setTitle(c.title);
    });
  }
}
