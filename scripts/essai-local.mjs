import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { requete } from '../api/_lib/base.js';
import { lireContenuPublie } from '../api/_lib/contenu.js';
import { PHOTOS_ESSAI, SITE_ESSAI, articlesEssai, commentairesEssai } from '../tests/aide/exemples.js';
import { construire, RACINE } from './construire.mjs';
import { baseEssai } from '../tests/aide/base.js';

async function peupler() {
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
}

async function telechargerEssai(url, _cle, octetsRecus) {
  if (!url.startsWith('https://essai.invalid/photos/')) {
    throw new Error('Les vignettes vidéo ne sont pas téléchargées pendant l’essai local.');
  }
  const repertoire = join(RACINE, 'assets');
  const fichier = url.includes('/a-')
    ? join(repertoire, 'img', 'cover-regard.webp')
    : url.includes('/b-')
      ? join(repertoire, 'charte', 'dada-debout-face-1200.webp')
      : join(repertoire, 'img', 'portrait-studio.jpg');
  const contenu = readFileSync(fichier);
  octetsRecus(contenu.length);
  return contenu;
}

export async function essaiLocal() {
  const db = await baseEssai();
  try {
    await peupler();
    return await construire({ site: SITE_ESSAI, lireContenu: () => lireContenuPublie({ quand: new Date('2027-12-31T00:00:00Z') }), // les exemples sont datés de 2027
    telecharger: telechargerEssai });
  } finally {
    await db.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  essaiLocal().catch((erreur) => {
    console.error(erreur.message);
    process.exitCode = 1;
  });
}
