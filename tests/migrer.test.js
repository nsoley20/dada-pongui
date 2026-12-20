import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { instructions, migrer } from '../scripts/migrer.mjs';
import { requete } from '../api/_lib/base.js';
import { baseEssai } from './aide/base.js';

const fichier001 = new URL('../scripts/migrations/001-depart.sql', import.meta.url);

test('instructions() découpe le fichier 001 en 13 instructions', () => {
  const liste = instructions(readFileSync(fichier001, 'utf8'));
  assert.equal(liste.length, 13);
  assert.equal(liste.filter((i) => /^create table/i.test(i)).length, 9);
  assert.equal(liste.filter((i) => /^create index/i.test(i)).length, 3);
  assert.equal(liste.filter((i) => /^insert into/i.test(i)).length, 1);
});

test('instructions() ignore les lignes de commentaire', () => {
  const liste = instructions('-- tête\nselect 1;\n-- milieu\n\nselect 2;  \n-- fin\n');
  assert.deepEqual(liste, ['select 1', 'select 2']);
});

test('base.js sans DATABASE_URL ni moteur branché lève une erreur claire', () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const code = "import('./api/_lib/base.js').then(m => m.requete('select 1')).then(() => process.exit(0), e => { console.log(e.message); process.exit(3); })";
  const r = spawnSync(process.execPath, ['-e', code], { cwd: new URL('..', import.meta.url), env, encoding: 'utf8' });
  assert.equal(r.status, 3);
  assert.match(r.stdout, /DATABASE_URL manque : la base n’est pas reliée\./);
});

let db;
before(async () => { db = await baseEssai(); });
after(async () => { await db.close(); });

test('toutes les tables existent', async () => {
  const lignes = await requete("select table_name from information_schema.tables where table_schema = 'public'");
  const noms = lignes.map((l) => l.table_name);
  for (const t of ['articles', 'photos', 'commentaires', 'compte', 'invitations', 'sessions', 'essais', 'abonnements', 'site', 'migrations']) {
    assert.ok(noms.includes(t), `table manquante : ${t}`);
  }
});

test('site a une seule ligne, id 1, compteur à 0', async () => {
  const lignes = await requete('select id, constructions_du_jour from site');
  assert.equal(lignes.length, 1);
  assert.equal(lignes[0].id, 1);
  assert.equal(lignes[0].constructions_du_jour, 0);
});

test('la base d’essai garde int en nombre et imite bigint de Neon en chaîne', async () => {
  const [ligne] = await requete('select 12::int as entier, 12::bigint as grand_entier');
  assert.equal(ligne.entier, 12);
  assert.equal(ligne.grand_entier, '12');
});

test('un second migrer() ne fait rien', async () => {
  await migrer({ journal: () => {} });
  const lignes = await requete('select nom from migrations');
  const fichiers = readdirSync(new URL('../scripts/migrations/', import.meta.url)).filter((f) => /^\d{3}-.+\.sql$/.test(f));
  assert.equal(lignes.length, fichiers.length);
  assert.ok(lignes.some((l) => l.nom === '001-depart.sql'));
});

test('le statut d’un commentaire inconnu est refusé', async () => {
  const [a] = await requete("insert into articles (brouillon) values ('{}'::jsonb) returning id");
  await assert.rejects(
    requete("insert into commentaires (article_id, prenom, texte, statut) values ($1, 'Lectrice A', 'Texte d’essai', 'inconnu')", [a.id]),
  );
});
