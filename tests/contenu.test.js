import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lireContenuPublie, photosDuContenu, VERSION_PUBLIEE_SQL } from '../api/_lib/contenu.js';
import { requete } from '../api/_lib/base.js';
import { baseEssai } from './aide/base.js';

let db;
const P = {
  a: '11111111-1111-4111-8111-111111111111',
  b: '22222222-2222-4222-8222-222222222222',
  c: '33333333-3333-4333-8333-333333333333',
  d: '44444444-4444-4444-8444-444444444444',
};
const A = {
  recent: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  brouillon: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  retire: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  ancien: '00000000-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  jumeau1: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  jumeau2: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  sansAdresse: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
};
const enLigneRecent = {
  titre: 'Titre d’essai récent', resume: 'Résumé d’essai', couverture: { photo: P.a },
  blocs: [{ type: 'texte', texte: 'Texte d’essai' }, { type: 'photo', photo: P.b }],
};
const enLigneAncien = { titre: 'Titre d’essai ancien', resume: '', couverture: null, blocs: [] };

before(async () => {
  db = await baseEssai();
  for (const [id, n] of [[P.a, 1], [P.b, 2], [P.c, 3], [P.d, 4]]) {
    await requete(
      'insert into photos (id, url_grande, url_petite, largeur, hauteur, octets) values ($1, $2, $3, 1600, 1000, 12345)',
      [id, `https://exemple.test/grande-${n}.jpg`, `https://exemple.test/petite-${n}.jpg`],
    );
  }
  const ins = 'insert into articles (id, adresse, brouillon, en_ligne, publie_le, mis_a_jour_le) values ($1, $2, $3::jsonb, $4::jsonb, $5, $6)';
  await requete(ins, [A.ancien, 'titre-essai-ancien', JSON.stringify(enLigneAncien), JSON.stringify(enLigneAncien), '2026-01-01T10:00:00Z', '2026-01-01T10:00:00Z']);
  await requete(ins, [A.recent, 'titre-essai-recent', JSON.stringify(enLigneRecent), JSON.stringify(enLigneRecent), '2026-03-01T10:00:00Z', '2026-03-05T10:20:30.123456Z']);
  await requete(ins, [A.brouillon, null, JSON.stringify({ titre: 'Brouillon d’essai', blocs: [{ type: 'photo', photo: P.d }] }), null, null, null]);
  await requete(ins, [A.retire, 'titre-essai-retire', JSON.stringify(enLigneAncien), null, '2026-02-01T10:00:00Z', '2026-02-02T10:00:00Z']);
  // deux articles de même date de publication : départagés par id (le plus grand inséré en premier)
  await requete(ins, [A.jumeau2, 'titre-essai-jumeau-2', JSON.stringify(enLigneAncien), JSON.stringify(enLigneAncien), '2026-02-15T10:00:00Z', '2026-02-16T10:00:00Z']);
  await requete(ins, [A.jumeau1, 'titre-essai-jumeau-1', JSON.stringify(enLigneAncien), JSON.stringify(enLigneAncien), '2026-02-15T10:00:00Z', '2026-02-16T10:00:00Z']);
  // en ligne mais sans adresse : ne doit pas sortir
  await requete(ins, [A.sansAdresse, null, JSON.stringify(enLigneAncien), JSON.stringify(enLigneAncien), '2026-03-10T10:00:00Z', '2026-03-10T10:00:00Z']);
  const com = 'insert into commentaires (id, article_id, prenom, texte, statut, cree_le) values ($1, $2, $3, $4, $5, $6)';
  await requete(com, ['00000000-0000-4000-8000-000000000001', A.recent, 'Lectrice A', 'Second commentaire d’essai', 'approuve', '2026-03-03T10:00:00Z']);
  await requete(com, ['00000000-0000-4000-8000-000000000002', A.recent, 'Lecteur B', 'Premier commentaire d’essai', 'approuve', '2026-03-02T10:00:00Z']);
  await requete(com, ['00000000-0000-4000-8000-000000000003', A.recent, 'Lecteur B', 'En attente', 'attente', '2026-03-04T10:00:00Z']);
  await requete(com, ['00000000-0000-4000-8000-000000000004', A.recent, 'Lecteur B', 'Supprimé', 'supprime', '2026-03-04T11:00:00Z']);
  await requete(com, ['00000000-0000-4000-8000-000000000005', A.brouillon, 'Lectrice A', 'Sur le brouillon', 'approuve', '2026-03-04T12:00:00Z']);
  await requete(com, ['00000000-0000-4000-8000-000000000006', A.retire, 'Lectrice A', 'Sur l’article retiré', 'approuve', '2026-03-04T13:00:00Z']);
});
after(async () => { await db.close(); });

test('lireContenuPublie : les articles publiés, par publie_le décroissant puis id', async () => {
  const r = await lireContenuPublie();
  assert.ok(r.maintenant instanceof Date);
  assert.deepEqual(r.articles.map((a) => a.id), [A.recent, A.jumeau1, A.jumeau2, A.ancien]);
  assert.deepEqual(r.articles[0].contenu, enLigneRecent);
  assert.equal(r.articles[0].adresse, 'titre-essai-recent');
  assert.ok(r.articles[0].publie_le instanceof Date);
  assert.ok(r.articles[0].mis_a_jour_le instanceof Date);
});

test('version_publiee : 20 chiffres, égale à la date mis_a_jour_le', async () => {
  const r = await lireContenuPublie();
  assert.match(r.articles[0].version_publiee, /^\d{20}$/);
  assert.equal(r.articles[0].version_publiee, '20260305102030123456');
  assert.equal(r.articles[1].version_publiee, '20260216100000000000');
  assert.equal(r.articles[3].version_publiee, '20260101100000000000');
  assert.equal(VERSION_PUBLIEE_SQL, "to_char(mis_a_jour_le at time zone 'UTC', 'YYYYMMDDHH24MISSUS')");
});

test('ni article en ligne sans adresse, ni photo qui ne sert qu’à un brouillon', async () => {
  const r = await lireContenuPublie();
  assert.ok(!r.articles.some((a) => a.id === A.sansAdresse));
  assert.ok(!r.photos.some((p) => p.id === P.d));
});

test('seuls les commentaires approuvés des articles en ligne', async () => {
  const r = await lireContenuPublie();
  assert.deepEqual(r.commentaires.map((c) => c.id), [
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000001',
  ]);
  const c = r.commentaires[0];
  assert.deepEqual(Object.keys(c).sort(), ['article_id', 'cree_le', 'id', 'prenom', 'texte']);
  assert.equal(c.article_id, A.recent);
});

test('seules les photos utilisées, avec leurs champs', async () => {
  const r = await lireContenuPublie();
  assert.deepEqual(r.photos.map((p) => p.id).sort(), [P.a, P.b]);
  const p = r.photos.find((x) => x.id === P.a);
  assert.deepEqual(p, { id: P.a, url_grande: 'https://exemple.test/grande-1.jpg', url_petite: 'https://exemple.test/petite-1.jpg', largeur: 1600, hauteur: 1000 });
});

test('photosDuContenu : sans doublon, dans l’ordre, tolérant', () => {
  assert.deepEqual(photosDuContenu(enLigneRecent), [P.a, P.b]);
  assert.deepEqual(
    photosDuContenu({ couverture: { photo: P.a }, blocs: [{ type: 'photo', photo: P.a }, { type: 'texte' }, { type: 'photo', photo: P.b }] }),
    [P.a, P.b],
  );
  assert.deepEqual(photosDuContenu({}), []);
  assert.deepEqual(photosDuContenu({ couverture: null, blocs: null }), []);
  assert.deepEqual(photosDuContenu({ couverture: { photo: null }, blocs: [{ type: 'photo', photo: null }] }), []);
});
