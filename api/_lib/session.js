// Sessions du back office : identifiant aléatoire dans un cookie, seule l’empreinte est en base.
import { createHash, randomBytes } from 'node:crypto';
import { requete } from './base.js';
import { lireCookies } from './http.js';

export const NOM_COOKIE = '__Host-session';
export const DUREE_MS = 30 * 24 * 3600 * 1000;

const empreinte = (id) => createHash('sha256').update(id).digest('hex');

export function cookieSession(id) {
  return `${NOM_COOKIE}=${id}; Max-Age=${DUREE_MS / 1000}; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

export function cookieEffacee() {
  return `${NOM_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

export async function ouvrirSession(quand = new Date()) {
  const id = randomBytes(32).toString('base64url');
  await requete(
    'insert into sessions (id_hache, cree_le, expire_le, vu_le) values ($1, $2::timestamptz, $3::timestamptz, $2::timestamptz)',
    [empreinte(id), quand.toISOString(), new Date(quand.getTime() + DUREE_MS).toISOString()],
  );
  return id;
}

// Renvoie l’identifiant de la session valide (et la prolonge), ou null.
export async function sessionValide(req, quand = new Date()) {
  const id = lireCookies(req)[NOM_COOKIE];
  if (!id || id.length > 200) return null;
  const lignes = await requete(
    `update sessions set vu_le = $2::timestamptz, expire_le = $3::timestamptz
      where id_hache = $1 and expire_le > $2::timestamptz returning id_hache`,
    [empreinte(id), quand.toISOString(), new Date(quand.getTime() + DUREE_MS).toISOString()],
  );
  return lignes.length ? id : null;
}

export async function fermerSession(req) {
  const id = lireCookies(req)[NOM_COOKIE];
  if (id) await requete('delete from sessions where id_hache = $1', [empreinte(id)]);
}
