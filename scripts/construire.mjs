// La fabrication du site, lancée à chaque déploiement Vercel (npm run construire).
// Elle recopie le site suivi par Git dans dist/ et fabrique les pages du blog depuis Neon.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { lireContenuPublie } from '../api/_lib/contenu.js';
import { reconnaitreVideo, vignettesYoutube } from '../partage/medias.js';
import { accueilAvecBlog, sectionAccueil } from '../modeles/accueil.js';
import { pageArticle } from '../modeles/article.js';
import { cheminsPhoto } from '../modeles/commun.js';
import { pagesDeListe } from '../modeles/liste.js';

export const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const A_COPIER = ['index.html', 'robots.txt', 'assets', 'admin', 'partage'];

const estUnFichier = (chemin) => {
  try {
    return statSync(chemin).isFile();
  } catch {
    return false;
  }
};

function estDans(parent, enfant) {
  const cheminRelatif = relative(parent, enfant);
  return cheminRelatif === '' || (cheminRelatif !== '..' && !cheminRelatif.startsWith(`..${sep}`) && !isAbsolute(cheminRelatif));
}

function verifierSortie(racine, sortie) {
  const projet = realpathSync(racine);
  const cible = resolve(sortie);
  const temp = realpathSync(tmpdir());
  if (cible === projet || estDans(cible, projet)) {
    throw new Error('La sortie de fabrication ne peut pas être la racine du site ni un de ses dossiers parents.');
  }
  if (cible.split(/[\\/]/).at(-1)?.toLowerCase() !== 'dist') {
    throw new Error('La sortie de fabrication doit être un dossier nommé dist.');
  }
  const parent = existsSync(dirname(cible)) ? realpathSync(dirname(cible)) : resolve(dirname(cible));
  const destinationReelle = existsSync(cible) ? realpathSync(cible) : join(parent, cible.split(/[\\/]/).at(-1));
  if (!estDans(projet, destinationReelle) && !estDans(temp, destinationReelle)) {
    throw new Error('La sortie de fabrication doit rester dans le site ou dans le dossier temporaire du système.');
  }
  if (estDans(destinationReelle, projet)) {
    throw new Error('La sortie de fabrication ne peut pas contenir la racine du site.');
  }
  return cible;
}

const cleCache = (url) => createHash('sha256').update(url).digest('hex');

async function telechargerAvecCache(url, cle, octetsRecus = () => {}, dossierCache = join(RACINE, 'node_modules', '.cache', 'dada-blog')) {
  const chemin = join(dossierCache, cle);
  try {
    return readFileSync(chemin);
  } catch {
    // Le cache est facultatif : une lecture manquée déclenche un téléchargement.
  }
  const controleur = new AbortController();
  const minuterie = setTimeout(() => controleur.abort(), 20_000);
  let reponse;
  try {
    reponse = await fetch(url, { signal: controleur.signal });
  } finally {
    clearTimeout(minuterie);
  }
  if (!reponse.ok) throw new Error(`Téléchargement impossible (${reponse.status}) : ${url}`);
  const type = reponse.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (!type?.startsWith('image/')) throw new Error(`Le fichier téléchargé n’est pas une image : ${url}`);
  const contenu = Buffer.from(await reponse.arrayBuffer());
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, contenu);
  octetsRecus(contenu.length);
  return contenu;
}

function ecrire(sortie, relatif, contenu) {
  const cible = resolve(sortie, relatif);
  if (!estDans(resolve(sortie), cible) || cible === resolve(sortie)) {
    throw new Error(`Chemin de sortie invalide : ${relatif}`);
  }
  mkdirSync(dirname(cible), { recursive: true });
  writeFileSync(cible, contenu);
}

function photosDansSortie(sortie, photos, contenuParUrl) {
  const liste = [];
  for (const photo of photos) {
    const chemin = cheminsPhoto(photo);
    for (const [url, fichier] of [[photo.url_grande, chemin.grande], [photo.url_petite, chemin.petite]]) {
      const donnees = contenuParUrl.get(url);
      if (!donnees) throw new Error(`Photo ${photo.id} : une image téléchargée manque.`);
      ecrire(sortie, fichier.slice(1), donnees);
    }
    liste.push(photo.id);
  }
  return liste.length;
}

async function recupererPhotos(photos, telecharger, octetsRecus) {
  const contenus = new Map();
  for (const photo of photos) {
    for (const url of [photo.url_grande, photo.url_petite]) {
      try {
        contenus.set(url, await telecharger(url, cleCache(url), octetsRecus));
      } catch (erreur) {
        const detail = erreur instanceof Error ? erreur.message : String(erreur);
        throw new Error(`Photo ${photo.id} : ${detail}`, { cause: erreur });
      }
    }
  }
  return contenus;
}

async function recupererVignettes(sortie, articles, telecharger, octetsRecus) {
  const ids = new Set();
  for (const article of articles) {
    for (const bloc of article.contenu?.blocs ?? []) {
      const video = bloc?.type === 'video' ? reconnaitreVideo(bloc.url) : null;
      if (video?.source === 'youtube') ids.add(video.id);
    }
  }
  const vignettes = new Map();
  for (const id of ids) {
    const possibilites = vignettesYoutube(id);
    for (const vignette of possibilites) {
      let donnees;
      try {
        donnees = await telecharger(vignette.url, cleCache(vignette.url), octetsRecus);
      } catch {
        continue;
      }
      const chemin = `blog/medias/youtube-${id}.jpg`;
      ecrire(sortie, chemin, donnees);
      vignettes.set(`youtube:${id}`, { chemin: `/${chemin}`, largeur: vignette.largeur, hauteur: vignette.hauteur });
      break;
    }
  }
  return vignettes;
}

// Une entrée et tout ce qu’elle contient, en chemins relatifs avec « / » (rien si elle manque)
const parcourir = (racine, relatif) => {
  let infos;
  try {
    infos = statSync(join(racine, relatif));
  } catch {
    return [];
  }
  if (infos.isFile()) return [relatif];
  if (!infos.isDirectory()) return [];
  return readdirSync(join(racine, relatif)).flatMap((nom) => parcourir(racine, `${relatif}/${nom}`));
};

// Les fichiers à recopier : ceux que git suit ou suivrait (les listes de fichiers suivis font foi).
// Sans git (un envoi sans dépôt), ou si la liste est vide, le parcours des entrées de A_COPIER.
export function fichiersDuSite(racine = RACINE) {
  let liste = [];
  try {
    const sortie = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...A_COPIER], {
      cwd: racine,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    liste = sortie.split('\0').filter((f) => f && estUnFichier(join(racine, f)));
  } catch {
    liste = [];
  }
  if (liste.length === 0) liste = A_COPIER.flatMap((entree) => parcourir(racine, entree));
  return [...new Set(liste)].sort();
}

export async function construire({
  racine = RACINE,
  sortie = join(racine, 'dist'),
  cache = join(racine, 'node_modules', '.cache', 'dada-blog'),
  lireContenu = null,
  telecharger = (url, cle, octetsRecus) => telechargerAvecCache(url, cle, octetsRecus, cache),
  site = { adresse: process.env.ADRESSE_SITE || 'https://dada-pongui.vercel.app', annee: new Date().getFullYear() },
  journal = console.log,
} = {}) {
  sortie = verifierSortie(racine, sortie);
  // 1. Lire le contenu avant de remplacer la sortie : une erreur de base ne laisse pas un site vide.
  let contenu;
  if (lireContenu) {
    contenu = await lireContenu();
  } else if (process.env.DATABASE_URL) {
    contenu = await lireContenuPublie();
  } else {
    journal('DATABASE_URL manque : blog généré sans articles, en attendant le raccordement à Neon.');
    contenu = { maintenant: new Date(), articles: [], commentaires: [], photos: [] };
  }
  const { maintenant, articles, commentaires, photos } = contenu;

  // 2. Le site recopié ; l’accueil passe par ses repères.
  rmSync(sortie, { recursive: true, force: true });
  mkdirSync(sortie, { recursive: true });
  const fichiers = fichiersDuSite(racine);
  for (const fichier of fichiers) {
    if (fichier === 'index.html') continue;
    const cible = join(sortie, fichier);
    mkdirSync(dirname(cible), { recursive: true });
    copyFileSync(join(racine, fichier), cible);
  }

  // 3. Le témoin du cache : il dit si node_modules/.cache survit d’un déploiement à l’autre.
  const temoin = join(cache, 'temoin.json');
  let derniere = null;
  try {
    derniere = JSON.parse(readFileSync(temoin, 'utf8')).derniere ?? null;
  } catch {
    derniere = null;
  }
  journal(derniere ? `Cache de fabrication : trouvé (dernière fabrication ${derniere})` : 'Cache de fabrication : vide');

  // 4. Les photos sont indispensables ; les vignettes de vidéo restent facultatives.
  let octets = 0;
  const octetsRecus = (nombre) => { octets += nombre; };
  const telecharges = await recupererPhotos(photos, telecharger, octetsRecus);
  photosDansSortie(sortie, photos, telecharges);
  const vignettes = await recupererVignettes(sortie, articles, telecharger, octetsRecus);
  const photosParId = new Map(photos.map((photo) => [photo.id, photo]));

  // 5. Pages d’articles, liste paginée et accueil.
  const parArticle = new Map();
  for (const commentaire of commentaires) {
    const liste = parArticle.get(commentaire.article_id) ?? [];
    liste.push(commentaire);
    parArticle.set(commentaire.article_id, liste);
  }
  for (const [i, article] of articles.entries()) {
    const html = pageArticle({
      article,
      commentaires: parArticle.get(article.id) ?? [],
      precedent: articles[i + 1] ?? null,
      photos: photosParId,
      vignettes,
      site,
    });
    ecrire(sortie, `blog/${article.adresse}/index.html`, html);
  }
  const pages = pagesDeListe({ articles, photos: photosParId, site });
  for (const page of pages) ecrire(sortie, page.chemin, page.html);
  const index = readFileSync(join(racine, 'index.html'), 'utf8');
  const section = sectionAccueil({ articles: articles.slice(0, 3), photos: photosParId });
  ecrire(sortie, 'index.html', accueilAvecBlog(index, section));

  // 6. Les déploiements de production marquent le contenu qu’ils ont effectivement fabriqué.
  if (process.env.VERCEL_ENV === 'production' && process.env.DATABASE_URL) {
    const { requete } = await import('../api/_lib/base.js');
    await requete('update site set construit_jusqu_a = $1::timestamptz where id = 1', [maintenant]);
    // Un changement arrivé pendant la fabrication n’est pas dans ce site : on relance nous-mêmes.
    const [{ modifie }] = await requete('select coalesce(contenu_modifie_le > $1::timestamptz, false) as modifie from site where id = 1', [maintenant]);
    if (modifie) {
      const { demanderFabrication } = await import('../api/_lib/fabrication.js');
      journal(`Nouvelle fabrication demandée : ${(await demanderFabrication()).fabrication}`);
    }
  }

  mkdirSync(cache, { recursive: true });
  writeFileSync(temoin, `${JSON.stringify({ derniere: new Date().toISOString() })}\n`);
  const pluriel = (nombre, singulier) => `${nombre} ${singulier}${nombre === 1 ? '' : 's'}`;
  journal(`Fabrication : ${pluriel(articles.length, 'article')}, ${pluriel(pages.length, 'page')}, ${pluriel(photos.length, 'photo')} (${Math.round(octets / 1024)} Ko téléchargés)`);
  return { fichiers: fichiers.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  construire().catch((erreur) => {
    console.error(erreur.message);
    process.exit(1);
  });
}
