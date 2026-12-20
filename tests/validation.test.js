import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validerBrouillon, photosCitees } from '../api/_lib/validation.js';

const PHOTO = 'aaaaaaaa-0000-4000-8000-00000000000a';
const existantes = new Set([PHOTO]);
const para = (texte) => ({ type: 'paragraphe', morceaux: [{ texte }] });
const doc = (extras = {}) => ({ titre: 'Titre d’essai', resume: 'Résumé d’essai', couverture: null, blocs: [para('Texte d’essai')], ...extras });

test('un document correct passe, normalisé', () => {
  const r = validerBrouillon(doc({ couverture: { photo: PHOTO, inconnu: 1 }, blocs: [
    { type: 'paragraphe', morceaux: [{ texte: 'a', gras: true, x: 1 }, { texte: 'b', lien: 'https://exemple.org/' }], extra: 1 },
    { type: 'intertitre', texte: 'Titre' },
    { type: 'parole', texte: 'Texte', reference: 'Réf.' },
    { type: 'photo', photo: PHOTO, legende: 'L', description: 'D' },
    { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ', titre: 'V' },
    { type: 'audio', url: 'https://soundcloud.com/artiste/titre', titre: 'A' },
  ] }), existantes);
  assert.equal(r.erreur, undefined);
  assert.deepEqual(r.document.couverture, { photo: PHOTO });
  assert.deepEqual(r.document.blocs[0], { type: 'paragraphe', morceaux: [{ texte: 'a', gras: true }, { texte: 'b', lien: 'https://exemple.org/' }] });
  assert.equal(r.document.blocs[4].source, 'youtube');
  assert.equal(r.document.blocs[5].source, 'soundcloud');
});

test('un brouillon vide ou en cours de saisie est accepté', () => {
  assert.ok(validerBrouillon({ titre: '', resume: '', couverture: null, blocs: [] }).document);
  const r = validerBrouillon(doc({ blocs: [{ type: 'video', url: '', titre: '' }, { type: 'photo', photo: '' }, para('')] }));
  assert.ok(r.document);
});

test('titre, résumé, nombre de blocs et paragraphe ont des plafonds', () => {
  assert.ok(validerBrouillon(doc({ titre: 'a'.repeat(200) })).document);
  assert.match(validerBrouillon(doc({ titre: 'a'.repeat(201) })).erreur, /titre/);
  assert.ok(validerBrouillon(doc({ resume: 'a'.repeat(400) })).document);
  assert.match(validerBrouillon(doc({ resume: 'a'.repeat(401) })).erreur, /résumé/);
  assert.ok(validerBrouillon(doc({ blocs: Array.from({ length: 200 }, () => para('x')) })).document);
  assert.match(validerBrouillon(doc({ blocs: Array.from({ length: 201 }, () => para('x')) })).erreur, /trop de blocs/);
  assert.ok(validerBrouillon(doc({ blocs: [para('a'.repeat(10000))] })).document);
  assert.match(validerBrouillon(doc({ blocs: [para('a'.repeat(10001))] })).erreur, /trop long/);
});

test('type inconnu, formes illisibles et photos introuvables sont refusés', () => {
  assert.match(validerBrouillon(doc({ blocs: [{ type: 'script', texte: 'x' }] })).erreur, /type inconnu/);
  assert.ok(validerBrouillon(null).erreur);
  assert.ok(validerBrouillon(doc({ blocs: 'oui' })).erreur);
  assert.ok(validerBrouillon(doc({ titre: 12 })).erreur);
  assert.ok(validerBrouillon(doc({ blocs: [{ type: 'paragraphe', morceaux: [{ texte: 3 }] }] })).erreur);
  assert.match(validerBrouillon(doc({ blocs: [{ type: 'photo', photo: 'bbbbbbbb-0000-4000-8000-00000000000b' }] }), existantes).erreur, /introuvable/);
  assert.match(validerBrouillon(doc({ couverture: { photo: 'bbbbbbbb-0000-4000-8000-00000000000b' } }), existantes).erreur, /couverture/);
});

test('les liens passent par lienSur et les médias par partage/medias', () => {
  assert.match(validerBrouillon(doc({ blocs: [{ type: 'paragraphe', morceaux: [{ texte: 'x', lien: 'javascript:alert(1)' }] }] })).erreur, /lien/);
  assert.ok(validerBrouillon(doc({ blocs: [{ type: 'paragraphe', morceaux: [{ texte: 'x', lien: 'mailto:essai@exemple.org' }] }] })).document);
  assert.match(validerBrouillon(doc({ blocs: [{ type: 'video', url: 'https://exemple.org/v' }] })).erreur, /YouTube ou Facebook/);
  assert.match(validerBrouillon(doc({ blocs: [{ type: 'audio', url: 'https://exemple.org/a' }] })).erreur, /SoundCloud/);
});

test('photosCitees liste la couverture et les photos des blocs, sans doublon', () => {
  assert.deepEqual(photosCitees(doc({ couverture: { photo: PHOTO }, blocs: [{ type: 'photo', photo: PHOTO }, { type: 'photo', photo: '' }] })), [PHOTO]);
});
