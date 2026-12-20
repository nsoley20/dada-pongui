// Validation du brouillon d’un article à chaque enregistrement. Renvoie { document } normalisé ou { erreur }.
// Un brouillon peut être incomplet (bloc vide, lien en cours de saisie) : seul ce qui est rempli est contrôlé.
import { lienSur } from '../../partage/morceaux.js';
import { reconnaitreAudio, reconnaitreVideo } from '../../partage/medias.js';
import { EST_UUID } from './http.js';

export const LIMITES = { titre: 200, resume: 400, blocs: 200, paragraphe: 10000, intertitre: 200, parole: 2000, reference: 200, legende: 300, description: 500, media: 200 };

const longueur = (s) => [...s].length;
const chaine = (v) => (typeof v === 'string' ? v : null);

// Identifiants de photos cités par le brouillon, pour vérifier qu’elles existent.
export function photosCitees(doc) {
  const ids = [doc?.couverture?.photo];
  for (const bloc of Array.isArray(doc?.blocs) ? doc.blocs : []) if (bloc?.type === 'photo') ids.push(bloc.photo);
  return [...new Set(ids.filter((x) => typeof x === 'string' && x !== ''))];
}

function bloc(b, i, existantes) {
  const n = `Le bloc ${i + 1}`;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { erreur: `${n} n’est pas lisible.` };
  const texte = (cle, max, libelle) => {
    const v = b[cle] ?? '';
    if (chaine(v) === null) return { erreur: `${n} : ${libelle} n’est pas un texte.` };
    if (longueur(v) > max) return { erreur: `${n} : ${libelle} est trop long (${max} caractères au plus).` };
    return { v };
  };
  switch (b.type) {
    case 'paragraphe': {
      if (!Array.isArray(b.morceaux)) return { erreur: `${n} : le paragraphe n’est pas lisible.` };
      const morceaux = [];
      let total = 0;
      for (const m of b.morceaux) {
        if (!m || typeof m !== 'object' || chaine(m.texte) === null) return { erreur: `${n} : le paragraphe n’est pas lisible.` };
        total += longueur(m.texte);
        const sortie = { texte: m.texte };
        if (m.gras === true) sortie.gras = true;
        if (m.lien !== undefined && m.lien !== null && m.lien !== '') {
          if (chaine(m.lien) === null || !lienSur(m.lien)) return { erreur: `${n} : un lien n’est pas valide. Il doit commencer par https://, http:// ou mailto:.` };
          sortie.lien = m.lien.trim();
        }
        morceaux.push(sortie);
      }
      if (total > LIMITES.paragraphe) return { erreur: `${n} : ce paragraphe est trop long (${LIMITES.paragraphe} caractères au plus).` };
      return { bloc: { type: 'paragraphe', morceaux } };
    }
    case 'intertitre': {
      const t = texte('texte', LIMITES.intertitre, 'l’intertitre');
      return t.erreur ? t : { bloc: { type: 'intertitre', texte: t.v } };
    }
    case 'parole': {
      const t = texte('texte', LIMITES.parole, 'la parole');
      if (t.erreur) return t;
      const r = texte('reference', LIMITES.reference, 'la référence');
      return r.erreur ? r : { bloc: { type: 'parole', texte: t.v, reference: r.v } };
    }
    case 'photo': {
      const id = b.photo ?? '';
      if (chaine(id) === null || (id !== '' && (!EST_UUID.test(id) || !existantes.has(id)))) return { erreur: `${n} : cette photo est introuvable. Ajoutez-la de nouveau.` };
      const l = texte('legende', LIMITES.legende, 'la légende');
      if (l.erreur) return l;
      const d = texte('description', LIMITES.description, 'la description');
      return d.erreur ? d : { bloc: { type: 'photo', photo: id, legende: l.v, description: d.v } };
    }
    case 'video':
    case 'audio': {
      const url = b.url ?? '';
      if (chaine(url) === null) return { erreur: `${n} : le lien n’est pas lisible.` };
      const t = texte('titre', LIMITES.media, 'le titre');
      if (t.erreur) return t;
      let media = null;
      if (url.trim() !== '') {
        media = b.type === 'video' ? reconnaitreVideo(url) : reconnaitreAudio(url);
        if (!media) {
          return { erreur: b.type === 'video'
            ? `${n} : ce lien n’est pas reconnu. Collez un lien YouTube ou Facebook.`
            : `${n} : ce lien n’est pas reconnu. Collez un lien SoundCloud, YouTube ou Facebook.` };
        }
      }
      return { bloc: { type: b.type, url: media ? media.url : '', source: media ? media.source : '', titre: t.v } };
    }
    default:
      return { erreur: `${n} est d’un type inconnu.` };
  }
}

export function validerBrouillon(doc, existantes = new Set()) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { erreur: 'Cet article n’est pas lisible.' };
  const titre = doc.titre ?? '';
  const resume = doc.resume ?? '';
  if (chaine(titre) === null || longueur(titre) > LIMITES.titre) return { erreur: `Le titre est trop long (${LIMITES.titre} caractères au plus).` };
  if (chaine(resume) === null || longueur(resume) > LIMITES.resume) return { erreur: `Le résumé est trop long (${LIMITES.resume} caractères au plus).` };
  if (!Array.isArray(doc.blocs ?? [])) return { erreur: 'Cet article n’est pas lisible.' };
  const entrees = doc.blocs ?? [];
  if (entrees.length > LIMITES.blocs) return { erreur: `Cet article a trop de blocs (${LIMITES.blocs} au plus).` };

  let couverture = null;
  if (doc.couverture !== undefined && doc.couverture !== null) {
    const id = doc.couverture?.photo;
    if (chaine(id) === null || !EST_UUID.test(id) || !existantes.has(id)) return { erreur: 'La photo de couverture est introuvable. Ajoutez-la de nouveau.' };
    couverture = { photo: id };
  }
  const blocs = [];
  for (const [i, b] of entrees.entries()) {
    const r = bloc(b, i, existantes);
    if (r.erreur) return { erreur: r.erreur };
    blocs.push(r.bloc);
  }
  return { document: { titre, resume, couverture, blocs } };
}
