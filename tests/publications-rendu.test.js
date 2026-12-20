// Rendu public d’une publication : carte, mosaïque, galerie, page, liste, accueil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageArticle } from '../modeles/article.js';
import { pagesDeListe } from '../modeles/liste.js';
import { sectionAccueil } from '../modeles/accueil.js';
import { SITE_ESSAI, PHOTOS_ESSAI } from './aide/exemples.js';

const PHOTOS = new Map(PHOTOS_ESSAI.map((p) => [p.id, p]));
const ph = (i, extras = {}) => ({ photo: PHOTOS_ESSAI[i % 3].id, legende: '', description: `Photo ${i}`, ...extras });
const publication = (extras = {}, id = 'pppppppp-0000-4000-8000-000000000001') => ({
  id, adresse: 'quoi-de-neuf', publie_le: new Date('2027-01-12T09:00:00Z'), mis_a_jour_le: new Date('2027-01-12T09:00:00Z'), version_publiee: '20270112090000000000',
  contenu: { genre: 'publication', texte: 'Quelle joie ! Voir https://exemple.org/x.', fond: null, photos: [], media: null, personnes: ['Lectrice A', 'Lecteur B'], lieu: 'Libreville', parole: null, ...extras },
});
const page = (a, options = {}) => pageArticle({ article: a, photos: PHOTOS, site: SITE_ESSAI, ...options });
const liste = (articles) => pagesDeListe({ articles, photos: PHOTOS, site: SITE_ESSAI })[0].html;

test('page : en-tête, titre de page, data-article, envoi et commentaires', () => {
  const html = page(publication());
  assert.ok(html.includes('<title>Quelle joie ! · Le blog de Dada Pongui</title>'));
  assert.ok(html.includes('<article data-article="pppppppp-0000-4000-8000-000000000001">'));
  assert.ok(html.includes('Dada Pongui <span class="avec">avec <b>Lectrice A</b> et <b>Lecteur B</b></span>'));
  assert.ok(html.includes('<time datetime="2027-01-12">12 janvier 2027</time> · Libreville'));
  assert.ok(html.includes('<a href="https://exemple.org/x">https://exemple.org/x</a>.'));
  for (const m of ['class="envoi bleu"', 'id="commentaires"', 'action="/api/commentaire"', 'class="suite bleu"']) assert.ok(html.includes(m), m);
});

test('mosaïque : 1, 2, 3 photos, et compte écrit sous elle au-delà', () => {
  for (const n of [1, 2, 3]) {
    const html = page(publication({ photos: Array.from({ length: n }, (_, i) => ph(i)) }));
    assert.ok(html.includes(`class="mosaique m${n}"`), n);
    assert.equal((html.match(/<figure>/g) ?? []).length, n);
    assert.ok(!html.includes('voir la galerie'));
  }
  const html = page(publication({ photos: Array.from({ length: 5 }, (_, i) => ph(i, { legende: i === 4 ? 'Dernière' : '' })) }));
  assert.ok(html.includes('class="mosaique m3"'));
  assert.ok(html.includes('<p class="encore">5 photos · <a href="#galerie">voir la galerie</a></p>'));
  assert.ok(html.includes('id="galerie"'));
  assert.ok(html.includes('<figcaption>Dernière</figcaption>'));
  assert.equal((html.match(/<li><figure>/g) ?? []).length, 5);
  // rien n’est posé sur une photo : aucune étiquette dans la mosaïque
  assert.ok(!/<figure>[^]*?<(span|p|div)[^>]*>[^]*?<\/figure>/.test(html.split('<div class="mosaique')[1].split('</div>')[0]));
});

test('fond : seulement un texte court sans photo ni média', () => {
  assert.ok(page(publication({ fond: 'or' })).includes('class="txt fond-or"'));
  assert.ok(!page(publication({ fond: 'or', photos: [ph(0)] })).includes('fond-or'));
  assert.ok(!page(publication({ fond: 'bleu', texte: 'a'.repeat(201) })).includes('fond-bleu'));
});

test('média et parole : comme les blocs', () => {
  const html = page(publication({
    media: { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ', source: 'youtube', titre: 'Louange' },
    parole: { texte: 'Que tout ce qui respire loue l’Éternel', reference: 'Psaume 150' },
  }));
  assert.ok(html.includes('<div class="video" data-lecteur='));
  assert.ok(html.includes('<blockquote class="parole">'));
  assert.ok(html.includes('Psaume 150'));
});

test('tout est échappé', () => {
  const html = page(publication({ texte: '<script>x</script>', personnes: ['<b>A</b>'], lieu: '<i>L</i>' }));
  for (const brut of ['<script>x', '<b>A</b>', '<i>L</i>']) assert.ok(!html.includes(brut), brut);
});

test('aperçu : pas de data-article', () => {
  const html = page(publication(), { apercu: true });
  assert.ok(!html.includes('data-article'));
  assert.ok(html.includes('Aperçu · pas encore en ligne'));
});

test('liste : carte de publication en une et dans la liste, articles classiques inchangés', () => {
  const classique = { id: 'cccccccc-0000-4000-8000-000000000003', adresse: 'classique', publie_le: new Date('2027-01-10T09:00:00Z'), contenu: { titre: 'Un article', resume: '', couverture: null, blocs: [] } };
  const long = publication({ texte: 'a'.repeat(900), photos: Array.from({ length: 4 }, (_, i) => ph(i)) }, 'pppppppp-0000-4000-8000-000000000002');
  long.adresse = 'longue';
  const html = liste([publication(), long, classique]);
  assert.ok(html.includes('<div class="pub-une"><article class="post">'));
  assert.ok(html.includes('<li class="pub"><article class="post">'));
  assert.ok(html.includes('<a href="/blog/longue/">Lire la suite</a>'));
  assert.ok(html.includes('4 photos · <a href="/blog/longue/#galerie">voir la galerie</a>'));
  assert.ok(html.includes('<a href="/blog/quoi-de-neuf/#commentaires">Commenter</a>'));
  assert.ok(html.includes('<h2>Un article</h2>'));
});

test('accueil : titre tiré du texte et première photo', () => {
  const html = sectionAccueil({ articles: [publication({ photos: [ph(0)] })], photos: PHOTOS });
  assert.ok(html.includes('<h3>Quelle joie !</h3>'));
  assert.ok(html.includes('<img '));
  assert.ok(html.includes('Voir la publication'));
});
