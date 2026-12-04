/** Format de `public/sql/entrainement.json` (voir le contrat dans docs). */
export interface TrainingExercise {
  id: string;
  title: string;
  /** Markdown. */
  statement: string;
  /** Markdown. */
  hint?: string;
  /** SQL ; plusieurs instructions possibles, la dernière est la requête comparée. */
  solution: string;
  ordered?: boolean;
}

export interface TrainingLevel {
  id: number;
  title: string;
  description: string;
  script: string;
  /** Volume simulé par table (niveau 3) : active le garde-fou. */
  simulatedRows: Record<string, number> | null;
  exercises: TrainingExercise[];
}

export interface TrainingData {
  levels: TrainingLevel[];
}
