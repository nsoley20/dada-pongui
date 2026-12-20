// Tests des repères du blog dans l’accueil : sans article, les blocs disparaissent ; avec une
// section, elle prend la place de son repère et les repères s’effacent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accueilAvecBlog, sectionAccueil } from '../modeles/accueil.js';
import { minutesDeLecture } from '../partage/lecture.js';
import { PHOTOS_ESSAI, articlesEssai, versLecture } from './aide/exemples.js';

// L’expression du contrat : un bloc va du début de la ligne de « blog:debut » à la fin de la
// ligne de « blog:fin », saut de ligne compris
const BLOC = /^[ \t]*(?:<!-- blog:debut -->|\/\* blog:debut \*\/)[\s\S]*?(?:<!-- blog:fin -->|\/\* blog:fin \*\/)[ \t]*\r?\n/gm;
const REPERE = /<!-- blog:(?:debut|fin|section) -->|\/\* blog:(?:debut|fin) \*\//;

// Une section d’essai où traînent des motifs de remplacement : ils doivent rester tels quels
const SECTION = '<section class="blog-accueil bleu" id="blog">Titre d’essai : 5 $& $1 $$ $` $\'</section>';

// Une page d’exemple : un bloc sur une ligne, un bloc sur plusieurs lignes, un bloc de styles
const exemple = (fin) => {
  const l = (...lignes) => lignes.map((x) => x + fin).join('');
  return {
    source: l(
      '<nav class="nav capitales">',
      '    <a href="#livres">Livres</a>',
      '    <!-- blog:debut --><a href="/blog/">Blog</a><!-- blog:fin -->',
      '  </nav>',
      '  </section>',
      '',
      '  <!-- blog:debut -->',
      '  <!-- blog:section -->',
      '  <!-- blog:fin -->',
      '  <!-- ===== Inviter Dada ===== -->',
      '<style>',
      '  .livres { padding: 0; }',
      '  /* blog:debut */',
      '  .blog-accueil { padding: 0; }',
      '  .blog-accueil h3 { margin: 0; }',
      '  /* blog:fin */',
      '</style>',
    ),
    sansBlog: l(
      '<nav class="nav capitales">',
      '    <a href="#livres">Livres</a>',
      '  </nav>',
      '  </section>',
      '',
      '  <!-- ===== Inviter Dada ===== -->',
      '<style>',
      '  .livres { padding: 0; }',
      '</style>',
    ),
    avecSection: l(
      '<nav class="nav capitales">',
      '    <a href="#livres">Livres</a>',
      '    <a href="/blog/">Blog</a>',
      '  </nav>',
      '  </section>',
      '',
      '  ',
      `  ${SECTION}`,
      '  ',
      '  <!-- ===== Inviter Dada ===== -->',
      '<style>',
      '  .livres { padding: 0; }',
      '  ',
      '  .blog-accueil { padding: 0; }',
      '  .blog-accueil h3 { margin: 0; }',
      '  ',
      '</style>',
    ),
  };
};

for (const [nom, fin] of [['CRLF', '\r\n'], ['LF', '\n']]) {
  const { source, sansBlog, avecSection } = exemple(fin);

  test(`${nom} : sans section, chaque bloc disparaît avec ses lignes, le reste ne bouge pas`, () => {
    assert.equal(source.match(BLOC).length, 3);
    assert.equal(accueilAvecBlog(source, ''), sansBlog);
  });

  test(`${nom} : avec une section, elle remplace son repère et les repères s’effacent`, () => {
    const page = accueilAvecBlog(source, SECTION);
    assert.equal(page, avecSection);
    assert.doesNotMatch(page, REPERE);
    assert.ok(page.includes('5 $& $1 $$ $` $\''), 'les motifs « $ » de la section sont restés tels quels');
  });
}

test('sans section (absente ou nulle), les blocs disparaissent aussi', () => {
  const { source, sansBlog } = exemple('\r\n');
  assert.equal(accueilAvecBlog(source), sansBlog);
  assert.equal(accueilAvecBlog(source, null), sansBlog);
});

test('un texte sans bloc ressort tel quel, même un repère de section isolé', () => {
  const texte = '<p>Livres</p>\r\n  <!-- blog:section -->\r\n<p>Inviter</p>\r\n';
  assert.equal(accueilAvecBlog(texte, ''), texte);
  assert.equal(accueilAvecBlog(texte, SECTION), texte);
});

test('une section qui contient un repère le garde : seuls les repères de la page s’effacent', () => {
  const { source } = exemple('\n');
  const section = '<section id="blog"><!-- blog:fin --></section>';
  assert.ok(accueilAvecBlog(source, section).includes(`  ${section}\n`));
});

test('sans article, la section d’accueil affiche l’attente et conserve l’accès à la liste', () => {
  const html = sectionAccueil({ articles: [], photos: new Map() });
  assert.ok(html.includes('<h2 class="titre" id="blog-titre">Le blog</h2>'));
  assert.ok(html.includes('Les premiers articles arrivent bientôt.'));
  assert.ok(html.includes('<a class="lien" href="/blog/">Tous les articles</a>'));
});

test('la section d’accueil montre au plus trois articles, leurs dates, durées et photos connues', () => {
  const articles = articlesEssai(4).map(versLecture);
  const photos = new Map(PHOTOS_ESSAI.map((photo) => [photo.id, photo]));

  const html = sectionAccueil({ articles, photos });
  assert.equal((html.match(/class="ba-une"/g) ?? []).length, 1);
  assert.equal((html.match(/<h3>/g) ?? []).length, 3);
  assert.equal((html.match(/class="ba-date capitales"/g) ?? []).length, 3);
  assert.ok(html.includes('<h2 class="titre" id="blog-titre">Le blog</h2>'));
  assert.ok(html.includes('<h3>Titre d’essai n° 1</h3>'));
  assert.ok(html.includes(`<time datetime="2027-01-12">12 janvier 2027</time> · ${minutesDeLecture(articles[0].contenu)} min de lecture`));
  assert.ok(html.includes(`/blog/photos/${PHOTOS_ESSAI[0].id}-800.webp`));
  assert.ok(html.includes('<h3>Titre d’essai n° 2</h3>'));
  assert.ok(html.includes('<h3>Titre d’essai n° 3</h3>'));
  assert.ok(!html.includes('Titre d’essai n° 4'));
  assert.ok(html.includes('<a class="lien" href="/blog/">Tous les articles</a>'));
});

test('la section d’accueil échappe le titre et l’adresse d’un article', () => {
  const article = versLecture(articlesEssai(1)[0]);
  article.adresse = '"><script>';
  article.contenu.titre = '<script>alert(1)</script>';
  const html = sectionAccueil({ articles: [article], photos: new Map() });
  assert.ok(html.includes('href="/blog/&quot;&gt;&lt;script&gt;/">'));
  assert.ok(html.includes('<h3>&lt;script&gt;alert(1)&lt;/script&gt;</h3>'));
  assert.ok(!html.includes('<h3><script>'));
});

// ===== Le vrai index.html =====
const INDEX = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const LIGNES = INDEX.split('\r\n');

test('index.html reste en CRLF : aucun saut de ligne isolé', () => {
  assert.equal((INDEX.match(/(?<!\r)\n/g) ?? []).length, 0);
});

test('index.html : exactement 6 blocs à repères', () => {
  assert.equal((INDEX.match(BLOC) ?? []).length, 6);
});

test('index.html : les quatre liens « Blog » suivent chacun le lien « Livres »', () => {
  const liens = LIGNES.flatMap((ligne, i) => (ligne.includes('href="/blog/"') ? [i] : []));
  assert.equal(liens.length, 4);
  for (const i of liens) {
    assert.match(LIGNES[i], /^[ \t]*<!-- blog:debut -->(?:<li>)?<a href="\/blog\/">Blog<\/a>(?:<\/li>)?<!-- blog:fin -->$/);
    assert.match(LIGNES[i - 1], /href="#livres">Livres<\/a>/);
  }
});

test('index.html : chaque repère a sa ligne, à l’indentation de la ligne non vide qui précède', () => {
  const indentation = (ligne) => ligne.match(/^[ \t]*/)[0];
  LIGNES.forEach((ligne, i) => {
    if (!REPERE.test(ligne)) return;
    let j = i - 1;
    while (j >= 0 && !LIGNES[j].trim()) j--;
    assert.equal(indentation(ligne), indentation(LIGNES[j]), `ligne ${i + 1} : ${ligne.trim()}`);
  });
});

test('index.html : la section entre la fin des livres et l’invitation, les styles juste avant </style>', () => {
  assert.ok(INDEX.includes('  </section>\r\n\r\n  <!-- blog:debut -->\r\n  <!-- blog:section -->\r\n  <!-- blog:fin -->\r\n  <!-- ===== Inviter Dada : une lettre à Dada ===== -->\r\n'));
  assert.match(INDEX, /\r\n {2}\/\* blog:debut \*\/\r\n[\s\S]*?\r\n {2}\/\* blog:fin \*\/\r\n<\/style>\r\n/);
});

test('index.html : chaque sélecteur des styles du blog commence par .blog-accueil', () => {
  const styles = INDEX.match(/^ {2}\/\* blog:debut \*\/\r\n[\s\S]*?\/\* blog:fin \*\//m)?.[0];
  assert.ok(styles, 'le bloc de styles manque');
  const regles = [...styles.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)]
    .map((m) => m[1].trim())
    .filter((prelude) => !prelude.startsWith('@'));
  assert.ok(regles.length >= 10, `${regles.length} règles seulement`);
  for (const prelude of regles) {
    for (const selecteur of prelude.split(',')) assert.match(selecteur.trim(), /^\.blog-accueil(?![\w-])/, selecteur.trim());
  }
});

test('index.html sans article : plus aucune trace du blog', () => {
  const page = accueilAvecBlog(INDEX, '');
  assert.ok(!page.includes('blog:'), 'un repère est resté');
  assert.ok(!page.includes('href="/blog/"'), 'un lien « Blog » est resté');
  assert.ok(!page.includes('blog-accueil'), 'des styles du blog sont restés');
  assert.equal((page.match(/(?<!\r)\n/g) ?? []).length, 0);
});

test('index.html avec une section : quatre liens, la section une fois, entre les livres et l’invitation', () => {
  const page = accueilAvecBlog(INDEX, SECTION);
  assert.equal((page.match(/href="\/blog\/"/g) ?? []).length, 4);
  assert.equal(page.split(SECTION).length - 1, 1);
  assert.doesNotMatch(page, REPERE);
  const livres = page.indexOf('id="livres"');
  const blog = page.indexOf(SECTION);
  const inviter = page.indexOf('id="inviter"');
  assert.ok(livres < blog && blog < inviter, 'la section n’est pas entre les livres et l’invitation');
  assert.ok(page.includes('.blog-accueil'), 'les styles de la section sont restés');
});
