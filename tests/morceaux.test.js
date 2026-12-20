// Tests des morceaux de texte : échappement, liens sûrs, rendu HTML.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { echapper, lienSur, morceauxEnHtml, texteDesMorceaux } from '../partage/morceaux.js';

test('echapper', () => {
  assert.equal(echapper(`<a href="x">&'</a>`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(echapper(null), '');
  assert.equal(echapper(undefined), '');
  assert.equal(echapper(42), '42');
});

test('lienSur accepte https, http, mailto', () => {
  assert.equal(lienSur(' https://exemple.fr/a '), 'https://exemple.fr/a');
  assert.equal(lienSur('http://exemple.fr'), 'http://exemple.fr/');
  assert.equal(lienSur('mailto:x@exemple.fr'), 'mailto:x@exemple.fr');
});

test('lienSur refuse le reste', () => {
  for (const a of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', '/relatif', 'exemple.fr', '', '   ', 'http://', null, undefined])
    assert.equal(lienSur(a), null, String(a));
});

test('script échappé', () => {
  assert.equal(morceauxEnHtml([{ texte: '<script>alert(1)</script>' }]), '&lt;script&gt;alert(1)&lt;/script&gt;');
});

test('lien dangereux retiré, texte gardé', () => {
  assert.equal(morceauxEnHtml([{ texte: 'clic', lien: 'javascript:alert(1)' }]), 'clic');
});

test('href neutralisé', () => {
  const h = morceauxEnHtml([{ texte: 't', lien: 'https://e.fr/"onmouseover="alert(1)' }]);
  assert.ok(!h.includes('"onmouseover'));
  assert.ok(!/<a [^>]*\sonmouseover=/.test(h));
  assert.match(h, /^<a href="[^"]*">t<\/a>$/);
});

test('mailto gardé', () => {
  assert.equal(morceauxEnHtml([{ texte: 'écrire', lien: 'mailto:x@exemple.fr' }]), '<a href="mailto:x@exemple.fr">écrire</a>');
});

test('gras et lien : le strong est dans le a', () => {
  assert.equal(
    morceauxEnHtml([{ texte: 'a', gras: true, lien: 'https://e.fr' }]),
    '<a href="https://e.fr/"><strong>a</strong></a>',
  );
  assert.equal(morceauxEnHtml([{ texte: 'a', gras: true }]), '<strong>a</strong>');
});

test('sauts de ligne', () => {
  assert.equal(morceauxEnHtml([{ texte: 'a\r\nb\nc' }]), 'a<br>b<br>c');
});

test('mise bout à bout, vide et null', () => {
  assert.equal(morceauxEnHtml([{ texte: 'a' }, { texte: 'b', gras: true }]), 'a<strong>b</strong>');
  assert.equal(morceauxEnHtml([]), '');
  assert.equal(morceauxEnHtml(null), '');
});

test('un élément null dans la liste est ignoré', () => {
  assert.equal(morceauxEnHtml([null, { texte: 'a' }, undefined]), 'a');
  assert.equal(texteDesMorceaux([null, { texte: 'a' }, undefined]), 'a');
});

test('texteDesMorceaux', () => {
  assert.equal(texteDesMorceaux([{ texte: 'a' }, { texte: 'b', gras: true }]), 'ab');
  assert.equal(texteDesMorceaux(null), '');
  assert.equal(texteDesMorceaux([]), '');
});
