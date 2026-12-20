// Identifiant et mot de passe du back office : variables Vercel, comparés en temps constant.
import { createHash, timingSafeEqual } from 'node:crypto';

const empreinte = (texte) => createHash('sha256').update(String(texte ?? ''), 'utf8').digest();

export function identifiantsConfigures(env = process.env) {
  return Boolean(env.ADMIN_IDENTIFIANT) && Boolean(env.ADMIN_MOT_DE_PASSE);
}

// Les deux comparaisons sont toujours faites, sans court-circuit.
export function identifiantsValides({ identifiant, mot_de_passe }, env = process.env) {
  if (!identifiantsConfigures(env)) return false;
  const a = timingSafeEqual(empreinte(identifiant), empreinte(env.ADMIN_IDENTIFIANT));
  const b = timingSafeEqual(empreinte(mot_de_passe), empreinte(env.ADMIN_MOT_DE_PASSE));
  return a && b;
}
