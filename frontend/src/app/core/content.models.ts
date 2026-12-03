/** Structure de `public/content/manifest.json`. */
export interface CourseManifest {
  title: string;
  description: string;
  chapters: Chapter[];
}

export interface Chapter {
  /** Identifiant = nom du dossier dans `public/content/` (ex. `01-representation`). */
  id: string;
  title: string;
  description?: string;
  lessons: LessonMeta[];
}

export interface LessonMeta {
  /** Identifiant = nom du fichier sans `.md` (ex. `01-bits-octets`). */
  slug: string;
  title: string;
  summary?: string;
  /** Durée de lecture estimée en minutes. */
  minutes?: number;
  tags?: string[];
}

/** Une leçon resituée dans son chapitre, avec ses voisines pour la navigation. */
export interface LessonRef {
  chapter: Chapter;
  lesson: LessonMeta;
  prev?: { chapter: Chapter; lesson: LessonMeta };
  next?: { chapter: Chapter; lesson: LessonMeta };
}

export interface TocEntry {
  id: string;
  text: string;
  level: 2 | 3;
}
