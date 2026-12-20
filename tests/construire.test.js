// Tests de la fabrication : le site recopié dans dist/ (l’accueil passé par ses repères), rien de
// privé dans la copie, et le témoin du cache de fabrication.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { A_COPIER, RACINE, construire, fichiersDuSite } from '../scripts/construire.mjs';
import { accueilAvecBlog, sectionAccueil } from '../modeles/accueil.js';

// Les dossiers temporaires de ces tests, supprimés à la fin
const temporaires = [];
const temporaire = () => {
  const dossier = mkdtempSync(join(tmpdir(), 'dada-construire-'));
  temporaires.push(dossier);
  return dossier;
};
after(() => {
  for (const dossier of temporaires) rmSync(dossier, { recursive: true, force: true });
});

// Les fichiers d’un dossier, en chemins relatifs avec « / », triés
const fichiersDe = (dossier) => readdirSync(dossier, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => relative(dossier, join(e.parentPath, e.name)).split(sep).join('/'))
  .sort();

const PRIVE = /^(?:maquettes|docs|node_modules|dist|scripts|tests|api|modeles|archives|Logos|Photos|elements-recus)\/|^assets\/brand\/|^Dada Pongui\.html$|^\.env/;

// Une fabrication du vrai site, dans des dossiers temporaires, journal capturé
let sortie;
let cache;
const journal = [];
const contenuVide = async () => ({ maintenant: new Date(), articles: [], commentaires: [], photos: [] });
before(async () => {
  sortie = join(temporaire(), 'dist');
  cache = join(temporaire(), 'dada-blog');
  await construire({ sortie, cache, lireContenu: contenuVide, journal: (ligne) => journal.push(ligne) });
});

test('A_COPIER et RACINE', () => {
  assert.deepEqual(A_COPIER, ['index.html', 'robots.txt', 'assets', 'admin', 'partage']);
  assert.ok(existsSync(join(RACINE, 'package.json')));
  assert.ok(existsSync(join(RACINE, 'scripts', 'construire.mjs')));
});

test('fichiersDuSite() : des chemins relatifs avec « / », triés, uniques, existants, sous A_COPIER', () => {
  const liste = fichiersDuSite();
  assert.deepEqual(liste, [...new Set(liste)].sort());
  for (const f of liste) {
    assert.ok(!f.includes('\\') && !f.startsWith('/'), f);
    assert.ok(A_COPIER.some((e) => f === e || f.startsWith(`${e}/`)), f);
    assert.ok(existsSync(join(RACINE, f)), f);
    assert.doesNotMatch(f, PRIVE);
  }
  for (const f of ['index.html', 'robots.txt', 'assets/polices/polices.css', 'assets/charte/dp-favicon.svg', 'assets/charte/dp-logo-blanc.svg', 'assets/img/cover-regard.webp']) {
    assert.ok(liste.includes(f), `${f} manque`);
  }
  // Ce qu’ignorent les listes de fichiers suivis n’y est pas, même sous un dossier copié
  for (const f of ['assets/charte/dada-face-800.webp', 'assets/img/portrait.webp']) {
    if (existsSync(join(RACINE, f))) assert.ok(!liste.includes(f), `${f} ne devrait pas être copié`);
  }
});

test('dist/index.html conserve un accès au blog vide et affiche la section d’attente', () => {
  const attendu = accueilAvecBlog(readFileSync(join(RACINE, 'index.html'), 'utf8'), sectionAccueil());
  const copie = readFileSync(join(sortie, 'index.html'), 'utf8');
  assert.ok(copie === attendu, 'dist/index.html diffère de accueilAvecBlog(index.html, sectionAccueil())');
  assert.ok(!copie.includes('blog:'));
  assert.equal((copie.match(/href="\/blog\/">Blog</g) ?? []).length, 4);
  assert.ok(copie.includes('Les premiers articles arrivent bientôt.'));
});

test('robots.txt et les fichiers de la charte, des polices, des scripts et des images sont copiés à l’identique', () => {
  const liste = fichiersDuSite().filter((f) => f === 'robots.txt' || /^assets\/(?:charte|polices|vendor|img)\//.test(f));
  assert.ok(liste.includes('robots.txt'));
  assert.ok(liste.length >= 20, `${liste.length} fichiers seulement`);
  for (const f of liste) {
    assert.ok(readFileSync(join(sortie, f)).equals(readFileSync(join(RACINE, f))), `${f} diffère`);
  }
});

test('rien de privé dans la copie : ni maquettes, ni documents, ni originaux, ni dépendances', () => {
  const copies = fichiersDe(sortie);
  assert.deepEqual(copies, [...fichiersDuSite(), 'blog/index.html'].sort());
  for (const f of copies) {
    assert.doesNotMatch(f, PRIVE);
    assert.ok(A_COPIER.some((e) => f === e || f.startsWith(`${e}/`)) || f === 'blog/index.html', `${f} n’est pas à copier`);
  }
  assert.ok(!existsSync(join(sortie, 'Dada Pongui.html')));
  assert.ok(!existsSync(join(sortie, 'maquettes')) && !existsSync(join(sortie, 'docs')));
  assert.ok(!existsSync(join(sortie, 'node_modules')) && !existsSync(join(sortie, 'assets', 'brand')));
});

test('le journal : le cache vide au premier passage, puis le nombre de fichiers recopiés', () => {
  assert.deepEqual(journal, ['Cache de fabrication : vide', 'Fabrication : 0 articles, 1 page, 0 photos (0 Ko téléchargés)']);
  const temoin = JSON.parse(readFileSync(join(cache, 'temoin.json'), 'utf8'));
  assert.match(temoin.derniere, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  assert.ok(Math.abs(Date.now() - Date.parse(temoin.derniere)) < 60_000);
});

test('au second passage, le témoin est trouvé et la sortie repart de zéro', async () => {
  const premiere = JSON.parse(readFileSync(join(cache, 'temoin.json'), 'utf8')).derniere;
  const sortie2 = join(temporaire(), 'dist');
  mkdirSync(join(sortie2, 'blog', 'ancien'), { recursive: true });
  writeFileSync(join(sortie2, 'blog', 'ancien', 'index.html'), 'un article retiré');
  const lignes = [];
  const r = await construire({ sortie: sortie2, cache, lireContenu: contenuVide, journal: (ligne) => lignes.push(ligne) });
  assert.equal(lignes[0], `Cache de fabrication : trouvé (dernière fabrication ${premiere})`);
  assert.equal(lignes.at(-1), 'Fabrication : 0 articles, 1 page, 0 photos (0 Ko téléchargés)');
  assert.ok(!existsSync(join(sortie2, 'blog', 'ancien')), 'l’ancienne sortie n’a pas été vidée');
  assert.ok(existsSync(join(sortie2, 'blog', 'index.html')));
  assert.ok(existsSync(join(sortie2, 'index.html')));
  const seconde = JSON.parse(readFileSync(join(cache, 'temoin.json'), 'utf8')).derniere;
  assert.ok(Date.parse(seconde) >= Date.parse(premiere), 'le témoin n’a pas été réécrit');
});

test('la fabrication refuse de supprimer la racine du site', async () => {
  const index = readFileSync(join(RACINE, 'index.html'), 'utf8');
  await assert.rejects(construire({ sortie: RACINE, lireContenu: contenuVide }), /ne peut pas être la racine du site/);
  assert.equal(readFileSync(join(RACINE, 'index.html'), 'utf8'), index);
});

// ===== Un petit site d’essai, hors de tout dépôt git =====
const siteEssai = () => {
  const racine = join(temporaire(), 'projet');
  const ecrire = (chemin, contenu = `contenu de ${chemin}`) => {
    mkdirSync(dirname(join(racine, chemin)), { recursive: true });
    writeFileSync(join(racine, chemin), contenu);
  };
  ecrire('index.html', '<nav>\r\n  <a href="#livres">Livres</a>\r\n  <!-- blog:debut --><a href="/blog/">Blog</a><!-- blog:fin -->\r\n</nav>\r\n');
  ecrire('robots.txt');
  ecrire('assets/polices/polices.css');
  ecrire('assets/charte/dp-logo-blanc.svg');
  ecrire('partage/adresses.js');
  ecrire('maquettes/blog/liste-v2.html');
  ecrire('docs/notes.md');
  ecrire('scripts/construire.mjs');
  ecrire('Dada Pongui.html');
  return racine;
};
const SITE_ESSAI = ['assets/charte/dp-logo-blanc.svg', 'assets/polices/polices.css', 'index.html', 'partage/adresses.js', 'robots.txt'];

// Git est rendu injoignable le temps d’un test : la fabrication doit alors parcourir les dossiers
const sansGit = async (racine, faire) => {
  const avant = process.env.GIT_DIR;
  process.env.GIT_DIR = join(racine, '..', 'pas-de-depot-ici');
  try {
    return await faire();
  } finally {
    if (avant === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = avant;
  }
};

test('sans git, fichiersDuSite() parcourt les entrées de A_COPIER qui existent', async () => {
  const racine = siteEssai();
  await sansGit(racine, () => assert.deepEqual(fichiersDuSite(racine), SITE_ESSAI));
});

test('sans git, construire() recopie le site d’essai et passe son accueil par ses repères', async () => {
  const racine = siteEssai();
  const lignes = [];
  const r = await sansGit(racine, () => construire({
    racine, sortie: join(racine, 'dist'), cache: join(racine, 'node_modules', '.cache', 'dada-blog'),
    lireContenu: contenuVide, journal: (l) => lignes.push(l),
  }));
  assert.deepEqual(r, { fichiers: SITE_ESSAI.length });
  assert.deepEqual(fichiersDe(join(racine, 'dist')), [...SITE_ESSAI, 'blog/index.html'].sort());
  assert.equal(readFileSync(join(racine, 'dist', 'index.html'), 'utf8'), '<nav>\r\n  <a href="#livres">Livres</a>\r\n  <a href="/blog/">Blog</a>\r\n</nav>\r\n');
  assert.equal(readFileSync(join(racine, 'dist', 'robots.txt'), 'utf8'), 'contenu de robots.txt');
  assert.deepEqual(lignes, ['Cache de fabrication : vide', 'Fabrication : 0 articles, 1 page, 0 photos (0 Ko téléchargés)']);
  assert.ok(existsSync(join(racine, 'node_modules', '.cache', 'dada-blog', 'temoin.json')));
});
