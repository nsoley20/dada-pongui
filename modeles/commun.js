// Gabarits communs du blog : dates à l’heure de Libreville, images des photos
// et document complet (tête, barre, menu, pied de page).
import { echapper } from '../partage/morceaux.js';

// Site de test : à passer à `true` au lancement, en même temps que `vercel.json`
// (son en-tête X-Robots-Tag), pour que les moteurs de recherche indexent le blog.
export const INDEXER = false;

const JOUR_A_LIBREVILLE = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Libreville', year: 'numeric', month: 'numeric', day: 'numeric',
});
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const IMAGE_PAR_DEFAUT = '/assets/charte/dada-face.jpg';

// Année, mois et jour d’une date (Date ou chaîne ISO), à l’heure de Libreville.
function jour(date) {
  const p = {};
  for (const { type, value } of JOUR_A_LIBREVILLE.formatToParts(new Date(date))) p[type] = Number(value);
  return { annee: p.year, mois: p.month, jour: p.day };
}

const deux = (n) => String(n).padStart(2, '0');

export function dateIso(date) {
  const j = jour(date);
  return `${String(j.annee).padStart(4, '0')}-${deux(j.mois)}-${deux(j.jour)}`;
}

export function dateLongue(date) {
  const j = jour(date);
  return `${j.jour === 1 ? '1er' : j.jour} ${MOIS[j.mois - 1]} ${j.annee}`;
}

export function baliseDate(date) {
  return `<time datetime="${dateIso(date)}">${dateLongue(date)}</time>`;
}

export function minutesTexte(n) {
  return `${n} min de lecture`;
}

export function rogner(texte) {
  return String(texte ?? '').trim();
}

export function cheminsPhoto(photo) {
  const chemin = String(photo.url_grande ?? '').split(/[?#]/)[0];
  const ext = /\.jpe?g$/i.test(chemin) ? 'jpg' : 'webp';
  return { petite: `/blog/photos/${photo.id}-800.${ext}`, grande: `/blog/photos/${photo.id}-1600.${ext}` };
}

export function imagePhoto(photo, { sizes, alt = '', chargement = 'lazy', priorite = null, classe = null } = {}) {
  const { petite, grande } = cheminsPhoto(photo);
  const largeurPetite = Math.round(photo.largeur * Math.min(1, 800 / Math.max(photo.largeur, photo.hauteur)));
  const attributs = [
    `src="${echapper(petite)}"`,
    `srcset="${echapper(`${petite} ${largeurPetite}w, ${grande} ${photo.largeur}w`)}"`,
    sizes ? `sizes="${echapper(sizes)}"` : null,
    `width="${echapper(photo.largeur)}"`,
    `height="${echapper(photo.hauteur)}"`,
    `alt="${echapper(alt)}"`,
    'decoding="async"',
    priorite === 'high' ? 'fetchpriority="high"' : `loading="${echapper(chargement)}"`,
    classe ? `class="${echapper(classe)}"` : null,
  ];
  return `<img ${attributs.filter(Boolean).join(' ')}>`;
}

// La photo de couverture d’un contenu, si la liste des photos la connaît.
export function couvertureConnue(contenu, photos) {
  const id = contenu?.couverture?.photo;
  return (id && photos?.get(id)) || null;
}

const RONDE = '<div class="progression" aria-hidden="true" hidden><svg viewBox="-9 -6 18 12"><ellipse class="fond" rx="8" ry="5.4"/><path d="M-8 0a8 5.4 0 1 0 16 0a8 5.4 0 1 0-16 0ZM2.64-3.77A4.6 2.7-55 1 0-2.64 3.77A4.6 2.7-55 1 0 2.64-3.77Z" fill-rule="evenodd"/></svg></div>';

export function documentHtml({
  titre, description, chemin, image = null, genre = 'website', version = null, site, progression = false, corps,
}) {
  const adresse = echapper(site.adresse + chemin);
  const resume = rogner(description);
  const lignes = [
    '<!DOCTYPE html>',
    '<html lang="fr">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${echapper(titre)}</title>`,
    resume && `<meta name="description" content="${echapper(resume)}">`,
    !INDEXER && '<meta name="robots" content="noindex, nofollow">',
    '<meta name="theme-color" content="#15255D">',
    '<link rel="icon" href="/assets/charte/dp-favicon.svg" type="image/svg+xml">',
    `<link rel="canonical" href="${adresse}">`,
    `<meta property="og:type" content="${echapper(genre)}">`,
    '<meta property="og:locale" content="fr_FR">',
    '<meta property="og:site_name" content="Dada Pongui Ministries">',
    `<meta property="og:title" content="${echapper(titre)}">`,
    resume && `<meta property="og:description" content="${echapper(resume)}">`,
    `<meta property="og:url" content="${adresse}">`,
    `<meta property="og:image" content="${echapper(site.adresse + (image || IMAGE_PAR_DEFAUT))}">`,
    version && `<meta name="version" content="${echapper(version)}">`,
    '<link rel="stylesheet" href="/assets/polices/polices.css">',
    '<link rel="stylesheet" href="/assets/blog/blog.css">',
    '<script type="module" src="/assets/blog/blog.js"></script>',
    '</head>',
    '<body>',
    '<a class="evitement" href="#contenu">Aller au contenu</a>',
    '<header class="barre">',
    '  <a class="barre-nom" href="/" aria-label="Dada Pongui, retour à l’accueil"><img src="/assets/charte/dp-monogramme-blanc.svg" alt="" width="35" height="36"></a>',
    '  <nav class="nav capitales" aria-label="Navigation">',
    '    <a href="/#dada">Dada</a>',
    '    <a href="/#formation">Formation des chantres</a>',
    '    <a href="/#livres">Livres</a>',
    '    <a href="/blog/" aria-current="page">Blog</a>',
    '  </nav>',
    '  <a class="btn" href="/#inviter">Inviter Dada</a>',
    '  <button class="menu-btn" type="button" popovertarget="menu" aria-controls="menu">Menu</button>',
    progression && `  ${RONDE}`,
    '</header>',
    '<nav id="menu" popover aria-label="Menu">',
    '  <button class="menu-btn fermer" type="button" popovertarget="menu" popovertargetaction="hide">Fermer</button>',
    '  <ul>',
    '    <li><a href="/#dada">Dada</a></li>',
    '    <li><a href="/#formation">Formation des chantres</a></li>',
    '    <li><a href="/#livres">Livres</a></li>',
    '    <li><a href="/blog/" aria-current="page">Blog</a></li>',
    '  </ul>',
    '  <a class="btn" href="/#inviter">Inviter Dada</a>',
    '</nav>',
    '<main id="contenu">',
    corps,
    '</main>',
    '<footer class="pied">',
    '  <a class="pied-logo" href="/" aria-label="Dada Pongui, retour à l’accueil"><img src="/assets/charte/dp-logo-blanc.svg" alt="" width="105" height="124"></a>',
    '  <p class="pied-devise">«&nbsp;Par <span class="lui">Lui</span>,<br>pour <span class="lui">Lui</span>,<br>et en <span class="lui">Lui</span>.&nbsp;»</p>',
    '  <div class="pied-bas">',
    '    <p>Dada Pongui Ministries · Libreville, Gabon</p>',
    '    <nav class="capitales" aria-label="Pied de page">',
    '      <a href="/#dada">Dada</a>',
    '      <a href="/#formation">Formation des chantres</a>',
    '      <a href="/#livres">Livres</a>',
    '      <a href="/blog/">Blog</a>',
    '      <a href="/#inviter">Inviter Dada</a>',
    '    </nav>',
    `    <p>© ${echapper(site.annee)}</p>`,
    '  </div>',
    '</footer>',
    '</body>',
    '</html>',
  ];
  return lignes.filter(Boolean).join('\n') + '\n';
}
