// Demande de fabrication du site : appel du crochet de déploiement, au plus une fois toutes les 20 s et 90 fois par jour UTC.
import { requete } from './base.js';

export const INTERVALLE_S = 20;
export const PLAFOND_PAR_JOUR = 90;
export const MESSAGE_LIMITE = 'Le site a déjà été mis à jour de nombreuses fois aujourd’hui. Vos changements sont gardés : ils partiront à la prochaine mise en ligne.';

// Note qu’un changement attend d’être mis en ligne.
export async function marquerContenuModifie() {
  await requete('update site set contenu_modifie_le = now() where id = 1');
}

export async function demanderFabrication({
  appeler = (...a) => fetch(...a),
  maintenant = () => new Date(),
  env = process.env,
} = {}) {
  const crochet = env.CROCHET_DEPLOIEMENT;
  if (!crochet) {
    console.warn('CROCHET_DEPLOIEMENT manque : aucune fabrication demandée.');
    return { fabrication: 'attente' };
  }
  const quand = maintenant();
  const iso = quand.toISOString();
  const jour = iso.slice(0, 10);
  const pris = await requete(
    `update site set
        construction_demandee_le = $1::timestamptz,
        constructions_du_jour = case when jour is distinct from $2::date then 1 else constructions_du_jour + 1 end,
        jour = $2::date
      where id = 1
        and (construction_demandee_le is null or construction_demandee_le < $1::timestamptz - make_interval(secs => $3))
        and (case when jour is distinct from $2::date then 0 else constructions_du_jour end) < $4
      returning id`,
    [iso, jour, INTERVALLE_S, PLAFOND_PAR_JOUR],
  );
  if (pris.length === 0) {
    const [etat] = await requete("select to_char(jour, 'YYYY-MM-DD') as jour, constructions_du_jour as n from site where id = 1");
    if (etat && etat.jour === jour && Number(etat.n) >= PLAFOND_PAR_JOUR) {
      return { fabrication: 'limite', message: MESSAGE_LIMITE };
    }
    return { fabrication: 'attente' };
  }
  try {
    const reponse = await appeler(crochet, { method: 'POST' });
    if (reponse && reponse.ok === false) throw new Error(`réponse ${reponse.status}`);
  } catch (e) {
    console.error('Le crochet de déploiement n’a pas répondu :', e.message);
    return { fabrication: 'attente' };
  }
  return { fabrication: 'demandee' };
}
