// Tests de l’API /api/lecture (le comptage des lectures). Le temps de lecture est dans lecture.test.js.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { baseEssai } from './aide/base.js';
import { appeler, ENV } from './aide/http.js';
import { requete } from '../api/_lib/base.js';
import { creerGestionnaire } from '../api/lecture.js';

const A = 'cccccccc-0000-4000-8000-00000000000a';
const B = 'cccccccc-0000-4000-8000-00000000000b';
const BROUILLON = 'cccccccc-0000-4000-8000-00000000000c';
let horloge = new Date('2027-01-12T10:00:00Z');
const gestionnaire = creerGestionnaire({ maintenant: () => horloge, env: ENV });
const lire = (article, extras = {}) => appeler(gestionnaire, { methode: 'POST', url: '/api/lecture', corps: { article }, ...extras });
const vues = async (id) => Number((await requete('select coalesce(sum(vues), 0) as n from lectures where article_id = $1', [id]))[0].n);

before(async () => { await baseEssai(); });
beforeEach(async () => {
  for (const t of ['lectures', 'articles', 'essais']) await requete(`delete from ${t}`);
  for (const id of [A, B]) await requete(`insert into articles (id, adresse, brouillon, en_ligne) values ($1, $2, '{}', '{}')`, [id, `a-${id.slice(-1)}`]);
  await requete(`insert into articles (id, adresse, brouillon) values ($1, 'brouillon', '{}')`, [BROUILLON]);
  horloge = new Date('2027-01-12T10:00:00Z');
});

test('204 toujours : une lecture est comptée, même en text/plain (sendBeacon)', async () => {
  let r = await lire(A);
  assert.equal(r.statut, 204);
  r = await appeler(gestionnaire, { methode: 'POST', url: '/api/lecture', type: 'text/plain;charset=UTF-8', octets: Buffer.from(JSON.stringify({ article: B })) });
  assert.equal(r.statut, 204);
  assert.equal(await vues(A), 1);
  assert.equal(await vues(B), 1);
});

test('une même IP n’est comptée qu’une fois par article et par jour', async () => {
  await lire(A); await lire(A);
  assert.equal(await vues(A), 1);
  await lire(A, { ip: '198.51.100.4' });
  assert.equal(await vues(A), 2);
  await lire(B);
  assert.equal(await vues(B), 1);
  horloge = new Date('2027-01-13T09:00:00Z');
  await lire(A);
  assert.equal(await vues(A), 3);
  const jours = await requete('select count(*) as n from lectures where article_id = $1', [A]);
  assert.equal(Number(jours[0].n), 2);
});

test('plafond de 300 lectures par IP et par jour', async () => {
  const cle = (await import('../api/_lib/limites.js')).hacherIp('203.0.113.7', horloge, ENV.SECRET_SITE);
  await requete("insert into essais (genre, cle, moment) select 'lecture', $1 || ':' || gen_random_uuid()::text, $2::timestamptz from generate_series(1, 300)", [cle, new Date(horloge.getTime() - 60000).toISOString()]);
  const r = await lire(A);
  assert.equal(r.statut, 204);
  assert.equal(await vues(A), 0);
});

test('articles inconnus, brouillons, corps illisibles : 204 sans rien compter', async () => {
  for (const x of [BROUILLON, 'pas-un-id', 'dddddddd-0000-4000-8000-00000000000a', null]) {
    assert.equal((await lire(x)).statut, 204);
  }
  const r = await appeler(gestionnaire, { methode: 'POST', url: '/api/lecture', type: 'text/plain', octets: Buffer.from('{pas du json') });
  assert.equal(r.statut, 204);
  assert.equal(Number((await requete('select count(*) as n from lectures'))[0].n), 0);
});

test('autre méthode : 405', async () => {
  assert.equal((await appeler(gestionnaire, { methode: 'GET', url: '/api/lecture' })).statut, 405);
});
