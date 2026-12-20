import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { construire } from '../scripts/construire.mjs';
import { brancher, requete } from '../api/_lib/base.js';
import { lireContenuPublie } from '../api/_lib/contenu.js';
import { migrer } from '../scripts/migrer.mjs';
import { PHOTOS_ESSAI, articlesEssai, commentairesEssai, SITE_ESSAI } from './aide/exemples.js';

let db;
const temporaires = [];

function dossierEssai() {
  const dossier = mkdtempSync(join(tmpdir(), 'dada-fabrication-'));
  temporaires.push(dossier);
  return dossier;
}

function options(dossier, extras = {}) {
  return {
    sortie: join(dossier, 'dist'),
    cache: join(dossier, 'cache'),
    site: SITE_ESSAI,
    lireContenu: () => lireContenuPublie({ quand: new Date('2027-06-01T00:00:00Z') }),
    telecharger: async (url) => {
      if (url.startsWith('https://i.ytimg.com/')) throw new Error('Vignette factice absente');
      return Buffer.from(`image factice : ${url}`);
    },
    journal: () => {},
    ...extras,
  };
}

before(async () => {
  db = new (await import('@electric-sql/pglite')).PGlite();
  brancher({
    requete: async (texte, valeurs) => (await db.query(texte, valeurs)).rows,
    lot: (liste) => db.transaction(async (tx) => {
      const resultats = [];
      for (const [texte, valeurs] of liste) resultats.push((await tx.query(texte, valeurs ?? [])).rows);
      return resultats;
    }),
  });
  await migrer({ journal: () => {} });
  const articles = articlesEssai();
  for (const photo of PHOTOS_ESSAI) {
    await requete(
      `insert into photos (id, url_grande, url_petite, largeur, hauteur, octets)
       values ($1, $2, $3, $4, $5, $6)`,
      [photo.id, photo.url_grande, photo.url_petite, photo.largeur, photo.hauteur, photo.octets],
    );
  }
  for (const article of articles) {
    await requete(
      `insert into articles (id, adresse, brouillon, en_ligne, publie_le, mis_a_jour_le)
       values ($1, $2, $3::jsonb, $4::jsonb, $5::timestamptz, $6::timestamptz)`,
      [article.id, article.adresse, JSON.stringify(article.brouillon), JSON.stringify(article.en_ligne), article.publie_le, article.mis_a_jour_le],
    );
  }
  for (const commentaire of commentairesEssai(articles)) {
    await requete(
      `insert into commentaires (id, article_id, prenom, texte, statut, cree_le)
       values ($1, $2, $3, $4, $5, $6::timestamptz)`,
      [commentaire.id, commentaire.article_id, commentaire.prenom, commentaire.texte, commentaire.statut, commentaire.cree_le],
    );
  }
});

after(async () => {
  await db.close();
  for (const dossier of temporaires) rmSync(dossier, { recursive: true, force: true });
});

test('la fabrication produit la liste paginée, les douze articles, les médias et l’accueil', async () => {
  const dossier = dossierEssai();
  await construire(options(dossier));
  const sortie = join(dossier, 'dist');
  assert.ok(existsSync(join(sortie, 'blog', 'index.html')));
  assert.ok(existsSync(join(sortie, 'blog', 'page', '2', 'index.html')));
  for (const article of articlesEssai()) {
    assert.ok(existsSync(join(sortie, 'blog', article.adresse, 'index.html')), article.adresse);
  }
  assert.ok(existsSync(join(sortie, 'blog', 'photos', `${PHOTOS_ESSAI[0].id}-1600.webp`)));
  assert.ok(existsSync(join(sortie, 'blog', 'photos', `${PHOTOS_ESSAI[1].id}-800.webp`)));
  const accueil = readFileSync(join(sortie, 'index.html'), 'utf8');
  assert.equal((accueil.match(/class="ba-une"/g) ?? []).length, 1);
  assert.equal((accueil.match(/class="ba-date capitales"/g) ?? []).length, 3);
  assert.ok(accueil.includes('href="/blog/titre-d-essai-1/"'));
  assert.ok(readFileSync(join(sortie, 'blog', 'titre-d-essai-1', 'index.html'), 'utf8').includes('Titre de la vidéo d’essai'));
});

test('sans article, l’accueil et la liste montrent le blog vide', async () => {
  const dossier = dossierEssai();
  const vide = { maintenant: new Date(), articles: [], commentaires: [], photos: [] };
  await construire(options(dossier, { lireContenu: async () => vide }));
  const sortie = join(dossier, 'dist');
  const accueil = readFileSync(join(sortie, 'index.html'), 'utf8');
  const liste = readFileSync(join(sortie, 'blog', 'index.html'), 'utf8');
  assert.ok(!accueil.includes('blog:'));
  assert.equal((accueil.match(/href="\/blog\/">Blog</g) ?? []).length, 4);
  assert.ok(accueil.includes('id="blog-titre">Le blog</h2>'));
  assert.ok(accueil.includes('Les premiers articles arrivent bientôt.'));
  assert.ok(liste.includes('Les premiers articles arrivent bientôt.'));
  assert.ok(!liste.includes('class="une bleu"'));
});

test('sans DATABASE_URL, construire produit un blog vide et journalise explicitement le mode provisoire', async () => {
  const dossier = dossierEssai();
  const module = pathToFileURL(join(process.cwd(), 'scripts', 'construire.mjs')).href;
  const code = `import { construire } from ${JSON.stringify(module)}; await construire({ sortie: process.argv[1], cache: process.argv[2] });`;
  const environnement = { ...process.env };
  delete environnement.DATABASE_URL;
  delete environnement.VERCEL_ENV;
  const resultat = spawnSync(process.execPath, ['--input-type=module', '-e', code, join(dossier, 'dist'), join(dossier, 'cache')], {
    cwd: process.cwd(),
    env: environnement,
    encoding: 'utf8',
  });
  assert.equal(resultat.status, 0, resultat.stderr);
  assert.ok(resultat.stdout.includes('DATABASE_URL manque : blog généré sans articles, en attendant le raccordement à Neon.'));
  const accueil = readFileSync(join(dossier, 'dist', 'index.html'), 'utf8');
  assert.ok(accueil.includes('href="/blog/"') && accueil.includes('Les premiers articles arrivent bientôt.'));
});

test('une photo impossible à récupérer fait échouer la fabrication avec son identifiant', async () => {
  const dossier = dossierEssai();
  const photo = PHOTOS_ESSAI[0];
  const params = options(dossier, {
    telecharger: async (url) => {
      if (url === photo.url_grande) throw new Error('indisponible');
      return Buffer.from('image factice');
    },
  });
  await assert.rejects(construire(params), new RegExp(`Photo ${photo.id} : indisponible`));
  assert.ok(!existsSync(join(dossier, 'cache', 'temoin.json')), 'un échec ne doit pas marquer le cache comme une fabrication réussie');
});

test('une vignette YouTube absente est ignorée et le bloc garde son aplat', async () => {
  const dossier = dossierEssai();
  const params = options(dossier, {
    telecharger: async (url) => {
      if (url.startsWith('https://i.ytimg.com/')) throw new Error('404');
      return Buffer.from('image factice');
    },
  });
  await construire(params);
  const html = readFileSync(join(dossier, 'dist', 'blog', 'titre-d-essai-1', 'index.html'), 'utf8');
  assert.ok(html.includes('<div class="image"><span class="capitales">Vidéo · YouTube</span></div>'));
  assert.ok(!existsSync(join(dossier, 'dist', 'blog', 'medias', 'youtube-dQw4w9WgXcQ.jpg')));
});

test('construit_jusqu_a n’est actualisé qu’en production', async () => {
  const avant = process.env.VERCEL_ENV;
  const avantUrl = process.env.DATABASE_URL;
  try {
    delete process.env.VERCEL_ENV;
    await construire(options(dossierEssai()));
    assert.equal((await requete('select construit_jusqu_a from site where id = 1'))[0].construit_jusqu_a, null);

    process.env.VERCEL_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://essai';
    await construire(options(dossierEssai()));
    const construit = (await requete('select construit_jusqu_a from site where id = 1'))[0].construit_jusqu_a;
    assert.ok(Date.now() - Date.parse(construit) < 60_000);
  } finally {
    if (avant === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = avant;
    if (avantUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = avantUrl;
  }
});
