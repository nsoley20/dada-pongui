// Tests des gabarits communs : dates à l’heure de Libreville, chemins et images des photos, document complet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  INDEXER, dateIso, dateLongue, baliseDate, minutesTexte, rogner,
  cheminsPhoto, imagePhoto, couvertureConnue, documentHtml,
} from '../modeles/commun.js';

const SITE = { adresse: 'https://dada-pongui.vercel.app', annee: 2026 };
const PHOTO = {
  id: 'p1', url_grande: 'https://essai.invalid/p1-1600.webp', url_petite: 'https://essai.invalid/p1-800.webp',
  largeur: 1600, hauteur: 1067,
};
const SOURCES = 'src="/blog/photos/p1-800.webp" srcset="/blog/photos/p1-800.webp 800w, /blog/photos/p1-1600.webp 1600w"';

test('INDEXER est faux tant que le site est un test', () => {
  assert.equal(INDEXER, false);
});

test('dateLongue : le premier du mois s’écrit « 1er »', () => {
  assert.equal(dateLongue('2027-01-01T10:00:00Z'), '1er janvier 2027');
  assert.equal(dateLongue('2027-01-02T10:00:00Z'), '2 janvier 2027');
  assert.equal(dateLongue(new Date('2027-01-12T09:00:00Z')), '12 janvier 2027');
});

test('dates à l’heure de Libreville (UTC+1)', () => {
  assert.equal(dateLongue('2027-01-12T23:30:00Z'), '13 janvier 2027');
  assert.equal(dateIso('2027-01-12T23:30:00Z'), '2027-01-13');
  assert.equal(dateIso('2027-01-12T22:59:59Z'), '2027-01-12');
  assert.equal(dateIso(new Date('2026-12-31T23:30:00Z')), '2027-01-01');
  assert.equal(dateLongue('2026-12-31T23:30:00Z'), '1er janvier 2027');
});

test('dateLongue et dateIso : les douze mois', () => {
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  mois.forEach((nom, i) => {
    const mm = String(i + 1).padStart(2, '0');
    assert.equal(dateLongue(`2027-${mm}-15T12:00:00Z`), `15 ${nom} 2027`);
    assert.equal(dateIso(`2027-${mm}-15T12:00:00Z`), `2027-${mm}-15`);
  });
});

test('baliseDate : la date lisible dans sa balise time', () => {
  assert.equal(baliseDate('2027-01-12T09:00:00Z'), '<time datetime="2027-01-12">12 janvier 2027</time>');
  assert.equal(baliseDate(new Date('2027-01-31T23:00:00Z')), '<time datetime="2027-02-01">1er février 2027</time>');
});

test('minutesTexte', () => {
  assert.equal(minutesTexte(4), '4 min de lecture');
  assert.equal(minutesTexte(1), '1 min de lecture');
});

test('rogner', () => {
  assert.equal(rogner('  un texte \n'), 'un texte');
  assert.equal(rogner(null), '');
  assert.equal(rogner(undefined), '');
  assert.equal(rogner(42), '42');
});

const chemins = (url_grande) => cheminsPhoto({ id: 'p1', url_grande });
const WEBP = { petite: '/blog/photos/p1-800.webp', grande: '/blog/photos/p1-1600.webp' };
const JPG = { petite: '/blog/photos/p1-800.jpg', grande: '/blog/photos/p1-1600.jpg' };

test('cheminsPhoto : webp par défaut, jpg pour .jpg et .jpeg, quelle que soit la casse', () => {
  assert.deepEqual(chemins('https://essai.invalid/p1-1600.webp'), WEBP);
  assert.deepEqual(chemins('https://essai.invalid/p1-1600.jpg'), JPG);
  assert.deepEqual(chemins('https://essai.invalid/p1-1600.jpeg'), JPG);
  assert.deepEqual(chemins('https://essai.invalid/p1-1600.JPG'), JPG);
  assert.deepEqual(chemins('https://essai.invalid/p1-1600.JpEg'), JPG);
  assert.deepEqual(chemins('https://essai.invalid/p1.jpg.webp'), WEBP);
  assert.deepEqual(chemins('https://essai.invalid/sans-extension'), WEBP);
});

test('cheminsPhoto : les paramètres et l’ancre ne comptent pas', () => {
  assert.deepEqual(chemins('https://essai.invalid/p1.jpg?download=1'), JPG);
  assert.deepEqual(chemins('https://essai.invalid/p1.jpeg#ancre'), JPG);
  assert.deepEqual(chemins('https://essai.invalid/p1.JPG?a=1#b'), JPG);
  assert.deepEqual(chemins('https://essai.invalid/p1.webp?format=.jpg'), WEBP);
  assert.deepEqual(chemins('https://essai.invalid/p1.webp#.jpeg'), WEBP);
});

test('imagePhoto : la petite en src, les deux tailles en srcset, chargement au fil de la lecture', () => {
  assert.equal(
    imagePhoto(PHOTO, { sizes: '100vw' }),
    `<img ${SOURCES} sizes="100vw" width="1600" height="1067" alt="" decoding="async" loading="lazy">`,
  );
});

test('imagePhoto : chargement immédiat', () => {
  assert.equal(
    imagePhoto(PHOTO, { sizes: '100vw', chargement: 'eager' }),
    `<img ${SOURCES} sizes="100vw" width="1600" height="1067" alt="" decoding="async" loading="eager">`,
  );
});

test('imagePhoto : priorité haute, sans loading', () => {
  assert.equal(
    imagePhoto(PHOTO, { sizes: '100vw', chargement: 'eager', priorite: 'high' }),
    `<img ${SOURCES} sizes="100vw" width="1600" height="1067" alt="" decoding="async" fetchpriority="high">`,
  );
});

test('imagePhoto : alt et classe, échappés', () => {
  assert.equal(
    imagePhoto(PHOTO, { sizes: '96px', alt: 'Une "photo" <b> & l’autre', classe: 'a"b' }),
    `<img ${SOURCES} sizes="96px" width="1600" height="1067" alt="Une &quot;photo&quot; &lt;b&gt; &amp; l’autre" decoding="async" loading="lazy" class="a&quot;b">`,
  );
});

test('imagePhoto : chaque attribut est échappé', () => {
  const photo = { id: '"><script>', url_grande: 'https://essai.invalid/x.jpg', largeur: '1" onload="x', hauteur: '<2>' };
  assert.equal(
    imagePhoto(photo, { sizes: '"><i>', chargement: '"x' }),
    '<img src="/blog/photos/&quot;&gt;&lt;script&gt;-800.jpg" srcset="/blog/photos/&quot;&gt;&lt;script&gt;-800.jpg NaNw, /blog/photos/&quot;&gt;&lt;script&gt;-1600.jpg 1&quot; onload=&quot;xw" sizes="&quot;&gt;&lt;i&gt;" width="1&quot; onload=&quot;x" height="&lt;2&gt;" alt="" decoding="async" loading="&quot;x">',
  );
});

test('imagePhoto : le srcset annonce les vraies largeurs', () => {
  const srcset = (photo) => imagePhoto(photo, { sizes: '100vw' }).match(/srcset="([^"]*)"/)[1];
  assert.equal(srcset(PHOTO), '/blog/photos/p1-800.webp 800w, /blog/photos/p1-1600.webp 1600w');
  assert.equal(srcset({ ...PHOTO, largeur: 1200, hauteur: 1600 }), '/blog/photos/p1-800.webp 600w, /blog/photos/p1-1600.webp 1200w');
  assert.equal(srcset({ ...PHOTO, largeur: 1600, hauteur: 900 }), '/blog/photos/p1-800.webp 800w, /blog/photos/p1-1600.webp 1600w');
  assert.equal(srcset({ ...PHOTO, largeur: 500, hauteur: 400 }), '/blog/photos/p1-800.webp 500w, /blog/photos/p1-1600.webp 500w');
  assert.equal(srcset({ ...PHOTO, largeur: 1000, hauteur: 1333 }), '/blog/photos/p1-800.webp 600w, /blog/photos/p1-1600.webp 1000w');
});

test('couvertureConnue : la photo de couverture si la liste la connaît', () => {
  const photos = new Map([['p1', PHOTO]]);
  assert.equal(couvertureConnue({ couverture: { photo: 'p1' } }, photos), PHOTO);
  assert.equal(couvertureConnue({ couverture: { photo: 'p2' } }, photos), null);
  assert.equal(couvertureConnue({ couverture: null }, photos), null);
  assert.equal(couvertureConnue({}, photos), null);
  assert.equal(couvertureConnue(null, photos), null);
  assert.equal(couvertureConnue({ couverture: { photo: 'p1' } }, undefined), null);
});

test('une photo verticale garde son ratio et ne dépasse pas la hauteur visible', () => {
  const portrait = { ...PHOTO, largeur: 1200, hauteur: 1600 };
  assert.match(imagePhoto(portrait), /width="1200" height="1600"/);
  const css = readFileSync(new URL('../assets/blog/blog.css', import.meta.url), 'utf8');
  assert.match(css, /\.photo img \{ width: auto; max-width: 100%; max-height: min\(76svh, 920px\); margin-inline: auto;/);
});

// Le document attendu, recopié du contrat : il garde la structure de la page.
const RONDE = '<div class="progression" aria-hidden="true" hidden><svg viewBox="-9 -6 18 12"><ellipse class="fond" rx="8" ry="5.4"/><path d="M-8 0a8 5.4 0 1 0 16 0a8 5.4 0 1 0-16 0ZM2.64-3.77A4.6 2.7-55 1 0-2.64 3.77A4.6 2.7-55 1 0 2.64-3.77Z" fill-rule="evenodd"/></svg></div>';
const DOCUMENT = [
  '<!DOCTYPE html>',
  '<html lang="fr">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Titre d’essai</title>',
  '<meta name="description" content="Description d’essai">',
  '<meta name="robots" content="noindex, nofollow">',
  '<meta name="theme-color" content="#15255D">',
  '<link rel="icon" href="/assets/charte/dp-favicon.svg" type="image/svg+xml">',
  '<link rel="canonical" href="https://dada-pongui.vercel.app/blog/">',
  '<meta property="og:type" content="website">',
  '<meta property="og:locale" content="fr_FR">',
  '<meta property="og:site_name" content="Dada Pongui Ministries">',
  '<meta property="og:title" content="Titre d’essai">',
  '<meta property="og:description" content="Description d’essai">',
  '<meta property="og:url" content="https://dada-pongui.vercel.app/blog/">',
  '<meta property="og:image" content="https://dada-pongui.vercel.app/assets/charte/dada-face.jpg">',
  '<link rel="stylesheet" href="/assets/polices/polices.css">',
  '<link rel="stylesheet" href="/assets/blog/blog.css">',
  '<script type="module" src="/assets/blog/blog.js"></script>',
  '</head>',
  '<body>',
  '<a class="evitement" href="#contenu">Aller au contenu</a>',
  '<header class="barre">',
  '  <a class="barre-nom" href="/" aria-label="Dada Pongui, retour à l’accueil"><img src="/assets/charte/dp-monogramme-blanc.svg" alt="" width="35" height="36"></a>',
  '  <nav class="nav capitales" aria-label="Navigation">',
  '    <a href="/#dada">Dada</a>',
  '    <a href="/#formation">Formation des chantres</a>',
  '    <a href="/#livres">Livres</a>',
  '    <a href="/blog/" aria-current="page">Blog</a>',
  '  </nav>',
  '  <a class="btn" href="/#inviter">Inviter Dada</a>',
  '  <button class="menu-btn" type="button" popovertarget="menu" aria-controls="menu">Menu</button>',
  '</header>',
  '<nav id="menu" popover aria-label="Menu">',
  '  <button class="menu-btn fermer" type="button" popovertarget="menu" popovertargetaction="hide">Fermer</button>',
  '  <ul>',
  '    <li><a href="/#dada">Dada</a></li>',
  '    <li><a href="/#formation">Formation des chantres</a></li>',
  '    <li><a href="/#livres">Livres</a></li>',
  '    <li><a href="/blog/" aria-current="page">Blog</a></li>',
  '  </ul>',
  '  <a class="btn" href="/#inviter">Inviter Dada</a>',
  '</nav>',
  '<main id="contenu">',
  '<p>Corps d’essai</p>',
  '</main>',
  '<footer class="pied">',
  '  <a class="pied-logo" href="/" aria-label="Dada Pongui, retour à l’accueil"><img src="/assets/charte/dp-logo-blanc.svg" alt="" width="105" height="124"></a>',
  '  <p class="pied-devise">«&nbsp;Par <span class="lui">Lui</span>,<br>pour <span class="lui">Lui</span>,<br>et en <span class="lui">Lui</span>.&nbsp;»</p>',
  '  <div class="pied-bas">',
  '    <p>Dada Pongui Ministries · Libreville, Gabon</p>',
  '    <nav class="capitales" aria-label="Pied de page">',
  '      <a href="/#dada">Dada</a>',
  '      <a href="/#formation">Formation des chantres</a>',
  '      <a href="/#livres">Livres</a>',
  '      <a href="/blog/">Blog</a>',
  '      <a href="/#inviter">Inviter Dada</a>',
  '    </nav>',
  '    <p>© 2026</p>',
  '  </div>',
  '</footer>',
  '</body>',
  '</html>',
  '',
].join('\n');

const BASE = { titre: 'Titre d’essai', description: 'Description d’essai', chemin: '/blog/', site: SITE, corps: '<p>Corps d’essai</p>' };

test('documentHtml : le document complet, conforme au contrat', () => {
  assert.equal(documentHtml(BASE), DOCUMENT);
});

test('documentHtml : noindex tant que le site est un test', () => {
  assert.ok(documentHtml(BASE).includes('\n<meta name="robots" content="noindex, nofollow">\n'));
});

test('documentHtml : canonical et og:url absolus', () => {
  const html = documentHtml({ ...BASE, chemin: '/blog/titre-d-essai-1/' });
  assert.ok(html.includes('\n<link rel="canonical" href="https://dada-pongui.vercel.app/blog/titre-d-essai-1/">\n'));
  assert.ok(html.includes('\n<meta property="og:url" content="https://dada-pongui.vercel.app/blog/titre-d-essai-1/">\n'));
});

test('documentHtml : og:image absolue, la couverture ou l’image par défaut', () => {
  assert.ok(documentHtml(BASE).includes('\n<meta property="og:image" content="https://dada-pongui.vercel.app/assets/charte/dada-face.jpg">\n'));
  const html = documentHtml({ ...BASE, image: '/blog/photos/p1-1600.webp' });
  assert.ok(html.includes('\n<meta property="og:image" content="https://dada-pongui.vercel.app/blog/photos/p1-1600.webp">\n'));
  assert.ok(!html.includes('dada-face.jpg'));
});

test('documentHtml : og:type vient du genre', () => {
  assert.ok(documentHtml({ ...BASE, genre: 'article' }).includes('\n<meta property="og:type" content="article">\n'));
});

test('documentHtml : la version seulement si elle est donnée', () => {
  assert.ok(!documentHtml(BASE).includes('name="version"'));
  assert.ok(!documentHtml({ ...BASE, version: null }).includes('name="version"'));
  const html = documentHtml({ ...BASE, version: '20270112090000000000' });
  assert.ok(html.includes([
    '<meta property="og:image" content="https://dada-pongui.vercel.app/assets/charte/dada-face.jpg">',
    '<meta name="version" content="20270112090000000000">',
    '<link rel="stylesheet" href="/assets/polices/polices.css">',
  ].join('\n')));
});

test('documentHtml : la ronde de lecture seulement si elle est demandée', () => {
  assert.ok(!documentHtml(BASE).includes('progression'));
  const html = documentHtml({ ...BASE, progression: true });
  assert.ok(html.includes(`aria-controls="menu">Menu</button>\n  ${RONDE}\n</header>\n`));
  assert.equal(html.match(/class="progression"/g).length, 1);
});

test('documentHtml : Blog est la page courante, dans la barre et dans le menu', () => {
  assert.equal(documentHtml(BASE).match(/aria-current="page"/g).length, 2);
});

test('documentHtml : sans description, ni description ni og:description', () => {
  for (const description of ['', '   ', null, undefined]) {
    const html = documentHtml({ ...BASE, description });
    assert.ok(!html.includes('name="description"'), String(description));
    assert.ok(!html.includes('og:description'), String(description));
  }
});

test('documentHtml : le corps est posé tel quel dans main', () => {
  const html = documentHtml({ ...BASE, corps: '<section>\n  <p>Un <strong>corps</strong></p>\n</section>' });
  assert.ok(html.includes('\n<main id="contenu">\n<section>\n  <p>Un <strong>corps</strong></p>\n</section>\n</main>\n'));
});

test('documentHtml : l’année du pied vient du site', () => {
  assert.ok(documentHtml({ ...BASE, site: { ...SITE, annee: 2031 } }).includes('\n    <p>© 2031</p>\n'));
});

test('documentHtml : tout ce qui est inséré est échappé', () => {
  const html = documentHtml({
    ...BASE,
    titre: '<script>alert(1)</script>',
    description: '"Desc" & <i>',
    chemin: '/blog/"x/',
    image: '/"y.jpg',
    genre: '"g',
    version: '<v>',
    site: { adresse: 'https://essai.invalid/<a>', annee: '<2026>' },
  });
  assert.ok(html.includes('\n<title>&lt;script&gt;alert(1)&lt;/script&gt;</title>\n'));
  assert.ok(html.includes('\n<meta property="og:title" content="&lt;script&gt;alert(1)&lt;/script&gt;">\n'));
  assert.ok(html.includes('\n<meta name="description" content="&quot;Desc&quot; &amp; &lt;i&gt;">\n'));
  assert.ok(html.includes('\n<meta property="og:description" content="&quot;Desc&quot; &amp; &lt;i&gt;">\n'));
  assert.ok(html.includes('\n<link rel="canonical" href="https://essai.invalid/&lt;a&gt;/blog/&quot;x/">\n'));
  assert.ok(html.includes('\n<meta property="og:url" content="https://essai.invalid/&lt;a&gt;/blog/&quot;x/">\n'));
  assert.ok(html.includes('\n<meta property="og:image" content="https://essai.invalid/&lt;a&gt;/&quot;y.jpg">\n'));
  assert.ok(html.includes('\n<meta property="og:type" content="&quot;g">\n'));
  assert.ok(html.includes('\n<meta name="version" content="&lt;v&gt;">\n'));
  assert.ok(html.includes('\n    <p>© &lt;2026&gt;</p>\n'));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('<i>'));
  assert.ok(!html.includes('<a>'));
});
