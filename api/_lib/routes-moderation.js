// Routes du back office pour les commentaires et les statistiques de lecture.
// Branché par api/admin.js : après la session, avant le 404. Renvoie vrai si la route a répondu.
import { requete, lot } from './base.js';
import { MESSAGES, EST_UUID, repondre, erreur, lireJson } from './http.js';

const MAX_COMMENTAIRES = 100;
const JOURS = 30;
const ACTIONS = ['approuver', 'supprimer', 'annuler'];
const STATUTS_ANNULER = ['attente', 'approuve'];

const jourDe = (date) => date.toISOString().slice(0, 10);
const decaler = (jour, n) => jourDe(new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86400000));

// Le titre affiché : celui de la version en ligne, sinon la première phrase du texte d’une publication.
function titreDe(contenu) {
  const titre = String(contenu?.titre ?? '').trim();
  if (titre) return titre;
  const texte = String(contenu?.texte ?? '').replace(/\s+/g, ' ').trim();
  if (!texte) return '';
  const phrase = /^.*?[.!?…](?=\s|$)/u.exec(texte)?.[0] ?? texte;
  const lettres = [...phrase];
  return lettres.length > 80 ? `${lettres.slice(0, 80).join('').trimEnd()}…` : phrase;
}

export function routesModeration({ maintenant = () => new Date() } = {}) {
  async function lister(req, res) {
    const statut = new URL(req.url ?? '/', 'http://local').searchParams.get('statut') ?? 'attente';
    if (!STATUTS_ANNULER.includes(statut)) return erreur(res, 400, 'Choisissez « attente » ou « approuve », puis réessayez.');
    const lignes = await requete(
      `select c.id, c.prenom, c.texte, c.cree_le, c.statut, c.decide_le,
              a.id as article_id, a.adresse, coalesce(a.en_ligne, a.brouillon) as contenu
         from commentaires c join articles a on a.id = c.article_id
        where c.statut = $1 order by c.cree_le desc, c.id limit ${MAX_COMMENTAIRES}`,
      [statut],
    );
    return repondre(res, 200, lignes.map((c) => ({
      id: c.id, prenom: c.prenom, texte: c.texte, cree_le: c.cree_le, statut: c.statut, decide_le: c.decide_le,
      article: { id: c.article_id, titre: titreDe(c.contenu), adresse: c.adresse },
    })));
  }

  async function decider(req, res, id) {
    const corps = await lireJson(req);
    if (corps.invalide || !ACTIONS.includes(corps.action)) return erreur(res, 400, MESSAGES.illisible);
    const [avant] = await requete('select statut, decide_le from commentaires where id = $1', [id]);
    if (!avant) return erreur(res, 404, 'Ce commentaire n’existe plus. Rechargez la page pour voir la liste à jour.');

    let statut;
    let decideLe;
    if (corps.action === 'annuler') {
      statut = corps.statut;
      if (!STATUTS_ANNULER.includes(statut)) return erreur(res, 400, MESSAGES.illisible);
      decideLe = null;
      if (corps.decide_le !== null && corps.decide_le !== undefined) {
        const t = Date.parse(corps.decide_le);
        if (typeof corps.decide_le !== 'string' || Number.isNaN(t)) return erreur(res, 400, MESSAGES.illisible);
        decideLe = new Date(t).toISOString();
      }
    } else {
      statut = corps.action === 'approuver' ? 'approuve' : 'supprime';
      decideLe = maintenant().toISOString();
    }

    const requetes = [['update commentaires set statut = $2, decide_le = $3::timestamptz where id = $1', [id, statut, decideLe]]];
    // Le site public ne change que si un commentaire entre dans la liste approuvée ou en sort.
    if ((avant.statut === 'approuve') !== (statut === 'approuve')) {
      requetes.push(['update site set contenu_modifie_le = $1::timestamptz where id = 1', [maintenant().toISOString()]]);
    }
    await lot(requetes);
    return repondre(res, 200, {
      ok: true, statut, decide_le: decideLe, avant: { statut: avant.statut, decide_le: avant.decide_le },
    });
  }

  async function statistiques(res) {
    const aujourdhui = jourDe(maintenant());
    const debut30 = decaler(aujourdhui, 1 - JOURS);
    const debut7 = decaler(aujourdhui, -6);
    const [totaux] = await requete(
      `select coalesce(sum(vues), 0) as total,
              coalesce(sum(vues) filter (where jour >= $1::date), 0) as v30,
              coalesce(sum(vues) filter (where jour >= $2::date), 0) as v7
         from lectures where jour <= $3::date`,
      [debut30, debut7, aujourdhui],
    );
    const jours = await requete(
      "select to_char(jour, 'YYYY-MM-DD') as jour, sum(vues) as vues from lectures where jour between $1::date and $2::date group by jour",
      [debut30, aujourdhui],
    );
    const parJour = new Map(jours.map((j) => [j.jour, Number(j.vues)]));
    const par_jour = Array.from({ length: JOURS }, (_, i) => {
      const jour = decaler(debut30, i);
      return { jour, vues: parJour.get(jour) ?? 0 };
    });
    const [com] = await requete(
      "select count(*) as n from commentaires where statut = 'approuve' and cree_le >= $1::timestamptz",
      [`${debut30}T00:00:00Z`],
    );
    const articles = (await requete(
      `select a.id, a.adresse, a.en_ligne as contenu,
              coalesce((select sum(vues) from lectures l where l.article_id = a.id and l.jour >= $1::date and l.jour <= $2::date), 0) as v30,
              coalesce((select sum(vues) from lectures l where l.article_id = a.id), 0) as vtotal,
              (select count(*) from commentaires c where c.article_id = a.id and c.statut = 'approuve') as commentaires
         from articles a where a.en_ligne is not null`,
      [debut30, aujourdhui],
    )).map((a) => ({
      id: a.id, titre: titreDe(a.contenu), adresse: a.adresse,
      vues_30j: Number(a.v30), vues_total: Number(a.vtotal), commentaires: Number(a.commentaires),
    })).sort((x, y) => y.vues_30j - x.vues_30j || y.vues_total - x.vues_total || x.titre.localeCompare(y.titre, 'fr'));
    return repondre(res, 200, {
      vues_7j: Number(totaux.v7), vues_30j: Number(totaux.v30), vues_total: Number(totaux.total),
      commentaires_30j: Number(com.n), par_jour, articles,
    });
  }

  return async function moderation(req, res, { chemin, methode }) {
    const parties = String(chemin ?? '').replace(/^\/+/, '').replace(/^api\/admin\//, '').split('/').filter(Boolean);
    const [ressource, id] = parties;
    const permise = (...liste) => (liste.includes(methode) ? true : (erreur(res, 405, MESSAGES.methode), false));

    if (ressource === 'commentaires' && parties.length === 1) {
      if (permise('GET')) await lister(req, res);
      return true;
    }
    if (ressource === 'commentaires' && parties.length === 2) {
      if (!EST_UUID.test(id)) { erreur(res, 404, MESSAGES.introuvable); return true; }
      if (permise('POST')) await decider(req, res, id);
      return true;
    }
    if (ressource === 'statistiques' && parties.length === 1) {
      if (permise('GET')) await statistiques(res);
      return true;
    }
    return false;
  };
}
