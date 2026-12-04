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

  it('rend :::labo : étapes, vérifications et setup dans des data-*, sans toucher au sommaire', () => {
    const { html, toc } = md.render(
      [
        '## Avant',
        '',
        ':::labo TP : les droits',
        'Intro avec `code`.',
        '',
        '@setup mkdir -p /tmp/tp',
        '@setup echo "a < b" > /tmp/tp/f',
        '- [ ] Lance `ls | wc -l` | ls /tmp | grep -q tp',
        '- [ ] Lis le fichier',
        ':::',
        '',
        '## Après',
      ].join('\n'),
    );
    expect(toc.map((t) => t.id)).toEqual(['avant', 'apres']);
    expect(html).toContain('class="labo"');
    expect(html).toContain('<span class="labo-title-text">TP : les droits</span>');
    expect(html).toContain('<div class="labo-intro"><p>Intro avec <code>code</code>.</p>');
    expect(html).toContain(
      'data-setup="mkdir -p /tmp/tp\necho &quot;a &lt; b&quot; &gt; /tmp/tp/f"',
    );
    expect(html).toContain('data-check="ls /tmp | grep -q tp"');
    expect(html).toContain('<code>ls | wc -l</code>');
    expect(html).toContain('data-check=""');
    expect(html).toContain('data-labo-start');
    // Une seule étape vérifiable : le score est sur 1.
    expect(html).toContain('data-total="1"');
    expect(html).not.toContain('@setup');
  });

  it('relit les data-* du :::labo à l’identique (échappement)', () => {
    const { html } = md.render(':::labo\n- [ ] X | [ "$(id -u)" = 0 ] && echo \'ok\' & true\n:::');
    const div = document.createElement('div');
    div.innerHTML = html;
    const step = div.querySelector<HTMLElement>('[data-labo-step]')!;
    expect(step.dataset['check']).toBe('[ "$(id -u)" = 0 ] && echo \'ok\' & true');
    expect(div.querySelector('.labo-title-text')?.textContent).toBe('Travaux pratiques');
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
