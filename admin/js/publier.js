// L'éditeur rapide « Quoi de neuf, Dada ? » : un texte, des photos, un lien, des noms, un lieu.
// Une publication est un article dont le brouillon porte genre: 'publication' (contrat du plan C).
import { api, ErreurApi } from './api.js';
import { televerserPhoto, MESSAGE_PAS_PARTIE } from './photos.js';
import { confirmer } from './confirmer.js';
import { reconnaitre, infosDuLien, NOM_DES_SOURCES, MESSAGES_INCONNU } from './medias.js';
import { echapper } from '../../partage/morceaux.js';

const NBSP = ' ';
const DELAI_ENVOI = 1500;
const DELAI_REESSAI = 15000;
export const MAX_TEXTE = 5000;
export const MAX_PHOTOS = 20;
export const MAX_PERSONNES = 10;
export const MAX_NOM = 60;
export const MAX_LIEU = 80;
export const MAX_FOND = 200;
export const LIEU_PAR_DEFAUT = 'Libreville';
export const MESSAGE_VIDE = 'Écrivez quelques mots ou ajoutez une photo avant de publier.';

/* ---------- fonctions pures ---------- */

// Taille du texte en pixels : grande pour quelques mots, plus petite quand il s'allonge (comme sur Facebook).
export function tailleDuTexte(longueur, { fond = false } = {}) {
  const n = Math.max(0, Number(longueur) || 0);
  if (fond) return n <= 40 ? 38 : n <= 90 ? 32 : n <= 150 ? 27 : 24;
  if (n <= 60) return 32;
  if (n <= 120) return 27;
  if (n <= 240) return 23;
  if (n <= 600) return 20;
  return 18;
}

// Titre de page : la première phrase, coupée à 80 caractères avec « … ».
export function titreDuTexte(texte) {
  const t = String(texte ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const m = t.match(/^.*?[.!?…]+(?=\s|$)/);
  const phrase = (m ? m[0] : t).trim();
  return phrase.length <= 80 ? phrase : `${phrase.slice(0, 79).trimEnd()}…`;
}

// Mosaïque : 1 photo pleine largeur, 2 côte à côte, 3 ou plus une grande à gauche et deux à droite.
export function mosaique(nombre) {
  const n = Math.max(0, Math.floor(Number(nombre) || 0));
  const mode = n === 0 ? 'aucune' : n === 1 ? 'une' : n === 2 ? 'deux' : 'trois';
  const visibles = Math.min(n, 3);
  const enPlus = Math.max(0, n - 3);
  const legende = n === 0 ? '' : enPlus > 0
    ? `${n}${NBSP}photos · les ${enPlus} autres s’ouvrent en galerie`
    : `${n}${NBSP}${n > 1 ? 'photos' : 'photo'}`;
  return { mode, visibles, enPlus, legende };
}

// Le « @nom » en cours d'écriture juste avant le curseur : { debut, fin, requete } ou null.
export function mentionEnCours(texte, curseur = String(texte ?? '').length) {
  const avant = String(texte ?? '').slice(0, curseur);
  const m = avant.match(/(^|\s)@([^\s@]{0,60})$/);
  if (!m) return null;
  const requete = m[2];
  return { debut: curseur - requete.length - 1, fin: curseur, requete };
}

const sansAccent = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Personnes connues dont le nom commence (ou contient) la requête, sans les déjà choisies.
export function proposerPersonnes(personnes, requete, choisies = [], max = 6) {
  const q = sansAccent(requete).trim();
  const pris = new Set(choisies.map(sansAccent));
  const liste = (personnes ?? []).filter((p) => p && p.nom && !pris.has(sansAccent(p.nom)));
  const debut = liste.filter((p) => sansAccent(p.nom).startsWith(q));
  const milieu = liste.filter((p) => !sansAccent(p.nom).startsWith(q) && sansAccent(p.nom).includes(q));
  return [...debut, ...milieu].slice(0, max);
}

// Remplace « @abc » par le nom choisi et garde un espace derrière.
export function insererNom(texte, mention, nom) {
  const t = String(texte ?? '');
  return `${t.slice(0, mention.debut)}${nom} ${t.slice(mention.fin)}`;
}

// « A », « A et B », « A, B et C ».
export function listeDeNoms(noms) {
  if (noms.length <= 1) return noms.join('');
  return `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`;
}

// Le jour où une publication programmée apparaît vraiment : le site se met à jour à 6 h (5 h UTC)
// et à chaque publication. Renvoie null si l'heure choisie coïncide avec un passage.
const PASSAGE_UTC = 5;
export function parutionReelle(iso) {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  const passage = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), PASSAGE_UTC));
  if (passage < t) passage.setUTCDate(passage.getUTCDate() + 1);
  return Math.abs(passage - t) < 60000 ? null : passage;
}

export function phraseDeProgramme(iso) {
  const p = parutionReelle(iso);
  if (!p) return null;
  const jour = p.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Africa/Libreville' });
  return `Elle paraîtra le ${jour} vers 6${NBSP}h.`;
}

export function dateLongue(date) {
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function heureCourte(date) {
  return `${date.getHours()}${NBSP}h${NBSP}${String(date.getMinutes()).padStart(2, '0')}`;
}

export function docVide() {
  return { genre: 'publication', texte: '', fond: null, photos: [], media: null, personnes: [], lieu: null, parole: null };
}

// Remet un document lu sur le serveur ou en local dans la forme du contrat.
export function normaliser(brut) {
  const d = { ...docVide(), ...(brut && typeof brut === 'object' ? brut : {}) };
  d.genre = 'publication';
  d.texte = String(d.texte ?? '');
  d.photos = Array.isArray(d.photos) ? d.photos.filter((p) => p?.photo).map((p) => ({ photo: p.photo, legende: p.legende ?? '', description: p.description ?? '' })) : [];
  d.personnes = Array.isArray(d.personnes) ? d.personnes.filter((n) => typeof n === 'string' && n.trim()) : [];
  d.fond = d.fond === 'bleu' || d.fond === 'or' ? d.fond : null;
  d.lieu = d.lieu || null;
  d.media = d.media?.url ? d.media : null;
  d.parole = d.parole?.texte ? { texte: d.parole.texte, reference: d.parole.reference ?? '' } : null;
  return d;
}

// Le fond ne vaut que pour un texte court, sans photo ni média.
export function fondPossible(doc) {
  return doc.texte.length <= MAX_FOND && doc.photos.length === 0 && !doc.media;
}

export function peutPublier(doc) {
  return doc.texte.trim().length > 0 || doc.photos.length > 0;
}

/* ---------- la page ---------- */

function demarrer() {
  const $ = (i) => document.getElementById(i);
  const params = new URLSearchParams(location.search);
  const etat = {
    id: params.get('id'), version: 0, doc: docVide(), photos: {}, programme: null, personnes: [],
    rev: 0, enAttente: false, envoi: null, horsLigne: false, refuse: false, motif: '', enLigne: false, bloque: false, minuteur: 0, serveur: null,
    mention: null, ouvertDepuis: params.get('ouvrir'),
  };
  const OUVERTE = Boolean(new URLSearchParams(location.search).get('id'));
  const cleLocale = () => `dp-publication-${etat.id || 'nouveau'}`;
  const statut = (t) => { $('etat').textContent = t; };
  const lireLocal = () => { try { return JSON.parse(localStorage.getItem(cleLocale())); } catch { return null; } };
  const garderLocal = (enAttente) => {
    try { localStorage.setItem(cleLocale(), JSON.stringify({ doc: etat.doc, version: etat.version, enAttente, t: Date.now() })); } catch { /* stockage plein */ }
  };
  const lieux = () => { try { const l = JSON.parse(localStorage.getItem('dp-lieux')); return Array.isArray(l) ? l : []; } catch { return []; } };
  const retenirLieu = (lieu) => {
    if (!lieu || lieu === LIEU_PAR_DEFAUT) return;
    try { localStorage.setItem('dp-lieux', JSON.stringify([lieu, ...lieux().filter((l) => l !== lieu)].slice(0, 12))); } catch { /* sans stockage */ }
  };
  const avis = (t) => { const a = $('avis'); a.textContent = t; a.hidden = false; clearTimeout(avis.m); avis.m = setTimeout(() => { a.hidden = true; }, 7000); };

  /* ----- enregistrement : local tout de suite, serveur après 1,5 s ----- */
  function change() {
    etat.rev++;
    etat.enAttente = true;
    etat.refuse = false;
    garderLocal(true);
    rendre();
    clearTimeout(etat.minuteur);
    etat.minuteur = setTimeout(() => envoyer(), DELAI_ENVOI);
  }

  async function envoyer({ keepalive = false } = {}) {
    if (etat.envoi) {
      await etat.envoi;
      if (etat.enAttente && !etat.bloque && !etat.refuse && !etat.horsLigne) return envoyer({ keepalive });
      return;
    }
    if (!etat.enAttente || etat.bloque) return;
    clearTimeout(etat.minuteur);
    etat.envoi = (async () => {
      const rev = etat.rev;
      const doc = JSON.parse(JSON.stringify(etat.doc));
      statut('Enregistrement…');
      try {
        if (!etat.id) {
          const cree = await api('/api/admin/articles', { methode: 'POST', keepalive });
          const ancienne = cleLocale();
          etat.id = cree.id;
          majFin();
          etat.version = cree.version;
          try { localStorage.removeItem(ancienne); } catch { /* sans stockage */ }
          history.replaceState(null, '', `?id=${encodeURIComponent(cree.id)}`);
        }
        const rep = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}`, { methode: 'PUT', corps: { brouillon: doc, version: etat.version }, keepalive });
        etat.version = rep.version;
        etat.horsLigne = false;
        etat.refuse = false;
        etat.motif = '';
        document.body.classList.remove('est-hors-ligne');
        if (rev === etat.rev) {
          etat.enAttente = false;
          garderLocal(false);
          statut(`Enregistré · ${heureCourte(new Date())}`);
        } else {
          garderLocal(true);
          etat.minuteur = setTimeout(() => envoyer(), DELAI_ENVOI);
        }
      } catch (e) {
        if (!(e instanceof ErreurApi) || e.status === 0) { etat.horsLigne = true; document.body.classList.add('est-hors-ligne'); statut('Hors ligne'); return; }
        if (e.status === 409 && e.donnees?.conflit) { ouvrirConflit(e.donnees.serveur); return; }
        if (e.status === 401) { statut('Hors ligne'); return; }
        etat.refuse = e.status === 400 || e.status === 404;
        etat.motif = e.message;
        statut('Pas enregistré');
        avis(e.status === 404 ? 'Cette publication n’existe plus. Votre texte est gardé sur ce téléphone.' : e.message);
      }
    })();
    try { await etat.envoi; } finally { etat.envoi = null; }
  }

  async function vider() {
    for (let i = 0; i < 3 && (etat.enAttente || etat.envoi); i++) {
      // Une coupure passée ne doit pas empêcher d’essayer : une tentative, puis on s’arrête.
      if (etat.bloque || etat.refuse || (etat.horsLigne && i > 0)) break;
      await envoyer();
    }
  }

  setInterval(() => { if (etat.enAttente && !etat.envoi && !etat.bloque && !etat.refuse) envoyer(); }, DELAI_REESSAI);
  addEventListener('online', () => { if (etat.enAttente) { etat.horsLigne = false; document.body.classList.remove('est-hors-ligne'); envoyer(); } });
  addEventListener('offline', () => { if (etat.enAttente) { etat.horsLigne = true; document.body.classList.add('est-hors-ligne'); statut('Hors ligne'); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && etat.enAttente) envoyer({ keepalive: true }); });
  addEventListener('pagehide', () => { if (etat.enAttente) envoyer({ keepalive: true }); });

  /* ----- deux appareils (409) ----- */
  function ouvrirConflit(serveur) {
    etat.bloque = true;
    etat.serveur = serveur;
    statut('Hors ligne');
    $('conflit').showModal();
  }
  const secours = (nom, doc) => { try { localStorage.setItem(`dp-secours-${etat.id}-${nom}`, JSON.stringify({ doc, t: Date.now() })); } catch { /* sans stockage */ } };
  $('conflit').addEventListener('cancel', (e) => e.preventDefault());
  $('conflit-garder').addEventListener('click', () => {
    secours('autre', etat.serveur.brouillon);
    etat.version = etat.serveur.version;
    etat.bloque = false;
    $('conflit').close();
    envoyer();
  });
  $('conflit-prendre').addEventListener('click', async () => {
    secours('telephone', etat.doc);
    let a = { brouillon: etat.serveur.brouillon, version: etat.serveur.version, photos: {} };
    try { a = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}`); } catch { /* on prend ce que le conflit a donné */ }
    etat.version = a.version;
    Object.assign(etat.photos, a.photos ?? {});
    etat.doc = normaliser(a.brouillon);
    etat.enAttente = false;
    etat.bloque = false;
    garderLocal(false);
    $('conflit').close();
    rendre(true);
    statut(`Enregistré · ${heureCourte(new Date())}`);
  });

  /* ----- le texte, sa taille, son fond ----- */
  const zone = $('texte');
  function ajusterTexte() {
    const d = etat.doc;
    const fond = d.fond && fondPossible(d);
    zone.style.fontSize = `${tailleDuTexte(d.texte.length, { fond: Boolean(fond) })}px`;
    zone.style.height = 'auto';
    zone.style.height = `${zone.scrollHeight}px`;
    $('champ-texte').dataset.fond = fond ? d.fond : '';
    $('compte').hidden = d.texte.length < MAX_TEXTE - 400;
    $('compte').textContent = `${d.texte.length}${NBSP}/${NBSP}${MAX_TEXTE}`;
  }
  zone.addEventListener('input', () => {
    etat.doc.texte = zone.value.slice(0, MAX_TEXTE);
    if (etat.doc.fond && !fondPossible(etat.doc)) etat.doc.fond = null;
    change();
    suggererMention();
  });
  zone.addEventListener('keyup', suggererMention);
  zone.addEventListener('click', suggererMention);

  /* ----- @nom ----- */
  async function chargerPersonnes() {
    try { etat.personnes = (await api('/api/admin/personnes')) ?? []; } catch { /* la liste reste vide : on peut écrire un nom */ }
  }
  function suggererMention() {
    const m = mentionEnCours(zone.value, zone.selectionStart);
    etat.mention = m;
    const boite = $('mentions');
    if (!m) { boite.hidden = true; return; }
    const liste = proposerPersonnes(etat.personnes, m.requete, etat.doc.personnes);
    const libre = m.requete.trim() && !liste.some((p) => sansAccent(p.nom) === sansAccent(m.requete));
    boite.innerHTML = liste.map((p) => `<li><button type="button" data-nom="${echapper(p.nom)}">${echapper(p.nom)}</button></li>`).join('')
      + (libre ? `<li><button type="button" data-nom="${echapper(m.requete)}">Ajouter «${NBSP}${echapper(m.requete)}${NBSP}»</button></li>` : '');
    boite.hidden = !boite.innerHTML;
  }
  $('mentions').addEventListener('pointerdown', (e) => e.preventDefault());
  $('mentions').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-nom]');
    if (!b || !etat.mention) return;
    const nom = b.dataset.nom.slice(0, MAX_NOM);
    zone.value = insererNom(zone.value, etat.mention, nom).slice(0, MAX_TEXTE);
    etat.doc.texte = zone.value;
    ajouterPersonne(nom);
    $('mentions').hidden = true;
    etat.mention = null;
    const fin = zone.value.length;
    zone.focus();
    zone.setSelectionRange(fin, fin);
  });
  function ajouterPersonne(nom) {
    const n = nom.trim().slice(0, MAX_NOM);
    if (!n || etat.doc.personnes.some((p) => sansAccent(p) === sansAccent(n))) { change(); return; }
    if (etat.doc.personnes.length >= MAX_PERSONNES) { avis(`Dix personnes au plus.`); change(); return; }
    etat.doc.personnes.push(n);
    change();
  }

  /* ----- le fond ----- */
  document.querySelectorAll('.fonds [data-fond]').forEach((b) => b.addEventListener('click', () => {
    if (!fondPossible(etat.doc)) return;
    etat.doc.fond = b.dataset.fond === 'aucun' ? null : b.dataset.fond;
    change();
  }));

  /* ----- les photos ----- */
  const fichier = $('fichier');
  $('b-photos').addEventListener('click', () => fichier.click());
  fichier.addEventListener('change', async () => {
    const choisis = [...fichier.files].slice(0, Math.max(0, MAX_PHOTOS - etat.doc.photos.length));
    if (fichier.files.length > choisis.length) avis(`${MAX_PHOTOS}${NBSP}photos au plus.`);
    fichier.value = '';
    for (const f of choisis) {
      const li = document.createElement('li');
      li.className = 'envoi-ligne';
      li.textContent = 'Photo en route…';
      $('envois').append(li);
      try {
        const r = await televerserPhoto(f, (p) => { li.textContent = `Photo en route · ${Math.round(p * 100)}${NBSP}%`; });
        etat.photos[r.id] = { url_petite: r.url_petite, url_grande: r.url_grande, largeur: r.largeur, hauteur: r.hauteur };
        etat.doc.photos.push({ photo: r.id, legende: '', description: '' });
        etat.doc.fond = null;
        li.remove();
        change();
      } catch (e) {
        li.textContent = e instanceof ErreurApi && e.status !== 400 ? MESSAGE_PAS_PARTIE : e.message;
        setTimeout(() => li.remove(), 6000);
      }
    }
  });
  $('photos').addEventListener('input', (e) => {
    const li = e.target.closest('li[data-i]');
    if (!li) return;
    const p = etat.doc.photos[Number(li.dataset.i)];
    if (!p) return;
    if (e.target.name === 'legende') p.legende = e.target.value.slice(0, 200);
    if (e.target.name === 'description') p.description = e.target.value.slice(0, 500);
    etat.rev++; etat.enAttente = true; garderLocal(true);
    clearTimeout(etat.minuteur);
    etat.minuteur = setTimeout(() => envoyer(), DELAI_ENVOI);
    rendreCarte();
  });
  $('photos').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    const li = e.target.closest('li[data-i]');
    if (!b || !li) return;
    const i = Number(li.dataset.i);
    const l = etat.doc.photos;
    if (b.dataset.act === 'avant' && i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]];
    else if (b.dataset.act === 'apres' && i < l.length - 1) [l[i + 1], l[i]] = [l[i], l[i + 1]];
    else if (b.dataset.act === 'retirer') l.splice(i, 1);
    else return;
    change();
  });

  /* ----- feuilles : lien, personnes, lieu, parole, programmer ----- */
  let feuilleOuverte = null;
  function ouvrir(nom) {
    for (const s of document.querySelectorAll('.feuille-pub')) s.hidden = s.id !== `f-${nom}`;
    $('voile').hidden = false;
    feuilleOuverte = nom;
    const entree = document.querySelector(`#f-${nom} input, #f-${nom} textarea`);
    if (entree) entree.focus({ preventScroll: true });
  }
  function fermer() {
    for (const s of document.querySelectorAll('.feuille-pub')) s.hidden = true;
    $('voile').hidden = true;
    feuilleOuverte = null;
  }
  $('voile').addEventListener('click', fermer);
  document.querySelectorAll('[data-ferme]').forEach((b) => b.addEventListener('click', fermer));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && feuilleOuverte) fermer(); });
  document.querySelectorAll('[data-ouvre]').forEach((b) => b.addEventListener('click', () => {
    const nom = b.dataset.ouvre;
    if (nom === 'identifier') dessinerPersonnes();
    if (nom === 'lieu') dessinerLieux();
    if (nom === 'parole') { $('parole-texte').value = etat.doc.parole?.texte ?? ''; $('parole-ref').value = etat.doc.parole?.reference ?? ''; }
    if (nom === 'programmer') { $('prog-quand').value = etat.programme ? etat.programme.slice(0, 16) : ''; majPrevenir(); }
    ouvrir(nom);
  }));

  // Lien vidéo ou audio
  $('lien-ok').addEventListener('click', async () => {
    const adresse = $('lien-url').value.trim();
    const msg = $('lien-msg');
    if (!adresse) { msg.textContent = MESSAGES_INCONNU.audio; return; }
    const type = $('lien-type').value;
    const r = reconnaitre(type, adresse);
    if (!r) { msg.textContent = MESSAGES_INCONNU[type]; return; }
    msg.textContent = 'Un instant…';
    let infos = null;
    try { infos = await infosDuLien(r.url); } catch { /* le lien reste valable sans titre */ }
    etat.doc.media = { type: infos?.type ?? type, url: r.url, source: r.source, titre: infos?.titre ?? '' };
    etat.doc.fond = null;
    msg.textContent = '';
    $('lien-url').value = '';
    fermer();
    change();
  });
  $('lien-retirer').addEventListener('click', () => { etat.doc.media = null; fermer(); change(); });

  // Personnes (bouton Identifier)
  function dessinerPersonnes() {
    const q = $('id-chercher').value;
    const choisies = etat.doc.personnes;
    $('id-choisis').innerHTML = choisies.map((n) => `<li><button type="button" data-retire="${echapper(n)}">${echapper(n)} · retirer</button></li>`).join('');
    const liste = proposerPersonnes(etat.personnes, q, choisies, 30);
    $('id-liste').innerHTML = liste.map((p) => `<li><span class="nom">${echapper(p.nom)}<small>${p.fois}${NBSP}${p.fois > 1 ? 'publications' : 'publication'}</small></span><button class="coche" type="button" data-ajoute="${echapper(p.nom)}">Ajouter</button></li>`).join('');
    const libre = q.trim() && !etat.personnes.some((p) => sansAccent(p.nom) === sansAccent(q)) && !choisies.some((n) => sansAccent(n) === sansAccent(q));
    $('id-libre').hidden = !libre;
    $('id-libre-nom').textContent = q.trim();
  }
  $('id-chercher').addEventListener('input', dessinerPersonnes);
  $('f-identifier').addEventListener('click', (e) => {
    const a = e.target.closest('[data-ajoute]');
    const r = e.target.closest('[data-retire]');
    if (a) { ajouterPersonne(a.dataset.ajoute); dessinerPersonnes(); }
    if (r) { etat.doc.personnes = etat.doc.personnes.filter((n) => n !== r.dataset.retire); change(); dessinerPersonnes(); }
  });
  $('id-libre').addEventListener('click', () => { ajouterPersonne($('id-chercher').value); $('id-chercher').value = ''; dessinerPersonnes(); });

  // Lieu
  function dessinerLieux() {
    const l = [LIEU_PAR_DEFAUT, ...lieux().filter((x) => x !== LIEU_PAR_DEFAUT)];
    $('lieux').innerHTML = l.map((x) => `<li><button type="button" data-lieu="${echapper(x)}" ${etat.doc.lieu === x ? 'class="choisi"' : ''}>${echapper(x)}</button></li>`).join('');
    $('lieu-libre').value = '';
  }
  const poserLieu = (lieu) => { etat.doc.lieu = lieu ? lieu.trim().slice(0, MAX_LIEU) || null : null; retenirLieu(etat.doc.lieu); fermer(); change(); };
  $('lieux').addEventListener('click', (e) => { const b = e.target.closest('[data-lieu]'); if (b) poserLieu(b.dataset.lieu); });
  $('lieu-ok').addEventListener('click', () => { if ($('lieu-libre').value.trim()) poserLieu($('lieu-libre').value); });
  $('lieu-retirer').addEventListener('click', () => poserLieu(null));

  // Parole
  $('parole-ok').addEventListener('click', () => {
    const texte = $('parole-texte').value.trim();
    etat.doc.parole = texte ? { texte: texte.slice(0, 1000), reference: $('parole-ref').value.trim().slice(0, 120) } : null;
    fermer();
    change();
  });

  // Programmer
  function majPrevenir() {
    const v = $('prog-quand').value;
    const iso = v ? new Date(v).toISOString() : null;
    const futur = iso && new Date(iso) > new Date();
    const phrase = futur ? phraseDeProgramme(iso) : null;
    $('prog-prevenir').hidden = !phrase;
    $('prog-prevenir').textContent = phrase ?? '';
    $('prog-ok').disabled = !futur;
    $('prog-msg').textContent = v && !futur ? 'Choisissez un moment à venir.' : '';
  }
  $('prog-quand').addEventListener('input', majPrevenir);
  $('prog-ok').addEventListener('click', () => { etat.programme = new Date($('prog-quand').value).toISOString(); fermer(); rendre(); });
  $('prog-retirer').addEventListener('click', () => { etat.programme = null; fermer(); rendre(); });

  /* ----- l'aperçu de la carte publique ----- */
  function carteHtml() {
    const d = etat.doc;
    const avec = d.personnes.length ? ` <span class="avec">avec ${listeDeNoms(d.personnes.map((n) => `<b>${echapper(n)}</b>`))}</span>` : '';
    const quand = etat.programme ? new Date(etat.programme) : new Date();
    const date = `${dateLongue(quand)}${d.lieu ? ` · ${echapper(d.lieu)}` : ''}`;
    const fond = d.fond && fondPossible(d) ? d.fond : '';
    const m = mosaique(d.photos.length);
    const figs = d.photos.slice(0, m.visibles).map((p) => {
      const u = etat.photos[p.photo];
      return `<figure>${u ? `<img src="${echapper(u.url_petite)}" alt="${echapper(p.legende)}">` : ''}</figure>`;
    }).join('');
    const legendes = d.photos.filter((p) => p.legende).slice(0, 3).map((p) => `<li>${echapper(p.legende)}</li>`).join('');
    let media = '';
    if (d.media) media = `<div class="carte-lien"><div class="vign">${d.media.type === 'audio' ? 'Audio' : 'Vidéo'}<br>${echapper(NOM_DES_SOURCES[d.media.source] ?? '')}</div><div><small>${echapper(NOM_DES_SOURCES[d.media.source] ?? '')} · reconnu</small><strong>${echapper(d.media.titre || 'Lien enregistré')}</strong></div></div>`;
    const parole = d.parole ? `<blockquote class="parole-pub"><p>${echapper(d.parole.texte)}</p>${d.parole.reference ? `<cite>${echapper(d.parole.reference)}</cite>` : ''}</blockquote>` : '';
    const texte = d.texte ? `<p class="txt${fond ? ` fond-${fond}` : ''}" style="font-size:${tailleDuTexte(d.texte.length, { fond: Boolean(fond) })}px">${echapper(d.texte)}</p>` : '';
    return `<article class="post"><div class="auteur"><span class="av"><img src="/assets/charte/dp-monogramme-blanc.svg" alt=""></span><div><strong>Dada Pongui${avec}</strong><small>${date}</small></div></div>
      ${texte}${m.mode === 'aucune' ? '' : `<div class="mosaique m-${m.mode}">${figs}</div><p class="encore">${m.enPlus ? `${d.photos.length}${NBSP}photos · voir la galerie` : m.legende}</p>`}
      ${legendes ? `<ul class="legendes-pub">${legendes}</ul>` : ''}${media}${parole}
      <div class="bas"><span>Commenter</span><span>Partager sur WhatsApp</span></div></article>`;
  }
  function rendreCarte() {
    const h = carteHtml();
    $('apercu').innerHTML = h;
    if (!$('public').hidden) $('public-carte').innerHTML = h;
  }
  $('voir-lecteurs').addEventListener('click', () => { $('public').hidden = false; $('public-carte').innerHTML = carteHtml(); scrollTo(0, 0); });
  $('public-fermer').addEventListener('click', () => { $('public').hidden = true; });

  /* ----- l'écran ----- */
  function rendre(depuisServeur = false) {
    const d = etat.doc;
    if (depuisServeur || zone.value !== d.texte) zone.value = d.texte;
    ajusterTexte();
    majFin();
    const fondOk = fondPossible(d);
    document.querySelectorAll('.fonds [data-fond]').forEach((b) => {
      const actif = (d.fond ?? 'aucun') === b.dataset.fond;
      b.setAttribute('aria-pressed', String(actif));
      b.disabled = !fondOk;
    });
    $('fond-aide').textContent = fondOk ? '' : 'Un fond va avec un texte court, sans photo ni lien.';
    // photos
    $('photos').innerHTML = d.photos.map((p, i) => {
      const u = etat.photos[p.photo];
      return `<li data-i="${i}"><div class="ph-image">${u ? `<img src="${echapper(u.url_petite)}" alt="">` : ''}</div>
        <div class="ph-champs"><label>Légende<input name="legende" maxlength="200" value="${echapper(p.legende)}"></label>
        <label>Description<textarea name="description" rows="2" maxlength="500">${echapper(p.description)}</textarea></label>
        <div class="ph-actions"><button type="button" data-act="avant" ${i === 0 ? 'disabled' : ''}>Avant</button><button type="button" data-act="apres" ${i === d.photos.length - 1 ? 'disabled' : ''}>Après</button><button type="button" data-act="retirer">Retirer</button></div></div></li>`;
    }).join('');
    const m = mosaique(d.photos.length);
    $('photos-compte').textContent = m.legende;
    $('photos-compte').hidden = !m.legende;
    $('b-photos').disabled = d.photos.length >= MAX_PHOTOS;
    // en-tête
    $('avec').innerHTML = (d.personnes.length ? `avec <b>${echapper(listeDeNoms(d.personnes))}</b>` : '') + (d.lieu ? `${d.personnes.length ? ' · ' : ''}à <b>${echapper(d.lieu)}</b>` : '');
    // boutons du bac
    const etiquette = (id, fait, petit) => { const b = $(id); b.classList.toggle('fait', fait); b.querySelector('small').textContent = petit; };
    etiquette('b-photos', d.photos.length > 0, d.photos.length ? `${d.photos.length}${NBSP}${d.photos.length > 1 ? 'choisies' : 'choisie'}` : 'jusqu’à 20');
    etiquette('b-lien', Boolean(d.media), d.media ? `1${NBSP}lien` : 'un lien');
    etiquette('b-id', d.personnes.length > 0, d.personnes.length ? `${d.personnes.length}${NBSP}${d.personnes.length > 1 ? 'personnes' : 'personne'}` : 'des noms');
    etiquette('b-lieu', Boolean(d.lieu), d.lieu ?? LIEU_PAR_DEFAUT);
    etiquette('b-parole', Boolean(d.parole), d.parole ? 'ajoutée' : 'un verset');
    etiquette('b-prog', Boolean(etat.programme), etat.programme ? new Date(etat.programme).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'plus tard');
    $('lien-retirer').hidden = !d.media;
    $('lien-actuel').textContent = d.media ? `${NOM_DES_SOURCES[d.media.source] ?? ''}${d.media.titre ? ` : ${d.media.titre}` : ''}` : '';
    $('publier').textContent = libellePublier();
    $('prog-retirer').hidden = !etat.programme;
    $('programme-resume').hidden = !etat.programme;
    if (etat.programme) $('programme-resume').textContent = `Prévue le ${new Date(etat.programme).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}. ${phraseDeProgramme(etat.programme) ?? ''}`.trim();
    $('titre-page').textContent = d.texte ? `Titre de la page : ${titreDuTexte(d.texte)}` : '';
    rendreCarte();
  }

  /* ----- publier ----- */
  $('publier').addEventListener('click', async () => {
    const erreur = (t) => { $('pub-erreur').textContent = t; $('pub-erreur').hidden = false; $('publier').disabled = false; $('publier').textContent = libellePublier(); };
    $('pub-erreur').hidden = true;
    if (!peutPublier(etat.doc)) { erreur(MESSAGE_VIDE); return; }
    if (etat.programme && new Date(etat.programme) <= new Date()) { erreur('Le moment choisi est passé. Touchez « Programmer » pour en choisir un autre.'); return; }
    $('publier').disabled = true;
    change();
    $('publier').textContent = etat.programme ? 'Programmation…' : etat.enLigne ? 'Mise à jour…' : 'Publication…';
    await vider();
    if (etat.horsLigne) { erreur('Pas de réseau pour le moment. Votre texte est gardé : réessayez au retour du réseau.'); return; }
    if (etat.refuse && etat.motif) { erreur(etat.motif); return; }
    if (etat.enAttente || !etat.id) { erreur('Cela n’a pas marché. Votre texte est gardé : réessayez dans un instant.'); return; }
    try {
      const r = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}/publier`, { methode: 'POST', corps: { programme_le: etat.programme } });
      retenirLieu(etat.doc.lieu);
      try { localStorage.removeItem(cleLocale()); } catch { /* sans stockage */ }
      try {
        if (r.message) sessionStorage.setItem('dp-message-publication', r.message);
        else sessionStorage.removeItem('dp-message-publication');
      } catch { /* sans stockage */ }
      const q = new URLSearchParams({ id: etat.id, adresse: r.adresse, version: r.version_publiee });
      if (r.programme && etat.programme) q.set('programme', etat.programme);
      location.assign(`/admin/publication.html?${q}`);
    } catch (e) { erreur(e.message); }
  });
  $('fermer').addEventListener('click', async () => { await vider(); location.assign('/admin/'); });

  /* ----- retirer du site, supprimer ----- */
  function libellePublier() { return etat.programme ? 'Programmer' : etat.enLigne ? 'Mettre à jour' : 'Publier'; }
  function majFin() {
    document.querySelector('.pl-tete h1').textContent = etat.enLigne || OUVERTE ? 'Modifier la publication' : 'Créer une publication';
    $('pl-fin').hidden = !etat.id;
    $('retirer-site').hidden = !etat.enLigne;
  }
  $('supprimer').addEventListener('click', async () => {
    const ok = await confirmer({
      titre: `Supprimer cette publication${NBSP}?`,
      texte: etat.enLigne ? 'Elle disparaîtra du site et du back office, avec ses commentaires.' : 'Elle disparaîtra pour de bon.',
      oui: 'Supprimer définitivement',
    });
    if (!ok) return;
    clearTimeout(etat.minuteur);
    etat.bloque = true; // plus aucun enregistrement : la publication s’en va
    try {
      if (etat.envoi) await etat.envoi.catch(() => {});
      await api(`/api/admin/articles/${encodeURIComponent(etat.id)}`, { methode: 'DELETE' });
      etat.enAttente = false;
      try { localStorage.removeItem(cleLocale()); } catch { /* sans stockage */ }
      location.assign('/admin/');
    } catch (e) {
      etat.bloque = false;
      if (e.status === 404) { etat.enAttente = false; location.assign('/admin/'); return; }
      avis(e.message);
    }
  });
  $('retirer-site').addEventListener('click', async () => {
    const ok = await confirmer({
      titre: `Retirer du site${NBSP}?`,
      texte: 'Elle ne sera plus visible sur le blog. Elle reste ici, et vous pourrez la publier de nouveau.',
      oui: 'Retirer du site',
      non: 'Non, la laisser',
    });
    if (!ok) return;
    try {
      const r = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}/retirer`, { methode: 'POST' });
      etat.enLigne = false;
      rendre();
      avis(r?.message ?? 'Retiré. Elle disparaîtra du site dans une minute.');
    } catch (e) { avis(e.message); }
  });

  /* ----- ouverture ----- */
  async function ouvrirLaPage() {
    chargerPersonnes();
    let serveur = null;
    if (etat.id) {
      try { serveur = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}`); } catch (e) {
        if (e.status === 404) { avis('Cette publication n’existe plus.'); statut('Introuvable'); return; }
        if (e.status === 0) { etat.horsLigne = true; document.body.classList.add('est-hors-ligne'); } else { statut('Pas ouverte'); avis(e.message); return; }
      }
    }
    const local = lireLocal();
    let doc = serveur?.brouillon;
    if (serveur) { etat.version = serveur.version; etat.photos = { ...(serveur.photos ?? {}) }; etat.enLigne = Boolean(serveur.en_ligne); etat.programme = serveur.programme_le ?? null; }
    if (local?.enAttente && local.doc && (!serveur || local.t > Date.parse(serveur.modifie_le))) {
      doc = local.doc; etat.version = local.version ?? etat.version; etat.enAttente = true;
    } else if (!serveur && etat.id && local?.doc) { doc = local.doc; etat.version = local.version ?? 0; }
    else if (local?.enAttente && local.doc && serveur) secours('telephone', local.doc);
    etat.doc = normaliser(doc);
    rendre(true);
    if (etat.horsLigne) statut('Hors ligne');
    else if (etat.enAttente) { statut('Enregistrement…'); envoyer(); }
    else statut(etat.id ? 'Enregistré' : 'Nouvelle publication');
    if (!etat.id && !etat.enAttente) {
      if (etat.ouvertDepuis === 'photos') fichier.click();
      else if (etat.ouvertDepuis === 'video') { $('lien-type').value = 'video'; ouvrir('lien'); } else zone.focus();
    }
  }
  ouvrirLaPage();
}

if (typeof document !== 'undefined' && document.getElementById('texte')) demarrer();
