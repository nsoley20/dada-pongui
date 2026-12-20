// L'éditeur : la page telle qu'elle sera lue, des blocs, un enregistrement qui ne perd rien.
// Les fonctions pures (htmlEnMorceaux, tempsDeLecture, adresseDeLien…) n'ont besoin d'aucun DOM : elles sont testées en Node.
import { api, ErreurApi } from './api.js';
import { morceauxEnHtml, echapper, lienSur } from '../../partage/morceaux.js';
import { televerserPhoto, MESSAGE_PAS_PARTIE } from './photos.js';
import { reconnaitre, infosDuLien, MESSAGES_INCONNU, NOM_DES_SOURCES } from './medias.js';

const NBSP = ' ';
const DELAI_ENVOI = 1500;
const DELAI_REESSAI = 15000;

/* ===================== Fonctions pures ===================== */

const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' };

export function decoderEntites(texte) {
  return String(texte).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isFinite(n) || n < 0 || n > 0x10ffff) return m;
      const c = String.fromCodePoint(n);
      return c === ' ' ? ' ' : c;
    }
    return ENTITES[e.toLowerCase()] ?? m;
  });
}

const ETIQUETTES_GRAS = new Set(['strong', 'b']);
const ETIQUETTES_VIDES = new Set(['br', 'img', 'hr', 'input', 'wbr']);
const ETIQUETTES_BLOC = new Set(['div', 'p', 'li']);

function attribut(attributs, nom) {
  const m = attributs.match(new RegExp(`\\b${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decoderEntites(m[1] ?? m[2] ?? m[3] ?? '') : null;
}

// Un HTML simple (gras, liens, retours à la ligne) en morceaux { texte, gras?, lien? }.
export function htmlEnMorceaux(html) {
  const brut = [];
  const pile = [];
  const style = () => {
    let gras = false;
    let lien = null;
    for (const p of pile) { if (p.gras) gras = true; if (p.lien) lien = p.lien; }
    return { gras, lien };
  };
  const tout = String(html ?? '').replace(/<!--[\s\S]*?-->/g, '');
  const re = /<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|([^<]+|<)/gi;
  let m;
  while ((m = re.exec(tout))) {
    if (m[4] !== undefined) {
      const texte = decoderEntites(m[4]);
      if (texte) brut.push({ texte, ...style() });
      continue;
    }
    const ferme = m[1] === '/';
    const nom = m[2].toLowerCase();
    if (nom === 'br') { if (!ferme) brut.push({ texte: '\n', ...style() }); continue; }
    if (ETIQUETTES_VIDES.has(nom)) continue;
    if (ferme) {
      for (let i = pile.length - 1; i >= 0; i--) {
        if (pile[i].nom === nom) { pile.length = i; break; }
      }
      if (ETIQUETTES_BLOC.has(nom) && brut.length) brut.push({ texte: '\n', gras: false, lien: null });
      continue;
    }
    if (ETIQUETTES_BLOC.has(nom) && brut.length && brut[brut.length - 1].texte !== '\n') brut.push({ texte: '\n', gras: false, lien: null });
    const gras = ETIQUETTES_GRAS.has(nom) || (nom === 'span' && /font-weight\s*:\s*(bold|[6-9]00)/i.test(attribut(m[3], 'style') ?? ''));
    let lien = null;
    if (nom === 'a') lien = lienSur(attribut(m[3], 'href') ?? '');
    pile.push({ nom, gras, lien });
  }
  // On fusionne les voisins de même style, puis on enlève les retours à la ligne du début et de la fin.
  const fusion = [];
  for (const p of brut) {
    const dernier = fusion[fusion.length - 1];
    if (dernier && dernier.gras === p.gras && dernier.lien === p.lien) dernier.texte += p.texte;
    else fusion.push({ ...p });
  }
  while (fusion.length && /^\n+$/.test(fusion[0].texte)) fusion.shift();
  while (fusion.length && /^\n+$/.test(fusion[fusion.length - 1].texte)) fusion.pop();
  if (fusion.length) {
    fusion[0].texte = fusion[0].texte.replace(/^\n+/, '');
    fusion[fusion.length - 1].texte = fusion[fusion.length - 1].texte.replace(/\n+$/, '');
  }
  return fusion.filter((p) => p.texte !== '').map((p) => {
    const morceau = { texte: p.texte };
    if (p.gras) morceau.gras = true;
    if (p.lien) morceau.lien = p.lien;
    return morceau;
  });
}

export function texteDesBlocs(blocs) {
  return (blocs ?? []).map((b) => {
    if (b.type === 'paragraphe') return (b.morceaux ?? []).map((m) => m.texte).join('');
    if (b.type === 'intertitre' || b.type === 'parole') return b.texte ?? '';
    return '';
  }).join(' ');
}

// Les mots divisés par 200, arrondis au-dessus, une minute au moins.
export function tempsDeLecture(doc) {
  const mots = texteDesBlocs(doc?.blocs).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(mots / 200));
}

// Ce qu'elle tape dans le tiroir du lien, rendu sûr (https:// ajouté, mailto: pour une adresse e-mail), ou null.
export function adresseDeLien(saisie) {
  const s = String(saisie ?? '').trim();
  if (!s) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return lienSur(s);
  if (/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(s)) return lienSur(`mailto:${s}`);
  return /\s/.test(s) ? null : lienSur(`https://${s}`);
}

export function heureCourte(date) {
  return `${date.getHours()}${NBSP}h${NBSP}${String(date.getMinutes()).padStart(2, '0')}`;
}

export const BLOC_VIDE = { titre: '', resume: '', couverture: null, blocs: [] };

/* ===================== L'éditeur (navigateur) ===================== */

const PICTO_RONDE = '<svg viewBox="-9 -6 18 12" aria-hidden="true"><path d="M-8 0a8 5.4 0 1 0 16 0a8 5.4 0 1 0-16 0ZM2.64-3.77A4.6 2.7-55 1 0-2.64 3.77A4.6 2.7-55 1 0 2.64-3.77Z" fill-rule="evenodd"/></svg>';
const PICTO_RECONNU = '<svg viewBox="-9 -6 18 12" aria-hidden="true"><ellipse rx="7.6" ry="5" transform="rotate(-22)"/></svg>';
const NOMS_BLOCS = { paragraphe: 'Paragraphe', intertitre: 'Intertitre', parole: 'Parole', photo: 'Photo', video: 'Vidéo', audio: 'Audio' };
const CLASSES_BLOCS = {
  paragraphe: 'bloc-texte', intertitre: 'bloc-intertitre', parole: 'bloc-parole',
  photo: 'bloc-media bloc-photo', video: 'bloc-media bloc-video', audio: 'bloc-media bloc-audio',
};

function demarrer() {
  const $ = (i) => document.getElementById(i);
  const feuille = document.querySelector('.ed-feuille');
  const ol = $('blocs');
  const etatEl = $('etat');
  const params = new URLSearchParams(location.search);

  const etat = {
    id: params.get('id'), version: 0, enLigne: false, photos: {}, couverture: null,
    rev: 0, enAttente: false, envoi: null, horsLigne: false, refuse: false, bloque: false, minuteur: 0,
    actif: null, plage: null, apres: null, serveur: null,
  };

  /* ---------- petits outils ---------- */
  const cleLocale = () => `dp-brouillon-${etat.id || 'nouveau'}`;
  function lireLocal() {
    try { return JSON.parse(localStorage.getItem(cleLocale())); } catch { return null; }
  }
  function garderLocal(enAttente) {
    try { localStorage.setItem(cleLocale(), JSON.stringify({ doc: collecter(), version: etat.version, enAttente, t: Date.now() })); } catch { /* stockage plein ou refusé */ }
  }
  function garderSecours(nom, doc) {
    try { localStorage.setItem(`dp-secours-${etat.id}-${nom}`, JSON.stringify({ doc, t: Date.now() })); } catch { /* idem */ }
  }
  function statut(texte) { etatEl.textContent = texte; }
  function montrerHorsLigne(oui) {
    etat.horsLigne = oui;
    document.body.classList.toggle('est-hors-ligne', oui);
  }
  let minuteurAvis = 0;
  function avis(texte, action = null, duree = 6000) {
    const p = $('avis');
    p.textContent = texte;
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lien';
      b.textContent = action.libelle;
      b.addEventListener('click', () => { p.hidden = true; clearTimeout(minuteurAvis); action.fait(); });
      p.append(b);
    }
    p.hidden = false;
    clearTimeout(minuteurAvis);
    minuteurAvis = setTimeout(() => { p.hidden = true; }, duree);
  }
  const blocsLi = () => [...ol.children].filter((c) => c.classList.contains('bloc'));
  document.querySelectorAll('[data-ferme]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  document.querySelectorAll('dialog[closedby="any"]').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('conflit').addEventListener('cancel', (e) => e.preventDefault());

  /* ---------- le document, lu depuis la page ---------- */
  function unLigne(v) { return v.replace(/\s*\n\s*/g, ' ').trim(); }
  function blocDe(li) {
    const type = li.dataset.type;
    const b = li._b ?? {};
    if (type === 'paragraphe') {
      const morceaux = htmlEnMorceaux(li.querySelector('.texte').innerHTML);
      return morceaux.length ? { type, morceaux } : null;
    }
    if (type === 'intertitre') {
      const texte = unLigne(li.querySelector('.texte').textContent);
      return texte ? { type, texte } : null;
    }
    if (type === 'parole') {
      const texte = li.querySelector('textarea.texte').value.trim();
      if (!texte) return null;
      const reference = li.querySelector('.pied-carte input').value.trim();
      return reference ? { type, texte, reference } : { type, texte };
    }
    if (type === 'photo') {
      if (!b.photo) return null;
      const bloc = { type, photo: b.photo };
      const legende = li.querySelector('[data-champ="legende"]').value.trim();
      const description = li.querySelector('[data-champ="description"]').value.trim();
      if (legende) bloc.legende = legende;
      if (description) bloc.description = description;
      return bloc;
    }
    if (!b.url) return null;
    const bloc = { type, url: b.url, source: b.source };
    const titre = (li.querySelector('[data-champ="titre"]')?.value ?? b.titre ?? '').trim();
    if (titre) bloc.titre = titre;
    return bloc;
  }
  function collecter() {
    return {
      titre: unLigne($('titre').value),
      resume: unLigne($('resume').value),
      couverture: etat.couverture ? { photo: etat.couverture } : null,
      blocs: blocsLi().map(blocDe).filter(Boolean),
    };
  }

  /* ---------- enregistrement ---------- */
  function marquerModifie() {
    etat.rev += 1;
    etat.enAttente = true;
    etat.refuse = false;
    garderLocal(true);
    $('temps-lecture').textContent = `${tempsDeLecture(collecter())}${NBSP}min de lecture`;
    if (etat.bloque) return;
    if (etat.horsLigne) { statut('Hors ligne'); return; }
    statut('Enregistrement…');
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
      const doc = collecter();
      statut('Enregistrement…');
      try {
        if (!etat.id) {
          const cree = await api('/api/admin/articles', { methode: 'POST', keepalive });
          const ancienne = cleLocale();
          etat.id = cree.id;
          etat.version = cree.version;
          try { localStorage.removeItem(ancienne); } catch { /* sans stockage */ }
          history.replaceState(null, '', `?id=${encodeURIComponent(cree.id)}`);
        }
        const rep = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}`, { methode: 'PUT', corps: { brouillon: doc, version: etat.version }, keepalive });
        etat.version = rep.version;
        montrerHorsLigne(false);
        if (rev === etat.rev) {
          etat.enAttente = false;
          garderLocal(false);
          statut(`Enregistré · ${heureCourte(new Date())}`);
        } else {
          garderLocal(true);
          clearTimeout(etat.minuteur);
          etat.minuteur = setTimeout(() => envoyer(), DELAI_ENVOI);
        }
      } catch (e) {
        if (!(e instanceof ErreurApi) || e.status === 0) { montrerHorsLigne(true); statut('Hors ligne'); return; }
        if (e.status === 409 && e.donnees?.conflit) { ouvrirConflit(e.donnees.serveur); return; }
        if (e.status === 401) { statut('Hors ligne'); return; }
        etat.refuse = e.status === 400 || e.status === 404;
        etat.motif = e.message;
        statut('Pas enregistré');
        avis(e.status === 404 ? 'Cet article n’existe plus. Votre texte est gardé sur ce téléphone.' : e.message, null, 9000);
      }
    })();
    try { await etat.envoi; } finally { etat.envoi = null; }
  }

  async function vider() {
    for (let i = 0; i < 3 && (etat.enAttente || etat.envoi); i++) {
      if (etat.bloque || etat.refuse || (etat.horsLigne && i > 0)) break;
      await envoyer();
    }
  }

  setInterval(() => { if (etat.enAttente && !etat.envoi && !etat.bloque && !etat.refuse) envoyer(); }, DELAI_REESSAI);
  addEventListener('online', () => { if (etat.enAttente) { montrerHorsLigne(false); envoyer(); } });
  addEventListener('offline', () => { if (etat.enAttente) { montrerHorsLigne(true); statut('Hors ligne'); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && etat.enAttente) envoyer({ keepalive: true }); });
  addEventListener('pagehide', () => { if (etat.enAttente) envoyer({ keepalive: true }); });

  /* ---------- deux appareils ---------- */
  function ouvrirConflit(serveur) {
    etat.bloque = true;
    etat.serveur = serveur;
    statut('Hors ligne');
    $('conflit').showModal();
  }
  $('conflit-garder').addEventListener('click', () => {
    garderSecours('autre', etat.serveur.brouillon);
    etat.version = etat.serveur.version;
    etat.bloque = false;
    $('conflit').close();
    envoyer();
  });
  $('conflit-prendre').addEventListener('click', async () => {
    garderSecours('telephone', collecter());
    let a = { brouillon: etat.serveur.brouillon, version: etat.serveur.version, photos: {} };
    try { a = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}`); } catch { /* on prend ce que le conflit a donné */ }
    etat.version = a.version;
    Object.assign(etat.photos, a.photos ?? {});
    afficherDoc(a.brouillon);
    etat.enAttente = false;
    etat.bloque = false;
    garderLocal(false);
    $('conflit').close();
    statut(`Enregistré · ${heureCourte(new Date())}`);
  });

  /* ---------- fabrication des blocs ---------- */
  function creerBloc(b) {
    const li = document.createElement('li');
    li.className = `bloc ${CLASSES_BLOCS[b.type]}`;
    li.dataset.type = b.type;
    li._b = { ...b };
    if (b.type === 'paragraphe') {
      li.innerHTML = '<div class="texte" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Paragraphe"></div>';
      li.querySelector('.texte').innerHTML = morceauxEnHtml(b.morceaux);
    } else if (b.type === 'intertitre') {
      li.innerHTML = '<div class="texte" contenteditable="true" role="textbox" aria-label="Intertitre"></div>';
      li.querySelector('.texte').textContent = b.texte ?? '';
    } else if (b.type === 'parole') {
      li.innerHTML = `<div class="parole"><textarea class="texte" rows="2" maxlength="2000" aria-label="La parole ou le verset" placeholder="«${NBSP}La parole ou le verset${NBSP}»"></textarea>
        <div class="pied-carte"><input maxlength="200" aria-label="Référence du passage" placeholder="Référence, si c’est un verset"><img src="/assets/charte/dp-monogramme-blanc.svg" alt=""></div></div>`;
      li.querySelector('textarea').value = b.texte ?? '';
      li.querySelector('.pied-carte input').value = b.reference ?? '';
    } else if (b.type === 'photo') {
      li.innerHTML = `<span class="ed-etiquette">Photo</span><img alt="" hidden>
        <div class="envoi-photo" style="--fait: 0%" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100" aria-label="Envoi de la photo" hidden>${PICTO_RONDE}</div>
        <p class="envoi-texte capitales" hidden></p>
        <label class="ed-champ"><input data-champ="legende" maxlength="300" placeholder="Une phrase sous la photo"><span class="ed-etiquette">Légende · facultatif</span></label>
        <label class="ed-champ"><input data-champ="description" maxlength="500" placeholder="Ce que montre la photo"><span class="ed-etiquette">Description · lue aux personnes qui ne voient pas l’image</span></label>`;
      li.querySelector('[data-champ="legende"]').value = b.legende ?? '';
      li.querySelector('[data-champ="description"]').value = b.description ?? '';
      const p = etat.photos[b.photo];
      if (p) { const img = li.querySelector('img'); img.src = p.url_petite; img.hidden = false; }
    } else {
      const video = b.type === 'video';
      li.innerHTML = `<span class="ed-etiquette">${video ? 'Vidéo' : 'Audio'}</span>
        <label class="ed-champ"><input class="ed-lien" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="https://…" aria-label="Lien"><span class="ed-etiquette">${video ? 'Lien de la vidéo · YouTube ou Facebook' : 'Lien de l’enregistrement · SoundCloud, YouTube ou Facebook'}</span></label>
        <p class="reconnu" hidden>${PICTO_RECONNU}<span></span></p>
        <p class="inconnu" role="alert" hidden></p>
        <div class="apercu-media"></div>`;
      li.querySelector('.ed-lien').value = b.url ?? '';
      if (b.url) verifierLien(li, true);
    }
    return li;
  }

  /* ---------- vidéos et audios ---------- */
  function montrerApercu(li, infos) {
    const b = li._b;
    const video = li.dataset.type === 'video';
    const nom = NOM_DES_SOURCES[b.source] ?? '';
    const zone = li.querySelector('.apercu-media');
    const titre = b.titre || '';
    const champTitre = `<label class="ed-champ"><input data-champ="titre" placeholder="Le titre"><span class="ed-etiquette">${video ? 'Titre de la vidéo' : 'Titre de l’enregistrement'} · à taper</span></label>`;
    const image = infos?.vignette
      ? `<img src="${echapper(infos.vignette)}" alt="" referrerpolicy="no-referrer">`
      : `${video ? 'Vidéo' : 'Audio'} · ${echapper(nom)}`;
    zone.innerHTML = (infos && !infos.titre ? champTitre : '') + (video
      ? `<div class="video"><div class="image capitales">${image}</div><div class="bas"><p><span class="capitales">Vidéo · ${echapper(nom)}</span><span data-titre>${echapper(titre)}</span></p><button class="btn" type="button" disabled>Lire la vidéo</button></div></div>`
      : `<div class="audio"><button class="btn" type="button" disabled>Écouter</button><p><span class="capitales">Audio · ${echapper(nom)}</span><span data-titre>${echapper(titre)}</span></p></div>`);
    const saisie = zone.querySelector('[data-champ="titre"]');
    if (saisie) {
      saisie.value = titre;
      saisie.addEventListener('input', () => {
        li._b.titre = saisie.value;
        zone.querySelector('[data-titre]').textContent = saisie.value;
      });
    }
  }
  let jeton = 0;
  async function verifierLien(li, garderTitre = false) {
    const type = li.dataset.type;
    const valeur = li.querySelector('.ed-lien').value.trim();
    const reconnu = li.querySelector('.reconnu');
    const inconnu = li.querySelector('.inconnu');
    const zone = li.querySelector('.apercu-media');
    const moi = ++jeton;
    li._jeton = moi;
    reconnu.hidden = true;
    inconnu.hidden = true;
    if (!valeur) { li._b = { type }; zone.innerHTML = ''; if (!garderTitre) marquerModifie(); return; }
    const m = reconnaitre(type, valeur);
    if (!m) {
      li._b = { type };
      zone.innerHTML = '';
      inconnu.textContent = MESSAGES_INCONNU[type];
      inconnu.hidden = false;
      if (!garderTitre) marquerModifie();
      return;
    }
    li._b = { type, url: m.url, source: m.source, titre: garderTitre ? (li._b.titre ?? '') : '' };
    reconnu.querySelector('span').textContent = type === 'video'
      ? `Vidéo ${NOM_DES_SOURCES[m.source]} reconnue.` : `Enregistrement ${NOM_DES_SOURCES[m.source]} reconnu.`;
    reconnu.hidden = false;
    montrerApercu(li, null);
    if (!garderTitre) marquerModifie();
    let infos = null;
    try { infos = await infosDuLien(m.url); } catch { infos = null; }
    if (li._jeton !== moi || !li.isConnected) return;
    if (infos?.titre && !li._b.titre) li._b.titre = infos.titre;
    montrerApercu(li, infos ?? { titre: null, vignette: null });
    if (!garderTitre) marquerModifie();
  }

  /* ---------- photos ---------- */
  function choisirFichier() {
    return new Promise((resolve) => {
      const entree = $('fichier');
      entree.value = '';
      entree.onchange = () => resolve(entree.files[0] ?? null);
      entree.oncancel = () => resolve(null);
      entree.click();
    });
  }
  function avancement(zone, p) {
    const barre = zone.querySelector('.envoi-photo');
    const texte = zone.querySelector('.envoi-texte');
    const pct = Math.round(p * 100);
    barre.style.setProperty('--fait', `${pct}%`);
    barre.setAttribute('aria-valuenow', String(pct));
    texte.textContent = `Envoi de la photo · ${pct}${NBSP}%`;
  }
  async function envoyerLaPhoto(fichier, zone) {
    const barre = zone.querySelector('.envoi-photo');
    const texte = zone.querySelector('.envoi-texte');
    barre.hidden = true;
    texte.hidden = false;
    texte.textContent = 'Préparation de la photo…';
    try {
      const r = await televerserPhoto(fichier, (p) => avancement(zone, p), () => { barre.hidden = false; avancement(zone, 0); });
      etat.photos[r.id] = { url_petite: r.url_petite, url_grande: r.url_grande, largeur: r.largeur, hauteur: r.hauteur };
      barre.hidden = true;
      texte.hidden = true;
      return r;
    } catch (e) {
      barre.hidden = true;
      texte.hidden = false;
      texte.textContent = e instanceof ErreurApi ? (e.status === 400 ? e.message : MESSAGE_PAS_PARTIE) : e.message;
      throw e;
    }
  }
  async function remplirBlocPhoto(li, fichier) {
    li._fichier = fichier;
    const img = li.querySelector('img');
    const apercu = URL.createObjectURL(fichier);
    img.src = apercu;
    img.hidden = false;
    delete img.dataset.reessayer;
    try {
      const r = await envoyerLaPhoto(fichier, li);
      li._b.photo = r.id;
      img.src = r.url_petite;
      li._fichier = null;
      marquerModifie();
    } catch {
      img.dataset.reessayer = '1';
    }
  }
  function dessinerCouverture() {
    const fig = $('couverture');
    const p = etat.couverture ? etat.photos[etat.couverture] : null;
    fig.innerHTML = `${p ? `<img src="${echapper(p.url_petite)}" alt="">` : ''}
      <div class="envoi-photo" style="--fait: 0%" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100" aria-label="Envoi de la photo" hidden>${PICTO_RONDE}</div>
      <p class="envoi-texte capitales" hidden></p>
      ${p ? '<figcaption class="ed-etiquette">Photo de couverture</figcaption>' : ''}
      <div class="ed-liens">${p
    ? '<button class="lien" type="button" data-couv="changer">Changer la photo</button><button class="lien" type="button" data-couv="retirer">Retirer</button>'
    : '<button class="lien" type="button" data-couv="changer">Ajouter une photo de couverture</button>'}</div>`;
  }
  $('couverture').addEventListener('click', async (e) => {
    const bouton = e.target.closest('[data-couv]');
    if (!bouton) return;
    if (bouton.dataset.couv === 'retirer') { etat.couverture = null; dessinerCouverture(); marquerModifie(); return; }
    const fichier = await choisirFichier();
    if (!fichier) return;
    const fig = $('couverture');
    const apercu = URL.createObjectURL(fichier);
    let img = fig.querySelector('img');
    if (!img) { img = document.createElement('img'); img.alt = ''; fig.prepend(img); }
    img.src = apercu;
    fig.querySelectorAll('[data-couv]').forEach((b) => { b.disabled = true; });
    try {
      const r = await envoyerLaPhoto(fichier, fig);
      etat.couverture = r.id;
      dessinerCouverture();
      marquerModifie();
    } catch {
      fig.querySelectorAll('[data-couv]').forEach((b) => { b.disabled = false; });
    }
  });
  // Toucher une photo qui n'est pas partie : on réessaie.
  ol.addEventListener('click', (e) => {
    const img = e.target.closest('img[data-reessayer]');
    const li = img?.closest('.bloc-photo');
    if (li?._fichier) remplirBlocPhoto(li, li._fichier);
  });

  /* ---------- le bloc touché ---------- */
  function ajouterOutils(li) {
    const type = li.dataset.type;
    if (type !== 'photo' && type !== 'video' && type !== 'audio') {
      const tete = document.createElement('div');
      tete.className = 'bloc-tete';
      tete.innerHTML = `<span class="capitales">${NOMS_BLOCS[type]}</span>` + (type === 'paragraphe'
        ? '<span class="outils"><button class="gras" type="button" aria-pressed="false">Gras</button><button class="souligne" type="button">Lien</button></span>' : '');
      li.prepend(tete);
    }
    const pied = document.createElement('div');
    pied.className = 'bloc-pied';
    pied.innerHTML = '<button type="button" data-action="monter">Monter</button><button type="button" data-action="descendre">Descendre</button><button class="retirer" type="button" data-action="retirer">Retirer</button>';
    li.append(pied);
    majPied(li);
  }
  function majPied(li) {
    const liste = blocsLi();
    const i = liste.indexOf(li);
    const monter = li.querySelector('[data-action="monter"]');
    const descendre = li.querySelector('[data-action="descendre"]');
    if (monter) monter.disabled = i <= 0;
    if (descendre) descendre.disabled = i === liste.length - 1;
  }
  const flottant = document.createElement('li');
  flottant.className = 'ajouter flottant';
  flottant.innerHTML = '<button type="button">Ajouter un bloc</button>';
  const final = document.createElement('li');
  final.className = 'ajouter final';
  final.innerHTML = '<button type="button">Ajouter un bloc</button>';
  function placerAjouter() {
    flottant.remove();
    ol.append(final);
    if (etat.actif && etat.actif.isConnected && etat.actif.nextElementSibling !== final) etat.actif.after(flottant);
  }
  function desactiver() {
    const li = etat.actif;
    if (!li) return;
    li.classList.remove('actif');
    li.querySelector(':scope > .bloc-tete')?.remove();
    li.querySelector(':scope > .bloc-pied')?.remove();
    etat.actif = null;
  }
  function activer(li) {
    if (etat.actif === li) return;
    desactiver();
    etat.actif = li;
    li.classList.add('actif');
    ajouterOutils(li);
    placerAjouter();
  }
  ol.addEventListener('focusin', (e) => { const li = e.target.closest('.bloc'); if (li) activer(li); });
  ol.addEventListener('click', (e) => { const li = e.target.closest('.bloc'); if (li) activer(li); });

  // Les outils ne volent pas la sélection du texte.
  ol.addEventListener('pointerdown', (e) => { if (e.target.closest('.outils button')) e.preventDefault(); });
  ol.addEventListener('mousedown', (e) => { if (e.target.closest('.outils button')) e.preventDefault(); });

  function suivreGras() {
    const bouton = etat.actif?.querySelector('.outils .gras');
    if (!bouton) return;
    let actif = false;
    try { actif = document.queryCommandState('bold'); } catch { actif = false; }
    bouton.setAttribute('aria-pressed', String(actif));
  }
  document.addEventListener('selectionchange', suivreGras);

  function mettreLeFocus(li, fin = false) {
    const cible = li.querySelector('.texte') ?? li.querySelector('input');
    if (!cible) return;
    cible.focus();
    if (cible.isContentEditable) {
      const r = document.createRange();
      r.selectNodeContents(cible);
      r.collapse(!fin);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
  }
  function insererBloc(b, apres, focus = true) {
    const li = creerBloc(b);
    if (apres && apres.isConnected) apres.after(li); else final.before(li);
    activer(li);
    placerAjouter();
    majPied(li);
    if (focus) mettreLeFocus(li);
    marquerModifie();
    return li;
  }
  ol.addEventListener('click', (e) => {
    const bouton = e.target.closest('.bloc-pied button');
    if (!bouton) return;
    const li = bouton.closest('.bloc');
    const liste = blocsLi();
    const i = liste.indexOf(li);
    const action = bouton.dataset.action;
    if (action === 'monter' && i > 0) ol.insertBefore(li, liste[i - 1]);
    else if (action === 'descendre' && i < liste.length - 1) ol.insertBefore(liste[i + 1], li);
    else if (action === 'retirer') { retirer(li); return; }
    else return;
    placerAjouter();
    majPied(li);
    bouton.focus({ preventScroll: true });
    li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    marquerModifie();
  });
  function retirer(li) {
    const liste = blocsLi();
    const suivant = liste[liste.indexOf(li) + 1] ?? null;
    desactiver();
    li.remove();
    placerAjouter();
    marquerModifie();
    avis('Bloc retiré.', {
      libelle: 'Annuler',
      fait: () => {
        ol.insertBefore(li, suivant && suivant.parentNode === ol ? suivant : final);
        placerAjouter();
        marquerModifie();
      },
    }, 7000);
  }

  /* ---------- ajouter un bloc ---------- */
  ol.addEventListener('click', (e) => {
    const bouton = e.target.closest('.ajouter button');
    if (!bouton) return;
    const liste = blocsLi();
    etat.apres = bouton.closest('.ajouter') === flottant ? etat.actif : (liste[liste.length - 1] ?? null);
    $('ajouter').showModal();
  });
  $('ajouter').addEventListener('click', async (e) => {
    const bouton = e.target.closest('[data-type]');
    if (!bouton) return;
    const type = bouton.dataset.type;
    const apres = etat.apres;
    if (type === 'photo') {
      // Le sélecteur de fichiers doit s'ouvrir pendant le geste : on le lance avant de fermer le tiroir.
      const attente = choisirFichier();
      $('ajouter').close();
      const fichier = await attente;
      if (!fichier) return;
      const li = insererBloc({ type: 'photo' }, apres, false);
      remplirBlocPhoto(li, fichier);
      return;
    }
    $('ajouter').close();
    insererBloc(type === 'paragraphe' ? { type, morceaux: [] } : { type }, apres);
  });

  /* ---------- écrire dans un paragraphe ---------- */
  function insererTexte(texte) {
    if (document.execCommand('insertText', false, texte)) return;
    const s = getSelection();
    if (!s.rangeCount) return;
    const r = s.getRangeAt(0);
    r.deleteContents();
    const n = document.createTextNode(texte);
    r.insertNode(n);
    r.setStartAfter(n);
    r.collapse(true);
    s.removeAllRanges();
    s.addRange(r);
  }
  // Ce qui suit le curseur est retiré du bloc et rendu en HTML.
  function couperApresCurseur(div) {
    const s = getSelection();
    if (!s.rangeCount || !div.contains(s.getRangeAt(0).endContainer)) return '';
    const r = s.getRangeAt(0);
    r.deleteContents();
    const queue = document.createRange();
    queue.setStart(r.endContainer, r.endOffset);
    queue.setEnd(div, div.childNodes.length);
    const t = document.createElement('div');
    t.append(queue.extractContents());
    return t.innerHTML;
  }
  function entree(li, div) {
    const reste = li.dataset.type === 'paragraphe' ? couperApresCurseur(div) : '';
    const nouveau = insererBloc({ type: 'paragraphe', morceaux: [] }, li, false);
    nouveau.querySelector('.texte').innerHTML = reste;
    mettreLeFocus(nouveau);
    marquerModifie();
  }
  function retirerSiVide(li) {
    const liste = blocsLi();
    const avant = liste[liste.indexOf(li) - 1];
    desactiver();
    li.remove();
    placerAjouter();
    if (avant) { activer(avant); mettreLeFocus(avant, true); }
    marquerModifie();
  }
  ol.addEventListener('beforeinput', (e) => {
    const div = e.target.closest?.('[contenteditable="true"]');
    if (!div) return;
    const li = div.closest('.bloc');
    const t = e.inputType;
    if (t === 'insertParagraph' || t === 'insertLineBreak') { e.preventDefault(); entree(li, div); return; }
    if (t === 'deleteContentBackward' && div.textContent === '') { e.preventDefault(); retirerSiVide(li); return; }
    if (li.dataset.type === 'intertitre' && t.startsWith('format')) e.preventDefault();
  });
  // Un texte collé perd sa mise en forme ; chaque paragraphe collé devient un bloc.
  ol.addEventListener('paste', (e) => {
    const div = e.target.closest?.('[contenteditable="true"]');
    if (!div) return;
    e.preventDefault();
    const li = div.closest('.bloc');
    const brut = (e.clipboardData?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n');
    if (li.dataset.type === 'intertitre') { insererTexte(brut.replace(/\s*\n\s*/g, ' ')); return; }
    const parties = brut.split(/\n+/);
    if (parties.length === 1) { insererTexte(brut); return; }
    const reste = couperApresCurseur(div);
    insererTexte(parties[0]);
    let dernier = li;
    for (let i = 1; i < parties.length; i++) {
      dernier = insererBloc({ type: 'paragraphe', morceaux: [] }, dernier, false);
      dernier.querySelector('.texte').textContent = parties[i];
    }
    mettreLeFocus(dernier, true);
    // Ce qui suivait le curseur se range derrière le texte collé.
    if (reste) dernier.querySelector('.texte').insertAdjacentHTML('beforeend', reste);
    marquerModifie();
  });

  /* ---------- Gras et Lien ---------- */
  ol.addEventListener('click', (e) => {
    const gras = e.target.closest('.outils .gras');
    const lien = e.target.closest('.outils .souligne');
    const div = etat.actif?.querySelector('.texte[contenteditable]');
    if (!div) return;
    if (gras) {
      div.focus();
      document.execCommand('bold');
      suivreGras();
      marquerModifie();
    } else if (lien) {
      const s = getSelection();
      etat.plage = s.rangeCount && div.contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0).cloneRange() : null;
      const depart = etat.plage ? etat.plage.startContainer : null;
      const dans = depart ? (depart.nodeType === 1 ? depart : depart.parentElement)?.closest('a') : null;
      $('lien-adresse').value = dans?.getAttribute('href') ?? '';
      $('lien-erreur').hidden = true;
      $('lien').showModal();
      $('lien-adresse').focus();
    }
  });
  $('lien-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const div = etat.actif?.querySelector('.texte[contenteditable]');
    const adresse = adresseDeLien($('lien-adresse').value);
    if (adresse === null) { $('lien-erreur').hidden = false; return; }
    $('lien').close();
    if (!div) return;
    div.focus();
    const s = getSelection();
    if (etat.plage) { s.removeAllRanges(); s.addRange(etat.plage); }
    const noeud = s.rangeCount ? (s.anchorNode?.nodeType === 1 ? s.anchorNode : s.anchorNode?.parentElement) : null;
    const existant = noeud?.closest?.('a');
    if (adresse === '') {
      if (existant) document.execCommand('unlink');
    } else if (s.isCollapsed && existant) {
      existant.setAttribute('href', adresse);
    } else if (s.isCollapsed) {
      document.execCommand('insertHTML', false, `<a href="${echapper(adresse)}">${echapper(adresse)}</a>`);
    } else {
      document.execCommand('createLink', false, adresse);
    }
    marquerModifie();
  });

  /* ---------- titre, résumé, saisie ---------- */
  feuille.addEventListener('input', (e) => {
    if (e.target.classList?.contains('ed-lien')) {
      const li = e.target.closest('.bloc');
      clearTimeout(li._attente);
      li._attente = setTimeout(() => verifierLien(li), 500);
      return;
    }
    marquerModifie();
  });
  feuille.addEventListener('paste', (e) => {
    if (e.target.classList?.contains('ed-lien')) {
      const li = e.target.closest('.bloc');
      clearTimeout(li._attente);
      setTimeout(() => verifierLien(li), 0);
    }
  });
  $('titre').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('resume').focus(); }
  });
  $('resume').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); const premier = blocsLi()[0]; if (premier) mettreLeFocus(premier); }
  });

  /* ---------- afficher un document ---------- */
  function afficherDoc(doc) {
    desactiver();
    $('titre').value = doc.titre ?? '';
    $('resume').value = doc.resume ?? '';
    etat.couverture = doc.couverture?.photo ?? null;
    dessinerCouverture();
    ol.textContent = '';
    const blocs = doc.blocs?.length ? doc.blocs : [{ type: 'paragraphe', morceaux: [] }];
    for (const b of blocs) ol.append(creerBloc(b));
    ol.append(final);
    $('temps-lecture').textContent = `${tempsDeLecture(doc)}${NBSP}min de lecture`;
  }

  /* ---------- aperçu, publier, retirer, supprimer ---------- */
  function boutonFin(texte, fait) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lien';
    b.textContent = texte;
    b.addEventListener('click', fait);
    return b;
  }
  function majEnLigne() {
    $('statut-article').textContent = etat.enLigne ? 'En ligne' : 'Brouillon';
    $('publier-ouvre').textContent = etat.enLigne ? 'Mettre à jour' : 'Publier';
    const fin = $('fin');
    fin.textContent = '';
    if (etat.enLigne) fin.append(boutonFin('Retirer du site', retirerDuSite));
    fin.append(boutonFin(etat.enLigne ? 'Supprimer l’article' : 'Supprimer ce brouillon', supprimer));
  }
  function confirmer({ titre, texte, oui }) {
    const d = $('confirmer');
    $('conf-titre').textContent = titre;
    $('conf-texte').textContent = texte;
    $('conf-oui').textContent = oui;
    return new Promise((resolve) => {
      let reponse = false;
      const fin = () => { d.removeEventListener('close', fin); resolve(reponse); };
      $('conf-oui').onclick = () => { reponse = true; d.close(); };
      $('conf-non').onclick = () => d.close();
      d.addEventListener('close', fin);
      d.showModal();
    });
  }
  async function supprimer() {
    const ok = await confirmer({
      titre: `Supprimer définitivement${NBSP}?`,
      texte: etat.enLigne ? 'L’article sera aussi retiré du site.' : 'Ce brouillon disparaîtra pour de bon.',
      oui: etat.enLigne ? 'Supprimer l’article' : 'Supprimer le brouillon',
    });
    if (!ok) return;
    try {
      if (etat.id) await api(`/api/admin/articles/${encodeURIComponent(etat.id)}`, { methode: 'DELETE' });
      etat.enAttente = false;
      try { localStorage.removeItem(cleLocale()); } catch { /* sans stockage */ }
      location.assign('/admin/');
    } catch (e) { avis(e.message, null, 8000); }
  }
  async function retirerDuSite() {
    const ok = await confirmer({
      titre: `Retirer du site${NBSP}?`,
      texte: 'L’article disparaîtra du site. Vous pourrez le publier de nouveau.',
      oui: 'Retirer du site',
    });
    if (!ok) return;
    try {
      const r = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}/retirer`, { methode: 'POST' });
      etat.enLigne = false;
      majEnLigne();
      avis(r?.message ?? 'Retiré. Il disparaîtra du site dans une minute.', null, 8000);
    } catch (e) { avis(e.message, null, 8000); }
  }
  $('apercu').addEventListener('click', async (e) => {
    e.preventDefault();
    const fenetre = window.open('', '_blank');
    await vider();
    if (!etat.id) { fenetre?.close(); avis('Écrivez d’abord quelques mots.'); return; }
    const url = `/api/admin/articles/${encodeURIComponent(etat.id)}/apercu`;
    if (fenetre) fenetre.location = url; else location.assign(url);
  });
  $('publier-ouvre').addEventListener('click', () => {
    $('pub-titre').textContent = etat.enLigne ? `Mettre à jour cet article${NBSP}?` : `Publier cet article${NBSP}?`;
    $('pub-rappel').textContent = unLigne($('titre').value) || 'Sans titre';
    $('pub-explique').textContent = etat.enLigne
      ? 'Les changements seront en ligne dans une minute environ.'
      : 'Il sera en ligne dans une minute environ, sur la page Blog et à l’accueil du site.';
    $('pub-go').textContent = etat.enLigne ? 'Mettre à jour maintenant' : 'Publier maintenant';
    $('pub-erreur').hidden = true;
    $('pub-go').disabled = false;
    $('publier').showModal();
  });
  $('pub-go').addEventListener('click', async () => {
    const erreur = (t) => { $('pub-erreur').textContent = t; $('pub-erreur').hidden = false; $('pub-go').disabled = false; };
    $('pub-go').disabled = true;
    $('pub-erreur').hidden = true;
    if (!unLigne($('titre').value)) { erreur('Ajoutez un titre avant de publier.'); return; }
    if (!collecter().blocs.length) { erreur('Écrivez au moins un paragraphe avant de publier.'); return; }
    await vider();
    if (etat.horsLigne) { erreur('Pas de réseau pour le moment. Votre texte est gardé : réessayez au retour du réseau.'); return; }
    if (etat.refuse && etat.motif) { erreur(etat.motif); return; }
    if (etat.enAttente || !etat.id) { erreur('Cela n’a pas marché. Votre texte est gardé : réessayez dans un instant.'); return; }
    try {
      const r = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}/publier`, { methode: 'POST' });
      try {
        if (r.message) sessionStorage.setItem('dp-message-publication', r.message);
        else sessionStorage.removeItem('dp-message-publication');
      } catch { /* sans stockage */ }
      const q = new URLSearchParams({ id: etat.id, adresse: r.adresse, version: r.version_publiee });
      location.assign(`/admin/publication.html?${q}`);
    } catch (e) { erreur(e.message); }
  });

  /* ---------- ouverture ---------- */
  async function ouvrir() {
    let serveur = null;
    if (etat.id) {
      try {
        serveur = await api(`/api/admin/articles/${encodeURIComponent(etat.id)}`);
      } catch (e) {
        if (e.status === 404) { avis('Cet article n’existe plus.', null, 20000); statut('Introuvable'); return false; }
        if (e.status === 0) montrerHorsLigne(true);
        else { statut('Pas ouvert'); avis(e.message, null, 20000); return false; }
      }
    }
    const local = lireLocal();
    let doc = serveur?.brouillon ?? BLOC_VIDE;
    if (serveur) {
      etat.version = serveur.version;
      etat.enLigne = Boolean(serveur.en_ligne);
      etat.photos = { ...(serveur.photos ?? {}) };
    }
    // Une copie locale plus récente que celle du serveur l'emporte, puis elle est envoyée.
    if (local?.enAttente && local.doc && (!serveur || local.t > Date.parse(serveur.modifie_le))) {
      doc = local.doc;
      etat.version = local.version;
      etat.enAttente = true;
    } else if (!serveur && etat.id && local?.doc) {
      doc = local.doc;
      etat.version = local.version ?? 0;
    } else if (local?.enAttente && local.doc && serveur) {
      garderSecours('telephone', local.doc);
    }
    afficherDoc(doc);
    majEnLigne();
    placerAjouter();
    if (etat.horsLigne) statut('Hors ligne');
    else if (etat.enAttente) { statut('Enregistrement…'); envoyer(); }
    else statut(etat.id ? 'Enregistré' : 'Nouvel article');
    return true;
  }
  ouvrir().then((ok) => { if (ok && !etat.id && !etat.enAttente) $('titre').focus(); });
}

if (typeof document !== 'undefined' && document.getElementById('blocs')) demarrer();
