// Routes des publications rapides : la tâche quotidienne (cron) qui met en ligne les publications
// programmées, et la liste des personnes déjà identifiées.
import { createHash, timingSafeEqual } from 'node:crypto';
import { requete } from './base.js';
import { MESSAGES, repondre, erreur } from './http.js';
import { demanderFabrication } from './fabrication.js';

const empreinte = (texte) => createHash('sha256').update(String(texte ?? ''), 'utf8').digest();

// Le secret du cron, comparé en temps constant ; sans CRON_SECRET réglé, personne n’entre.
function secretValide(req, env) {
  if (!env.CRON_SECRET) return false;
  const donne = String(req.headers?.authorization ?? '');
  return timingSafeEqual(empreinte(donne), empreinte(`Bearer ${env.CRON_SECRET}`));
}

// Les noms distincts des brouillons et des versions en ligne, avec le nombre de publications où chacun figure.
const PERSONNES_SQL = `
  select nom, count(*) as fois from (
    select a.id, p.nom
      from articles a
     cross join lateral jsonb_array_elements_text(
       case when jsonb_typeof(a.brouillon->'personnes') = 'array' then a.brouillon->'personnes' else '[]'::jsonb end) as p(nom)
     where a.brouillon->>'genre' = 'publication'
    union
    select a.id, p.nom
      from articles a
     cross join lateral jsonb_array_elements_text(
       case when jsonb_typeof(a.en_ligne->'personnes') = 'array' then a.en_ligne->'personnes' else '[]'::jsonb end) as p(nom)
     where a.en_ligne->>'genre' = 'publication'
  ) t
  where nom <> ''
  group by nom
  order by fois desc, nom`;

export function routesPublications({ maintenant = () => new Date(), appeler = (...a) => fetch(...a), env = process.env } = {}) {
  return async function routes(req, res, { chemin, methode, session }) {
    if (chemin === '/api/admin/cron') {
      if (methode !== 'GET') { erreur(res, 405, MESSAGES.methode); return true; }
      if (!secretValide(req, env)) { erreur(res, 401, MESSAGES.reconnexion); return true; }
      const quand = maintenant().toISOString();
      const [{ du }] = await requete(
        `select exists (
           select 1 from articles
            where en_ligne is not null and adresse is not null
              and publie_le <= $1::timestamptz
              and publie_le > coalesce((select construit_jusqu_a from site where id = 1), '-infinity'::timestamptz)
         ) as du`,
        [quand],
      );
      if (!du) { repondre(res, 200, { fabrication: 'aucune' }); return true; }
      repondre(res, 200, await demanderFabrication({ appeler, maintenant, env }));
      return true;
    }
    if (chemin === '/api/admin/personnes') {
      if (!session) { erreur(res, 401, MESSAGES.reconnexion); return true; }
      if (methode !== 'GET') { erreur(res, 405, MESSAGES.methode); return true; }
      const lignes = await requete(PERSONNES_SQL);
      repondre(res, 200, lignes.map((l) => ({ nom: l.nom, fois: Number(l.fois) })));
      return true;
    }
    return false;
  };
}
