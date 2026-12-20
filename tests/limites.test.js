import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { baseEssai } from './aide/base.js';
import { requete } from '../api/_lib/base.js';
import { blocageConnexion, noterEchecConnexion, hacherIp, MINUTE } from '../api/_lib/limites.js';

const T0 = new Date('2027-01-12T10:00:00Z');
const apres = (ms) => new Date(T0.getTime() + ms);

before(async () => { await baseEssai(); });
beforeEach(async () => { await requete('delete from essais'); });

test('5 échecs en 15 minutes bloquent l’adresse, puis le blocage expire', async () => {
  for (let i = 0; i < 4; i++) await noterEchecConnexion('203.0.113.1', apres(i * MINUTE), 's');
  assert.equal(await blocageConnexion('203.0.113.1', apres(5 * MINUTE), 's'), null);
  await noterEchecConnexion('203.0.113.1', apres(5 * MINUTE), 's');
  assert.equal(await blocageConnexion('203.0.113.1', apres(6 * MINUTE), 's'), 'ip');
  assert.equal(await blocageConnexion('203.0.113.2', apres(6 * MINUTE), 's'), null);
  assert.equal(await blocageConnexion('203.0.113.1', apres(21 * MINUTE), 's'), null);
});

test('50 échecs en une heure bloquent tout le monde', async () => {
  for (let i = 0; i < 50; i++) await noterEchecConnexion(`198.51.100.${i}`, apres(i * 30 * 1000), 's');
  assert.equal(await blocageConnexion('192.0.2.99', apres(26 * MINUTE), 's'), 'general');
  assert.equal(await blocageConnexion('192.0.2.99', apres(90 * MINUTE), 's'), null);
});

test('l’adresse IP est gardée hachée, avec le secret et le jour UTC', async () => {
  const a = hacherIp('203.0.113.1', T0, 's');
  assert.notEqual(a, hacherIp('203.0.113.1', new Date('2027-01-13T00:00:01Z'), 's'));
  assert.notEqual(a, hacherIp('203.0.113.1', T0, 'autre'));
  await noterEchecConnexion('203.0.113.1', T0, 's');
  const lignes = await requete('select cle from essais');
  assert.ok(lignes.every((l) => !l.cle.includes('203.0.113.1')));
});
