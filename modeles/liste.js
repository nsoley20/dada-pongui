// Pages de la liste des articles : /blog/ puis /blog/page/<n>/, 10 articles par page.
// La page 1 montre le plus récent en une et les 9 suivants en liste.
import { echapper } from '../partage/morceaux.js';
import { minutesDeLecture } from '../partage/lecture.js';
import { carteDePublication, estPublication } from './publication.js';
import { documentHtml, imagePhoto, couvertureConnue, baliseDate, minutesTexte, rogner } from './commun.js';

export const PAR_PAGE = 10;

const TETE = [
  '<header class="blog-tete bleu">',
  '  <img class="detoure" src="/assets/charte/dada-debout-trois-quarts-800.webp" srcset="/assets/charte/dada-debout-trois-quarts-800.webp 800w, /assets/charte/dada-debout-trois-quarts-1200.webp 1200w, /assets/charte/dada-debout-trois-quarts-1728.webp 1728w" sizes="min(54vw, 500px)" width="800" height="1067" alt="" fetchpriority="high">',
  '  <p class="chapeau">Ses articles,<br>à lire et à partager.</p>',
  '  <h1 class="titre-portee">Le blog</h1>',
  '</header>',
].join('\n');
const VIDE = '<section class="vide bleu"><p>Les premiers articles arrivent bientôt.</p></section>';

const adresseDeLaPage = (n) => (n === 1 ? '/blog/' : `/blog/page/${n}/`);

function une(article, photos, site, vignettes) {
  if (estPublication(article.contenu)) {
    return [
      '<section class="une bleu" aria-label="Dernière publication">',
      `  <div class="pub-une">${carteDePublication({ article, photos, vignettes, site })}</div>`,
      '</section>',
    ].join('\n');
  }
  const c = article.contenu;
  const couverture = couvertureConnue(c, photos);
  const resume = rogner(c.resume);
  return [
    '<section class="une bleu" aria-label="Dernier article">',
    `  <a class="carte" href="/blog/${echapper(article.adresse)}/">`,
    couverture && `    ${imagePhoto(couverture, { sizes: '(min-width: 900px) 58vw, 100vw', chargement: 'eager' })}`,
    '    <div class="texte">',
    `      <p class="date capitales">${baliseDate(article.publie_le)} · ${minutesTexte(minutesDeLecture(c))}</p>`,
    `      <h2>${echapper(rogner(c.titre))}</h2>`,
    resume && `      <p class="chapeau">${echapper(resume)}</p>`,
    '      <span class="btn">Lire l’article</span>',
    '    </div>',
    '  </a>',
    '</section>',
  ].filter(Boolean).join('\n');
}

function element(article, photos, site, vignettes) {
  if (estPublication(article.contenu)) return `    <li class="pub">${carteDePublication({ article, photos, vignettes, site })}</li>`;
  const c = article.contenu;
  const couverture = couvertureConnue(c, photos);
  const resume = rogner(c.resume);
  return [
    `    <li><a href="/blog/${echapper(article.adresse)}/">`,
    `      <p class="date capitales">${baliseDate(article.publie_le)}</p>`,
    `      <h2>${echapper(rogner(c.titre))}</h2>`,
    resume && `      <p class="chapeau">${echapper(resume)}</p>`,
    couverture && `      ${imagePhoto(couverture, { sizes: '(min-width: 900px) 15rem, 96px' })}`,
    '    </a></li>',
  ].filter(Boolean).join('\n');
}

function precedents(articles, photos, n, site, vignettes) {
  return [
    '<section class="precedents bleu" aria-labelledby="prec">',
    `  <p class="intitule capitales" id="prec">${n === 1 ? 'Articles précédents' : 'Articles plus anciens'}</p>`,
    '  <ol class="articles">',
    ...articles.map((a) => element(a, photos, site, vignettes)),
    '  </ol>',
    '</section>',
  ].join('\n');
}

function navigation(n, total) {
  const liens = [
    n > 1 && `<a class="lien" href="${adresseDeLaPage(n - 1)}">Articles plus récents</a>`,
    n < total && `<a class="lien" href="${adresseDeLaPage(n + 1)}">Articles plus anciens</a>`,
  ].filter(Boolean).join(' ');
  return [
    '<nav class="pages bleu" aria-label="Pages">',
    `  <span class="capitales">Page ${n} sur ${total}</span>`,
    `  <span class="liens">${liens}</span>`,
    '</nav>',
  ].join('\n');
}

export function pagesDeListe({ articles, photos, site, vignettes = new Map() }) {
  const total = Math.max(1, Math.ceil(articles.length / PAR_PAGE));
  return Array.from({ length: total }, (_, i) => {
    const n = i + 1;
    const lot = articles.slice(i * PAR_PAGE, n * PAR_PAGE);
    const enUne = n === 1 ? lot[0] : null;
    const enListe = n === 1 ? lot.slice(1) : lot;
    const corps = [
      TETE,
      articles.length === 0 && VIDE,
      enUne && une(enUne, photos, site, vignettes),
      enListe.length > 0 && precedents(enListe, photos, n, site, vignettes),
      total > 1 && navigation(n, total),
    ].filter(Boolean).join('\n');
    return {
      chemin: n === 1 ? 'blog/index.html' : `blog/page/${n}/index.html`,
      html: documentHtml({
        titre: n === 1 ? 'Le blog · Dada Pongui' : `Le blog, page ${n} · Dada Pongui`,
        description: 'Les articles de Dada Pongui, à lire et à partager.',
        chemin: adresseDeLaPage(n),
        site,
        corps,
      }),
    };
  });
}
