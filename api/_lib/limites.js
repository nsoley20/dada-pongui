// Limites d’essais de connexion, comptées dans la table essais. L’horloge est passée en paramètre.
import { createHash } from 'node:crypto';
import { requete } from './base.js';

export const MINUTE = 60 * 1000;
export const ECHECS_PAR_IP = 5;       // par 15 minutes
export const ECHECS_EN_TOUT = 50;     // par heure

export async function noter(genre, cle, quand = new Date()) {
  await requete('insert into essais (genre, cle, moment) values ($1, $2, $3::timestamptz)', [genre, cle, quand.toISOString()]);
}

export async function compter(genre, cle, fenetreMs, quand = new Date()) {
  const [{ n }] = await requete(
    'select count(*) as n from essais where genre = $1 and cle = $2 and moment > $3::timestamptz',
    [genre, cle, new Date(quand.getTime() - fenetreMs).toISOString()],
  );
  return Number(n);
}

// Adresse IP hachée avec le secret du site et le jour UTC : jamais gardée en clair.
export function hacherIp(ip, quand = new Date(), secret = process.env.SECRET_SITE ?? '') {
  const jour = quand.toISOString().slice(0, 10);
  return createHash('sha256').update(`${secret}|${jour}|${ip}`).digest('hex');
}

// Renvoie 'ip', 'general' ou null.
export async function blocageConnexion(ip, quand = new Date(), secret) {
  if (await compter('connexion-ip', hacherIp(ip, quand, secret), 15 * MINUTE, quand) >= ECHECS_PAR_IP) return 'ip';
  if (await compter('connexion-tout', 'tous', 60 * MINUTE, quand) >= ECHECS_EN_TOUT) return 'general';
  return null;
}

export async function noterEchecConnexion(ip, quand = new Date(), secret) {
  await noter('connexion-ip', hacherIp(ip, quand, secret), quand);
  await noter('connexion-tout', 'tous', quand);
}
