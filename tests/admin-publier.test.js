import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  tailleDuTexte, titreDuTexte, mosaique, mentionEnCours, proposerPersonnes, insererNom,
  listeDeNoms, phraseDeProgramme, normaliser, fondPossible, peutPublier,
} from '../admin/js/publier.js';
import { pageDEdition, titreAffiche } from '../admin/js/tableau.js';

test('la taille du texte baisse quand il s’allonge', () => {
  const tailles = [10, 100, 200, 500, 2000].map((n) => tailleDuTexte(n));
  for (let i = 1; i < tailles.length; i++) assert.ok(tailles[i] <= tailles[i - 1]);
  assert.ok(tailles[0] > tailles[4]);
  assert.ok(tailleDuTexte(20, { fond: true }) > tailleDuTexte(20));
});

test('le titre est la première phrase, coupée à 80 caractères', () => {
  assert.equal(titreDuTexte('Quelle belle journée ! Nous sommes partis tôt.'), 'Quelle belle journée !');
  assert.equal(titreDuTexte('  Bonjour   à tous  '), 'Bonjour à tous');
  assert.equal(titreDuTexte(''), '');
  const long = titreDuTexte('a'.repeat(200));
  assert.equal(long.length, 80);
  assert.ok(long.endsWith('…'));
});

test('la mosaïque suit le nombre de photos', () => {
  assert.equal(mosaique(0).mode, 'aucune');
  assert.equal(mosaique(1).mode, 'une');
  assert.equal(mosaique(2).mode, 'deux');
  assert.deepEqual([mosaique(3).mode, mosaique(3).enPlus], ['trois', 0]);
  const m = mosaique(5);
  assert.deepEqual([m.visibles, m.enPlus], [3, 2]);
  assert.match(m.legende, /^5\u00a0photos · /);
});

test('un @nom en cours d’écriture est détecté et remplacé', () => {
  assert.deepEqual(mentionEnCours('Avec @Lec', 9), { debut: 5, fin: 9, requete: 'Lec' });
  assert.equal(mentionEnCours('mail@exemple', 12), null);
  assert.equal(mentionEnCours('Bonjour', 7), null);
  assert.deepEqual(mentionEnCours('@', 1), { debut: 0, fin: 1, requete: '' });
  const m = mentionEnCours('Avec @Lec', 9);
  assert.equal(insererNom('Avec @Lec', m, 'Lectrice A'), 'Avec Lectrice A ');
});

test('les noms proposés ignorent les accents et les personnes déjà choisies', () => {
  const liste = [{ nom: 'Élise', fois: 3 }, { nom: 'Lectrice A', fois: 2 }, { nom: 'Alice', fois: 1 }];
  assert.deepEqual(proposerPersonnes(liste, 'li').map((p) => p.nom), ['Élise', 'Alice']);
  assert.deepEqual(proposerPersonnes(liste, 'li', ['Élise']).map((p) => p.nom), ['Alice']);
  assert.equal(listeDeNoms(['A', 'B', 'C']), 'A, B et C');
});

test('programmer prévient quand l’heure tombe entre deux passages', () => {
  assert.equal(phraseDeProgramme('2026-12-25T05:00:00.000Z'), null);
  assert.match(phraseDeProgramme('2026-12-25T14:00:00.000Z'), /^Elle paraîtra le 26 décembre vers 6\u00a0h\.$/);
  assert.match(phraseDeProgramme('2026-12-25T02:00:00.000Z'), /25 décembre vers 6\u00a0h/);
});

test('le document suit le contrat et le fond demande un texte court sans photo', () => {
  const d = normaliser({ texte: 'Bonjour', fond: 'rose', photos: [{ photo: 'p1' }, {}] });
  assert.equal(d.genre, 'publication');
  assert.equal(d.fond, null);
  assert.deepEqual(d.photos, [{ photo: 'p1', legende: '', description: '' }]);
  assert.equal(fondPossible(d), false);
  assert.equal(fondPossible(normaliser({ texte: 'Court' })), true);
  assert.equal(fondPossible(normaliser({ texte: 'x'.repeat(201) })), false);
  assert.equal(peutPublier(normaliser({})), false);
  assert.equal(peutPublier(d), true);
});

test('le tableau ouvre une publication dans l’éditeur rapide', () => {
  assert.equal(pageDEdition({ id: 'a1', genre: 'publication' }), '/admin/publier.html?id=a1');
  assert.equal(pageDEdition({ id: 'a1' }), '/admin/editeur.html?id=a1');
  assert.equal(titreAffiche({ genre: 'publication', titre: '', debut: 'Quoi de neuf' }), 'Quoi de neuf');
});

test('plateau : seuls les boutons de fond changent le fond, pas le champ de texte', () => {
  const js = fs.readFileSync(new URL('../admin/js/publier.js', import.meta.url), 'utf8');
  assert.ok(!js.includes("querySelectorAll('[data-fond]')"));
  assert.match(js, /querySelectorAll\('\.fonds \[data-fond\]'\)/);
  // Un refus d’enregistrement ne bloque plus le bouton Publier : une modification le lève.
  assert.match(js, /etat\.enAttente = true;\n\s*etat\.refuse = false;/);
});
