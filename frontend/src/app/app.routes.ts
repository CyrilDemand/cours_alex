import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Architecture des ordinateurs',
    loadComponent: () => import('./pages/home/home').then((m) => m.HomePage),
  },
  {
    path: 'cours/:chapter/:lesson',
    loadComponent: () => import('./pages/lesson/lesson').then((m) => m.LessonPage),
  },
  {
    path: 'outils/convertisseur',
    title: 'Convertisseur — Architecture des ordinateurs',
    loadComponent: () => import('./pages/converter/converter').then((m) => m.ConverterPage),
  },
  {
    path: '**',
    title: 'Page introuvable',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
];
