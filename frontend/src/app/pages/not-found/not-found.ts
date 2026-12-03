import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <h1>404 — Page introuvable</h1>
    <p>En hexadécimal, 404 s'écrit <code>0x194</code>, et cette page n'existe dans aucune base.</p>
    <a routerLink="/">Retour au sommaire</a>
  `,
})
export class NotFoundPage {}
