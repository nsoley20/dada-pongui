// Accès à la base : le reste du code n’utilise que requete() et lot().
// En ligne, c’est Neon (@neondatabase/serverless) ; dans les essais, c’est PGlite, branché par brancher().

let moteur = null;

// Pour les essais seulement : { requete(texte, valeurs) → lignes, lot(liste) → lignes[][] }.
export function brancher(autre) {
  moteur = autre;
}

async function moteurParDefaut() {
  if (moteur) return moteur;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL manque : la base n’est pas reliée.');
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
  moteur = {
    requete: (texte, valeurs) => sql.query(texte, valeurs),
    lot: (liste) => sql.transaction(liste.map(([t, v]) => sql.query(t, v ?? []))),
  };
  return moteur;
}

// Une requête : renvoie les lignes.
export async function requete(texte, valeurs = []) {
  return (await moteurParDefaut()).requete(texte, valeurs);
}

// Plusieurs requêtes [[texte, valeurs], …] en une seule transaction : renvoie les lignes de chacune.
export async function lot(liste) {
  return (await moteurParDefaut()).lot(liste);
}
