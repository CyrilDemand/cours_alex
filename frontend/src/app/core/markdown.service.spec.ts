import { describe, expect, it } from 'vitest';
import { MarkdownService } from './markdown.service';
import { slugify } from './slugify';

describe('MarkdownService', () => {
  const md = new MarkdownService();

  it('génère des ids de titres et un sommaire h2/h3', () => {
    const { html, toc } = md.render('## Écriture binaire\n\n### Détail\n\n## Écriture binaire');
    expect(html).toContain('id="ecriture-binaire"');
    expect(toc.map((t) => t.id)).toEqual(['ecriture-binaire', 'detail', 'ecriture-binaire-1']);
    expect(toc[1].level).toBe(3);
  });

  it('décode les entités HTML dans le sommaire', () => {
    const { toc } = md.render("## C'est quoi `<T>` & co ?");
    expect(toc[0].text).toBe("C'est quoi <T> & co ?");
  });

  it('rend les encadrés :::note avec un titre', () => {
    const { html } = md.render(':::warning Piège\nAttention au **zéro**.\n:::');
    expect(html).toContain('class="callout callout-warning"');
    expect(html).toContain('<p class="callout-title">Piège</p>');
    expect(html).toContain('<strong>zéro</strong>');
  });

  it('rend :::details en accordéon, imbrication comprise', () => {
    const { html } = md.render('::::details Solution\nTexte\n\n:::tip\nIn\n:::\n::::');
    expect(html).toContain('<details class="accordion"><summary>Solution</summary>');
    expect(html).toContain('callout-tip');
  });

  it('enveloppe les tableaux pour le défilement horizontal', () => {
    const { html } = md.render('| a | b |\n|---|---|\n| 1 | 2 |');
    expect(html).toContain('<div class="table-wrap"><table>');
  });

  it('colore le code', () => {
    const { html } = md.render('```bash\necho "hi"\n```');
    expect(html).toContain('hljs language-bash');
  });
});

describe('slugify', () => {
  it('retire accents et ponctuation', () => {
    expect(slugify("L'octet : 8 bits !")).toBe('l-octet-8-bits');
  });

  it('colore les blocs sql', () => {
    const { html } = new MarkdownService().render('```sql\nSELECT nom FROM client;\n```');
    expect(html).toContain('language-sql');
    expect(html).toContain('<span class="hljs-keyword">SELECT</span>');
  });
});
