import { PGlite } from '@electric-sql/pglite';
import { brancher } from '../../api/_lib/base.js';
import { migrer } from '../../scripts/migrer.mjs';

// Base d’essai en mémoire : PGlite, branchée à la place de Neon, migrations passées.
export async function baseEssai() {
  const db = new PGlite();
  brancher({
    requete: async (texte, valeurs) => (await db.query(texte, valeurs)).rows,
    lot: (liste) =>
      db.transaction(async (tx) => {
        const resultats = [];
        for (const [texte, valeurs] of liste) {
          resultats.push((await tx.query(texte, valeurs ?? [])).rows);
        }
        return resultats;
      }),
  });
  await migrer({ journal: () => {} });
  return db;
}
