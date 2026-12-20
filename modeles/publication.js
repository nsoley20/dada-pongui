// Les publications rapides (« Quoi de neuf, Dada ? ») : titre tiré du texte, et carte de publication.
// La carte montre l’en-tête, le texte (sur un fond de couleur s’il est court), la mosaïque des photos,
// le média et la parole. Rien n’est posé sur une photo : le nombre de photos en plus est écrit dessous.
import { echapper, lienSur } from '../partage/morceaux.js';
import { blocEnHtml } from './blocs.js';
import { baliseDate, imagePhoto, rogner } from './commun.js';

export const LONGUEUR_TITRE = 80;
export const LONGUEUR_FOND = 200;
const LONGUEUR_EXTRAIT = 500;
const MONOGRAMME = '<img src="/assets/charte/dp-monogramme-blanc.svg" alt="" width="29" height="30">';

export const estPublication = (contenu) => contenu?.genre === 'publication';

// Coupe sur un mot quand c’est possible, et ajoute « … ».
export function couper(texte, max) {
  const car = Array.from(texte);
  if (car.length <= max) return texte;
  let coupe = car.slice(0, max).join('');
  if (car[max] !== ' ') {
    const espace = coupe.lastIndexOf(' ');
    if (espace > max - 25) coupe = coupe.slice(0, espace);
  }
  return `${coupe.replace(/[\s,;:.!?…·–—-]+$/u, '')}…`;
}

// La première phrase du texte, coupée à 80 caractères avec « … ».
export function titreDePublication(contenu) {
  const texte = rogner(contenu?.texte).replace(/\s+/g, ' ');
  if (!texte) return 'Publication';
  const phrase = /^.*?(?:[.!?…]+(?=\s|$)|$)/u.exec(texte)[0].trim() || texte;
  return couper(phrase, LONGUEUR_TITRE);
}

// Le titre d’un contenu publié : celui de l’article, ou la première phrase d’une publication.
export const titreDeContenu = (contenu) => (estPublication(contenu) ? titreDePublication(contenu) : rogner(contenu?.titre));

// Les photos d’une publication que la liste des photos connaît.
export function photosDePublication(contenu, photos) {
  return (Array.isArray(contenu?.photos) ? contenu.photos : [])
    .map((p) => ({ ...p, fichier: photos?.get(p?.photo) }))
    .filter((p) => p.fichier);
}

// « A », « A et B », « A, B et C ».
function liste(noms) {
  if (noms.length <= 1) return noms.join('');
  return `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}`;
}

function fondDe(c, nombrePhotos) {
  const texte = rogner(c.texte);
  const ok = (c.fond === 'bleu' || c.fond === 'or') && texte && Array.from(texte).length <= LONGUEUR_FOND && nombrePhotos === 0 && !c.media?.url;
  return ok ? c.fond : null;
}

// Le texte : des paragraphes, les adresses web deviennent des liens.
function texteEnHtml(texte) {
  const lier = (ligne) => ligne.split(/(https?:\/\/[^\s<>"]+)/g).map((m, i) => {
    if (i % 2 === 0) return echapper(m);
    const fin = /[.,;:!?)»…]+$/.exec(m)?.[0] ?? '';
    const adresse = fin ? m.slice(0, -fin.length) : m;
    const href = lienSur(adresse);
    return (href ? `<a href="${echapper(href)}">${echapper(adresse)}</a>` : echapper(adresse)) + echapper(fin);
  }).join('');
  return rogner(texte).split(/\r?\n\s*\r?\n/).map((p) => `<p>${p.split(/\r?\n/).map(lier).join('<br>')}</p>`).join('');
}

function mosaique(vues, sizes) {
  const n = Math.min(vues.length, 3);
  const figures = vues.slice(0, n).map((p) => `<figure>${imagePhoto(p.fichier, { sizes, alt: rogner(p.description) })}</figure>`);
  return `<div class="mosaique m${n}">${figures.join('')}</div>`;
}

function galerie(vues) {
  const lignes = vues.map((p) => {
    const legende = rogner(p.legende);
    return `    <li><figure>${imagePhoto(p.fichier, { sizes: '(min-width: 900px) 30rem, 100vw', alt: rogner(p.description) })}${legende ? `<figcaption>${echapper(legende)}</figcaption>` : ''}</figure></li>`;
  });
  return [
    '<section class="galerie" id="galerie" aria-labelledby="galerie-titre">',
    '  <h2 class="capitales" id="galerie-titre">Toutes les photos</h2>',
    '  <ul>',
    ...lignes,
    '  </ul>',
    '</section>',
  ].join('\n');
}

// mode « liste » : la carte dans /blog/ ; mode « page » : la carte de la page de la publication.
export function carteDePublication({ article, photos, vignettes = new Map(), site, mode = 'liste' }) {
  const c = article.contenu;
  const adresse = `/blog/${article.adresse}/`;
  const vues = photosDePublication(c, photos);
  const fond = fondDe(c, vues.length);
  const noms = (Array.isArray(c.personnes) ? c.personnes : []).map(rogner).filter(Boolean);
  const lieu = rogner(c.lieu);
  const texteBrut = rogner(c.texte);
  const enListe = mode === 'liste';
  const court = enListe && Array.from(texteBrut).length > LONGUEUR_EXTRAIT;
  const texte = court ? couper(texteBrut, LONGUEUR_EXTRAIT) : texteBrut;
  const date = baliseDate(article.publie_le ?? new Date());
  const lienDate = enListe ? `<a href="${echapper(adresse)}">${date}</a>` : date;
  const url = site.adresse + adresse;
  const titre = titreDePublication(c);
  const lignes = [
    `<${enListe ? 'article' : 'div'} class="post">`,
    '  <div class="auteur">',
    `    <span class="av">${MONOGRAMME}</span>`,
    `    <div><strong>Dada Pongui${noms.length ? ` <span class="avec">avec ${liste(noms.map((n) => `<b>${echapper(n)}</b>`))}</span>` : ''}</strong>`,
    `    <small>${lienDate}${lieu ? ` · ${echapper(lieu)}` : ''}</small></div>`,
    '  </div>',
    texteBrut && `  <div class="txt${fond ? ` fond-${fond}` : ''}">${texteEnHtml(texte)}${court ? ` <p><a href="${echapper(adresse)}">Lire la suite</a></p>` : ''}</div>`,
    vues.length > 0 && `  ${mosaique(vues, vues.length === 1 ? '(min-width: 900px) 44rem, 100vw' : '(min-width: 900px) 30rem, 66vw')}`,
    vues.length > 3 && `  <p class="encore">${vues.length} photos · <a href="${enListe ? echapper(adresse) : ''}#galerie">voir la galerie</a></p>`,
    c.media?.url && `  <div class="pub-media">${blocEnHtml({ type: c.media.type, url: c.media.url, titre: c.media.titre }, { vignettes })}</div>`,
    rogner(c.parole?.texte) && `  <div class="pub-parole">${blocEnHtml({ type: 'parole', texte: c.parole.texte, reference: c.parole.reference })}</div>`,
    enListe && [
      '  <div class="bas">',
      `    <a href="${echapper(adresse)}#commentaires">Commenter</a>`,
      `    <a href="${echapper(`https://wa.me/?text=${encodeURIComponent(`${titre} ${url}`)}`)}">Partager sur WhatsApp</a>`,
      `    <a href="${echapper(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`)}">Facebook</a>`,
      '  </div>',
    ].join('\n'),
    `</${enListe ? 'article' : 'div'}>`,
  ];
  const carte = lignes.filter(Boolean).join('\n');
  const complete = mode === 'page' && (vues.length > 3 || vues.some((p) => rogner(p.legende)));
  return complete ? `${carte}\n${galerie(vues)}` : carte;
}

// Pour une liste ou l’accueil : la photo qui représente la publication.
export const premierePhoto = (contenu, photos) => photosDePublication(contenu, photos)[0]?.fichier ?? null;
