import { PGlite } from '@electric-sql/pglite';
import { brancher } from '../../api/_lib/base.js';
import { migrer } from '../../scripts/migrer.mjs';

function nombresDeBase(resultat) {
  for (const champ of resultat.fields) {
    if (champ.dataTypeID !== 20) continue;
    for (const ligne of resultat.rows) {
      if (ligne[champ.name] !== null) ligne[champ.name] = String(ligne[champ.name]);
    }
  }
  return resultat.rows;
}

// Base d’essai en mémoire : PGlite, branchée à la place de Neon, migrations passées.
export async function baseEssai() {
  const db = new PGlite({ parsers: { 20: (x) => x } });
  brancher({
    requete: async (texte, valeurs) => nombresDeBase(await db.query(texte, valeurs)),
    lot: (liste) =>
      db.transaction(async (tx) => {
        const resultats = [];
        for (const [texte, valeurs] of liste) {
          resultats.push(nombresDeBase(await tx.query(texte, valeurs ?? [])));
        }
        return resultats;
      }),
  });
  await migrer({ journal: () => {} });
  return db;
}
