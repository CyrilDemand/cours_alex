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
    path: '**',
    title: 'Page introuvable',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
];
