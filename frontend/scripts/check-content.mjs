// Vérifie la cohérence du contenu : catalogue, manifests, fichiers .md et liens internes.
// Usage : npm run check:content
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', 'public', 'content');
const errors = [];
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

const catalog = read('courses.json');
const lessons = new Set();
const courses = new Set();
const files = [];

for (const course of catalog.courses) {
  courses.add(course.id);
  const manifestPath = join(course.id, 'manifest.json');
  if (!existsSync(join(root, manifestPath))) {
    errors.push(`${course.id} : manifest.json manquant`);
    continue;
  }
  for (const chapter of read(manifestPath).chapters) {
    for (const lesson of chapter.lessons) {
      const file = join(course.id, chapter.id, `${lesson.slug}.md`);
      lessons.add(`/cours/${course.id}/${chapter.id}/${lesson.slug}`);
      if (existsSync(join(root, file))) files.push(file);
      else errors.push(`${file} : déclaré dans le manifest mais introuvable`);
    }
  }
}

for (const file of files) {
  const md = readFileSync(join(root, file), 'utf8');
  if (/^# /m.test(md.replace(/```[\s\S]*?```/g, ''))) {
    errors.push(`${file} : titre h1 interdit (il vient du manifest)`);
  }
  for (const [, href] of md.matchAll(/\]\((\/cours\/[^)#\s]*)/g)) {
    const path = href.replace(/\/$/, '');
    const isCourse = /^\/cours\/[^/]+$/.test(path) && courses.has(path.split('/')[2]);
    if (!isCourse && !lessons.has(path)) errors.push(`${file} : lien interne cassé ${href}`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join('\n'));
  process.exit(1);
}
console.log(`✓ ${catalog.courses.length} cours, ${files.length} leçons, liens internes OK`);
