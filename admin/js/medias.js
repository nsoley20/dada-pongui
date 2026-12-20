// Liens vidéo et audio : reconnaissance locale (même code que le serveur), titre et vignette via l'API.
import { reconnaitreVideo, reconnaitreAudio, NOM_DES_SOURCES } from '../../partage/medias.js';
import { api } from './api.js';

export { NOM_DES_SOURCES };

export const MESSAGES_INCONNU = {
  video: 'Ce lien n’est pas reconnu. Collez un lien YouTube ou Facebook.',
  audio: 'Ce lien n’est pas reconnu. Collez un lien SoundCloud, YouTube ou Facebook.',
};

// type : 'video' ou 'audio'. Renvoie { source, url, id? } ou null.
export function reconnaitre(type, adresse) {
  return (type === 'audio' ? reconnaitreAudio : reconnaitreVideo)(adresse);
}

// Titre et vignette (null si le service n'en donne pas, comme Facebook).
export async function infosDuLien(url) {
  return api(`/api/admin/media?url=${encodeURIComponent(url)}`);
}
