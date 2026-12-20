// POST /api/lecture { article } : compte une lecture, sans cookie. Répond 204 dans tous les cas.
// Une même adresse IP hachée n’est comptée qu’une fois par article et par jour, 300 lectures par jour au plus.
import { requete } from './_lib/base.js';
import { MESSAGES, EST_UUID, repondre, erreur, lireOctets, ipDe } from './_lib/http.js';
import { hacherIp, MINUTE } from './_lib/limites.js';

export const LECTURES_PAR_IP = 300;
const JOUR = 24 * 60 * MINUTE;

// sendBeacon envoie du JSON en text/plain : on lit le texte, quel que soit le type annoncé.
async function lireArticle(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body.article;
  const octets = await lireOctets(req, 2048);
  if (!octets || octets.length === 0) return undefined;
  try {
    return JSON.parse(octets.toString('utf8'))?.article;
  } catch {
    return undefined;
  }
}

export function creerGestionnaire({ maintenant = () => new Date(), env = process.env } = {}) {
  return async function gestionnaire(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return erreur(res, 405, MESSAGES.methode);
    }
    try {
      const id = String((await lireArticle(req)) ?? '').trim();
      if (EST_UUID.test(id)) {
        const quand = maintenant();
        const iso = quand.toISOString();
        const [en_ligne] = await requete('select 1 as ok from articles where id = $1 and en_ligne is not null', [id]);
        if (en_ligne) {
          const cle = hacherIp(ipDe(req), quand, env.SECRET_SITE ?? '');
          const depuis = new Date(quand.getTime() - JOUR).toISOString();
          // Une seule instruction : jamais deux fois le même article, ni plus de 300 par adresse.
          const prises = await requete(
            `insert into essais (genre, cle, moment)
             select 'lecture', $1, $2::timestamptz
              where not exists (select 1 from essais where genre = 'lecture' and cle = $1 and moment > $3::timestamptz)
                and (select count(*) from essais where genre = 'lecture' and cle like $4 and moment > $3::timestamptz) < $5
             returning 1 as ok`,
            [`${cle}:${id}`, iso, depuis, `${cle}:%`, LECTURES_PAR_IP],
          );
          if (prises.length) {
            await requete(
              `insert into lectures (article_id, jour, vues) values ($1, $2::date, 1)
               on conflict (article_id, jour) do update set vues = lectures.vues + 1`,
              [id, iso.slice(0, 10)],
            );
          }
        }
      }
    } catch (e) {
      console.error('Erreur de lecture :', e?.message);
    }
    return repondre(res, 204);
  };
}

export default creerGestionnaire();
