// Commentaires à valider : approuver, supprimer, annuler. La mise en ligne part 20 s après la dernière décision,
// ou au départ de la page.
import { api } from './api.js';
import { echapper } from '../../partage/morceaux.js';

const NBSP = '\u00a0';
const DELAI_MISE_EN_LIGNE = 20000;
const liste = document.getElementById('lettres');

function ilYA(iso, maintenant = new Date()) {
  const minutes = Math.max(0, Math.round((maintenant - new Date(iso)) / 60000));
  if (minutes < 2) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes}${NBSP}minutes`;
  const heures = Math.round(minutes / 60);
  if (heures < 24) return `il y a ${heures}${NBSP}${heures > 1 ? 'heures' : 'heure'}`;
  const jours = Math.round(heures / 24);
  return `il y a ${jours}${NBSP}${jours > 1 ? 'jours' : 'jour'}`;
}
const etat = document.getElementById('etat');
const message = document.getElementById('message');

let enAttente = 0;
let minuterie = 0;
let aMettreEnLigne = false;

function majEtat() {
  etat.textContent = enAttente === 0 ? '' : `${enAttente}${NBSP}en attente`;
}

function dire(texte) {
  message.hidden = !texte;
  message.textContent = texte || '';
}

function lettre(c) {
  const titre = echapper(c.article.titre || 'Sans titre');
  const texte = echapper(c.texte).replace(/\r\n|\n/g, '<br>');
  return `<li class="lettre-com" data-id="${echapper(c.id)}">
      <p class="sur"><span class="capitales">${echapper(c.prenom)} · ${ilYA(c.cree_le)}</span><br>Sur «${NBSP}${titre}${NBSP}»</p>
      <div class="feuille papier">
        <div class="lignes">
          <p>Bonjour Dada,</p>
          <p class="ecrit">${texte}</p>
          <p class="signe">${echapper(c.prenom)}</p>
        </div>
        <div class="decision"><button class="btn" type="button" data-action="approuver">Approuver</button><button class="lien" type="button" data-action="supprimer">Supprimer</button></div>
      </div>
    </li>`;
}

function afficherVide() {
  if (liste.querySelector('.lettre-com')) return;
  liste.innerHTML = '<li class="vide">Aucun commentaire n’attend votre accord. Revenez plus tard : vous le verrez ici dès qu’un lecteur écrira.</li>';
}

function planifier() {
  aMettreEnLigne = true;
  clearTimeout(minuterie);
  minuterie = setTimeout(mettreEnLigne, DELAI_MISE_EN_LIGNE);
}

async function mettreEnLigne() {
  clearTimeout(minuterie);
  if (!aMettreEnLigne) return;
  aMettreEnLigne = false;
  try {
    await api('/api/admin/mettre-en-ligne', { methode: 'POST' });
  } catch (err) {
    aMettreEnLigne = true;
    dire(`${err.message} Touchez « Approuver » sur un autre commentaire, ou revenez sur cette page, pour relancer la mise en ligne.`);
  }
}

async function decider(item, action) {
  const original = item.cloneNode(true);
  const boutons = item.querySelectorAll('button');
  for (const b of boutons) b.disabled = true;
  const id = item.dataset.id;
  try {
    const r = await api(`/api/admin/commentaires/${encodeURIComponent(id)}`, { methode: 'POST', corps: { action } });
    const prenom = item.querySelector('.signe')?.textContent ?? '';
    enAttente = Math.max(0, enAttente - 1);
    majEtat();
    planifier();
    const phrase = action === 'approuver'
      ? `Approuvé${NBSP}: le commentaire de ${echapper(prenom)} paraîtra dans une minute.`
      : `Supprimé${NBSP}: le commentaire de ${echapper(prenom)} ne paraîtra pas.`;
    item.className = 'lettre-com fait';
    item.setAttribute('role', 'status');
    item.innerHTML = `<span>${phrase}</span><button class="lien" type="button">Annuler</button>`;
    item.querySelector('button').addEventListener('click', () => annuler(item, original, r.avant));
  } catch (err) {
    for (const b of boutons) b.disabled = false;
    dire(err.message);
  }
}

async function annuler(item, original, avant) {
  const bouton = item.querySelector('button');
  bouton.disabled = true;
  try {
    await api(`/api/admin/commentaires/${encodeURIComponent(item.dataset.id)}`, {
      methode: 'POST', corps: { action: 'annuler', statut: avant.statut, decide_le: avant.decide_le },
    });
    enAttente += 1;
    majEtat();
    planifier();
    item.replaceWith(original);
    original.querySelector('button')?.focus();
  } catch (err) {
    bouton.disabled = false;
    dire(err.message);
  }
}

liste.addEventListener('click', (e) => {
  const bouton = e.target instanceof Element ? e.target.closest('button[data-action]') : null;
  if (!bouton) return;
  decider(bouton.closest('.lettre-com'), bouton.dataset.action);
});

// Au départ de la page : si une décision n’est pas encore partie en ligne, on la demande maintenant.
function partir() {
  if (!aMettreEnLigne) return;
  aMettreEnLigne = false;
  navigator.sendBeacon?.('/api/admin/mettre-en-ligne', new Blob([], { type: 'text/plain' }));
}
addEventListener('pagehide', partir);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') partir(); });

async function charger() {
  try {
    const commentaires = await api('/api/admin/commentaires?statut=attente');
    enAttente = commentaires.length;
    majEtat();
    liste.innerHTML = commentaires.map(lettre).join('');
    afficherVide();
  } catch (err) {
    liste.innerHTML = `<li class="vide" role="alert">${echapper(err.horsLigne ? 'Pas de réseau pour le moment. Revenez dans un instant.' : err.message)}</li>`;
  }
}

charger();
