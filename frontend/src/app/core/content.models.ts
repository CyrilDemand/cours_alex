/** `public/content/courses.json` : le catalogue de tous les cours. */
export interface Catalog {
  siteName: string;
  title: string;
  description: string;
  courses: CourseInfo[];
}

export interface CourseInfo {
  /** Identifiant = nom du dossier dans `public/content/` (ex. `java`). */
  id: string;
  title: string;
  description: string;
  /** Deux ou trois caractères affichés dans la pastille du cours. */
  icon: string;
  level?: string;
  tags?: string[];
}

/** `public/content/<cours>/manifest.json` : le sommaire d'un cours. */
export interface CourseManifest {
  chapters: Chapter[];
}

export interface Chapter {
  /** Identifiant = nom du dossier dans `public/content/<cours>/` (ex. `01-representation`). */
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

export interface LessonPosition {
  chapter: Chapter;
  lesson: LessonMeta;
}

/** Une leçon resituée dans son chapitre, avec ses voisines pour la navigation. */
export interface LessonRef extends LessonPosition {
  prev?: LessonPosition;
  next?: LessonPosition;
}

export interface TocEntry {
  id: string;
  text: string;
  level: 2 | 3;
}
