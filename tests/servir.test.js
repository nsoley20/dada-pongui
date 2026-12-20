import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creerServeur } from '../scripts/servir.mjs';

test('le serveur local sert les fichiers fabriqués et refuse les autres chemins', async (t) => {
  const temporaire = mkdtempSync(join(tmpdir(), 'dada-serveur-'));
  t.after(() => rmSync(temporaire, { recursive: true, force: true }));
  mkdirSync(join(temporaire, 'blog', 'article'), { recursive: true });
  writeFileSync(join(temporaire, 'index.html'), '<h1>Accueil d’essai</h1>');
  writeFileSync(join(temporaire, 'blog', 'article', 'index.html'), '<h1>Article d’essai</h1>');

  const serveur = creerServeur({ sortie: temporaire });
  t.after(() => new Promise((resolve, reject) => serveur.close((erreur) => erreur ? reject(erreur) : resolve())));
  await new Promise((resolve, reject) => {
    serveur.once('error', reject);
    serveur.listen(0, '127.0.0.1', resolve);
  });
  const adresse = `http://127.0.0.1:${serveur.address().port}`;

  const accueil = await fetch(`${adresse}/`);
  assert.equal(accueil.status, 200);
  assert.equal(accueil.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await accueil.text(), '<h1>Accueil d’essai</h1>');

  const article = await fetch(`${adresse}/blog/article/`);
  assert.equal(article.status, 200);
  assert.equal(await article.text(), '<h1>Article d’essai</h1>');

  assert.equal((await fetch(`${adresse}/inconnu`)).status, 404);
  assert.equal((await fetch(`${adresse}/..%5csecret`)).status, 404);
  assert.equal((await fetch(`${adresse}/%E0%A4%A`)).status, 400);
});

test('le serveur local refuse de démarrer sans site fabriqué', () => {
  assert.throws(() => creerServeur({ sortie: join(tmpdir(), 'dossier-absent-dada') }), /Le site fabriqué manque/);
});
