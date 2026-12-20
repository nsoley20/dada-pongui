import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RACINE } from './construire.mjs';

const TYPES = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.woff2', 'font/woff2'],
  ['.html', 'text/html; charset=utf-8'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
]);

const dans = (parent, enfant) => {
  const relatif = relative(parent, enfant);
  return relatif === '' || (relatif !== '..' && !relatif.startsWith(`..${sep}`) && !isAbsolute(relatif));
};

function fichierDemande(racine, url) {
  let chemin;
  try {
    chemin = decodeURIComponent(new URL(url, 'http://127.0.0.1').pathname);
  } catch {
    return { erreur: 400 };
  }
  const relatif = chemin.replace(/^\/+/, '');
  let cible = resolve(racine, relatif || 'index.html');
  if (!dans(racine, cible)) return { erreur: 404 };
  if (existsSync(cible) && statSync(cible).isDirectory()) cible = join(cible, 'index.html');
  else if (!existsSync(cible) && chemin.endsWith('/')) cible = join(cible, 'index.html');
  if (!existsSync(cible)) return { erreur: 404 };
  const reel = realpathSync(cible);
  if (!dans(racine, reel) || !statSync(reel).isFile()) return { erreur: 404 };
  return { chemin: reel };
}

export function creerServeur({ sortie = join(RACINE, 'dist') } = {}) {
  if (!existsSync(sortie) || !statSync(sortie).isDirectory()) {
    throw new Error(`Le site fabriqué manque : ${sortie}. Lancez npm run essai ou npm run construire.`);
  }
  const racine = realpathSync(sortie);
  return createServer((requete, reponse) => {
    if (requete.method !== 'GET' && requete.method !== 'HEAD') {
      reponse.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      reponse.end('Méthode refusée.');
      return;
    }
    const resultat = fichierDemande(racine, requete.url);
    if (resultat.erreur) {
      const message = resultat.erreur === 400 ? 'Adresse incorrecte.' : 'Fichier introuvable.';
      reponse.writeHead(resultat.erreur, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
      reponse.end(requete.method === 'HEAD' ? undefined : message);
      return;
    }
    const type = TYPES.get(extname(resultat.chemin).toLowerCase()) ?? 'application/octet-stream';
    reponse.writeHead(200, {
      'Content-Length': statSync(resultat.chemin).size,
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (requete.method === 'HEAD') {
      reponse.end();
      return;
    }
    const flux = createReadStream(resultat.chemin);
    flux.on('error', (erreur) => {
      console.error(`Lecture impossible (${resultat.chemin}) : ${erreur.message}`);
      if (!reponse.headersSent) {
        reponse.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        reponse.end('Erreur de lecture.');
      } else {
        reponse.destroy();
      }
    });
    flux.pipe(reponse);
  });
}

export function servir({ sortie = join(RACINE, 'dist'), port = 8768, journal = console.log } = {}) {
  const serveur = creerServeur({ sortie });
  serveur.listen(port, '127.0.0.1', () => journal(`Site local : http://127.0.0.1:${port}`));
  return serveur;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    servir();
  } catch (erreur) {
    console.error(erreur.message);
    process.exitCode = 1;
  }
}
