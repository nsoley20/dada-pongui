// Fausses requêtes et réponses au format Node (req, res), pour appeler les gestionnaires sans serveur.
import { Readable } from 'node:stream';

export const HOTE = 'blog.essai.invalid';
export const ENV = {
  ADMIN_IDENTIFIANT: 'identifiant-essai',
  ADMIN_MOT_DE_PASSE: 'mot-de-passe-essai-0123',
  SECRET_SITE: 'secret-essai',
  CROCHET_DEPLOIEMENT: 'https://crochet.essai.invalid/deploy',
  ADRESSE_SITE: 'https://blog.essai.invalid',
};

export async function appeler(gestionnaire, { methode = 'GET', url, corps, octets, type, cookie, origine = `https://${HOTE}`, ip = '203.0.113.7', entetes = {} }) {
  const contenu = octets ?? (corps === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(corps)));
  const req = Readable.from(contenu.length ? [contenu] : []);
  req.method = methode;
  req.url = url;
  req.headers = { host: HOTE, 'x-forwarded-for': ip, ...entetes };
  if (methode !== 'GET' && origine) req.headers.origin = origine;
  if (cookie) req.headers.cookie = cookie;
  if (corps !== undefined) req.headers['content-type'] = 'application/json';
  if (type) req.headers['content-type'] = type;

  const res = { statusCode: 200, entetes: {}, headersSent: false, morceaux: [] };
  res.setHeader = (nom, valeur) => { res.entetes[nom.toLowerCase()] = valeur; };
  res.getHeader = (nom) => res.entetes[nom.toLowerCase()];
  res.end = (donnees) => { if (donnees) res.morceaux.push(donnees); res.headersSent = true; };
  await gestionnaire(req, res);
  const texte = res.morceaux.join('');
  let json = null;
  try { json = texte ? JSON.parse(texte) : null; } catch { json = null; }
  return { statut: res.statusCode, entetes: res.entetes, texte, json };
}

// Ouvre une session et renvoie l’en-tête Cookie à rejouer.
export async function seConnecter(gestionnaire, extras = {}) {
  const r = await appeler(gestionnaire, {
    methode: 'POST', url: '/api/admin/connexion',
    corps: { identifiant: ENV.ADMIN_IDENTIFIANT, mot_de_passe: ENV.ADMIN_MOT_DE_PASSE }, ...extras,
  });
  if (r.statut !== 200) throw new Error(`connexion refusée : ${r.statut}`);
  return String(r.entetes['set-cookie']).split(';')[0];
}
