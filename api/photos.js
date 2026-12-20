// Réception des photos réduites (1600 et 800 px) : session, octets vérifiés, rangement dans Blob.
import { randomUUID } from 'node:crypto';
import { requete } from './_lib/base.js';
import { MESSAGES, repondre, erreur, lireOctets, origineAcceptee } from './_lib/http.js';
import { sessionValide } from './_lib/session.js';

export const MAX_OCTETS = 4 * 1024 * 1024;
const ILLISIBLE = 'Cette photo n’a pas pu être lue. Essayez-en une autre.';

// 'webp', 'jpg' ou null, d’après les premiers octets.
export function formatDesOctets(o) {
  if (o.length >= 12 && o.subarray(0, 4).toString('latin1') === 'RIFF' && o.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (o.length >= 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return 'jpg';
  return null;
}

async function putVercel(...arguments_) {
  const { put } = await import('@vercel/blob');
  return put(...arguments_);
}

const entier = (v) => (/^\d{1,5}$/.test(String(v ?? '')) ? Number(v) : 0);

export function creerGestionnaire({ put = putVercel, maintenant = () => new Date() } = {}) {
  return async function gestionnaire(req, res) {
    try {
      if (req.method !== 'POST') return erreur(res, 405, MESSAGES.methode);
      if (!origineAcceptee(req)) return erreur(res, 403, MESSAGES.origine);
      if (!(await sessionValide(req, maintenant()))) return erreur(res, 401, MESSAGES.reconnexion);

      const type = String(req.headers?.['content-type'] ?? '');
      const octets = /^multipart\/form-data/i.test(type) ? await lireOctets(req, MAX_OCTETS + 64 * 1024) : null;
      if (!octets) return erreur(res, 400, ILLISIBLE);
      let form;
      try {
        form = await new Request('http://local/', { method: 'POST', headers: { 'content-type': type }, body: octets }).formData();
      } catch {
        return erreur(res, 400, ILLISIBLE);
      }
      const grande = form.get('grande');
      const petite = form.get('petite');
      if (!grande || !petite || typeof grande === 'string' || typeof petite === 'string') return erreur(res, 400, ILLISIBLE);
      const bg = Buffer.from(await grande.arrayBuffer());
      const bp = Buffer.from(await petite.arrayBuffer());
      const largeur = entier(form.get('largeur'));
      const hauteur = entier(form.get('hauteur'));
      const format = formatDesOctets(bg);
      if (!format || format !== formatDesOctets(bp)) return erreur(res, 400, ILLISIBLE);
      if (bg.length + bp.length > MAX_OCTETS) return erreur(res, 400, ILLISIBLE);
      if (!largeur || !hauteur || Math.max(largeur, hauteur) > 1600) return erreur(res, 400, ILLISIBLE);

      const id = randomUUID();
      const contentType = format === 'webp' ? 'image/webp' : 'image/jpeg';
      const options = { access: 'public', addRandomSuffix: false, contentType };
      const g = await put(`blog/${id}-1600.${format}`, bg, options);
      const p = await put(`blog/${id}-800.${format}`, bp, options);
      await requete(
        'insert into photos (id, url_grande, url_petite, largeur, hauteur, octets) values ($1, $2, $3, $4, $5, $6)',
        [id, g.url, p.url, largeur, hauteur, bg.length + bp.length],
      );
      return repondre(res, 201, { id, url_grande: g.url, url_petite: p.url, largeur, hauteur });
    } catch (e) {
      console.error('Erreur d’envoi de photo :', e?.message);
      if (!res.headersSent) erreur(res, 500, MESSAGES.interne);
      return undefined;
    }
  };
}

export default creerGestionnaire();
