// Tests de la page d’un article : tête, couverture, partage, commentaires, article précédent, aperçu,
// et la page de référence (écrite avec REFERENCE=ecrire, comparée sinon).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageArticle } from '../modeles/article.js';
import { dateIso } from '../modeles/commun.js';
import { minutesDeLecture } from '../partage/lecture.js';
import { SITE_ESSAI, PHOTOS_ESSAI, articlesEssai, commentairesEssai, versLecture } from './aide/exemples.js';

const REFERENCE = fileURLToPath(new URL('./reference/article.html', import.meta.url));
const LIGNES = articlesEssai();
const [A1, A2, A3] = LIGNES.map(versLecture);
const PHOTOS = new Map(PHOTOS_ESSAI.map((p) => [p.id, p]));
const [PA, , PC] = PHOTOS_ESSAI;
const ID = 'dQw4w9WgXcQ';
const VIGNETTES = new Map([[`youtube:${ID}`, { chemin: `/blog/medias/youtube-${ID}.jpg`, largeur: 1280, hauteur: 720 }]]);
const APPROUVES = commentairesEssai(LIGNES)
  .filter((c) => c.statut === 'approuve')
  .map(({ id, article_id, prenom, texte, cree_le }) => ({ id, article_id, prenom, texte, cree_le: new Date(cree_le) }));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const page = (options = {}) => pageArticle({ article: A1, photos: PHOTOS, site: SITE_ESSAI, ...options });

// --- Les exemples d’essai ---

test('exemples : trois photos d’essai', () => {
  assert.deepEqual(PHOTOS_ESSAI.map((p) => [p.url_grande, p.url_petite, p.largeur, p.hauteur]), [
    ['https://essai.invalid/photos/a-1600.webp', 'https://essai.invalid/photos/a-800.webp', 1600, 1067],
    ['https://essai.invalid/photos/b-1600.webp', 'https://essai.invalid/photos/b-800.webp', 1200, 1600],
    ['https://essai.invalid/photos/c-1600.jpg', 'https://essai.invalid/photos/c-800.jpg', 1600, 900],
  ]);
  for (const p of PHOTOS_ESSAI) {
    assert.match(p.id, UUID);
    assert.ok(Number.isInteger(p.octets) && p.octets > 0);
  }
});

test('exemples : 12 articles par défaut, fixes, un jour d’écart du plus récent au plus ancien', () => {
  assert.equal(LIGNES.length, 12);
  assert.equal(new Set(LIGNES.map((l) => l.id)).size, 12);
  LIGNES.forEach((l, i) => {
    assert.deepEqual(Object.keys(l).sort(), ['adresse', 'brouillon', 'en_ligne', 'id', 'mis_a_jour_le', 'publie_le']);
    assert.match(l.id, UUID);
    assert.equal(l.adresse, `titre-d-essai-${i + 1}`);
    assert.equal(Date.parse(l.publie_le), Date.parse('2027-01-12T09:00:00Z') - i * 86400000);
    assert.equal(l.mis_a_jour_le, l.publie_le);
    assert.deepEqual(l.en_ligne, l.brouillon);
    assert.equal(l.en_ligne.titre, `Titre d’essai n° ${i + 1}`);
  });
  assert.deepEqual(articlesEssai(), LIGNES);
  assert.equal(articlesEssai(21).length, 21);
});

test('exemples : l’article 1 a tout et se lit en 2 à 4 minutes', () => {
  const c = LIGNES[0].en_ligne;
  assert.equal(c.couverture.photo, PA.id);
  assert.ok(c.resume);
  assert.deepEqual(c.blocs.map((b) => b.type), ['paragraphe', 'paragraphe', 'intertitre', 'parole', 'photo', 'video', 'audio', 'paragraphe']);
  const morceaux = c.blocs[1].morceaux;
  assert.ok(morceaux.some((m) => m.gras));
  assert.ok(morceaux.some((m) => m.lien === 'https://exemple.org/'));
  assert.equal(c.blocs[3].reference, 'Référence d’essai');
  assert.equal(c.blocs[4].photo, PHOTOS_ESSAI[1].id);
  assert.ok(c.blocs[4].legende && c.blocs[4].description);
  assert.deepEqual([c.blocs[5].url, c.blocs[5].titre], ['https://youtu.be/dQw4w9WgXcQ', 'Titre de la vidéo d’essai']);
  assert.equal(c.blocs[6].url, 'https://soundcloud.com/exemple/enregistrement-d-essai');
  const minutes = minutesDeLecture(c);
  assert.ok(minutes >= 2 && minutes <= 4, `${minutes} min`);
});

test('exemples : l’article 2 n’a ni couverture ni résumé, les suivants alternent', () => {
  assert.equal(LIGNES[1].en_ligne.couverture, null);
  assert.equal(LIGNES[1].en_ligne.resume, '');
  assert.equal(LIGNES[2].en_ligne.couverture.photo, PC.id);
  assert.equal(LIGNES[3].en_ligne.couverture, null);
  assert.equal(LIGNES[4].en_ligne.couverture.photo, PC.id);
});

test('exemples : trois commentaires sur l’article 1, deux approuvés', () => {
  const com = commentairesEssai(LIGNES);
  assert.deepEqual(com.map((c) => [c.prenom, c.statut]), [['Lectrice A', 'approuve'], ['Lecteur B', 'approuve'], ['Lectrice C', 'attente']]);
  for (const c of com) {
    assert.deepEqual(Object.keys(c).sort(), ['article_id', 'cree_le', 'id', 'prenom', 'statut', 'texte']);
    assert.match(c.id, UUID);
    assert.equal(c.article_id, LIGNES[0].id);
    assert.ok(Date.parse(c.cree_le) > Date.parse(LIGNES[0].publie_le));
  }
  assert.equal(com[0].texte.split('\n').length, 2);
});

test('exemples : versLecture donne la forme lue dans la base', () => {
  assert.deepEqual(A1, {
    id: LIGNES[0].id,
    adresse: 'titre-d-essai-1',
    contenu: LIGNES[0].en_ligne,
    publie_le: new Date('2027-01-12T09:00:00Z'),
    mis_a_jour_le: new Date('2027-01-12T09:00:00Z'),
    version_publiee: '20270112090000000000',
  });
  assert.equal(versLecture({ ...LIGNES[0], mis_a_jour_le: '2027-03-04T05:06:07.089Z' }).version_publiee, '20270304050607089000');
});

// --- La page ---

test('la tête du document : titre, description, adresse, image, genre, version, ronde', () => {
  const html = page();
  assert.ok(html.includes('\n<title>Titre d’essai n° 1 · Le blog de Dada Pongui</title>\n'));
  assert.ok(html.includes(`\n<meta name="description" content="${A1.contenu.resume}">\n`));
  assert.ok(html.includes('\n<link rel="canonical" href="https://dada-pongui.vercel.app/blog/titre-d-essai-1/">\n'));
  assert.ok(html.includes('\n<meta property="og:type" content="article">\n'));
  assert.ok(html.includes(`\n<meta property="og:image" content="https://dada-pongui.vercel.app/blog/photos/${PA.id}-1600.webp">\n`));
  assert.ok(html.includes('\n<meta name="version" content="20270112090000000000">\n'));
  assert.ok(html.includes('\n  <div class="progression" aria-hidden="true" hidden>'));
});

test('la tête de l’article : date, temps de lecture, titre et chapeau', () => {
  assert.ok(page().includes([
    `<article data-article="${A1.id}">`,
    '  <header class="article-tete bleu">',
    `    <p class="meta capitales"><a href="/blog/">Blog</a> · <time datetime="2027-01-12">12 janvier 2027</time> · ${minutesDeLecture(A1.contenu)} min de lecture</p>`,
    '    <h1 class="article-titre">Titre d’essai n° 1</h1>',
    `    <p class="chapeau"><span>${A1.contenu.resume}</span></p>`,
    '  </header>',
  ].join('\n')));
});

const avecContenu = (contenu) => ({ ...A1, contenu: { titre: 'Titre', resume: '', couverture: null, blocs: [], ...contenu } });
const description = (contenu) => page({ article: avecContenu(contenu) }).match(/<meta name="description" content="([^"]*)">/)?.[1] ?? null;
const para = (texte) => ({ type: 'paragraphe', morceaux: [{ texte }] });
const mots = (mot, n) => Array(n).fill(mot).join(' ');

test('description : le résumé rogné', () => {
  assert.equal(description({ resume: '  Un résumé  ', blocs: [para('Un paragraphe')] }), 'Un résumé');
});

test('description : sans résumé, le premier paragraphe non vide, en texte simple', () => {
  assert.equal(description({
    resume: '   ',
    blocs: [
      { type: 'intertitre', texte: 'Intertitre' },
      para('  '),
      { type: 'paragraphe', morceaux: [{ texte: 'Un mot en ' }, { texte: 'gras', gras: true }, { texte: '\net un lien', lien: 'https://exemple.org/' }] },
      para('Autre paragraphe'),
    ],
  }), 'Un mot en gras et un lien');
});

test('description : 160 caractères au plus, coupés sur un mot et suivis de « … »', () => {
  assert.equal(description({ blocs: [para(mots('abcdefghi', 30))] }), `${mots('abcdefghi', 16)}…`);
  assert.equal(description({ blocs: [para(mots('abcdefgh', 30))] }), `${mots('abcdefgh', 17)}…`);
  assert.equal(description({ blocs: [para(`${'x'.repeat(160)} suite`)] }), `${'x'.repeat(160)}…`);
  assert.equal(description({ blocs: [para('x'.repeat(200))] }), `${'x'.repeat(160)}…`);
  assert.equal(description({ blocs: [para(mots('abcdefgh,', 30))] }), `${mots('abcdefgh,', 15)} abcdefgh…`);
  assert.equal(description({ blocs: [para('y'.repeat(160))] }), 'y'.repeat(160));
});

test('description : rien sans résumé ni paragraphe', () => {
  const html = page({ article: avecContenu({ blocs: [{ type: 'intertitre', texte: 'Intertitre' }] }) });
  assert.ok(!html.includes('name="description"'));
  assert.ok(!html.includes('og:description'));
});

test('avec couverture : la figure, en priorité haute', () => {
  assert.ok(page().includes(`\n  <figure class="couv"><img src="/blog/photos/${PA.id}-800.webp" srcset="/blog/photos/${PA.id}-800.webp 800w, /blog/photos/${PA.id}-1600.webp 1600w" sizes="(min-width: 1100px) 68rem, 100vw" width="1600" height="1067" alt="" decoding="async" fetchpriority="high"></figure>\n  <div class="article-corps papier">\n`));
});

test('sans couverture connue : pas de figure.couv, l’image de partage par défaut, et sans résumé pas de chapeau', () => {
  for (const article of [A2, { ...A1, contenu: { ...A1.contenu, couverture: { photo: 'inconnue' } } }]) {
    const html = page({ article });
    assert.ok(!html.includes('class="couv"'));
    assert.ok(html.includes('\n<meta property="og:image" content="https://dada-pongui.vercel.app/assets/charte/dada-face.jpg">\n'));
  }
  assert.ok(!page({ article: A2 }).includes('class="chapeau"'));
});

test('le corps : les blocs entre les lignes de la feuille', () => {
  const html = page({ article: avecContenu({ blocs: [para('Un'), { type: 'intertitre', texte: 'Deux' }] }) });
  assert.ok(html.includes('\n  <div class="article-corps papier">\n<p>Un</p>\n<h2>Deux</h2>\n  </div>\n  <div class="envoi bleu">\n'));
});

test('partage : WhatsApp et Facebook encodés, le lien à copier', () => {
  const html = page();
  assert.ok(html.includes('<a class="btn" href="https://wa.me/?text=Titre%20d%E2%80%99essai%20n%C2%B0%201%20https%3A%2F%2Fdada-pongui.vercel.app%2Fblog%2Ftitre-d-essai-1%2F">Partager sur WhatsApp</a>'));
  assert.ok(html.includes('<a class="lien" href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fdada-pongui.vercel.app%2Fblog%2Ftitre-d-essai-1%2F">Facebook</a>'));
  assert.ok(html.includes('<button class="lien" type="button" data-copier="https://dada-pongui.vercel.app/blog/titre-d-essai-1/" hidden>Copier le lien</button>'));
});

test('partage : un titre avec \' " & < reste dans son attribut', () => {
  const article = { ...A1, contenu: { ...A1.contenu, titre: `L'"essai" & <b>` } };
  assert.ok(page({ article }).includes('href="https://wa.me/?text=L&#39;%22essai%22%20%26%20%3Cb%3E%20https%3A%2F%2Fdada-pongui.vercel.app%2Fblog%2Ftitre-d-essai-1%2F"'));
});

test('commentaires : le titre pour 0, 1 et 2', () => {
  const titre = (commentaires) => page({ commentaires }).match(/<h2 id="com-titre">([^<]*)<\/h2>/)[1];
  assert.equal(titre([]), 'Commentaires');
  assert.equal(titre(APPROUVES.slice(0, 1)), '1 commentaire');
  assert.equal(titre(APPROUVES), '2 commentaires');
  assert.ok(!page().includes('liste-com'));
  assert.ok(page().includes('<h2 id="com-titre">Commentaires</h2>'));
});

test('commentaire : texte échappé, sauts de ligne en <br>, prénom et date', () => {
  const html = page({ commentaires: [{
    id: 'k1', article_id: A1.id, prenom: '<i>Lectrice A</i>', texte: 'Ligne <b>1</b>\r\nLigne 2\nLigne 3', cree_le: new Date('2027-01-12T23:30:00Z'),
  }] });
  assert.ok(html.includes([
    '    <ol class="liste-com">',
    '      <li><p>Ligne &lt;b&gt;1&lt;/b&gt;<br>Ligne 2<br>Ligne 3</p><p class="signe capitales">&lt;i&gt;Lectrice A&lt;/i&gt; · <time datetime="2027-01-13">13 janvier 2027</time></p></li>',
    '    </ol>',
    '    <p class="ecrire capitales">Écrire un commentaire</p>',
  ].join('\n')));
  assert.ok(!html.includes('<b>1'));
  assert.ok(!html.includes('<i>Lectrice'));
});

test('commentaires : le formulaire porte l’identifiant de l’article, échappé', () => {
  assert.ok(page().includes(`<form class="feuille papier" id="commentaire" method="post" action="/api/commentaire">\n      <input type="hidden" name="article" value="${A1.id}">\n`));
  assert.ok(page({ article: { ...A1, id: '"><x' } }).includes('<input type="hidden" name="article" value="&quot;&gt;&lt;x">'));
});

test('avec un précédent : sa carte, avec sa couverture', () => {
  assert.ok(page({ precedent: A3 }).includes([
    '<nav class="suite bleu" aria-labelledby="suite-titre">',
    '  <p class="intitule capitales" id="suite-titre">Article précédent</p>',
    `  <a class="petite" href="/blog/titre-d-essai-3/"><img src="/blog/photos/${PC.id}-800.jpg" srcset="/blog/photos/${PC.id}-800.jpg 800w, /blog/photos/${PC.id}-1600.jpg 1600w" sizes="84px" width="1600" height="900" alt="" decoding="async" loading="lazy"><span><span class="d capitales">10 janvier 2027</span><strong>Titre d’essai n° 3</strong></span></a>`,
    '  <a class="lien tous" href="/blog/">Tous les articles</a>',
    '</nav>',
  ].join('\n')));
});

test('avec un précédent sans couverture : sa carte sans image', () => {
  assert.ok(page({ precedent: A2 }).includes('\n  <a class="petite" href="/blog/titre-d-essai-2/"><span><span class="d capitales">11 janvier 2027</span><strong>Titre d’essai n° 2</strong></span></a>\n'));
});

test('sans précédent : « Continuer la lecture », sans carte', () => {
  const html = page();
  assert.ok(html.includes([
    '</article>',
    '<nav class="suite bleu" aria-labelledby="suite-titre">',
    '  <p class="intitule capitales" id="suite-titre">Continuer la lecture</p>',
    '  <a class="lien tous" href="/blog/">Tous les articles</a>',
    '</nav>',
    '</main>',
  ].join('\n')));
  assert.ok(!html.includes('class="petite"'));
});

test('aperçu : le bandeau, ni formulaire ni messages ni version', () => {
  const html = page({ apercu: true, commentaires: APPROUVES });
  assert.ok(html.includes('\n<main id="contenu">\n<p class="bandeau-apercu capitales">Aperçu · pas encore en ligne</p>\n<article>\n'));
  assert.ok(html.includes([
    '  <section class="commentaires bleu" id="commentaires" aria-labelledby="com-titre">',
    '    <h2 id="com-titre">Commentaires</h2>',
    '    <p class="ecrire">Les commentaires s’afficheront ici.</p>',
    '  </section>',
    '</article>',
  ].join('\n')));
  for (const absent of ['<form', 'name="version"', 'class="merci"', 'class="refus"', 'liste-com', 'Lectrice A'])
    assert.ok(!html.includes(absent), absent);
  assert.ok(!page().includes('bandeau-apercu'));
});

test('aperçu jamais publié : la date du jour', () => {
  const avant = dateIso(new Date());
  const html = page({ apercu: true, article: { ...A1, publie_le: null, version_publiee: null } });
  const apres = dateIso(new Date());
  assert.ok(html.includes(`<time datetime="${avant}">`) || html.includes(`<time datetime="${apres}">`));
});

test('tout est échappé : titre, résumé, titre du précédent', () => {
  const contenu = { ...A1.contenu, titre: '<script>alert(1)</script>', resume: '<i>résumé</i>' };
  const precedent = { ...A3, contenu: { ...A3.contenu, titre: '<b>précédent</b>' } };
  const html = page({ article: { ...A1, contenu }, precedent });
  assert.ok(html.includes('<title>&lt;script&gt;alert(1)&lt;/script&gt; · Le blog de Dada Pongui</title>'));
  assert.ok(html.includes('<h1 class="article-titre">&lt;script&gt;alert(1)&lt;/script&gt;</h1>'));
  assert.ok(html.includes('<p class="chapeau"><span>&lt;i&gt;résumé&lt;/i&gt;</span></p>'));
  assert.ok(html.includes('<meta name="description" content="&lt;i&gt;résumé&lt;/i&gt;">'));
  assert.ok(html.includes('<strong>&lt;b&gt;précédent&lt;/b&gt;</strong>'));
  for (const brut of ['<script>alert', '<i>résumé', '<b>précédent']) assert.ok(!html.includes(brut), brut);
});

test('page de référence : l’article 1 d’essai, complet', (t) => {
  const html = pageArticle({
    article: A1, commentaires: APPROUVES, precedent: A2, photos: PHOTOS, vignettes: VIGNETTES, site: SITE_ESSAI,
  });
  if (process.env.REFERENCE === 'ecrire') {
    mkdirSync(dirname(REFERENCE), { recursive: true });
    writeFileSync(REFERENCE, html);
    t.diagnostic(`Référence écrite : ${REFERENCE}`);
    return;
  }
  assert.equal(html, readFileSync(REFERENCE, 'utf8'));
});
