// Aides HTTP des fonctions du back office : réponses JSON, corps, cookies, origine, adresse IP.
import { Buffer } from 'node:buffer';

export const MESSAGES = {
  reconnexion: 'Reconnectez-vous pour continuer. Votre texte est gardé sur ce téléphone.',
  interne: 'Cela n’a pas marché. Votre texte est gardé : réessayez dans un instant.',
  origine: 'Cette demande ne vient pas du site. Rechargez la page, puis réessayez.',
  illisible: 'Cette demande n’est pas lisible. Rechargez la page, puis réessayez.',
  introuvable: 'Cette page n’existe pas.',
  methode: 'Cette action n’est pas permise ici.',
};

export function repondre(res, statut, corps) {
  res.statusCode = statut;
  res.setHeader('Cache-Control', 'no-store');
  if (statut === 204 || corps === undefined) {
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(corps));
}

export function repondreHtml(res, statut, html) {
  res.statusCode = statut;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(html);
}

export const erreur = (res, statut, message) => repondre(res, statut, { erreur: message });

// Lit tout le corps en mémoire, avec un plafond. Renvoie null s’il est plus gros.
export async function lireOctets(req, max) {
  if (req.body !== undefined && req.body !== null && typeof req.body !== 'object') {
    const b = Buffer.from(String(req.body));
    return b.length > max ? null : b;
  }
  if (Buffer.isBuffer(req.body)) return req.body.length > max ? null : req.body;
  const morceaux = [];
  let total = 0;
  for await (const m of req) {
    const b = Buffer.isBuffer(m) ? m : Buffer.from(m);
    total += b.length;
    if (total > max) return null;
    morceaux.push(b);
  }
  return Buffer.concat(morceaux);
}

// Corps JSON : un objet, ou { invalide: true } s’il est illisible.
export async function lireJson(req) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const octets = await lireOctets(req, 2 * 1024 * 1024);
  if (octets === null) return { invalide: true };
  if (octets.length === 0) return {};
  try {
    const valeur = JSON.parse(octets.toString('utf8'));
    return valeur && typeof valeur === 'object' && !Array.isArray(valeur) ? valeur : { invalide: true };
  } catch {
    return { invalide: true };
  }
}

export function lireCookies(req) {
  const resultat = {};
  for (const part of String(req.headers?.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) resultat[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return resultat;
}

export function hoteDe(req) {
  return String(req.headers?.['x-forwarded-host'] ?? req.headers?.host ?? '').split(',')[0].trim();
}

// Toute méthode autre que GET doit venir du site lui-même.
export function origineAcceptee(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const hote = hoteDe(req);
  return Boolean(hote) && req.headers?.origin === `https://${hote}`;
}

export function ipDe(req) {
  const transmise = String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim();
  return transmise || String(req.headers?.['x-real-ip'] ?? '') || req.socket?.remoteAddress || 'inconnue';
}

export function cheminDe(req) {
  const brut = String(req.url ?? '/');
  const adresse = new URL(brut, 'http://local');
  // Après la réécriture de vercel.json, le chemin d’origine peut arriver en paramètre.
  const passe = adresse.searchParams.get('_chemin');
  const chemin = adresse.pathname === '/api/admin' && passe ? '/api/admin/' + passe.replace(/^\/+/, '') : adresse.pathname;
  return chemin.length > 1 ? chemin.replace(/\/+$/, '') : chemin;
}

export const EST_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
