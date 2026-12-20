// Page d’un article : tête, couverture, corps, envoi et partage, commentaires,
// article précédent. En aperçu : un bandeau, sans formulaire ni version.
import { echapper, texteDesMorceaux } from '../partage/morceaux.js';
import { minutesDeLecture } from '../partage/lecture.js';
import {
  documentHtml, cheminsPhoto, imagePhoto, couvertureConnue, baliseDate, dateLongue, minutesTexte, rogner,
} from './commun.js';
import { corpsEnHtml } from './blocs.js';
import {
  carteDePublication, couper, estPublication, premierePhoto, titreDeContenu, titreDePublication,
} from './publication.js';

const LONGUEUR_DESCRIPTION = 160;

// Le résumé, sinon le début du premier paragraphe, coupé sur un mot.
function descriptionDe(contenu) {
  const resume = rogner(contenu.resume);
  if (resume) return resume;
  const blocs = Array.isArray(contenu.blocs) ? contenu.blocs : [];
  const premier = blocs.find((b) => b?.type === 'paragraphe' && rogner(texteDesMorceaux(b.morceaux)));
  if (!premier) return '';
  const texte = texteDesMorceaux(premier.morceaux).replace(/\s+/g, ' ').trim();
  const car = Array.from(texte);
  if (car.length <= LONGUEUR_DESCRIPTION) return texte;
  let coupe = car.slice(0, LONGUEUR_DESCRIPTION).join('');
  if (car[LONGUEUR_DESCRIPTION] !== ' ') {
    const espace = coupe.lastIndexOf(' ');
    if (espace > 0) coupe = coupe.slice(0, espace);
  }
  return `${coupe.replace(/[\s,;:.!?…·–—-]+$/u, '')}…`;
}

function envoi(titre, url) {
  return [
    '  <div class="envoi bleu">',
    '    <div class="fin-chant" role="presentation"></div>',
    '    <p class="signature">Dada <span class="or">Pongui</span></p>',
    '    <div class="partager">',
    `      <a class="btn" href="${echapper(`https://wa.me/?text=${encodeURIComponent(`${titre} ${url}`)}`)}">Partager sur WhatsApp</a>`,
    `      <a class="lien" href="${echapper(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`)}">Facebook</a>`,
    `      <button class="lien" type="button" data-copier="${echapper(url)}" hidden>Copier le lien</button>`,
    '    </div>',
    '  </div>',
  ].join('\n');
}

function commentaire(c) {
  const texte = echapper(rogner(c.texte)).replace(/\r\n|\n/g, '<br>');
  return `      <li><p>${texte}</p><p class="signe capitales">${echapper(rogner(c.prenom))} · ${baliseDate(c.cree_le)}</p></li>`;
}

function sectionCommentaires(article, commentaires) {
  const n = commentaires.length;
  const titre = n === 0 ? 'Commentaires' : n === 1 ? '1 commentaire' : `${n} commentaires`;
  return [
    '  <section class="commentaires bleu" id="commentaires" aria-labelledby="com-titre">',
    `    <h2 id="com-titre">${titre}</h2>`,
    n > 0 && ['    <ol class="liste-com">', ...commentaires.map(commentaire), '    </ol>'].join('\n'),
    '    <p class="ecrire capitales">Écrire un commentaire</p>',
    '    <p class="merci" id="merci" tabindex="-1">Merci&nbsp;! Il paraîtra ici une fois validé.</p>',
    '    <p class="refus" id="refus" tabindex="-1">Votre commentaire n’est pas parti&nbsp;: écrivez votre prénom et un message de 2&nbsp;000 caractères au plus.</p>',
    '    <form class="feuille papier" id="commentaire" method="post" action="/api/commentaire">',
    `      <input type="hidden" name="article" value="${echapper(article.id)}">`,
    '      <input type="hidden" name="duree" value="">',
    '      <p class="piege" aria-hidden="true"><label>Laissez ce champ vide <input name="site" tabindex="-1" autocomplete="off"></label></p>',
    '      <div class="lignes">',
    '        <p>Bonjour Dada,</p>',
    '        <label class="visually-hidden" for="c-texte">Votre commentaire</label>',
    '        <textarea id="c-texte" name="texte" rows="3" placeholder="votre commentaire" required minlength="2" maxlength="2000"></textarea>',
    '        <p><span class="blanc"><input id="c-nom" name="prenom" placeholder=" " autocomplete="given-name" required maxlength="40"><label class="legende" for="c-nom">votre prénom</label></span></p>',
    '      </div>',
    '    </form>',
    '    <div class="envoyer">',
    '      <button class="btn" type="submit" form="commentaire">Envoyer le commentaire</button>',
    '      <p role="status">Il paraîtra ici une fois validé.</p>',
    '    </div>',
    '  </section>',
  ].filter(Boolean).join('\n');
}

const COMMENTAIRES_APERCU = [
  '  <section class="commentaires bleu" id="commentaires" aria-labelledby="com-titre">',
  '    <h2 id="com-titre">Commentaires</h2>',
  '    <p class="ecrire">Les commentaires s’afficheront ici.</p>',
  '  </section>',
].join('\n');

function suite(precedent, photos) {
  const lignes = ['<nav class="suite bleu" aria-labelledby="suite-titre">'];
  if (precedent) {
    const couverture = estPublication(precedent.contenu) ? premierePhoto(precedent.contenu, photos) : couvertureConnue(precedent.contenu, photos);
    const image = couverture ? imagePhoto(couverture, { sizes: '84px' }) : '';
    lignes.push(
      '  <p class="intitule capitales" id="suite-titre">Article précédent</p>',
      `  <a class="petite" href="/blog/${echapper(precedent.adresse)}/">${image}<span><span class="d capitales">${dateLongue(precedent.publie_le)}</span><strong>${echapper(titreDeContenu(precedent.contenu))}</strong></span></a>`,
    );
  } else {
    lignes.push('  <p class="intitule capitales" id="suite-titre">Continuer la lecture</p>');
  }
  lignes.push('  <a class="lien tous" href="/blog/">Tous les articles</a>', '</nav>');
  return lignes.join('\n');
}

// La page d’une publication : sa carte, la galerie, puis l’envoi, les commentaires et la suite.
function pagePublication({ article, commentaires, precedent, photos, vignettes, site, apercu }) {
  const c = article.contenu;
  const chemin = `/blog/${article.adresse}/`;
  const url = site.adresse + chemin;
  const titre = titreDePublication(c);
  const premiere = premierePhoto(c, photos);
  const texte = rogner(c.texte).replace(/\s+/g, ' ');
  const corps = [
    apercu && '<p class="bandeau-apercu capitales">Aperçu · pas encore en ligne</p>',
    apercu ? '<article>' : `<article data-article="${echapper(article.id)}">`,
    '  <div class="pub-page bleu">',
    '    <p class="meta capitales"><a href="/blog/">Blog</a></p>',
    carteDePublication({ article: { ...article, publie_le: article.publie_le ?? new Date() }, photos, vignettes, site, mode: 'page' }),
    '  </div>',
    envoi(titre, url),
    apercu ? COMMENTAIRES_APERCU : sectionCommentaires(article, commentaires),
    '</article>',
    suite(precedent, photos),
  ];
  return documentHtml({
    titre: `${titre} · Le blog de Dada Pongui`,
    description: texte ? couper(texte, LONGUEUR_DESCRIPTION) : '',
    chemin,
    image: premiere ? cheminsPhoto(premiere).grande : null,
    genre: 'article',
    version: apercu ? null : article.version_publiee,
    site,
    corps: corps.filter(Boolean).join('\n'),
  });
}

export function pageArticle({
  article, commentaires = [], precedent = null, photos, vignettes = new Map(), site, apercu = false,
}) {
  const c = article.contenu;
  if (estPublication(c)) return pagePublication({ article, commentaires, precedent, photos, vignettes, site, apercu });
  const chemin = `/blog/${article.adresse}/`;
  const url = site.adresse + chemin;
  const titre = rogner(c.titre);
  const resume = rogner(c.resume);
  const couverture = couvertureConnue(c, photos);
  const date = article.publie_le ?? new Date(); // un aperçu peut n’avoir jamais été publié

  const corps = [
    apercu && '<p class="bandeau-apercu capitales">Aperçu · pas encore en ligne</p>',
    apercu ? '<article>' : `<article data-article="${echapper(article.id)}">`,
    '  <header class="article-tete bleu">',
    `    <p class="meta capitales"><a href="/blog/">Blog</a> · ${baliseDate(date)} · ${minutesTexte(minutesDeLecture(c))}</p>`,
    `    <h1 class="article-titre">${echapper(titre)}</h1>`,
    resume && `    <p class="chapeau"><span>${echapper(resume)}</span></p>`,
    '  </header>',
    couverture && `  <figure class="couv">${imagePhoto(couverture, { sizes: '(min-width: 1100px) 68rem, 100vw', priorite: 'high' })}</figure>`,
    '  <div class="article-corps papier">',
    corpsEnHtml(c.blocs, { photos, vignettes }),
    '  </div>',
    envoi(titre, url),
    apercu ? COMMENTAIRES_APERCU : sectionCommentaires(article, commentaires),
    '</article>',
    suite(precedent, photos),
  ];

  return documentHtml({
    titre: `${titre} · Le blog de Dada Pongui`,
    description: descriptionDe(c),
    chemin,
    image: couverture ? cheminsPhoto(couverture).grande : null,
    genre: 'article',
    version: apercu ? null : article.version_publiee,
    site,
    progression: true,
    corps: corps.filter(Boolean).join('\n'),
  });
}
