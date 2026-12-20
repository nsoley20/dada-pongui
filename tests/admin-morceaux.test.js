import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlEnMorceaux, tempsDeLecture, adresseDeLien } from '../admin/js/editeur.js';
import { taillesDeReduction, qualiteReduite } from '../admin/js/photos.js';
import { versionDeLaPage } from '../admin/js/publication.js';

test('un texte simple devient un seul morceau', () => {
  assert.deepEqual(htmlEnMorceaux('Bonjour tout le monde'), [{ texte: 'Bonjour tout le monde' }]);
});

test('le gras et le lien sont reconnus, et les voisins sans style se fusionnent', () => {
  const html = 'Un mot en <strong>gras</strong> et un <a href="https://exemple.fr/a?x=1&amp;y=2">lien</a>.';
  assert.deepEqual(htmlEnMorceaux(html), [
    { texte: 'Un mot en ' },
    { texte: 'gras', gras: true },
    { texte: ' et un ' },
    { texte: 'lien', lien: 'https://exemple.fr/a?x=1&y=2' },
    { texte: '.' },
  ]);
});

test('<b>, le style gras d’un span et un gras dans un lien', () => {
  assert.deepEqual(htmlEnMorceaux('<b>a</b><span style="font-weight: 700">b</span>'), [{ texte: 'ab', gras: true }]);
  assert.deepEqual(htmlEnMorceaux('<a href="mailto:a@b.fr"><b>écrire</b></a>'), [{ texte: 'écrire', gras: true, lien: 'mailto:a@b.fr' }]);
});

test('les entités sont décodées, l’espace insécable devient une espace', () => {
  assert.deepEqual(htmlEnMorceaux('a&nbsp;&amp;&nbsp;b &lt;c&gt; &#39;d&#39; &#x41;'), [{ texte: 'a & b <c> \'d\' A' }]);
});

test('un lien dangereux perd son lien, le texte reste', () => {
  assert.deepEqual(htmlEnMorceaux('<a href="javascript:alert(1)">clic</a>'), [{ texte: 'clic' }]);
});

test('<br> et <div> font des retours à la ligne, sans retour au début ni à la fin', () => {
  assert.deepEqual(htmlEnMorceaux('a<br>b<br>'), [{ texte: 'a\nb' }]);
  assert.deepEqual(htmlEnMorceaux('<div>a</div><div>b</div>'), [{ texte: 'a\nb' }]);
  assert.deepEqual(htmlEnMorceaux('<br>'), []);
  assert.deepEqual(htmlEnMorceaux(''), []);
});

test('les balises inconnues sont ignorées, leur texte reste', () => {
  assert.deepEqual(htmlEnMorceaux('x <i>y</i> <script>z</script>'), [{ texte: 'x y z' }]);
});

test('temps de lecture : 200 mots par minute, une minute au moins', () => {
  const mots = (n) => ({ blocs: [{ type: 'paragraphe', morceaux: [{ texte: Array(n).fill('mot').join(' ') }] }] });
  assert.equal(tempsDeLecture({ blocs: [] }), 1);
  assert.equal(tempsDeLecture(mots(200)), 1);
  assert.equal(tempsDeLecture(mots(201)), 2);
});

test('adresse d’un lien : https ajouté, e-mail, refus des adresses sans sens', () => {
  assert.equal(adresseDeLien(''), '');
  assert.equal(adresseDeLien('exemple.fr'), 'https://exemple.fr/');
  assert.equal(adresseDeLien('a@b.fr'), 'mailto:a@b.fr');
  assert.equal(adresseDeLien('javascript:alert(1)'), null);
  assert.equal(adresseDeLien('deux mots'), null);
});

test('réduction : le grand côté vaut 1600 ou 800, jamais d’agrandissement', () => {
  assert.deepEqual(taillesDeReduction(4000, 3000, 1600), { largeur: 1600, hauteur: 1200 });
  assert.deepEqual(taillesDeReduction(3000, 4000, 800), { largeur: 600, hauteur: 800 });
  assert.deepEqual(taillesDeReduction(1000, 500, 1600), { largeur: 1000, hauteur: 500 });
  assert.deepEqual(taillesDeReduction(1600, 900, 1600), { largeur: 1600, hauteur: 900 });
  assert.deepEqual(taillesDeReduction(0, 0, 800), { largeur: 0, hauteur: 0 });
});

test('la qualité baisse par paliers sans passer sous 0,4', () => {
  assert.equal(qualiteReduite(0.82), 0.7);
  assert.equal(qualiteReduite(0.45), 0.4);
  assert.equal(qualiteReduite(0.4), 0.4);
});

test('la version d’une page publique se lit dans la balise meta', () => {
  assert.equal(versionDeLaPage('<head><meta charset="utf-8"><meta name="version" content="20261220123456000000"></head>'), '20261220123456000000');
  assert.equal(versionDeLaPage('<meta content="42" name="version">'), '42');
  assert.equal(versionDeLaPage('<meta name="viewport" content="x">'), null);
});
