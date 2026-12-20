// Tests du temps de lecture : comptage des mots du corps d’un article.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compterMots, minutesDeLecture } from '../partage/lecture.js';

const mots = (n) => Array.from({ length: n }, () => 'mot').join(' ');
const para = (n) => ({ type: 'paragraphe', morceaux: [{ texte: mots(n) }] });

test('compterMots', () => {
  assert.equal(compterMots(null), 0);
  assert.equal(compterMots(''), 0);
  assert.equal(compterMots('l’amour'), 1);
  assert.equal(compterMots("l'amour de Dieu"), 3);
  assert.equal(compterMots('peut-être 2026 !'), 2);
});

test('compterMots : texte décomposé (NFD)', () => {
  assert.equal(compterMots('été'.normalize('NFD')), 1);
  assert.equal(compterMots('l’éléphant à côté'.normalize('NFD')), 3);
});

test('seuils de minutes', () => {
  assert.equal(minutesDeLecture({ blocs: [] }), 1);
  assert.equal(minutesDeLecture({ blocs: [para(200)] }), 1);
  assert.equal(minutesDeLecture({ blocs: [para(201)] }), 2);
  assert.equal(minutesDeLecture({ blocs: [para(401)] }), 3);
});

test('titre et résumé ne comptent pas', () => {
  assert.equal(minutesDeLecture({ titre: mots(500), resume: mots(500), couverture: 'x', blocs: [para(10)] }), 1);
});

test('contenu sans blocs', () => {
  assert.equal(minutesDeLecture({ titre: 'a' }), 1);
  assert.equal(minutesDeLecture({}), 1);
  assert.equal(minutesDeLecture(null), 1);
});

test('intertitres, paroles et légendes comptent', () => {
  const blocs = [
    { type: 'intertitre', texte: mots(100) },
    { type: 'parole', texte: mots(60), reference: mots(41) },
    { type: 'photo', photo: 'x', legende: mots(1), description: mots(300) },
  ];
  assert.equal(minutesDeLecture({ blocs }), 2); // 202 mots
});

test('vidéo, audio, type inconnu et description de photo ne comptent pas', () => {
  const blocs = [
    { type: 'video', url: 'u', source: 'youtube', titre: mots(500) },
    { type: 'audio', url: 'u', source: 'soundcloud', titre: mots(500) },
    { type: 'inconnu', texte: mots(500) },
    { type: 'photo', photo: 'x', legende: '', description: mots(500) },
  ];
  assert.equal(minutesDeLecture({ blocs }), 1);
});
