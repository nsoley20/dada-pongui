// Temps de lecture d’un article : on ne compte que le corps (paragraphes, intertitres, paroles, légendes).
import { texteDesMorceaux } from './morceaux.js';

const MOTS_PAR_MINUTE = 200;

export function compterMots(texte) {
  return (String(texte ?? '').match(/[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu) ?? []).length;
}

function motsDuBloc(bloc) {
  switch (bloc?.type) {
    case 'paragraphe': return compterMots(texteDesMorceaux(bloc.morceaux));
    case 'intertitre': return compterMots(bloc.texte);
    case 'parole': return compterMots(bloc.texte) + compterMots(bloc.reference);
    case 'photo': return compterMots(bloc.legende);
    default: return 0; // vidéo, audio, type inconnu : rien
  }
}

export function minutesDeLecture(contenu) {
  const blocs = Array.isArray(contenu?.blocs) ? contenu.blocs : [];
  const mots = blocs.reduce((somme, b) => somme + motsDuBloc(b), 0);
  return Math.max(1, Math.ceil(mots / MOTS_PAR_MINUTE));
}
