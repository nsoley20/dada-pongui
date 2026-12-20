// Adresses des articles : fabrication depuis un titre et recherche d’une adresse encore libre.
export const ADRESSES_RESERVEES = ['page', 'photos', 'medias'];

const LONGUEUR_MAX = 80;

export function adresseDepuisTitre(titre) {
  let s = String(titre ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe').replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae').replace(/Æ/g, 'AE')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (s.length > LONGUEUR_MAX) {
    let coupe = s.slice(0, LONGUEUR_MAX);
    if (s[LONGUEUR_MAX] !== '-') {
      const dernier = coupe.lastIndexOf('-');
      if (dernier > 0) coupe = coupe.slice(0, dernier);
    }
    s = coupe.replace(/-+$/, '');
  }
  return s || 'article';
}

export function adresseLibre(base, prises) {
  const pris = new Set(prises);
  const occupee = (a) => pris.has(a) || ADRESSES_RESERVEES.includes(a);
  if (!occupee(base)) return base;
  for (let n = 2; ; n++) {
    const suffixe = `-${n}`;
    const debut = String(base).slice(0, LONGUEUR_MAX - suffixe.length).replace(/-+$/, '');
    const candidate = debut + suffixe;
    if (!occupee(candidate)) return candidate;
  }
}
