// Routeur unique du back office : /api/admin/* (réécriture de vercel.json), session obligatoire sauf connexion.
import { requete, lot } from './_lib/base.js';
import {
  MESSAGES, EST_UUID, repondre, repondreHtml, erreur, lireJson, origineAcceptee, ipDe, cheminDe, hoteDe,
} from './_lib/http.js';
import { identifiantsConfigures, identifiantsValides } from './_lib/identifiants.js';
import { cookieSession, cookieEffacee, ouvrirSession, sessionValide, fermerSession } from './_lib/session.js';
import { blocageConnexion, noterEchecConnexion } from './_lib/limites.js';
import { demanderFabrication, marquerContenuModifie } from './_lib/fabrication.js';
import { photosCitees, validerBrouillon } from './_lib/validation.js';
import { VERSION_PUBLIEE_SQL, titreDeContenu } from './_lib/contenu.js';
import { routesPublications } from './_lib/routes-publications.js';
import { routesModeration } from './_lib/routes-moderation.js';
import { adresseDepuisTitre, adresseLibre } from '../partage/adresses.js';
import { reconnaitreAudio, reconnaitreVideo } from '../partage/medias.js';
import { pageArticle } from '../modeles/article.js';
import { estPublication } from '../modeles/publication.js';

const BROUILLON_VIDE = { titre: '', resume: '', couverture: null, blocs: [] };
const OEMBED = {
  youtube: 'https://www.youtube.com/oembed?format=json&url=',
  soundcloud: 'https://soundcloud.com/oembed?format=json&url=',
};

const debutDe = (brouillon) => {
  if (estPublication(brouillon)) return [...String(brouillon.texte ?? '').trim().replace(/\s+/g, ' ')].slice(0, 140).join('');
  for (const b of brouillon?.blocs ?? []) {
    if (b?.type === 'paragraphe') {
      const t = (b.morceaux ?? []).map((m) => m?.texte ?? '').join('').trim();
      if (t) return [...t].slice(0, 140).join('');
    }
  }
  return '';
};

async function photosPar(ids) {
  const valides = ids.filter((id) => EST_UUID.test(id));
  if (valides.length === 0) return [];
  return requete(
    `select id, url_grande, url_petite, largeur, hauteur from photos
      where id in (select (jsonb_array_elements_text($1::jsonb))::uuid)`,
    [JSON.stringify(valides)],
  );
}

export function creerGestionnaire({ appeler = (...a) => fetch(...a), maintenant = () => new Date(), env = process.env } = {}) {
  const fabriquer = () => demanderFabrication({ appeler, maintenant, env });

  async function connexion(req, res) {
    if (!identifiantsConfigures(env)) return erreur(res, 503, 'La connexion n’est pas encore réglée sur ce site.');
    const corps = await lireJson(req);
    if (corps.invalide) return erreur(res, 400, MESSAGES.illisible);
    const quand = maintenant();
    const ip = ipDe(req);
    const secret = env.SECRET_SITE ?? '';
    if (await blocageConnexion(ip, quand, secret)) return erreur(res, 429, 'Trop d’essais d’affilée. Réessayez dans 15 minutes.');
    if (!identifiantsValides({ identifiant: corps.identifiant, mot_de_passe: corps.mot_de_passe }, env)) {
      await noterEchecConnexion(ip, quand, secret);
      return erreur(res, 401, 'Ce mot de passe ne correspond pas. Touchez « Afficher » pour le vérifier, puis réessayez.');
    }
    const id = await ouvrirSession(quand);
    res.setHeader('Set-Cookie', cookieSession(id));
    return repondre(res, 200, { ok: true });
  }

  async function tableau(res) {
    const [{ nombre }] = await requete("select count(*) as nombre from commentaires where statut = 'attente'");
    const recents = await requete("select prenom, cree_le from commentaires where statut = 'attente' order by cree_le desc limit 1");
    const brouillons = (await requete('select id, brouillon, modifie_le from articles where en_ligne is null order by modifie_le desc')).map((a) => ({
      id: a.id, titre: titreDeContenu(a.brouillon), debut: debutDe(a.brouillon), modifie_le: a.modifie_le, genre: estPublication(a.brouillon) ? 'publication' : 'article',
    }));
    const en_ligne = (await requete(
      `select a.id, a.adresse, a.en_ligne, a.publie_le, a.modifie_le > a.mis_a_jour_le as a_mettre_a_jour,
              (select count(*) from commentaires c where c.article_id = a.id and c.statut = 'approuve') as commentaires,
              (a.publie_le > now()) as programme, p.url_petite
         from articles a
         left join photos p on p.id::text = coalesce(a.en_ligne->'couverture'->>'photo', a.en_ligne->'photos'->0->>'photo')
        where a.en_ligne is not null order by a.publie_le desc nulls last, a.id`,
    )).map((a) => ({
      id: a.id,
      adresse: a.adresse,
      titre: titreDeContenu(a.en_ligne),
      genre: estPublication(a.en_ligne) ? 'publication' : 'article',
      debut: debutDe(a.en_ligne),
      programme: Boolean(a.programme),
      publie_le: a.publie_le,
      commentaires: Number(a.commentaires),
      a_mettre_a_jour: Boolean(a.a_mettre_a_jour),
      couverture: a.url_petite ? { url_petite: a.url_petite } : null,
    }));
    const [site] = await requete("select coalesce(contenu_modifie_le > coalesce(construit_jusqu_a, '-infinity'::timestamptz), false) as retard from site where id = 1");
    return repondre(res, 200, {
      attente: { nombre: Number(nombre), plus_recent: recents[0] ? { prenom: recents[0].prenom, cree_le: recents[0].cree_le } : null },
      brouillons,
      en_ligne,
      retard: Boolean(site?.retard),
    });
  }

  async function lireArticle(id) {
    return (await requete('select * from articles where id = $1', [id]))[0] ?? null;
  }

  async function ficheArticle(res, id) {
    const a = await lireArticle(id);
    if (!a) return erreur(res, 404, MESSAGES.introuvable);
    const photos = {};
    for (const p of await photosPar(photosCitees(a.brouillon))) {
      photos[p.id] = { url_petite: p.url_petite, url_grande: p.url_grande, largeur: p.largeur, hauteur: p.hauteur };
    }
    return repondre(res, 200, {
      id: a.id, adresse: a.adresse, brouillon: a.brouillon, version: a.version,
      en_ligne: a.en_ligne !== null, modifie_le: a.modifie_le, mis_a_jour_le: a.mis_a_jour_le, photos,
      programme_le: a.en_ligne !== null && a.publie_le && new Date(a.publie_le) > maintenant() ? new Date(a.publie_le).toISOString() : null,
    });
  }

  async function enregistrer(req, res, id) {
    const corps = await lireJson(req);
    if (corps.invalide || !Number.isInteger(corps.version)) return erreur(res, 400, MESSAGES.illisible);
    const existantes = new Set((await photosPar(photosCitees(corps.brouillon))).map((p) => p.id));
    const { document, erreur: message } = validerBrouillon(corps.brouillon, existantes);
    if (message) { console.warn('Enregistrement refusé :', message); return erreur(res, 400, message); }
    const lignes = await requete(
      `update articles set brouillon = $2::jsonb, version = version + 1, modifie_le = now()
        where id = $1 and version = $3 returning version, modifie_le`,
      [id, JSON.stringify(document), corps.version],
    );
    if (lignes.length) return repondre(res, 200, { version: lignes[0].version, modifie_le: lignes[0].modifie_le });
    const a = await lireArticle(id);
    if (!a) return erreur(res, 404, MESSAGES.introuvable);
    return repondre(res, 409, { conflit: true, serveur: { brouillon: a.brouillon, version: a.version, modifie_le: a.modifie_le } });
  }

  async function supprimer(res, id) {
    const lignes = await requete('delete from articles where id = $1 returning en_ligne', [id]);
    if (!lignes.length) return erreur(res, 404, MESSAGES.introuvable);
    if (lignes[0].en_ligne !== null) {
      await marquerContenuModifie();
      await fabriquer();
    }
    return repondre(res, 204);
  }

  // L’adresse d’une publication : les 8 premiers mots du texte, ou « publication » s’il n’y a que des photos.
  const baseAdresse = (b) => {
    if (!estPublication(b)) return adresseDepuisTitre(b.titre);
    const mots = String(b.texte ?? '').split(/\s+/).filter(Boolean).slice(0, 8).join(' ');
    const base = adresseDepuisTitre(mots);
    return !mots || (base === 'article' && !/article/i.test(mots)) ? 'publication' : base;
  };

  async function publier(req, res, id) {
    const corps = await lireJson(req);
    if (corps.invalide) return erreur(res, 400, MESSAGES.illisible);
    let demande = null;
    if (corps.programme_le !== undefined && corps.programme_le !== null) {
      demande = typeof corps.programme_le === 'string' ? new Date(corps.programme_le) : null;
      if (!demande || Number.isNaN(demande.getTime())) return erreur(res, 400, 'Cette date n’est pas lisible.');
    }
    const a = await lireArticle(id);
    if (!a) return erreur(res, 404, MESSAGES.introuvable);
    const b = a.brouillon;
    if (estPublication(b)) {
      if (!String(b.texte ?? '').trim() && !(Array.isArray(b.photos) && b.photos.length)) {
        return erreur(res, 400, 'Écrivez quelques mots ou ajoutez une photo avant de publier.');
      }
    } else if (!String(b?.titre ?? '').trim() || !Array.isArray(b?.blocs) || b.blocs.length === 0) {
      return erreur(res, 400, 'Ajoutez un titre avant de publier.');
    }
    // On ne programme que ce qui n’est pas déjà visible : un article en ligne ne disparaît pas.
    const quand = maintenant();
    const visible = a.en_ligne !== null && a.publie_le && new Date(a.publie_le) <= quand;
    const programme = Boolean(demande && demande > quand && !visible);
    let ligne = null;
    for (let essai = 0; essai < 3 && !ligne; essai++) {
      const prises = (await requete('select adresse from articles where adresse is not null and id <> $1', [id])).map((r) => r.adresse);
      const adresse = a.adresse ?? adresseLibre(baseAdresse(b), prises);
      try {
        const resultats = await lot([
          [`update articles set adresse = coalesce(adresse, $2), en_ligne = brouillon,
                                publie_le = case when $3::timestamptz is not null then $3::timestamptz
                                                 when publie_le > now() then now()
                                                 else coalesce(publie_le, now()) end,
                                mis_a_jour_le = now()
             where id = $1 returning adresse, ${VERSION_PUBLIEE_SQL} as version_publiee`, [id, adresse, programme ? demande.toISOString() : null]],
          ...(programme ? [] : [['update site set contenu_modifie_le = now() where id = 1', []]]),
        ]);
        ligne = resultats[0][0];
      } catch (e) {
        if (e?.code !== '23505' || essai === 2) throw e;
      }
    }
    if (!ligne) return erreur(res, 500, MESSAGES.interne);
    // Programmé : rien ne change sur le site avant la date, la tâche quotidienne s’en chargera.
    const f = programme ? { fabrication: 'attente' } : await fabriquer();
    return repondre(res, 200, { adresse: ligne.adresse, version_publiee: ligne.version_publiee, ...f, programme });
  }

  async function retirer(res, id) {
    const a = await lireArticle(id);
    if (!a) return erreur(res, 404, MESSAGES.introuvable);
    if (a.en_ligne !== null) {
      await lot([
        ['update articles set en_ligne = null where id = $1', [id]],
        ['update site set contenu_modifie_le = now() where id = 1', []],
      ]);
      await fabriquer();
    }
    return repondre(res, 200, { message: 'Retiré. Il disparaîtra du site dans une minute.' });
  }

  async function apercu(req, res, id) {
    const a = await lireArticle(id);
    if (!a) return erreur(res, 404, MESSAGES.introuvable);
    const lignes = await photosPar(photosCitees(a.brouillon));
    const photos = new Map(lignes.map((p) => [p.id, p]));
    const adresse = a.adresse ?? adresseDepuisTitre(a.brouillon?.titre);
    const site = { adresse: env.ADRESSE_SITE || `https://${hoteDe(req)}`, annee: maintenant().getUTCFullYear() };
    let html = pageArticle({
      article: { id: a.id, adresse, contenu: a.brouillon, publie_le: a.publie_le, mis_a_jour_le: a.mis_a_jour_le, version_publiee: null },
      commentaires: [], precedent: null, photos, vignettes: new Map(), site, apercu: true,
    });
    // Les photos viennent directement de Blob, puisque l’aperçu n’est pas dans le site fabriqué.
    for (const p of lignes) {
      const ext = /\.jpe?g$/i.test(String(p.url_grande).split(/[?#]/)[0]) ? 'jpg' : 'webp';
      html = html.split(`/blog/photos/${p.id}-800.${ext}`).join(p.url_petite)
        .split(`/blog/photos/${p.id}-1600.${ext}`).join(p.url_grande);
    }
    return repondreHtml(res, 200, html);
  }

  async function media(req, res) {
    const params = new URL(req.url ?? '/', 'http://local').searchParams;
    const url = params.get('url') ?? '';
    const voulu = params.get('type');
    const lu = voulu === 'audio' ? reconnaitreAudio(url) : voulu === 'video' ? reconnaitreVideo(url) : (reconnaitreVideo(url) ?? reconnaitreAudio(url));
    if (!lu) return erreur(res, 400, 'Ce lien n’est pas reconnu. Collez un lien YouTube, Facebook ou SoundCloud.');
    const type = voulu === 'audio' || lu.source === 'soundcloud' ? 'audio' : 'video';
    let titre = null;
    let vignette = null;
    if (OEMBED[lu.source]) {
      try {
        const r = await appeler(OEMBED[lu.source] + encodeURIComponent(lu.url), { signal: AbortSignal.timeout(5000) });
        if (r.ok) {
          const d = await r.json();
          titre = typeof d.title === 'string' ? d.title : null;
          vignette = typeof d.thumbnail_url === 'string' ? d.thumbnail_url : null;
        }
      } catch {
        // Titre et vignette sont facultatifs : elle pourra taper le titre.
      }
    }
    return repondre(res, 200, { type, source: lu.source, url: lu.url, titre, vignette });
  }

  const publications = routesPublications({ maintenant, appeler, env });
  const moderation = routesModeration({ maintenant, appeler, env });

  return async function gestionnaire(req, res) {
    try {
      const chemin = cheminDe(req);
      const m = /^\/api\/admin\/(.+)$/.exec(chemin);
      if (!m) return erreur(res, 404, MESSAGES.introuvable);
      const parties = m[1].split('/');
      const methode = req.method;
      if (!origineAcceptee(req)) return erreur(res, 403, MESSAGES.origine);

      const permises = (...liste) => (liste.includes(methode) ? true : (erreur(res, 405, MESSAGES.methode), false));

      if (parties[0] === 'connexion' && parties.length === 1) {
        return permises('POST') ? await connexion(req, res) : undefined;
      }
      if (parties[0] === 'deconnexion' && parties.length === 1) {
        if (!permises('POST')) return undefined;
        await fermerSession(req);
        res.setHeader('Set-Cookie', cookieEffacee());
        return repondre(res, 204);
      }

      const connecte = await sessionValide(req, maintenant());
      // La tâche quotidienne (cron) s’identifie par son secret, les autres routes par la session.
      if (await publications(req, res, { chemin, methode, session: connecte })) return undefined;
      if (!connecte) return erreur(res, 401, MESSAGES.reconnexion);

      if (await moderation(req, res, { chemin, methode, session: connecte })) return undefined;

      const [ressource, id, action] = parties;
      if (ressource === 'session' && parties.length === 1) return permises('GET') ? repondre(res, 200, { connecte: true }) : undefined;
      if (ressource === 'tableau' && parties.length === 1) return permises('GET') ? await tableau(res) : undefined;
      if (ressource === 'mettre-en-ligne' && parties.length === 1) {
        return permises('POST') ? repondre(res, 200, await fabriquer()) : undefined;
      }
      if (ressource === 'media' && parties.length === 1) return permises('GET') ? await media(req, res) : undefined;
      if (ressource === 'articles') {
        if (parties.length === 1) {
          if (!permises('POST')) return undefined;
          const [a] = await requete('insert into articles (brouillon) values ($1::jsonb) returning id, version', [JSON.stringify(BROUILLON_VIDE)]);
          return repondre(res, 201, { id: a.id, version: a.version, brouillon: BROUILLON_VIDE });
        }
        if (!EST_UUID.test(id) || parties.length > 3) return erreur(res, 404, MESSAGES.introuvable);
        if (parties.length === 2) {
          if (!permises('GET', 'PUT', 'DELETE')) return undefined;
          if (methode === 'GET') return await ficheArticle(res, id);
          return methode === 'PUT' ? await enregistrer(req, res, id) : await supprimer(res, id);
        }
        if (action === 'publier') return permises('POST') ? await publier(req, res, id) : undefined;
        if (action === 'retirer') return permises('POST') ? await retirer(res, id) : undefined;
        if (action === 'apercu') return permises('GET') ? await apercu(req, res, id) : undefined;
      }
      return erreur(res, 404, MESSAGES.introuvable);
    } catch (e) {
      console.error('Erreur du back office :', e?.message);
      if (!res.headersSent) erreur(res, 500, MESSAGES.interne);
      return undefined;
    }
  };
}

export default creerGestionnaire();
