// POST /api/commentaire : un commentaire de lecteur, en formulaire classique ou en fetch JSON.
// Les envois de robots sont jetés sans le dire : la réponse est la même que pour un envoi accepté.
import { requete } from './_lib/base.js';
import { MESSAGES, EST_UUID, repondre, erreur, lireOctets, ipDe, hoteDe } from './_lib/http.js';
import { noter, compter, hacherIp, MINUTE } from './_lib/limites.js';

export const DELAI_MINI_MS = 3000;
export const PAR_IP_10_MIN = 3;
export const PAR_IP_PAR_JOUR = 10;
export const EN_TOUT_PAR_JOUR = 200;
const JOUR = 24 * 60 * MINUTE;

export const MESSAGE_REFUS = 'Votre commentaire n’est pas parti : écrivez votre prénom et un message de 2 000 caractères au plus.';
const MESSAGE_TROP = 'Vous avez déjà écrit plusieurs commentaires. Réessayez dans quelques minutes.';
const MESSAGE_LIENS = 'Votre commentaire contient trop de liens : gardez-en deux au plus, puis envoyez-le de nouveau.';
const MESSAGE_ARTICLE = 'Cet article n’est plus en ligne. Retournez à la liste du blog pour en choisir un autre.';

// Corps du formulaire : objet déjà lu par la plateforme, JSON, ou application/x-www-form-urlencoded.
async function lireCorps(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const octets = await lireOctets(req, 64 * 1024);
  if (octets === null) return null;
  const texte = octets.toString('utf8');
  const type = String(req.headers?.['content-type'] ?? '');
  if (/json/i.test(type)) {
    try {
      const v = JSON.parse(texte);
      return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  }
  return Object.fromEntries(new URLSearchParams(texte));
}

const chaine = (v) => (typeof v === 'string' ? v : '');
const compterLiens = (texte) => (texte.match(/(?:https?:\/\/|www\.)\S+/gi) ?? []).length;

export function creerGestionnaire({ maintenant = () => new Date(), env = process.env } = {}) {
  return async function gestionnaire(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return erreur(res, 405, MESSAGES.methode);
    }
    const entete = `${req.headers?.accept ?? ''} ${req.headers?.['content-type'] ?? ''}`;
    const json = /application\/json/i.test(entete);
    let adresse = null;

    const terminer = (accepte, message = MESSAGE_REFUS) => {
      if (json) return accepte ? repondre(res, 200, { ok: true }) : erreur(res, 400, message);
      const base = adresse ? `/blog/${adresse}/` : '/blog/';
      res.statusCode = 303;
      res.setHeader('Location', `${base}#${accepte ? 'merci' : 'refus'}`);
      res.setHeader('Cache-Control', 'no-store');
      res.end();
      return undefined;
    };

    try {
      const origine = req.headers?.origin;
      if (origine && origine !== `https://${hoteDe(req)}`) return terminer(false);
      const corps = await lireCorps(req);
      if (!corps) return terminer(false);

      const quand = maintenant();
      const id = chaine(corps.article).trim();
      if (!EST_UUID.test(id)) return terminer(false);
      const [article] = await requete(
        'select adresse from articles where id = $1 and en_ligne is not null and adresse is not null and (publie_le is null or publie_le <= $2::timestamptz)',
        [id, quand.toISOString()],
      );
      if (!article) return terminer(false, MESSAGE_ARTICLE);
      adresse = article.adresse;

      // Jetés sans le dire : le piège rempli, ou un envoi plus rapide qu’une personne.
      if (chaine(corps.site).trim() !== '') return terminer(true);
      const duree = chaine(corps.duree).trim() === '' && typeof corps.duree !== 'number' ? null : Number(corps.duree);
      if (duree !== null && Number.isFinite(duree) && duree < DELAI_MINI_MS) return terminer(true);

      const prenom = chaine(corps.prenom).trim();
      const texte = chaine(corps.texte).trim();
      if ([...prenom].length < 1 || [...prenom].length > 40 || [...texte].length < 2 || [...texte].length > 2000) return terminer(false);
      if (compterLiens(texte) > 2 || compterLiens(prenom) > 0) return terminer(false, MESSAGE_LIENS);

      const cle = hacherIp(ipDe(req), quand, env.SECRET_SITE ?? '');
      if (
        await compter('commentaire-ip', cle, 10 * MINUTE, quand) >= PAR_IP_10_MIN
        || await compter('commentaire-ip', cle, JOUR, quand) >= PAR_IP_PAR_JOUR
        || await compter('commentaire-tout', 'tous', JOUR, quand) >= EN_TOUT_PAR_JOUR
      ) return terminer(false, MESSAGE_TROP);

      await requete(
        "insert into commentaires (article_id, prenom, texte, statut, cree_le) values ($1, $2, $3, 'attente', $4::timestamptz)",
        [id, prenom, texte, quand.toISOString()],
      );
      await noter('commentaire-ip', cle, quand);
      await noter('commentaire-tout', 'tous', quand);
      return terminer(true);
    } catch (e) {
      console.error('Erreur du commentaire :', e?.message);
      if (res.headersSent) return undefined;
      return json ? erreur(res, 500, MESSAGES.interne) : terminer(false);
    }
  };
}

export default creerGestionnaire();
