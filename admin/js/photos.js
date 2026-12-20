// Photos : réduction dans le navigateur (1600 et 800 px, WebP ou JPEG), puis envoi avec progression.
import { ErreurApi, PAGE_CONNEXION, MESSAGE_RESEAU } from './api.js';

export const COTES = [1600, 800];
export const QUALITE_WEBP = 0.82;
export const QUALITE_JPEG = 0.85;
export const LIMITE_OCTETS = 4 * 1000 * 1000;
export const MESSAGE_ILLISIBLE = 'Cette photo n’a pas pu être lue. Essayez-en une autre.';
export const MESSAGE_PAS_PARTIE = 'La photo n’est pas partie. Touchez-la pour réessayer.';

// Taille d'une photo dont le grand côté vaut au plus `cote` ; jamais d'agrandissement.
export function taillesDeReduction(largeur, hauteur, cote) {
  const grand = Math.max(largeur, hauteur);
  if (!(grand > 0)) return { largeur: 0, hauteur: 0 };
  if (grand <= cote) return { largeur, hauteur };
  const f = cote / grand;
  return { largeur: Math.max(1, Math.round(largeur * f)), hauteur: Math.max(1, Math.round(hauteur * f)) };
}

// Qualité plus basse pour faire tenir le tout sous la limite ; jamais sous 0,4.
export function qualiteReduite(qualite) {
  return Math.max(0.4, Math.round((qualite - 0.12) * 100) / 100);
}

async function dessiner(bitmap, taille, type, qualite) {
  const { largeur, hauteur } = taille;
  let canvas;
  if (typeof OffscreenCanvas !== 'undefined') {
    canvas = new OffscreenCanvas(largeur, hauteur);
  } else {
    canvas = document.createElement('canvas');
    canvas.width = largeur;
    canvas.height = hauteur;
  }
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, largeur, hauteur);
  return canvas.convertToBlob
    ? canvas.convertToBlob({ type, quality: qualite })
    : new Promise((ok) => canvas.toBlob(ok, type, qualite));
}

async function encoder(bitmap, taille, qualiteWebp, qualiteJpeg) {
  let blob = await dessiner(bitmap, taille, 'image/webp', qualiteWebp);
  if (blob && blob.type === 'image/webp') return blob;
  blob = await dessiner(bitmap, taille, 'image/jpeg', qualiteJpeg);
  if (!blob) throw new Error(MESSAGE_ILLISIBLE);
  return blob;
}

// Renvoie { grande, petite, largeur, hauteur } (la taille de la grande).
export async function reduirePhoto(fichier) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(MESSAGE_ILLISIBLE);
  }
  try {
    const [tg, tp] = COTES.map((c) => taillesDeReduction(bitmap.width, bitmap.height, c));
    let qw = QUALITE_WEBP;
    let qj = QUALITE_JPEG;
    let grande;
    let petite;
    for (;;) {
      grande = await encoder(bitmap, tg, qw, qj);
      petite = await encoder(bitmap, tp, qw, qj);
      if (grande.size + petite.size <= LIMITE_OCTETS || qw <= 0.4) break;
      qw = qualiteReduite(qw);
      qj = qualiteReduite(qj);
    }
    return { grande, petite, largeur: tg.largeur, hauteur: tg.hauteur };
  } finally {
    bitmap.close?.();
  }
}

// Envoi multipart avec progression (0 à 1) : XMLHttpRequest, car fetch ne la donne pas.
export function envoyerPhoto({ grande, petite, largeur, hauteur }, progression = () => {}) {
  return new Promise((resolve, reject) => {
    const ext = (b) => (b.type === 'image/webp' ? 'webp' : 'jpg');
    const donnees = new FormData();
    donnees.append('grande', grande, `grande.${ext(grande)}`);
    donnees.append('petite', petite, `petite.${ext(petite)}`);
    donnees.append('largeur', String(largeur));
    donnees.append('hauteur', String(hauteur));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/photos');
    xhr.withCredentials = true;
    xhr.responseType = 'text';
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) progression(e.loaded / e.total); };
    xhr.onerror = () => reject(new ErreurApi(0, MESSAGE_RESEAU));
    xhr.ontimeout = xhr.onerror;
    xhr.onload = () => {
      let corps = null;
      try { corps = JSON.parse(xhr.responseText); } catch { corps = null; }
      if (xhr.status >= 200 && xhr.status < 300 && corps) { progression(1); resolve(corps); return; }
      if (xhr.status === 401) location.assign(PAGE_CONNEXION);
      reject(new ErreurApi(xhr.status, corps?.erreur ?? MESSAGE_PAS_PARTIE, corps));
    };
    xhr.send(donnees);
  });
}

// Tout le parcours : lecture, réduction, envoi. `etape('envoi')` prévient quand l'envoi commence.
export async function televerserPhoto(fichier, progression, etape = () => {}) {
  const reduite = await reduirePhoto(fichier);
  etape('envoi');
  return envoyerPhoto(reduite, progression);
}
