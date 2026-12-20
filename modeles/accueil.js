// La section « Le blog » de l’accueil, et les repères qui l’accueillent dans index.html.
// La page d’accueil porte des blocs à repères : les liens « Blog » des quatre navigations, la
// place de la section entre « Livres » et « Inviter », et ses styles. La fabrication les remplit
// quand il y a des articles, et les retire sinon : l’accueil redevient alors celui d’avant le blog.

// Un bloc va du début de la ligne de « blog:debut » à la fin de la ligne de « blog:fin »,
// saut de ligne compris (\r\n ou \n). Les repères s’écrivent en HTML ou en CSS.
const BLOC = /^[ \t]*(?:<!-- blog:debut -->|\/\* blog:debut \*\/)[\s\S]*?(?:<!-- blog:fin -->|\/\* blog:fin \*\/)[ \t]*\r?\n/gm;
const REPERES = /<!-- blog:(?:debut|fin) -->|\/\* blog:(?:debut|fin) \*\//g;
const PLACE_DE_LA_SECTION = '<!-- blog:section -->';

// Sans section (aucun article), chaque bloc disparaît en entier, ses lignes comprises.
// Avec une section, dans chaque bloc, les repères s’effacent (le reste de leur ligne reste), puis
// la section prend la place de « blog:section ». Elle est posée telle quelle : une fonction de
// remplacement, pour que les « $ » de son HTML ne soient pas lus comme des motifs.
export function accueilAvecBlog(source, sectionHtml) {
  if (!sectionHtml) return source.replace(BLOC, '');
  return source.replace(BLOC, (bloc) => bloc.replace(REPERES, '').replaceAll(PLACE_DE_LA_SECTION, () => sectionHtml));
}
