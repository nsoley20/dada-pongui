// Tests des adresses (identifiants d’articles) : fabrication depuis un titre et recherche d’une adresse libre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADRESSES_RESERVEES, adresseDepuisTitre, adresseLibre } from '../partage/adresses.js';

test('les adresses réservées', () => {
  assert.deepEqual(ADRESSES_RESERVEES, ['page', 'photos', 'medias']);
});

test('titre ordinaire, accents et apostrophes', () => {
  assert.equal(adresseDepuisTitre('Louange & Adoration : l’été !'), 'louange-adoration-l-ete');
  assert.equal(adresseDepuisTitre("L'amour"), 'l-amour');
});

test('ligatures', () => {
  assert.equal(adresseDepuisTitre('Œuvre'), 'oeuvre');
  assert.equal(adresseDepuisTitre('ÆTHER'), 'aether');
  assert.equal(adresseDepuisTitre('cœur æon'), 'coeur-aeon');
});

test('titres vides ou sans lettre', () => {
  for (const t of ['', '   ', null, undefined, '!!!']) assert.equal(adresseDepuisTitre(t), 'article');
});

test('jamais de tirets doublés ni aux bouts', () => {
  assert.equal(adresseDepuisTitre('  --Salut   --  monde--  '), 'salut-monde');
});

test('titre long coupé sur un mot entier', () => {
  const titre = Array.from({ length: 30 }, (_, i) => 'mot' + i).join(' ');
  assert.ok(titre.length > 100);
  const a = adresseDepuisTitre(titre);
  assert.ok(a.length <= 80);
  assert.ok(!a.endsWith('-'));
  const dernier = a.split('-').pop();
  assert.match(dernier, /^mot\d+$/);
  assert.ok(titre.replace(/ /g, '-').startsWith(a + '-'));
});

test('un seul mot très long est coupé à 80', () => {
  assert.equal(adresseDepuisTitre('a'.repeat(200)).length, 80);
});

test('titre long : coupé au dernier mot entier, puis page réservée en minuscules', () => {
  assert.equal(adresseDepuisTitre('abcdef '.repeat(15)), Array(11).fill('abcdef').join('-'));
  assert.equal(adresseDepuisTitre('Page'), 'page');
});

test('adresseLibre', () => {
  assert.equal(adresseLibre('noel', []), 'noel');
  assert.equal(adresseLibre('page', []), 'page-2');
  assert.equal(adresseLibre('medias', new Set()), 'medias-2');
  assert.equal(adresseLibre('noel', ['noel', 'noel-2']), 'noel-3');
  assert.equal(adresseLibre('noel', new Set(['noel'])), 'noel-2');
});

test('adresseLibre garde 80 caractères au plus', () => {
  const base = 'a'.repeat(80);
  const r = adresseLibre(base, [base]);
  assert.ok(r.length <= 80);
  assert.ok(r.endsWith('-2'));
  const mots = Array.from({ length: 20 }, () => 'abcd').join('-').slice(0, 80); // coupe au milieu d’un tiret possible
  const r2 = adresseLibre(mots, [mots]);
  assert.ok(r2.length <= 80);
  assert.ok(!r2.includes('--'));
});
