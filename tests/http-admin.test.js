import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { baseEssai } from './aide/base.js';
import { appeler, seConnecter, ENV, HOTE } from './aide/http.js';
import { requete } from '../api/_lib/base.js';
import { creerGestionnaire } from '../api/admin.js';
import { creerGestionnaire as creerPhotos } from '../api/photos.js';
import { demanderFabrication } from '../api/_lib/fabrication.js';

const PHOTO = 'aaaaaaaa-0000-4000-8000-00000000000a';
const T0 = new Date('2027-01-12T10:00:00Z');
let horloge = T0;
let crochets = [];
let oembeds = [];
const faussaire = async (url) => {
  if (String(url).includes('oembed')) {
    oembeds.push(String(url));
    return { ok: true, json: async () => ({ title: 'Titre d’essai', thumbnail_url: 'https://essai.invalid/v.jpg' }) };
  }
  crochets.push(String(url));
  return { ok: true, status: 200 };
};
const admin = creerGestionnaire({ appeler: faussaire, maintenant: () => horloge, env: ENV });
const para = (texte) => ({ type: 'paragraphe', morceaux: [{ texte }] });
const brouillon = (titre = 'Titre d’essai', blocs = [para('Texte d’essai')]) => ({ titre, resume: 'Résumé d’essai', couverture: null, blocs });

let cookie;
const api = (methode, chemin, corps, extras = {}) => appeler(admin, { methode, url: `/api/admin/${chemin}`, corps, cookie, ...extras });

async function creerArticle(doc) {
  const { json } = await api('POST', 'articles');
  const r = await api('PUT', `articles/${json.id}`, { brouillon: doc, version: json.version });
  assert.equal(r.statut, 200);
  return { id: json.id, version: r.json.version };
}

before(async () => { await baseEssai(); });
beforeEach(async () => {
  for (const t of ['commentaires', 'articles', 'photos', 'sessions', 'essais']) await requete(`delete from ${t}`);
  await requete('update site set contenu_modifie_le = null, construit_jusqu_a = null, construction_demandee_le = null, jour = null, constructions_du_jour = 0');
  await requete(`insert into photos (id, url_grande, url_petite, largeur, hauteur, octets) values ($1, 'https://essai.invalid/a-1600.webp', 'https://essai.invalid/a-800.webp', 1600, 1067, 1000)`, [PHOTO]);
  horloge = T0;
  crochets = [];
  oembeds = [];
  cookie = await seConnecter(admin);
});

test('connexion : bonne, cookie sécurisé, session valide', async () => {
  const r = await appeler(admin, { methode: 'POST', url: '/api/admin/connexion', corps: { identifiant: ENV.ADMIN_IDENTIFIANT, mot_de_passe: ENV.ADMIN_MOT_DE_PASSE } });
  assert.equal(r.statut, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.equal(r.entetes['cache-control'], 'no-store');
  const c = r.entetes['set-cookie'];
  for (const morceau of ['__Host-session=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=2592000']) assert.ok(c.includes(morceau), morceau);
  const s = await appeler(admin, { url: '/api/admin/session', cookie: c.split(';')[0] });
  assert.deepEqual(s.json, { connecte: true });
  const [{ id_hache }] = await requete('select id_hache from sessions order by cree_le desc limit 1');
  assert.ok(!c.includes(id_hache) && id_hache.length === 64);
});

test('connexion : mauvais mot de passe, puis blocage au 5e échec', async () => {
  const essai = () => appeler(admin, { methode: 'POST', url: '/api/admin/connexion', corps: { identifiant: ENV.ADMIN_IDENTIFIANT, mot_de_passe: 'faux' }, ip: '198.51.100.9' });
  for (let i = 0; i < 5; i++) {
    const r = await essai();
    assert.equal(r.statut, 401);
    assert.equal(r.json.erreur, 'Ce mot de passe ne correspond pas. Touchez « Afficher » pour le vérifier, puis réessayez.');
    assert.equal(r.entetes['set-cookie'], undefined);
  }
  const r = await essai();
  assert.equal(r.statut, 429);
  assert.equal(r.json.erreur, 'Trop d’essais d’affilée. Réessayez dans 15 minutes.');
  const bonne = await appeler(admin, { methode: 'POST', url: '/api/admin/connexion', corps: { identifiant: ENV.ADMIN_IDENTIFIANT, mot_de_passe: ENV.ADMIN_MOT_DE_PASSE }, ip: '198.51.100.9' });
  assert.equal(bonne.statut, 429);
  horloge = new Date(T0.getTime() + 16 * 60 * 1000);
  assert.equal((await appeler(admin, { methode: 'POST', url: '/api/admin/connexion', corps: { identifiant: ENV.ADMIN_IDENTIFIANT, mot_de_passe: ENV.ADMIN_MOT_DE_PASSE }, ip: '198.51.100.9' })).statut, 200);
});

test('connexion : 503 sans les variables, mauvais identifiant refusé', async () => {
  const sans = creerGestionnaire({ env: {} });
  assert.equal((await appeler(sans, { methode: 'POST', url: '/api/admin/connexion', corps: {} })).statut, 503);
  const r = await appeler(admin, { methode: 'POST', url: '/api/admin/connexion', corps: { identifiant: 'autre', mot_de_passe: ENV.ADMIN_MOT_DE_PASSE } });
  assert.equal(r.statut, 401);
});

test('session requise, expirée après 30 jours, fermée par la déconnexion', async () => {
  for (const [m, c] of [['GET', 'tableau'], ['POST', 'articles'], ['GET', 'session']]) {
    const r = await appeler(admin, { methode: m, url: `/api/admin/${c}` });
    assert.equal(r.statut, 401);
    assert.equal(r.json.erreur, 'Reconnectez-vous pour continuer. Votre texte est gardé sur ce téléphone.');
  }
  const d = await api('POST', 'deconnexion');
  assert.equal(d.statut, 204);
  assert.ok(String(d.entetes['set-cookie']).includes('Max-Age=0'));
  assert.equal((await api('GET', 'session')).statut, 401);
  const c2 = await seConnecter(admin);
  horloge = new Date(T0.getTime() + 31 * 24 * 3600 * 1000);
  assert.equal((await appeler(admin, { url: '/api/admin/session', cookie: c2 })).statut, 401);
});

test('une requête qui modifie doit venir du site (Origin)', async () => {
  for (const origine of [null, 'https://autre.invalid', `http://${HOTE}`]) {
    const r = await api('POST', 'articles', undefined, { origine });
    assert.equal(r.statut, 403, String(origine));
  }
  assert.equal((await api('GET', 'tableau')).statut, 200);
});

test('création, lecture, enregistrement et conflit 409', async () => {
  const c = await api('POST', 'articles');
  assert.equal(c.statut, 201);
  assert.deepEqual(c.json.brouillon, { titre: '', resume: '', couverture: null, blocs: [] });
  assert.equal(c.json.version, 1);
  const id = c.json.id;
  const doc = brouillon('Un titre', [para('Bonjour'), { type: 'photo', photo: PHOTO, legende: '', description: '' }]);
  const p = await api('PUT', `articles/${id}`, { brouillon: doc, version: 1 });
  assert.equal(p.statut, 200);
  assert.equal(p.json.version, 2);
  const g = await api('GET', `articles/${id}`);
  assert.equal(g.json.version, 2);
  assert.equal(g.json.brouillon.titre, 'Un titre');
  assert.equal(g.json.en_ligne, false);
  assert.equal(g.json.photos[PHOTO].url_petite, 'https://essai.invalid/a-800.webp');
  const conflit = await api('PUT', `articles/${id}`, { brouillon: brouillon('Autre'), version: 1 });
  assert.equal(conflit.statut, 409);
  assert.equal(conflit.json.conflit, true);
  assert.equal(conflit.json.serveur.version, 2);
  assert.equal(conflit.json.serveur.brouillon.titre, 'Un titre');
  const invalide = await api('PUT', `articles/${id}`, { brouillon: brouillon('x'.repeat(201)), version: 2 });
  assert.equal(invalide.statut, 400);
  const inconnue = await api('PUT', `articles/${id}`, { brouillon: brouillon('t', [{ type: 'photo', photo: 'bbbbbbbb-0000-4000-8000-00000000000b' }]), version: 2 });
  assert.equal(inconnue.statut, 400);
  assert.equal((await api('GET', 'articles/pas-un-identifiant')).statut, 404);
  assert.equal((await api('GET', 'articles/bbbbbbbb-0000-4000-8000-00000000000b')).statut, 404);
});

test('publier : titre manquant, adresse fixée une seule fois, collision -2', async () => {
  const vide = await creerArticle(brouillon('', []));
  const refus = await api('POST', `articles/${vide.id}/publier`);
  assert.equal(refus.statut, 400);
  assert.equal(refus.json.erreur, 'Ajoutez un titre avant de publier.');
  assert.equal((await api('POST', `articles/${(await creerArticle(brouillon('Titre', []))).id}/publier`)).statut, 400);

  const a = await creerArticle(brouillon('Un été à Paris'));
  const p = await api('POST', `articles/${a.id}/publier`);
  assert.equal(p.statut, 200);
  assert.equal(p.json.adresse, 'un-ete-a-paris');
  assert.equal(p.json.fabrication, 'demandee');
  assert.match(p.json.version_publiee, /^\d{20}$/);
  assert.equal(crochets.length, 1);
  const [ligne] = await requete('select en_ligne, publie_le, mis_a_jour_le from articles where id = $1', [a.id]);
  assert.equal(ligne.en_ligne.titre, 'Un été à Paris');
  assert.ok(ligne.publie_le && ligne.mis_a_jour_le);
  const [{ retard }] = await requete('select contenu_modifie_le is not null as retard from site');
  assert.equal(retard, true);

  // Le titre change : l’adresse ne bouge plus ; la première date de publication non plus.
  await api('PUT', `articles/${a.id}`, { brouillon: brouillon('Un tout autre titre'), version: a.version });
  horloge = new Date(T0.getTime() + 60 * 1000);
  const p2 = await api('POST', `articles/${a.id}/publier`);
  assert.equal(p2.json.adresse, 'un-ete-a-paris');
  assert.notEqual(p2.json.version_publiee, p.json.version_publiee);
  const [apres] = await requete('select publie_le, en_ligne from articles where id = $1', [a.id]);
  assert.equal(new Date(apres.publie_le).getTime(), new Date(ligne.publie_le).getTime());
  assert.equal(apres.en_ligne.titre, 'Un tout autre titre');

  const b = await creerArticle(brouillon('Un été à Paris'));
  const pb = await api('POST', `articles/${b.id}/publier`);
  assert.equal(pb.json.adresse, 'un-ete-a-paris-2');
  const c = await creerArticle(brouillon('Photos'));
  assert.equal((await api('POST', `articles/${c.id}/publier`)).json.adresse, 'photos-2');
});

test('tableau : brouillons, en ligne, retard et attente', async () => {
  const a = await creerArticle(brouillon('Article en ligne'));
  await api('POST', `articles/${a.id}/publier`);
  await creerArticle(brouillon('Brouillon en cours', [para('Début du texte')]));
  await requete(`insert into commentaires (article_id, prenom, texte) values ($1, 'Lectrice A', 'Texte d’essai')`, [a.id]);
  await api('PUT', `articles/${a.id}`, { brouillon: brouillon('Article en ligne modifié'), version: a.version });
  const t = (await api('GET', 'tableau')).json;
  assert.equal(t.attente.nombre, 1);
  assert.equal(t.attente.plus_recent.prenom, 'Lectrice A');
  assert.equal(t.brouillons.length, 1);
  assert.equal(t.brouillons[0].titre, 'Brouillon en cours');
  assert.equal(t.brouillons[0].debut, 'Début du texte');
  assert.equal(t.en_ligne.length, 1);
  assert.equal(t.en_ligne[0].adresse, 'article-en-ligne');
  assert.equal(t.en_ligne[0].titre, 'Article en ligne');
  assert.equal(t.en_ligne[0].a_mettre_a_jour, true);
  assert.equal(t.en_ligne[0].couverture, null);
  assert.equal(t.retard, true);
  await requete('update site set construit_jusqu_a = now() + interval \'1 minute\'');
  assert.equal((await api('GET', 'tableau')).json.retard, false);
});

test('retirer puis supprimer', async () => {
  const a = await creerArticle(brouillon('À retirer'));
  await api('POST', `articles/${a.id}/publier`);
  horloge = new Date(T0.getTime() + 60 * 1000);
  const r = await api('POST', `articles/${a.id}/retirer`);
  assert.equal(r.statut, 200);
  assert.equal(r.json.message, 'Retiré. Il disparaîtra du site dans une minute.');
  const [ligne] = await requete('select adresse, en_ligne from articles where id = $1', [a.id]);
  assert.equal(ligne.en_ligne, null);
  assert.equal(ligne.adresse, 'a-retirer');
  assert.equal(crochets.length, 2);

  // Un brouillon se supprime sans fabrication ; un article en ligne, avec.
  const b = await creerArticle(brouillon('Brouillon'));
  horloge = new Date(T0.getTime() + 120 * 1000);
  assert.equal((await api('DELETE', `articles/${b.id}`)).statut, 204);
  assert.equal(crochets.length, 2);
  const c = await creerArticle(brouillon('En ligne'));
  await api('POST', `articles/${c.id}/publier`);
  horloge = new Date(T0.getTime() + 180 * 1000);
  assert.equal((await api('DELETE', `articles/${c.id}`)).statut, 204);
  assert.equal(crochets.length, 4);
  assert.equal((await api('GET', `articles/${c.id}`)).statut, 404);
  assert.equal((await api('DELETE', `articles/${c.id}`)).statut, 404);
});

test('aperçu : page HTML avec bandeau et photos de Blob', async () => {
  const a = await creerArticle({ titre: 'Un titre <b>d’essai</b>', resume: 'R', couverture: { photo: PHOTO }, blocs: [para('Texte'), { type: 'photo', photo: PHOTO, legende: 'L', description: 'D' }] });
  const r = await api('GET', `articles/${a.id}/apercu`);
  assert.equal(r.statut, 200);
  assert.match(r.entetes['content-type'], /^text\/html/);
  assert.equal(r.entetes['cache-control'], 'no-store');
  assert.ok(r.texte.includes('Aperçu · pas encore en ligne'));
  assert.ok(r.texte.includes('https://essai.invalid/a-800.webp'));
  assert.ok(!r.texte.includes('/blog/photos/'));
  assert.ok(!r.texte.includes('<b>d’essai</b>'));
  assert.ok(r.texte.includes('/blog/un-titre-b-d-essai-b/'));
});

test('média : reconnaissance et titre oEmbed ; lien inconnu refusé', async () => {
  const r = await api('GET', `media?url=${encodeURIComponent('https://youtu.be/dQw4w9WgXcQ')}`);
  assert.equal(r.statut, 200);
  assert.deepEqual(r.json, { type: 'video', source: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', titre: 'Titre d’essai', vignette: 'https://essai.invalid/v.jpg' });
  assert.ok(oembeds[0].startsWith('https://www.youtube.com/oembed?format=json&url='));
  const s = await api('GET', `media?url=${encodeURIComponent('https://soundcloud.com/artiste/titre')}`);
  assert.equal(s.json.type, 'audio');
  assert.ok(oembeds[1].startsWith('https://soundcloud.com/oembed?format=json&url='));
  assert.equal((await api('GET', `media?url=${encodeURIComponent('https://exemple.org/x')}`)).statut, 400);
});

test('fabrication : 20 s entre deux demandes, plafond de 90, jour UTC', async () => {
  const demander = () => demanderFabrication({ appeler: faussaire, maintenant: () => horloge, env: ENV });
  assert.equal((await demander()).fabrication, 'demandee');
  horloge = new Date(T0.getTime() + 19 * 1000);
  assert.equal((await demander()).fabrication, 'attente');
  horloge = new Date(T0.getTime() + 21 * 1000);
  assert.equal((await demander()).fabrication, 'demandee');
  assert.equal(crochets.length, 2);

  await requete(`update site set constructions_du_jour = 89, construction_demandee_le = $1::timestamptz, jour = '2027-01-12'`, [T0.toISOString()]);
  horloge = new Date(T0.getTime() + 60 * 1000);
  assert.equal((await demander()).fabrication, 'demandee');
  horloge = new Date(T0.getTime() + 120 * 1000);
  const limite = await demander();
  assert.equal(limite.fabrication, 'limite');
  assert.match(limite.message, /nombreuses fois aujourd’hui/);
  assert.equal(crochets.length, 3);

  // Le lendemain en temps universel, le compteur repart de zéro.
  horloge = new Date('2027-01-13T00:00:05Z');
  assert.equal((await demander()).fabrication, 'demandee');
  const [{ n }] = await requete('select constructions_du_jour as n from site');
  assert.equal(Number(n), 1);
  // Sans crochet : attente, sans compter.
  assert.equal((await demanderFabrication({ appeler: faussaire, maintenant: () => horloge, env: {} })).fabrication, 'attente');
});

test('mettre-en-ligne demande une fabrication ; un crochet en panne reste en attente', async () => {
  const r = await api('POST', 'mettre-en-ligne');
  assert.equal(r.json.fabrication, 'demandee');
  horloge = new Date(T0.getTime() + 60 * 1000);
  const panne = creerGestionnaire({ appeler: async () => { throw new Error('réseau'); }, maintenant: () => horloge, env: ENV });
  const c = await seConnecter(panne);
  const r2 = await appeler(panne, { methode: 'POST', url: '/api/admin/mettre-en-ligne', cookie: c });
  assert.equal(r2.json.fabrication, 'attente');
});

test('erreur interne : message sûr, 404 et 405', async () => {
  assert.equal((await api('GET', 'inconnu')).statut, 404);
  assert.equal((await api('GET', 'connexion')).statut, 405);
  assert.equal((await api('POST', 'tableau')).statut, 405);
  const mauvais = await appeler(admin, { methode: 'POST', url: '/api/admin/connexion', octets: Buffer.from('{pas du json') });
  assert.equal(mauvais.statut, 400);
});

// ----- photos -----
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBPVP8 '), Buffer.alloc(100)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]);

async function envoyer(gest, { grande = WEBP, petite = WEBP, largeur = '1600', hauteur = '1067', cookieEnvoi = cookie, origine } = {}) {
  const form = new FormData();
  form.set('grande', new Blob([grande]), 'grande.webp');
  form.set('petite', new Blob([petite]), 'petite.webp');
  form.set('largeur', largeur);
  form.set('hauteur', hauteur);
  const rep = new Response(form);
  const octets = Buffer.from(await rep.arrayBuffer());
  return appeler(gest, { methode: 'POST', url: '/api/photos', octets, type: rep.headers.get('content-type'), cookie: cookieEnvoi, ...(origine === undefined ? {} : { origine }) });
}

test('photos : envoi accepté, rangé avec put et inscrit en base', async () => {
  const appels = [];
  const photos = creerPhotos({ put: async (chemin, octets, options) => { appels.push({ chemin, taille: octets.length, options }); return { url: `https://blob.essai.invalid/${chemin}` }; }, maintenant: () => horloge });
  const r = await envoyer(photos);
  assert.equal(r.statut, 201);
  assert.equal(r.json.largeur, 1600);
  assert.equal(appels.length, 2);
  assert.match(appels[0].chemin, /^blog\/[0-9a-f-]{36}-1600\.webp$/);
  assert.match(appels[1].chemin, /-800\.webp$/);
  assert.deepEqual({ access: appels[0].options.access, addRandomSuffix: appels[0].options.addRandomSuffix }, { access: 'public', addRandomSuffix: false });
  assert.ok(r.json.url_grande.endsWith('-1600.webp') && r.json.url_petite.endsWith('-800.webp'));
  const [ligne] = await requete('select url_grande, largeur, octets from photos where id = $1', [r.json.id]);
  assert.equal(ligne.url_grande, r.json.url_grande);
  assert.equal(Number(ligne.octets), WEBP.length * 2);
  const j = await envoyer(photos, { grande: JPEG, petite: JPEG });
  assert.match(appels[2].chemin, /-1600\.jpg$/);
  assert.equal(j.statut, 201);
});

test('photos : session, origine, octets, taille et dimensions refusés', async () => {
  let appeles = 0;
  const photos = creerPhotos({ put: async () => { appeles++; return { url: 'x' }; }, maintenant: () => horloge });
  assert.equal((await envoyer(photos, { cookieEnvoi: null })).statut, 401);
  assert.equal((await envoyer(photos, { origine: 'https://autre.invalid' })).statut, 403);
  const illisible = 'Cette photo n’a pas pu être lue. Essayez-en une autre.';
  const mauvais = await envoyer(photos, { grande: Buffer.from('GIF89a pas une photo'), petite: Buffer.from('GIF89a pas une photo') });
  assert.equal(mauvais.statut, 400);
  assert.equal(mauvais.json.erreur, illisible);
  assert.equal((await envoyer(photos, { grande: WEBP, petite: JPEG })).statut, 400);
  assert.equal((await envoyer(photos, { grande: Buffer.concat([WEBP, Buffer.alloc(3 * 1024 * 1024)]), petite: Buffer.concat([WEBP, Buffer.alloc(1024 * 1024)]) })).statut, 400);
  assert.equal((await envoyer(photos, { largeur: '1601' })).statut, 400);
  assert.equal((await envoyer(photos, { largeur: 'abc' })).statut, 400);
  const sansFichier = await appeler(photos, { methode: 'POST', url: '/api/photos', corps: {}, cookie });
  assert.equal(sansFichier.statut, 400);
  assert.equal((await appeler(photos, { url: '/api/photos', cookie })).statut, 405);
  assert.equal(appeles, 0);
});
