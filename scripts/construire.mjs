// La fabrication du site, lancée à chaque déploiement Vercel (npm run construire).
// Elle recopie le site dans dist/ : l’accueil (passé par les repères du blog), ses fichiers, le
// back office et les modules partagés, sans rien de ce qu’ignorent les listes de fichiers suivis.
// Plus tard, elle lira aussi Neon (articles en ligne, commentaires approuvés) pour écrire les
// pages du blog et la section « Le blog » de l’accueil.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { accueilAvecBlog } from '../modeles/accueil.js';

export const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const A_COPIER = ['index.html', 'robots.txt', 'assets', 'admin', 'partage'];

const estUnFichier = (chemin) => {
  try {
    return statSync(chemin).isFile();
  } catch {
    return false;
  }
};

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
  journal = console.log,
} = {}) {
  // 1. Le site recopié ; l’accueil passe par ses repères (sans article pour l’instant)
  rmSync(sortie, { recursive: true, force: true });
  mkdirSync(sortie, { recursive: true });
  const fichiers = fichiersDuSite(racine);
  for (const fichier of fichiers) {
    const cible = join(sortie, fichier);
    mkdirSync(dirname(cible), { recursive: true });
    if (fichier === 'index.html') {
      writeFileSync(cible, accueilAvecBlog(readFileSync(join(racine, fichier), 'utf8'), ''), 'utf8');
    } else {
      copyFileSync(join(racine, fichier), cible);
    }
  }

  // 2. Le témoin du cache : il dit si node_modules/.cache survit d’un déploiement à l’autre
  const temoin = join(cache, 'temoin.json');
  let derniere = null;
  try {
    derniere = JSON.parse(readFileSync(temoin, 'utf8')).derniere ?? null;
  } catch {
    derniere = null;
  }
  journal(derniere ? `Cache de fabrication : trouvé (dernière fabrication ${derniere})` : 'Cache de fabrication : vide');
  mkdirSync(cache, { recursive: true });
  writeFileSync(temoin, `${JSON.stringify({ derniere: new Date().toISOString() })}\n`);

  // 3. Les étapes du blog viendront ici : lire Neon, récupérer photos et vignettes, écrire les pages

  journal(`Fabrication : site recopié (${fichiers.length} fichiers)`);
  return { fichiers: fichiers.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  construire().catch((erreur) => {
    console.error(erreur.message);
    process.exit(1);
  });
}
