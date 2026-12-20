// Validation du brouillon d’un article à chaque enregistrement. Renvoie { document } normalisé ou { erreur }.
// Un brouillon peut être incomplet (bloc vide, lien en cours de saisie) : seul ce qui est rempli est contrôlé.
import { lienSur } from '../../partage/morceaux.js';
import { reconnaitreAudio, reconnaitreVideo } from '../../partage/medias.js';
import { EST_UUID } from './http.js';

export const LIMITES_PUBLICATION = { texte: 5000, photos: 20, personnes: 10, personne: 60, lieu: 80, fond: 200 };
export const LIMITES = { titre: 200, resume: 400, blocs: 200, paragraphe: 10000, intertitre: 200, parole: 2000, reference: 200, legende: 300, description: 500, media: 200 };

const longueur = (s) => [...s].length;
const chaine = (v) => (typeof v === 'string' ? v : null);

// Identifiants de photos cités par le brouillon, pour vérifier qu’elles existent.
export function photosCitees(doc) {
  const ids = [doc?.couverture?.photo];
  for (const bloc of Array.isArray(doc?.blocs) ? doc.blocs : []) if (bloc?.type === 'photo') ids.push(bloc.photo);
  if (doc?.genre === 'publication') for (const p of Array.isArray(doc.photos) ? doc.photos : []) ids.push(p?.photo);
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

// Une publication rapide : { genre, texte, fond, photos, media, personnes, lieu, parole }. Un brouillon peut être
// incomplet ; le fond ne vaut que pour un texte court sans photo ni média, sinon il est simplement oublié.
function validerPublication(doc, existantes) {
  const L = LIMITES_PUBLICATION;
  const pasLisible = { erreur: 'Cette publication n’est pas lisible.' };
  const texte = doc.texte ?? '';
  if (chaine(texte) === null) return pasLisible;
  if (longueur(texte) > L.texte) return { erreur: `Le texte est trop long (${L.texte} caractères au plus).` };

  const entrees = doc.photos ?? [];
  if (!Array.isArray(entrees)) return pasLisible;
  if (entrees.length > L.photos) return { erreur: `Une publication a ${L.photos} photos au plus.` };
  const photos = [];
  for (const [i, p] of entrees.entries()) {
    const n = `La photo ${i + 1}`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return pasLisible;
    if (chaine(p.photo) === null || !EST_UUID.test(p.photo) || !existantes.has(p.photo)) return { erreur: `${n} est introuvable. Ajoutez-la de nouveau.` };
    const legende = p.legende ?? '';
    const description = p.description ?? '';
    if (chaine(legende) === null || longueur(legende) > LIMITES.legende) return { erreur: `${n} : la légende est trop longue (${LIMITES.legende} caractères au plus).` };
    if (chaine(description) === null || longueur(description) > LIMITES.description) return { erreur: `${n} : la description est trop longue (${LIMITES.description} caractères au plus).` };
    photos.push({ photo: p.photo, legende, description });
  }

  let media = null;
  if (doc.media !== undefined && doc.media !== null) {
    const m = doc.media;
    if (typeof m !== 'object' || Array.isArray(m) || (m.type !== 'video' && m.type !== 'audio')) return { erreur: 'Le lien vidéo ou audio n’est pas lisible.' };
    const url = m.url ?? '';
    const titre = m.titre ?? '';
    if (chaine(url) === null || chaine(titre) === null) return { erreur: 'Le lien vidéo ou audio n’est pas lisible.' };
    if (longueur(titre) > LIMITES.media) return { erreur: `Le titre du média est trop long (${LIMITES.media} caractères au plus).` };
    if (url.trim() !== '') {
      const lu = m.type === 'video' ? reconnaitreVideo(url) : reconnaitreAudio(url);
      if (!lu) {
        return { erreur: m.type === 'video'
          ? 'Ce lien n’est pas reconnu. Collez un lien YouTube ou Facebook.'
          : 'Ce lien n’est pas reconnu. Collez un lien SoundCloud, YouTube ou Facebook.' };
      }
      media = { type: m.type, url: lu.url, source: lu.source, titre };
    }
  }

  const entreesPersonnes = doc.personnes ?? [];
  if (!Array.isArray(entreesPersonnes)) return pasLisible;
  const personnes = [];
  for (const nom of entreesPersonnes) {
    if (chaine(nom) === null) return pasLisible;
    const propre = nom.replace(/\s+/g, ' ').trim();
    if (longueur(propre) > L.personne) return { erreur: `Un nom est trop long (${L.personne} caractères au plus).` };
    if (propre && !personnes.includes(propre)) personnes.push(propre);
  }
  if (personnes.length > L.personnes) return { erreur: `Une publication nomme ${L.personnes} personnes au plus.` };

  const lieuBrut = doc.lieu ?? '';
  if (chaine(lieuBrut) === null) return pasLisible;
  const lieu = lieuBrut.trim();
  if (longueur(lieu) > L.lieu) return { erreur: `Le lieu est trop long (${L.lieu} caractères au plus).` };

  let parole = null;
  if (doc.parole !== undefined && doc.parole !== null) {
    const p = doc.parole;
    if (typeof p !== 'object' || Array.isArray(p) || chaine(p.texte ?? '') === null || chaine(p.reference ?? '') === null) return pasLisible;
    if (longueur(p.texte ?? '') > LIMITES.parole) return { erreur: `La parole est trop longue (${LIMITES.parole} caractères au plus).` };
    if (longueur(p.reference ?? '') > LIMITES.reference) return { erreur: `La référence est trop longue (${LIMITES.reference} caractères au plus).` };
    if ((p.texte ?? '').trim() !== '') parole = { texte: p.texte, reference: p.reference ?? '' };
  }

  const fondVoulu = doc.fond ?? null;
  if (fondVoulu !== null && fondVoulu !== 'bleu' && fondVoulu !== 'or') return { erreur: 'Ce fond n’existe pas.' };
  const fond = fondVoulu && texte.trim() !== '' && longueur(texte.trim()) <= L.fond && photos.length === 0 && media === null ? fondVoulu : null;

  return { document: { genre: 'publication', texte, fond, photos, media, personnes, lieu: lieu || null, parole } };
}

export function validerBrouillon(doc, existantes = new Set()) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { erreur: 'Cet article n’est pas lisible.' };
  if (doc.genre === 'publication') return validerPublication(doc, existantes);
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
