import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { baseEssai } from './aide/base.js';
import { appeler, ENV } from './aide/http.js';
import { requete } from '../api/_lib/base.js';
import { creerGestionnaire } from '../api/commentaire.js';

const ART = 'bbbbbbbb-0000-4000-8000-00000000000b';
const BROUILLON = 'bbbbbbbb-0000-4000-8000-00000000000c';
const T0 = new Date('2027-01-12T10:00:00Z');
let horloge = T0;
const gestionnaire = creerGestionnaire({ maintenant: () => horloge, env: ENV });

const formulaire = (champs) => ({
  methode: 'POST', url: '/api/commentaire', type: 'application/x-www-form-urlencoded',
  octets: Buffer.from(new URLSearchParams(champs).toString()),
});
const valide = (extras = {}) => ({ article: ART, prenom: 'Lectrice A', texte: 'Un joli texte.', site: '', duree: '8000', ...extras });
const envoyer = (champs, extras = {}) => appeler(gestionnaire, { ...formulaire(champs), ...extras });
const envoyerJson = (corps, extras = {}) => appeler(gestionnaire, { methode: 'POST', url: '/api/commentaire', corps, entetes: { accept: 'application/json' }, ...extras });
const nombre = async () => Number((await requete('select count(*) as n from commentaires'))[0].n);

before(async () => { await baseEssai(); });
beforeEach(async () => {
  for (const t of ['commentaires', 'articles', 'essais']) await requete(`delete from ${t}`);
  await requete(`insert into articles (id, adresse, brouillon, en_ligne, publie_le) values ($1, 'un-article', '{}', '{"titre":"T"}', $2)`, [ART, '2027-01-01T00:00:00Z']);
  await requete(`insert into articles (id, adresse, brouillon) values ($1, 'brouillon', '{}')`, [BROUILLON]);
  horloge = T0;
});

test('formulaire accepté : commentaire en attente, 303 vers #merci', async () => {
  const r = await envoyer(valide());
  assert.equal(r.statut, 303);
  assert.equal(r.entetes.location, '/blog/un-article/#merci');
  const [c] = await requete('select prenom, texte, statut from commentaires');
  assert.deepEqual({ ...c }, { prenom: 'Lectrice A', texte: 'Un joli texte.', statut: 'attente' });
});

test('JSON accepté : { ok: true } ; sans duree, il passe (pas de JavaScript)', async () => {
  const r = await envoyerJson({ article: ART, prenom: 'Lecteur B', texte: 'Merci pour ce texte' });
  assert.equal(r.statut, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.equal(await nombre(), 1);
});

test('le piège « site » rempli et la durée trop courte sont jetés sans le dire', async () => {
  let r = await envoyer(valide({ site: 'http://spam.invalid' }));
  assert.equal(r.statut, 303);
  assert.match(r.entetes.location, /#merci$/);
  r = await envoyerJson({ ...valide({ duree: 2999 }) });
  assert.deepEqual(r.json, { ok: true });
  r = await envoyerJson({ ...valide({ duree: 3000 }) });
  assert.equal(r.statut, 200);
  assert.equal(await nombre(), 1);
});

test('refus : prénom, texte, liens, article ; 303 vers #refus ou 400 JSON', async () => {
  const mauvais = [
    valide({ prenom: '  ' }), valide({ prenom: 'x'.repeat(41) }),
    valide({ texte: 'a' }), valide({ texte: 'x'.repeat(2001) }),
    valide({ texte: 'http://a.invalid http://b.invalid www.c.invalid' }),
    valide({ article: BROUILLON }), valide({ article: 'pas-un-id' }),
  ];
  for (const champs of mauvais) {
    const r = await envoyer(champs);
    assert.equal(r.statut, 303);
    assert.match(r.entetes.location, /#refus$/);
  }
  const j = await envoyerJson(valide({ texte: 'a' }));
  assert.equal(j.statut, 400);
  assert.match(j.json.erreur, /prénom/);
  const lien = await envoyerJson(valide({ texte: 'http://a.invalid et http://b.invalid' }));
  assert.equal(lien.statut, 200);
  assert.equal(await nombre(), 1);
  assert.equal((await envoyer(valide({ article: BROUILLON }))).entetes.location, '/blog/#refus');
});

test('un article programmé dans le futur n’est pas ouvert aux commentaires', async () => {
  await requete("update articles set publie_le = '2027-02-01T00:00:00Z' where id = $1", [ART]);
  assert.equal((await envoyerJson(valide())).statut, 400);
});

test('limites : 3 en 10 minutes, 10 par jour par IP, puis une autre IP passe', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await envoyerJson(valide({ texte: `Texte numéro ${i}` }))).statut, 200);
  assert.equal((await envoyerJson(valide())).statut, 400);
  horloge = new Date(T0.getTime() + 11 * 60 * 1000);
  assert.equal((await envoyerJson(valide())).statut, 200);
  assert.equal((await envoyerJson(valide(), { ip: '198.51.100.9' })).statut, 200);
  // jusqu’à 10 sur la journée
  let acceptes = 4;
  for (let h = 1; acceptes < 10; h++) {
    horloge = new Date(T0.getTime() + (11 + h * 11) * 60 * 1000);
    assert.equal((await envoyerJson(valide())).statut, 200);
    acceptes++;
  }
  horloge = new Date(T0.getTime() + 600 * 60 * 1000);
  assert.equal((await envoyerJson(valide())).statut, 400);
});

test('limite générale : 200 par jour en tout', async () => {
  await requete("insert into essais (genre, cle, moment) select 'commentaire-tout', 'tous', $1::timestamptz from generate_series(1, 200)", [new Date(T0.getTime() - 3600 * 1000).toISOString()]);
  assert.equal((await envoyerJson(valide())).statut, 400);
  assert.equal(await nombre(), 0);
});

test('méthode autre que POST : 405 ; autre origine : refusé', async () => {
  assert.equal((await appeler(gestionnaire, { methode: 'GET', url: '/api/commentaire' })).statut, 405);
  assert.equal((await envoyerJson(valide(), { origine: 'https://autre.invalid' })).statut, 400);
  assert.equal(await nombre(), 0);
});
