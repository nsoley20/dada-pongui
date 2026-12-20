// Rendu des blocs d’un article en HTML : tout est échappé, et un bloc vide,
// non reconnu ou d’un type inconnu ne donne rien.
import { echapper, morceauxEnHtml, texteDesMorceaux } from '../partage/morceaux.js';
import { reconnaitreVideo, reconnaitreAudio, adresseDuLecteur, NOM_DES_SOURCES } from '../partage/medias.js';
import { imagePhoto, rogner } from './commun.js';

// Les guillemets qu’elle aurait tapés autour d’une parole, et les espaces autour.
const GUILLEMETS_AUX_BOUTS = /^[\s«»"“”]+|[\s«»"“”]+$/g;
const MONOGRAMME = '<img src="/assets/charte/dp-monogramme-blanc.svg" alt="" width="29" height="30">';

function paragraphe(bloc) {
  if (!rogner(texteDesMorceaux(bloc.morceaux))) return '';
  return `<p>${morceauxEnHtml(bloc.morceaux)}</p>`;
}

function intertitre(bloc) {
  const texte = rogner(bloc.texte);
  return texte ? `<h2>${echapper(texte)}</h2>` : '';
}

function parole(bloc) {
  const texte = rogner(bloc.texte).replace(GUILLEMETS_AUX_BOUTS, '');
  if (!texte) return '';
  const reference = rogner(bloc.reference);
  const ref = reference ? `<p class="capitales">${echapper(reference)}</p>` : '';
  return `<blockquote class="parole"><p class="texte">«&nbsp;${echapper(texte)}&nbsp;»</p><div class="pied-carte">${ref}${MONOGRAMME}</div></blockquote>`;
}

function photo(bloc, photos) {
  const p = photos?.get(bloc.photo);
  if (!p) return '';
  const legende = rogner(bloc.legende);
  const image = imagePhoto(p, { sizes: '(min-width: 820px) 736px, 90vw', alt: rogner(bloc.description) });
  return `<figure class="photo">${image}${legende ? `<figcaption>${echapper(legende)}</figcaption>` : ''}</figure>`;
}

function video(bloc, vignettes) {
  const media = reconnaitreVideo(bloc.url);
  if (!media) return '';
  const source = echapper(NOM_DES_SOURCES[media.source]);
  const titre = rogner(bloc.titre);
  const v = media.source === 'youtube' ? vignettes?.get(`youtube:${media.id}`) : null;
  const image = v
    ? `<img src="${echapper(v.chemin)}" alt="" width="${echapper(v.largeur)}" height="${echapper(v.hauteur)}" loading="lazy" decoding="async">`
    : `<span class="capitales">Vidéo · ${source}</span>`;
  return `<div class="video" data-lecteur="${echapper(adresseDuLecteur(media))}" data-titre="${echapper(titre || 'Vidéo')}">`
    + `<div class="image">${image}</div>`
    + `<div class="bas"><p><span class="capitales">Vidéo · ${source}</span>${echapper(titre)}</p><a class="btn" href="${echapper(media.url)}">Lire la vidéo</a></div></div>`;
}

function audio(bloc) {
  const media = reconnaitreAudio(bloc.url);
  if (!media) return '';
  const titre = rogner(bloc.titre);
  return `<div class="audio" data-lecteur="${echapper(adresseDuLecteur(media))}" data-source="${echapper(media.source)}" data-titre="${echapper(titre || 'Enregistrement')}">`
    + `<a class="btn" href="${echapper(media.url)}">Écouter</a>`
    + `<p><span class="capitales">Audio · ${echapper(NOM_DES_SOURCES[media.source])}</span>${echapper(titre)}</p></div>`;
}

export function blocEnHtml(bloc, { photos, vignettes } = {}) {
  switch (bloc?.type) {
    case 'paragraphe': return paragraphe(bloc);
    case 'intertitre': return intertitre(bloc);
    case 'parole': return parole(bloc);
    case 'photo': return photo(bloc, photos);
    case 'video': return video(bloc, vignettes);
    case 'audio': return audio(bloc);
    default: return '';
  }
}

export function corpsEnHtml(blocs, ctx) {
  return (Array.isArray(blocs) ? blocs : []).map((bloc) => blocEnHtml(bloc, ctx)).filter(Boolean).join('\n');
}
