// Applique les migrations de scripts/migrations/ qui n’ont pas encore été faites.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { requete, lot } from '../api/_lib/base.js';

const DOSSIER = fileURLToPath(new URL('./migrations/', import.meta.url));

// Découpe un fichier SQL en instructions : sans lignes de commentaire, coupé sur « ; » en fin de ligne.
export function instructions(texte) {
  const sansCommentaires = texte
    .split(/\r?\n/)
    .filter((ligne) => !/^\s*--/.test(ligne))
    .join('\n');
  return sansCommentaires
    .split(/;[ \t]*(?:\r?\n|$)/)
    .map((morceau) => morceau.trim())
    .filter(Boolean);
}

export async function migrer({ journal = console.log } = {}) {
  await requete('create table if not exists migrations (nom text primary key, faite_le timestamptz not null default now())');
  const faites = new Set((await requete('select nom from migrations')).map((l) => l.nom));
  const fichiers = readdirSync(DOSSIER).filter((f) => /^\d{3}-.+\.sql$/.test(f)).sort();
  for (const fichier of fichiers) {
    if (faites.has(fichier)) continue;
    const liste = instructions(readFileSync(resolve(DOSSIER, fichier), 'utf8')).map((t) => [t, []]);
    liste.push(['insert into migrations (nom) values ($1)', [fichier]]);
    await lot(liste);
    journal(`Migration appliquée : ${fichier}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  migrer().catch((erreur) => {
    console.error(erreur.message);
    process.exit(1);
  });
}
