// Lecture du contenu publié, pour fabriquer le site à chaque déploiement.
import { requete } from './base.js';

export const VERSION_PUBLIEE_SQL = "to_char(mis_a_jour_le at time zone 'UTC', 'YYYYMMDDHH24MISSUS')";

// Identifiants de photos d’un contenu : couverture puis blocs photo, sans doublon, dans l’ordre.
export function photosDuContenu(contenu) {
  const ids = [contenu?.couverture?.photo];
  for (const bloc of contenu?.blocs ?? []) {
    if (bloc?.type === 'photo') ids.push(bloc.photo);
  }
  return [...new Set(ids.filter(Boolean))];
}

export async function lireContenuPublie() {
  const [{ maintenant }] = await requete('select now() as maintenant');

  const articles = (await requete(
    `select id, adresse, en_ligne, publie_le, mis_a_jour_le, ${VERSION_PUBLIEE_SQL} as version_publiee
       from articles
      where en_ligne is not null and adresse is not null
      order by publie_le desc, id`,
  )).map((a) => ({
    id: a.id,
    adresse: a.adresse,
    contenu: a.en_ligne,
    publie_le: a.publie_le,
    mis_a_jour_le: a.mis_a_jour_le,
    version_publiee: a.version_publiee,
  }));

  const commentaires = await requete(
    `select c.id, c.article_id, c.prenom, c.texte, c.cree_le
       from commentaires c
       join articles a on a.id = c.article_id
      where c.statut = 'approuve' and a.en_ligne is not null and a.adresse is not null
      order by c.cree_le, c.id`,
  );

  const ids = [...new Set(articles.flatMap((a) => photosDuContenu(a.contenu)))];
  const photos = ids.length === 0 ? [] : await requete(
    `select id, url_grande, url_petite, largeur, hauteur
       from photos
      where id in (select (jsonb_array_elements_text($1::jsonb))::uuid)`,
    [JSON.stringify(ids)],
  );

  return { maintenant, articles, commentaires, photos };
}
