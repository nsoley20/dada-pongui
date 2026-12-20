// Tests des pages de la liste : /blog/ puis /blog/page/<n>/, 10 articles par page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pagesDeListe, PAR_PAGE } from '../modeles/liste.js';
import { minutesDeLecture } from '../partage/lecture.js';
import { SITE_ESSAI, PHOTOS_ESSAI, articlesEssai, versLecture } from './aide/exemples.js';

const PHOTOS = new Map(PHOTOS_ESSAI.map((p) => [p.id, p]));
const [PA, , PC] = PHOTOS_ESSAI;
const articles = (n) => articlesEssai(n).map(versLecture);
const pages = (n) => pagesDeListe({ articles: articles(n), photos: PHOTOS, site: SITE_ESSAI });
const compte = (html, motif) => (html.match(motif) ?? []).length;
const elements = (html) => [...html.matchAll(/<li><a href="\/blog\/([^/]+)\/">/g)].map((m) => m[1]);
const adresses = (de, a) => Array.from({ length: a - de + 1 }, (_, i) => `titre-d-essai-${de + i}`);

const TETE = [
  '<main id="contenu">',
  '<header class="blog-tete bleu">',
  '  <img class="detoure" src="/assets/charte/dada-debout-trois-quarts-800.webp" srcset="/assets/charte/dada-debout-trois-quarts-800.webp 800w, /assets/charte/dada-debout-trois-quarts-1200.webp 1200w, /assets/charte/dada-debout-trois-quarts-1728.webp 1728w" sizes="min(54vw, 500px)" width="800" height="1067" alt="" fetchpriority="high">',
  '  <p class="chapeau">Ses articles,<br>à lire et à partager.</p>',
  '  <h1 class="titre-portee">Le blog</h1>',
  '</header>',
].join('\n');

const nav = (n, total, liens) => [
  '<nav class="pages bleu" aria-label="Pages">',
  `  <span class="capitales">Page ${n} sur ${total}</span>`,
  `  <span class="liens">${liens}</span>`,
  '</nav>',
  '</main>',
].join('\n');
const RECENTS = (href) => `<a class="lien" href="${href}">Articles plus récents</a>`;
const ANCIENS = (href) => `<a class="lien" href="${href}">Articles plus anciens</a>`;

test('PAR_PAGE', () => {
  assert.equal(PAR_PAGE, 10);
});

test('0 article : une seule page, vide', () => {
  const p = pages(0);
  assert.equal(p.length, 1);
  assert.equal(p[0].chemin, 'blog/index.html');
  assert.ok(p[0].html.includes(`${TETE}\n<section class="vide bleu"><p>Les premiers articles arrivent bientôt.</p></section>\n</main>\n`));
  for (const absent of ['class="une', 'class="precedents', 'class="pages']) assert.ok(!p[0].html.includes(absent), absent);
});

test('1 article : la une, sans liste ni pages', () => {
  const p = pages(1);
  assert.equal(p.length, 1);
  const c = articles(1)[0].contenu;
  assert.ok(p[0].html.includes([
    TETE,
    '<section class="une bleu" aria-label="Dernier article">',
    '  <a class="carte" href="/blog/titre-d-essai-1/">',
    `    <img src="/blog/photos/${PA.id}-800.webp" srcset="/blog/photos/${PA.id}-800.webp 800w, /blog/photos/${PA.id}-1600.webp 1600w" sizes="(min-width: 900px) 58vw, 100vw" width="1600" height="1067" alt="" decoding="async" loading="eager">`,
    '    <div class="texte">',
    `      <p class="date capitales"><time datetime="2027-01-12">12 janvier 2027</time> · ${minutesDeLecture(c)} min de lecture</p>`,
    '      <h2>Titre d’essai n° 1</h2>',
    `      <p class="chapeau">${c.resume}</p>`,
    '      <span class="btn">Lire l’article</span>',
    '    </div>',
    '  </a>',
    '</section>',
    '</main>',
  ].join('\n')));
  for (const absent of ['class="precedents', 'class="pages', 'class="vide']) assert.ok(!p[0].html.includes(absent), absent);
});

test('la une sans couverture ni résumé', () => {
  const [p] = pagesDeListe({ articles: [articles(2)[1]], photos: PHOTOS, site: SITE_ESSAI });
  assert.ok(p.html.includes([
    '<section class="une bleu" aria-label="Dernier article">',
    '  <a class="carte" href="/blog/titre-d-essai-2/">',
    '    <div class="texte">',
    '      <p class="date capitales"><time datetime="2027-01-11">11 janvier 2027</time> · 1 min de lecture</p>',
    '      <h2>Titre d’essai n° 2</h2>',
    '      <span class="btn">Lire l’article</span>',
    '    </div>',
    '  </a>',
    '</section>',
  ].join('\n')));
});

test('10 articles : une page, la une et 9 en liste', () => {
  const p = pages(10);
  assert.equal(p.length, 1);
  assert.equal(compte(p[0].html, /<section class="une bleu"/g), 1);
  assert.deepEqual(elements(p[0].html), adresses(2, 10));
  assert.ok(p[0].html.includes('<p class="intitule capitales" id="prec">Articles précédents</p>'));
  assert.ok(!p[0].html.includes('class="pages'));
});

test('les éléments de la liste : date, titre, puis chapeau et couverture s’il y en a', () => {
  assert.ok(pages(3)[0].html.includes([
    '<section class="precedents bleu" aria-labelledby="prec">',
    '  <p class="intitule capitales" id="prec">Articles précédents</p>',
    '  <ol class="articles">',
    '    <li><a href="/blog/titre-d-essai-2/">',
    '      <p class="date capitales"><time datetime="2027-01-11">11 janvier 2027</time></p>',
    '      <h2>Titre d’essai n° 2</h2>',
    '    </a></li>',
    '    <li><a href="/blog/titre-d-essai-3/">',
    '      <p class="date capitales"><time datetime="2027-01-10">10 janvier 2027</time></p>',
    '      <h2>Titre d’essai n° 3</h2>',
    '      <p class="chapeau">Résumé d’essai n° 3.</p>',
    `      <img src="/blog/photos/${PC.id}-800.jpg" srcset="/blog/photos/${PC.id}-800.jpg 800w, /blog/photos/${PC.id}-1600.jpg 1600w" sizes="(min-width: 900px) 15rem, 96px" width="1600" height="900" alt="" decoding="async" loading="lazy">`,
    '    </a></li>',
    '  </ol>',
    '</section>',
    '</main>',
  ].join('\n')));
});

test('11 articles : deux pages, 1 article en liste sur la page 2', () => {
  const p = pages(11);
  assert.deepEqual(p.map((x) => x.chemin), ['blog/index.html', 'blog/page/2/index.html']);
  assert.deepEqual(elements(p[0].html), adresses(2, 10));
  assert.ok(p[0].html.includes(nav(1, 2, ANCIENS('/blog/page/2/'))));
  const html = p[1].html;
  assert.ok(!html.includes('class="une'));
  assert.deepEqual(elements(html), ['titre-d-essai-11']);
  assert.ok(html.includes('<p class="intitule capitales" id="prec">Articles plus anciens</p>'));
  assert.ok(html.includes(nav(2, 2, RECENTS('/blog/'))));
  assert.ok(!html.includes('>Articles plus anciens</a>'));
});

test('21 articles : trois pages et leurs liens', () => {
  const p = pages(21);
  assert.deepEqual(p.map((x) => x.chemin), ['blog/index.html', 'blog/page/2/index.html', 'blog/page/3/index.html']);
  assert.deepEqual(p.map((x) => elements(x.html)), [adresses(2, 10), adresses(11, 20), ['titre-d-essai-21']]);
  assert.ok(p[0].html.includes(nav(1, 3, ANCIENS('/blog/page/2/'))));
  assert.ok(p[1].html.includes(nav(2, 3, `${RECENTS('/blog/')} ${ANCIENS('/blog/page/3/')}`)));
  assert.ok(p[2].html.includes(nav(3, 3, RECENTS('/blog/page/2/'))));
  for (const x of p.slice(1)) assert.ok(!x.html.includes('class="une'));
});

test('titres, descriptions et adresses des pages', () => {
  const p = pages(21);
  assert.deepEqual(p.map((x) => x.html.match(/<title>([^<]*)<\/title>/)[1]), [
    'Le blog · Dada Pongui', 'Le blog, page 2 · Dada Pongui', 'Le blog, page 3 · Dada Pongui',
  ]);
  assert.deepEqual(p.map((x) => x.html.match(/<link rel="canonical" href="([^"]*)">/)[1]), [
    'https://dada-pongui.vercel.app/blog/', 'https://dada-pongui.vercel.app/blog/page/2/', 'https://dada-pongui.vercel.app/blog/page/3/',
  ]);
  for (const x of [...p, ...pages(0)]) {
    assert.ok(x.html.includes('\n<meta name="description" content="Les articles de Dada Pongui, à lire et à partager.">\n'));
    assert.ok(x.html.includes('\n<meta property="og:type" content="website">\n'));
    assert.ok(x.html.includes('\n<meta property="og:image" content="https://dada-pongui.vercel.app/assets/charte/dada-face.jpg">\n'));
    assert.ok(!x.html.includes('name="version"'));
    assert.ok(!x.html.includes('class="progression"'));
  }
});

test('tout est échappé dans la une et dans la liste', () => {
  const mal = (a) => ({ ...a, adresse: 'a"b', contenu: { ...a.contenu, titre: '<script>t</script>', resume: '<i>r</i>' } });
  const [p] = pagesDeListe({ articles: articles(2).map(mal), photos: PHOTOS, site: SITE_ESSAI });
  assert.ok(p.html.includes('<a class="carte" href="/blog/a&quot;b/">'));
  assert.ok(p.html.includes('<li><a href="/blog/a&quot;b/">'));
  assert.equal(compte(p.html, /<h2>&lt;script&gt;t&lt;\/script&gt;<\/h2>/g), 2);
  assert.equal(compte(p.html, /<p class="chapeau">&lt;i&gt;r&lt;\/i&gt;<\/p>/g), 2);
  assert.ok(!p.html.includes('<script>t'));
  assert.ok(!p.html.includes('<i>r'));
});
