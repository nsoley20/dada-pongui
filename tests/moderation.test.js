import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { baseEssai } from './aide/base.js';
import { appeler } from './aide/http.js';
import { requete } from '../api/_lib/base.js';
import { cheminDe, erreur } from '../api/_lib/http.js';
import { routesModeration } from '../api/_lib/routes-moderation.js';

const A = 'eeeeeeee-0000-4000-8000-00000000000a';
const B = 'eeeeeeee-0000-4000-8000-00000000000b';
const C1 = 'ffffffff-0000-4000-8000-000000000001';
const C2 = 'ffffffff-0000-4000-8000-000000000002';
const C3 = 'ffffffff-0000-4000-8000-000000000003';
let horloge = new Date('2027-01-12T10:00:00Z');
const route = routesModeration({ maintenant: () => horloge });
const essai = async (req, res) => {
  const ok = await route(req, res, { chemin: cheminDe(req), methode: req.method, session: true });
  if (!ok) erreur(res, 404, 'Cette page n’existe pas.');
};
const api = (methode, chemin, corps) => appeler(essai, { methode, url: `/api/admin/${chemin}`, corps });
const contenuModifie = async () => (await requete('select contenu_modifie_le as c from site where id = 1'))[0].c;

before(async () => { await baseEssai(); });
beforeEach(async () => {
  for (const t of ['commentaires', 'lectures', 'articles', 'essais']) await requete(`delete from ${t}`);
  await requete('update site set contenu_modifie_le = null');
  await requete(`insert into articles (id, adresse, brouillon, en_ligne, publie_le) values ($1, 'premier', '{}', '{"titre":"Premier titre"}', '2027-01-01T00:00:00Z')`, [A]);
  await requete(`insert into articles (id, adresse, brouillon, en_ligne, publie_le) values ($1, 'deuxieme', '{}', '{"genre":"publication","texte":"Bonjour à toutes. Suite du texte."}', '2027-01-02T00:00:00Z')`, [B]);
  await requete(`insert into commentaires (id, article_id, prenom, texte, statut, cree_le) values
    ($1, $4, 'Lectrice A', 'Premier', 'attente', '2027-01-10T08:00:00Z'),
    ($2, $5, 'Lectrice C', 'Deuxième', 'attente', '2027-01-11T08:00:00Z'),
    ($3, $4, 'Lecteur B', 'Troisième', 'approuve', '2027-01-09T08:00:00Z')`, [C1, C2, C3, A, B]);
  horloge = new Date('2027-01-12T10:00:00Z');
});

test('GET commentaires : en attente par défaut, du plus récent au plus ancien, avec l’article', async () => {
  const r = await api('GET', 'commentaires');
  assert.equal(r.statut, 200);
  assert.deepEqual(r.json.map((c) => c.id), [C2, C1]);
  assert.deepEqual(r.json[0].article, { id: B, titre: 'Bonjour à toutes.', adresse: 'deuxieme' });
  assert.equal(r.json[1].article.titre, 'Premier titre');
  const ok = await api('GET', 'commentaires?statut=approuve');
  assert.deepEqual(ok.json.map((c) => c.id), [C3]);
  assert.equal((await api('GET', 'commentaires?statut=supprime')).statut, 400);
});

test('approuver : statut, décision, site à mettre à jour ; annuler remet l’état d’avant', async () => {
  const r = await api('POST', `commentaires/${C1}`, { action: 'approuver' });
  assert.equal(r.statut, 200);
  assert.equal(r.json.statut, 'approuve');
  assert.deepEqual(r.json.avant, { statut: 'attente', decide_le: null });
  assert.equal(new Date(await contenuModifie()).toISOString(), horloge.toISOString());
  await requete('update site set contenu_modifie_le = null');
  const u = await api('POST', `commentaires/${C1}`, { action: 'annuler', ...r.json.avant });
  assert.equal(u.statut, 200);
  const [c] = await requete('select statut, decide_le from commentaires where id = $1', [C1]);
  assert.deepEqual({ ...c }, { statut: 'attente', decide_le: null });
  assert.notEqual(await contenuModifie(), null);
});

test('supprimer une attente ne touche pas le site ; supprimer un approuvé, si', async () => {
  assert.equal((await api('POST', `commentaires/${C2}`, { action: 'supprimer' })).json.statut, 'supprime');
  assert.equal(await contenuModifie(), null);
  const r = await api('POST', `commentaires/${C3}`, { action: 'supprimer' });
  assert.equal(r.statut, 200);
  assert.notEqual(await contenuModifie(), null);
  const u = await api('POST', `commentaires/${C3}`, { action: 'annuler', statut: 'approuve', decide_le: '2027-01-09T09:00:00.000Z' });
  assert.equal(u.json.statut, 'approuve');
  const [c] = await requete('select statut, decide_le from commentaires where id = $1', [C3]);
  assert.equal(c.statut, 'approuve');
  assert.equal(new Date(c.decide_le).toISOString(), '2027-01-09T09:00:00.000Z');
});

test('erreurs : action inconnue, annuler sans statut, commentaire inconnu, mauvaise méthode', async () => {
  assert.equal((await api('POST', `commentaires/${C1}`, { action: 'effacer' })).statut, 400);
  assert.equal((await api('POST', `commentaires/${C1}`, { action: 'annuler' })).statut, 400);
  assert.equal((await api('POST', 'commentaires/eeeeeeee-0000-4000-8000-0000000000ff', { action: 'approuver' })).statut, 404);
  assert.equal((await api('POST', 'commentaires/pas-un-id', { action: 'approuver' })).statut, 404);
  assert.equal((await api('GET', `commentaires/${C1}`)).statut, 405);
  assert.equal((await api('GET', 'autre')).statut, 404);
});

test('statistiques : 30 jours dont les vides à 0, trois totaux, articles triés', async () => {
  await requete(`insert into lectures (article_id, jour, vues) values
    ($1, '2027-01-12', 5), ($1, '2027-01-08', 2), ($1, '2026-12-14', 4), ($2, '2027-01-12', 1), ($2, '2026-11-01', 9)`, [A, B]);
  const r = await api('GET', 'statistiques');
  assert.equal(r.statut, 200);
  const s = r.json;
  assert.equal(s.par_jour.length, 30);
  assert.equal(s.par_jour[0].jour, '2026-12-14');
  assert.equal(s.par_jour[29].jour, '2027-01-12');
  assert.equal(s.par_jour[29].vues, 6);
  assert.equal(s.par_jour[1].vues, 0);
  assert.equal(s.par_jour.find((j) => j.jour === '2027-01-08').vues, 2);
  assert.equal(s.vues_7j, 8);
  assert.equal(s.vues_30j, 4 + 2 + 5 + 1);
  assert.equal(s.vues_total, 5 + 2 + 4 + 1 + 9);
  assert.equal(s.commentaires_30j, 1);
  assert.deepEqual(s.articles.map((a) => a.id), [A, B]);
  assert.deepEqual({ ...s.articles[0] }, { id: A, titre: 'Premier titre', adresse: 'premier', vues_30j: 11, vues_total: 11, commentaires: 1 });
  assert.equal(s.articles[1].vues_total, 10);
});

test('statistiques sans aucune lecture : tout à 0, 30 jours', async () => {
  const s = (await api('GET', 'statistiques')).json;
  assert.equal(s.vues_total, 0);
  assert.equal(s.par_jour.length, 30);
  assert.ok(s.par_jour.every((j) => j.vues === 0));
});
