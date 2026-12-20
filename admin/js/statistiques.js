// Statistiques : trois chiffres, un graphique en barres des 30 derniers jours (SVG dessiné à la main) et les articles les plus lus.
import { api } from './api.js';
import { echapper } from '../../partage/morceaux.js';

const NBSP = '\u00a0';
const racine = document.getElementById('stats');

const nombre = (n) => Number(n).toLocaleString('fr-FR').replace(/\s/g, '\u202f');
const lectures = (n) => `${nombre(n)}${NBSP}${n > 1 ? 'lectures' : 'lecture'}`;
const jourCourt = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(' ', NBSP);

// Une valeur ronde au-dessus du maximum, pour que la graduation se lise : 5, 10, 20, 50, 100…
export function plafondDe(max) {
  if (max <= 5) return 5;
  const dizaine = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 5, 10]) if (m * dizaine >= max) return m * dizaine;
  return 10 * dizaine;
}

export function graphique(parJour) {
  const L = 600;
  const H = 200;
  const haut = 14;
  const bas = 24;
  const gauche = 34;
  const zone = H - haut - bas;
  const max = Math.max(0, ...parJour.map((j) => j.vues));
  const plafond = plafondDe(max);
  const pas = (L - gauche) / parJour.length;
  const largeur = pas * 0.68;
  const total = parJour.reduce((s, j) => s + j.vues, 0);
  const y = (v) => haut + zone - (v / plafond) * zone;
  const barres = parJour.map((j, i) => {
    const h = Math.max(j.vues > 0 ? 2 : 1, (j.vues / plafond) * zone);
    return `<rect class="jour-barre${j.vues === 0 ? ' vide-jour' : ''}" x="${(gauche + i * pas + (pas - largeur) / 2).toFixed(1)}" y="${(haut + zone - h).toFixed(1)}" width="${largeur.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"></rect>`;
  }).join('');
  const premier = parJour[0].jour;
  const dernier = parJour[parJour.length - 1].jour;
  const lignes = [0, plafond / 2, plafond].map((v) => `<line class="ligne" x1="${gauche}" x2="${L}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"></line><text x="${gauche - 6}" y="${(y(v) + 4).toFixed(1)}" class="fin">${nombre(v)}</text>`).join('');
  const titre = `Lectures par jour, du ${jourCourt(premier)} au ${jourCourt(dernier)}`;
  const lignesTableau = parJour.map((j) => `<tr><th scope="row">${jourCourt(j.jour)}</th><td>${j.vues}</td></tr>`).join('');
  return `<svg viewBox="0 0 ${L} ${H}" role="img" aria-labelledby="graphe-titre graphe-desc" focusable="false">
      <title id="graphe-titre">${echapper(titre)}</title>
      <desc id="graphe-desc">${total === 0 ? 'Aucune lecture sur ces 30 jours.' : `${lectures(total)} sur 30${NBSP}jours, jusqu’à ${max}${NBSP}en une journée. Le détail jour par jour est dans le tableau qui suit.`}</desc>
      ${lignes}${barres}
      <text x="${gauche}" y="${H - 6}">${jourCourt(premier)}</text>
      <text x="${L}" y="${H - 6}" class="fin">${jourCourt(dernier)}</text>
    </svg>
    <table class="visually-hidden"><caption>${echapper(titre)}</caption><thead><tr><th scope="col">Jour</th><th scope="col">Lectures</th></tr></thead><tbody>${lignesTableau}</tbody></table>`;
}

function listeArticles(articles) {
  const lus = articles.filter((a) => a.vues_total > 0 || a.commentaires > 0);
  if (!lus.length) return '<p class="vide">Aucun article n’a encore été lu. Les chiffres paraîtront ici dès la première lecture.</p>';
  return `<ol>${lus.map((a) => {
    const com = a.commentaires > 0 ? `${a.commentaires}${NBSP}${a.commentaires > 1 ? 'commentaires' : 'commentaire'}` : 'aucun commentaire';
    return `<li><a href="/blog/${encodeURIComponent(a.adresse)}/">${echapper(a.titre || 'Sans titre')}</a><span class="lectures">${nombre(a.vues_30j)}</span><p class="detail">${lectures(a.vues_30j)} sur 30${NBSP}jours · ${lectures(a.vues_total)} depuis le début · ${com}</p></li>`;
  }).join('')}</ol>`;
}

function afficher(s) {
  const chiffres = [[s.vues_7j, '7 derniers jours'], [s.vues_30j, '30 derniers jours'], [s.vues_total, 'depuis le début']]
    .map(([n, libelle]) => `<li><span class="nombre">${nombre(n)}</span><span class="libelle">${libelle}</span></li>`).join('');
  racine.innerHTML = `<ul class="chiffres" aria-label="Lectures">${chiffres}</ul>
    <section class="graphique" aria-labelledby="g-jours"><h2 class="intitule capitales" id="g-jours">30 derniers jours</h2>${graphique(s.par_jour)}
      <p class="legende-graphique">Chaque barre est un jour, la plus à droite est aujourd’hui. ${s.commentaires_30j > 0 ? `${s.commentaires_30j}${NBSP}${s.commentaires_30j > 1 ? 'commentaires publiés' : 'commentaire publié'} sur la période.` : 'Aucun commentaire publié sur la période.'}</p></section>
    <section class="plus-lus" aria-labelledby="g-plus"><h2 class="intitule capitales" id="g-plus">Les plus lus</h2>${listeArticles(s.articles)}</section>`;
}

async function charger() {
  try {
    afficher(await api('/api/admin/statistiques'));
  } catch (err) {
    racine.innerHTML = `<p class="vide" role="alert">${echapper(err.horsLigne ? 'Pas de réseau pour le moment. Revenez dans un instant.' : err.message)}</p>`;
  }
}

charger();
