// Tableau de bord : ce qui attend sa réponse, le brouillon, les articles en ligne.
import { api } from './api.js';
import { echapper } from '../../partage/morceaux.js';

const NBSP = '\u00a0';
const racine = typeof document !== 'undefined' ? document.getElementById('tableau') : null;

// Une publication rapide s'ouvre dans l'éditeur rapide, un article dans l'éditeur long.
export function pageDEdition(a) {
  return `/admin/${a.genre === 'publication' ? 'publier' : 'editeur'}.html?id=${encodeURIComponent(a.id)}`;
}

export function titreAffiche(a) {
  if (a.titre) return a.titre;
  if (a.genre === 'publication' && a.debut) return a.debut;
  return a.genre === 'publication' ? 'Publication sans texte' : 'Sans titre';
}

export function pluriel(n, un, plusieurs) { return `${n} ${n > 1 ? plusieurs : un}`; }

export function dateLongue(iso) {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function heureCourte(date) {
  return `${date.getHours()}${NBSP}h${NBSP}${String(date.getMinutes()).padStart(2, '0')}`;
}

export function modifieLe(iso, maintenant = new Date()) {
  const d = new Date(iso);
  const jour = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(maintenant) - jour(d)) / 86400000);
  if (ecart === 0) return `Modifié aujourd’hui à ${heureCourte(d)}`;
  if (ecart === 1) return `Modifié hier à ${heureCourte(d)}`;
  return `Modifié le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
}

export function ilYA(iso, maintenant = new Date()) {
  const minutes = Math.max(0, Math.round((maintenant - new Date(iso)) / 60000));
  if (minutes < 2) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes}${NBSP}minutes`;
  const heures = Math.round(minutes / 60);
  if (heures < 24) return `il y a ${heures}${NBSP}${heures > 1 ? 'heures' : 'heure'}`;
  const jours = Math.round(heures / 24);
  return `il y a ${jours}${NBSP}${jours > 1 ? 'jours' : 'jour'}`;
}

function blocAttente(attente) {
  if (!attente || !(attente.nombre > 0)) return '';
  const n = attente.nombre;
  const phrase = n > 1 ? `<strong>${n} commentaires</strong> attendent votre accord.` : '<strong>1 commentaire</strong> attend votre accord.';
  const recent = attente.plus_recent
    ? `<span class="detail">Le plus récent${NBSP}: ${echapper(attente.plus_recent.prenom)}, ${ilYA(attente.plus_recent.cree_le)}.</span>` : '';
  return `<a class="attente" href="/admin/commentaires.html"><span class="phrase">${phrase}</span>${recent}<span class="btn">Les lire</span></a>`;
}

function blocRetard(retard) {
  if (!retard) return '';
  return `<div class="attente" id="retard"><span class="phrase">Des changements attendent d’être mis en ligne</span>
    <span class="detail" id="retard-detail">Ils partiront tous ensemble sur le site.</span>
    <button class="btn" type="button" id="mettre-en-ligne">Mettre en ligne</button></div>`;
}

function blocBrouillons(brouillons) {
  if (!brouillons.length) return '';
  const lignes = brouillons.map((b) => `<a class="brouillon${b.genre === 'publication' ? ' rapide' : ''}" href="${pageDEdition(b)}">
      <span class="capitales">${modifieLe(b.modifie_le)}</span>
      <strong>${echapper(titreAffiche(b))}</strong>
      <span class="debut">${echapper(b.genre === 'publication' && !b.titre ? '' : (b.debut || ''))}</span></a>`).join('');
  return `<section class="groupe" aria-labelledby="g-brouillon"><h2 class="intitule capitales" id="g-brouillon">Brouillon${brouillons.length > 1 ? 's' : ''} · ${brouillons.length}</h2>${lignes}</section>`;
}

function blocEnLigne(articles) {
  if (!articles.length) return '';
  const lignes = articles.map((a) => {
    const com = a.commentaires > 0 ? pluriel(a.commentaires, 'commentaire', 'commentaires') : 'aucun commentaire';
    const maj = a.a_mettre_a_jour ? '<span class="a-maj capitales">Modifié, pas encore mis à jour</span>' : '';
    const img = a.couverture?.url_petite ? `<img src="${echapper(a.couverture.url_petite)}" alt="" loading="lazy">` : '';
    return `<li><a href="${pageDEdition(a)}"><p class="date capitales">${dateLongue(a.publie_le)}</p><h3>${echapper(titreAffiche(a))}</h3><p class="com">${com}</p>${maj}${img}</a></li>`;
  }).join('');
  return `<section class="groupe" aria-labelledby="g-ligne"><h2 class="intitule capitales" id="g-ligne">En ligne · ${articles.length}</h2><ol class="rangs">${lignes}</ol></section>`;
}

function afficher(t) {
  const vide = !t.brouillons.length && !t.en_ligne.length
    ? '<section class="groupe"><p class="vide">Rien d’écrit pour le moment. Touchez « Quoi de neuf, Dada ? » pour commencer.</p></section>' : '';
  racine.innerHTML = blocAttente(t.attente) + blocRetard(t.retard) + blocBrouillons(t.brouillons) + blocEnLigne(t.en_ligne) + vide;
  const bouton = document.getElementById('mettre-en-ligne');
  if (bouton) bouton.addEventListener('click', () => mettreEnLigne(bouton));
}

const PHRASES = {
  demandee: 'C’est demandé. Les changements seront en ligne dans une minute environ.',
  attente: 'Une mise en ligne vient de partir. Celle-ci suivra dans un instant.',
};

async function mettreEnLigne(bouton) {
  const detail = document.getElementById('retard-detail');
  bouton.disabled = true;
  try {
    const r = await api('/api/admin/mettre-en-ligne', { methode: 'POST' });
    detail.textContent = r.message || PHRASES[r.fabrication] || PHRASES.demandee;
    bouton.hidden = true;
  } catch (err) {
    detail.textContent = err.message;
    bouton.disabled = false;
  }
}

async function charger() {
  try {
    afficher(await api('/api/admin/tableau'));
  } catch (err) {
    racine.innerHTML = `<p class="vide" role="alert">${echapper(err.horsLigne ? 'Pas de réseau pour le moment. Revenez dans un instant.' : err.message)}</p>`;
  }
}

if (racine) {
  document.getElementById('deconnexion').addEventListener('click', async () => {
    try { await api('/api/admin/deconnexion', { methode: 'POST', sansRedirection: true }); } catch { /* on repart quand même à la connexion */ }
    location.assign('/admin/connexion.html');
  });

  charger();
}
