// Publications rapides : validation, titre, adresse, programmation, cron, personnes, lecture du contenu publié.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { baseEssai } from './aide/base.js';
import { appeler, seConnecter, ENV } from './aide/http.js';
import { requete } from '../api/_lib/base.js';
import { creerGestionnaire } from '../api/admin.js';
import { validerBrouillon, photosCitees } from '../api/_lib/validation.js';
import { lireContenuPublie, photosDuContenu } from '../api/_lib/contenu.js';
import { titreDePublication } from '../modeles/publication.js';

const PHOTO = 'aaaaaaaa-0000-4000-8000-00000000000a';
let crochets = [];
const faussaire = async (url) => { crochets.push(String(url)); return { ok: true, status: 200 }; };
const env = { ...ENV, CRON_SECRET: 'cron-essai' };
const admin = creerGestionnaire({ appeler: faussaire, env });
let cookie;
const api = (methode, chemin, corps, extras = {}) => appeler(admin, { methode, url: `/api/admin/${chemin}`, corps, cookie, ...extras });
const pub = (extras = {}) => ({ genre: 'publication', texte: 'Texte d’essai.', fond: null, photos: [], media: null, personnes: [], lieu: null, parole: null, ...extras });

async function creer(doc) {
  const { json } = await api('POST', 'articles');
  const r = await api('PUT', `articles/${json.id}`, { brouillon: doc, version: json.version });
  assert.equal(r.statut, 200, r.texte);
  return json.id;
}

before(async () => { await baseEssai(); });
beforeEach(async () => {
  for (const t of ['commentaires', 'articles', 'photos', 'sessions', 'essais']) await requete(`delete from ${t}`);
  await requete('update site set contenu_modifie_le = null, construit_jusqu_a = null, construction_demandee_le = null, jour = null, constructions_du_jour = 0');
  await requete('insert into photos (id, url_grande, url_petite, largeur, hauteur, octets) values ($1, $2, $3, 1600, 1000, 1)', [PHOTO, 'https://exemple.test/g.jpg', 'https://exemple.test/p.jpg']);
  crochets = [];
  cookie = await seConnecter(admin);
});

test('validation : une publication sans titre ni blocs est acceptée, normalisée', () => {
  const r = validerBrouillon({ genre: 'publication', texte: 'Bonjour', fond: 'bleu', personnes: [' A ', 'A', 'B'], lieu: ' Libreville ', inconnu: 1 });
  assert.deepEqual(r.document, { genre: 'publication', texte: 'Bonjour', fond: 'bleu', photos: [], media: null, personnes: ['A', 'B'], lieu: 'Libreville', parole: null });
});

test('validation : limites et fond', () => {
  const P = new Set([PHOTO]);
  assert.match(validerBrouillon(pub({ texte: 'a'.repeat(5001) })).erreur, /trop long/);
  assert.ok(validerBrouillon(pub({ texte: 'a'.repeat(5000) })).document);
  assert.match(validerBrouillon(pub({ photos: Array.from({ length: 21 }, () => ({ photo: PHOTO })) }), P).erreur, /20 photos/);
  assert.match(validerBrouillon(pub({ photos: [{ photo: 'bbbbbbbb-0000-4000-8000-00000000000b' }] }), P).erreur, /introuvable/);
  assert.match(validerBrouillon(pub({ personnes: Array.from({ length: 11 }, (_, i) => `P${i}`) })).erreur, /10 personnes/);
  assert.match(validerBrouillon(pub({ personnes: ['a'.repeat(61)] })).erreur, /nom est trop long/);
  assert.match(validerBrouillon(pub({ lieu: 'a'.repeat(81) })).erreur, /lieu/);
  assert.match(validerBrouillon(pub({ media: { type: 'video', url: 'https://exemple.org/x' } })).erreur, /pas reconnu/);
  assert.equal(validerBrouillon(pub({ fond: 'or' })).document.fond, 'or');
  // Un fond vide (ancien plateau) vaut « aucun fond », sans refuser l’enregistrement.
  assert.equal(validerBrouillon(pub({ fond: '' })).document.fond, null);
  assert.equal(validerBrouillon(pub({ fond: 'or', texte: 'a'.repeat(201) })).document.fond, null);
  assert.equal(validerBrouillon(pub({ fond: 'or', photos: [{ photo: PHOTO }] }), P).document.fond, null);
  assert.equal(validerBrouillon(pub({ fond: 'or', media: { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ', titre: '' } })).document.fond, null);
  assert.match(validerBrouillon(pub({ fond: 'rouge' })).erreur, /fond/);
});

test('les photos d’une publication sont citées', () => {
  const d = pub({ photos: [{ photo: PHOTO, legende: '', description: '' }] });
  assert.deepEqual(photosCitees(d), [PHOTO]);
  assert.deepEqual(photosDuContenu(d), [PHOTO]);
});

test('titre : première phrase, coupée à 80 caractères', () => {
  assert.equal(titreDePublication({ texte: 'Quelle joie ! Nous avons chanté.' }), 'Quelle joie !');
  assert.equal(titreDePublication({ texte: '  Sans point final  ' }), 'Sans point final');
  const long = titreDePublication({ texte: `${'mot '.repeat(40)}fin.` });
  assert.ok(long.endsWith('…') && [...long].length <= 81);
  assert.equal(titreDePublication({ texte: '' }), 'Publication');
});

test('publier : texte ou photo requis, sinon message', async () => {
  const id = await creer(pub({ texte: '  ' }));
  const r = await api('POST', `articles/${id}/publier`);
  assert.equal(r.statut, 400);
  assert.equal(r.json.erreur, 'Écrivez quelques mots ou ajoutez une photo avant de publier.');
});

test('publier : adresse des 8 premiers mots, ou « publication » pour des photos seules', async () => {
  const id = await creer(pub({ texte: 'Un deux trois quatre cinq six sept huit neuf dix' }));
  const r = await api('POST', `articles/${id}/publier`, {});
  assert.equal(r.statut, 200);
  assert.equal(r.json.adresse, 'un-deux-trois-quatre-cinq-six-sept-huit');
  assert.equal(r.json.programme, false);
  const id2 = await creer(pub({ texte: '', photos: [{ photo: PHOTO, legende: '', description: '' }] }));
  assert.equal((await api('POST', `articles/${id2}/publier`)).json.adresse, 'publication');
  const id3 = await creer(pub({ texte: '', photos: [{ photo: PHOTO, legende: '', description: '' }] }));
  assert.equal((await api('POST', `articles/${id3}/publier`)).json.adresse, 'publication-2');
});

test('programmer : en_ligne figé, publie_le futur, rien de public, pas de fabrication', async () => {
  const id = await creer(pub());
  const futur = new Date(Date.now() + 3 * 86400_000).toISOString();
  const r = await api('POST', `articles/${id}/publier`, { programme_le: futur });
  assert.equal(r.statut, 200);
  assert.equal(r.json.programme, true);
  assert.equal(crochets.length, 0);
  const [a] = await requete('select en_ligne, publie_le from articles where id = $1', [id]);
  assert.equal(a.en_ligne.texte, 'Texte d’essai.');
  assert.equal(new Date(a.publie_le).toISOString(), futur);
  assert.equal((await lireContenuPublie()).articles.length, 0);
  assert.equal((await api('GET', 'tableau')).json.en_ligne[0].programme, true);
  // Publier maintenant annule la programmation.
  const m = await api('POST', `articles/${id}/publier`, { programme_le: null });
  assert.equal(m.json.programme, false);
  assert.equal((await lireContenuPublie()).articles.length, 1);
  assert.equal(crochets.length, 1);
});

test('programmer : date illisible refusée, date passée = publier maintenant', async () => {
  const id = await creer(pub());
  assert.equal((await api('POST', `articles/${id}/publier`, { programme_le: 'demain' })).statut, 400);
  const r = await api('POST', `articles/${id}/publier`, { programme_le: '2020-01-01T00:00:00Z' });
  assert.equal(r.json.programme, false);
});

test('un article déjà en ligne ne se programme pas', async () => {
  const id = await creer(pub());
  await api('POST', `articles/${id}/publier`);
  const r = await api('POST', `articles/${id}/publier`, { programme_le: new Date(Date.now() + 86400_000).toISOString() });
  assert.equal(r.json.programme, false);
  assert.equal((await lireContenuPublie()).articles.length, 1);
});

test('cron : secret obligatoire, fabrication seulement si une publication est arrivée à échéance', async () => {
  const cron = (entetes) => appeler(admin, { url: '/api/admin/cron', entetes });
  assert.equal((await cron({})).statut, 401);
  assert.equal((await cron({ authorization: 'Bearer faux' })).statut, 401);
  const bon = { authorization: 'Bearer cron-essai' };
  assert.equal((await cron(bon)).json.fabrication, 'aucune');
  const id = await creer(pub());
  await api('POST', `articles/${id}/publier`, { programme_le: new Date(Date.now() + 86400_000).toISOString() });
  assert.equal((await cron(bon)).json.fabrication, 'aucune');
  // L’échéance passe : la dernière fabrication date d’avant.
  await requete("update articles set publie_le = now() - interval '1 hour' where id = $1", [id]);
  await requete("update site set construit_jusqu_a = now() - interval '2 hours'");
  assert.equal((await cron(bon)).json.fabrication, 'demandee');
  assert.equal(crochets.length, 1);
  await requete('update site set construit_jusqu_a = now()');
  assert.equal((await cron(bon)).json.fabrication, 'aucune');
});

test('cron : sans CRON_SECRET réglé, refus', async () => {
  const sans = creerGestionnaire({ appeler: faussaire, env: ENV });
  const r = await appeler(sans, { url: '/api/admin/cron', entetes: { authorization: 'Bearer ' } });
  assert.equal(r.statut, 401);
});

test('personnes : noms distincts des brouillons et des versions en ligne, triés par fois puis nom', async () => {
  assert.equal((await appeler(admin, { url: '/api/admin/personnes' })).statut, 401);
  const a = await creer(pub({ personnes: ['Lectrice B', 'Lecteur A'] }));
  await api('POST', `articles/${a}/publier`);
  await creer(pub({ personnes: ['Lectrice B', 'Lecteur C'] }));
  await creer({ titre: 'Un article', resume: '', couverture: null, blocs: [] });
  const r = await api('GET', 'personnes');
  assert.deepEqual(r.json, [
    { nom: 'Lectrice B', fois: 2 }, { nom: 'Lecteur A', fois: 1 }, { nom: 'Lecteur C', fois: 1 },
  ]);
});

test('tableau : genre, titre tiré du texte et début', async () => {
  await creer(pub({ texte: 'Première phrase. Deuxième phrase.' }));
  const id = await creer(pub({ texte: 'Déjà en ligne !' }));
  await api('POST', `articles/${id}/publier`);
  const t = (await api('GET', 'tableau')).json;
  assert.deepEqual(t.brouillons.map((b) => [b.genre, b.titre, b.debut]), [['publication', 'Première phrase.', 'Première phrase. Deuxième phrase.']]);
  assert.deepEqual([t.en_ligne[0].genre, t.en_ligne[0].titre, t.en_ligne[0].debut], ['publication', 'Déjà en ligne !', 'Déjà en ligne !']);
});
