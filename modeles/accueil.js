// La section « Le blog » de l’accueil, et les repères qui l’accueillent dans index.html.
// La page d’accueil porte des blocs à repères : les liens « Blog » des quatre navigations, la
// place de la section entre « Livres » et « Inviter », et ses styles. La fabrication les remplit
// quand il y a des articles, et les retire sinon : l’accueil redevient alors celui d’avant le blog.
import { echapper } from '../partage/morceaux.js';
import { minutesDeLecture } from '../partage/lecture.js';
import { estPublication, premierePhoto, titreDeContenu } from './publication.js';
import { baliseDate, couvertureConnue, imagePhoto, minutesTexte, rogner } from './commun.js';

// Un bloc va du début de la ligne de « blog:debut » à la fin de la ligne de « blog:fin »,
// saut de ligne compris (\r\n ou \n). Les repères s’écrivent en HTML ou en CSS.
const BLOC = /^[ \t]*(?:<!-- blog:debut -->|\/\* blog:debut \*\/)[\s\S]*?(?:<!-- blog:fin -->|\/\* blog:fin \*\/)[ \t]*\r?\n/gm;
const REPERES = /<!-- blog:(?:debut|fin) -->|\/\* blog:(?:debut|fin) \*\//g;
const PLACE_DE_LA_SECTION = '<!-- blog:section -->';

function articleAccueil(article, photos, vedette = false) {
  const contenu = article.contenu;
  const couverture = estPublication(contenu) ? premierePhoto(contenu, photos) : couvertureConnue(contenu, photos);
  const titre = titreDeContenu(contenu);
  const duree = estPublication(contenu) ? '' : ` · ${minutesTexte(minutesDeLecture(contenu))}`;
  if (vedette) {
    return [
      `    <a class="ba-une" href="/blog/${echapper(article.adresse)}/">`,
      couverture && `      ${imagePhoto(couverture, { sizes: '(min-width: 900px) 52vw, 100vw' })}`,
      '      <div class="ba-texte">',
      `        <p class="ba-date capitales">${baliseDate(article.publie_le)}${duree}</p>`,
      `        <h3>${echapper(titre)}</h3>`,
      `        <span class="btn">${estPublication(contenu) ? 'Voir la publication' : 'Lire l’article'}</span>`,
      '      </div>',
      '    </a>',
    ].filter(Boolean).join('\n');
  }
  return [
    `        <li><a href="/blog/${echapper(article.adresse)}/">`,
    `          <p class="ba-date capitales">${baliseDate(article.publie_le)}</p>`,
    `          <h3>${echapper(titre)}</h3>`,
    couverture && `          ${imagePhoto(couverture, { sizes: '(min-width: 900px) 112px, 96px' })}`,
    '        </a></li>',
  ].filter(Boolean).join('\n');
}

export function sectionAccueil({ articles = [], photos } = {}) {
  if (!articles.length) {
    return [
      '<section class="blog-accueil bleu" id="blog" aria-labelledby="blog-titre">',
      '  <div class="ba-tete">',
      '    <h2 class="titre" id="blog-titre">Le blog</h2>',
      '    <p>Les premiers articles arrivent bientôt.</p>',
      '  </div>',
      '  <p class="ba-tous"><a class="lien" href="/blog/">Tous les articles</a></p>',
      '</section>',
    ].join('\n');
  }
  return [
    '<section class="blog-accueil bleu" id="blog" aria-labelledby="blog-titre">',
    '  <div class="ba-tete">',
    '    <h2 class="titre" id="blog-titre">Le blog</h2>',
    '    <p>Ses derniers articles.</p>',
    '  </div>',
    '  <div class="ba-corps">',
    articleAccueil(articles[0], photos, true),
    '    <div class="ba-suite">',
    articles.length > 1 && [
      '      <ol class="ba-liste">',
      ...articles.slice(1, 3).map((article) => articleAccueil(article, photos)),
      '      </ol>',
    ].filter(Boolean).join('\n'),
    '      <p class="ba-tous"><a class="lien" href="/blog/">Tous les articles</a></p>',
    '    </div>',
    '  </div>',
    '</section>',
  ].filter(Boolean).join('\n');
}

// Sans section (aucun article), chaque bloc disparaît en entier, ses lignes comprises.
// Avec une section, dans chaque bloc, les repères s’effacent (le reste de leur ligne reste), puis
// la section prend la place de « blog:section ». Elle est posée telle quelle : une fonction de
// remplacement, pour que les « $ » de son HTML ne soient pas lus comme des motifs.
export function accueilAvecBlog(source, sectionHtml) {
  if (!sectionHtml) return source.replace(BLOC, '');
  return source.replace(BLOC, (bloc) => bloc.replace(REPERES, '').replaceAll(PLACE_DE_LA_SECTION, () => sectionHtml));
}
