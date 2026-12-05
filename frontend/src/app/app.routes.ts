import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Les bases de l’informatique',
    loadComponent: () => import('./pages/home/home').then((m) => m.HomePage),
  },
  {
    path: 'cours/:course',
    loadComponent: () => import('./pages/course/course').then((m) => m.CoursePage),
  },
  {
    path: 'cours/:course/:chapter/:lesson',
    loadComponent: () => import('./pages/lesson/lesson').then((m) => m.LessonPage),
  },
  // Anciennes URL (avant le passage multi-cours) : /cours/<chapitre>/<leçon>
  {
    path: 'cours/:chapter/:lesson',
    redirectTo: '/cours/architecture-ordinateurs/:chapter/:lesson',
  },
  {
    path: 'outils/convertisseur',
    title: 'Convertisseur binaire / hexa / UTF-8',
    loadComponent: () => import('./pages/converter/converter').then((m) => m.ConverterPage),
  },
  {
    path: 'outils/atelier-bdd',
    title: 'Atelier BDD : MCD et schéma relationnel',
    loadComponent: () => import('./pages/atelier-bdd/atelier-bdd').then((m) => m.AtelierBddPage),
  },
  {
    path: 'outils/entrainement-sql',
    title: 'Entraînement SQL',
    loadComponent: () =>
      import('./pages/entrainement-sql/entrainement-sql').then((m) => m.EntrainementSqlPage),
  },
  {
    path: 'outils/labo-linux',
    title: 'Labo Linux',
    loadComponent: () => import('./pages/labo-linux/labo-linux').then((m) => m.LaboLinuxPage),
  },
  {
    path: 'outils/simulateur-kafka',
    title: 'Simulateur Kafka',
    loadComponent: () =>
      import('./pages/simulateur-kafka/simulateur-kafka').then((m) => m.SimulateurKafkaPage),
  },
  {
    path: '**',
    title: 'Page introuvable',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
];
