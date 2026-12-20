// L'écran « Mise en ligne » : on interroge la page publique jusqu'à y trouver la bonne version.
import { api } from './api.js';

const INTERVALLE = 5000;
const DELAI_LONG = 4 * 60 * 1000;

// Lit <meta name="version" content="…"> dans le HTML d'une page (null si absente).
export function versionDeLaPage(html) {
  for (const balise of String(html).match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/\bname\s*=\s*["']version["']/i.test(balise)) continue;
    const m = balise.match(/\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i);
    if (m) return m[1] ?? m[2];
  }
  return null;
}

function demarrer() {
  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  const adresse = params.get('adresse');
  const version = params.get('version');
  const $ = (i) => document.getElementById(i);
  if (!adresse || !version) { location.replace('/admin/'); return; }

  const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const debut = Date.now();
  const lien = `/blog/${encodeURIComponent(adresse)}/`;
  let termine = false;

  if (id) {
    api(`/api/admin/articles/${encodeURIComponent(id)}`).then((a) => {
      const titre = a.brouillon?.titre || '';
      $('titre-cours').textContent = titre;
      $('titre-fin').textContent = titre;
      document.title = `Mise en ligne · ${titre}`.slice(0, 120);
      const adr = location.origin + lien;
      $('whatsapp').href = `https://wa.me/?text=${encodeURIComponent(`${titre} ${adr}`.trim())}`;
    }).catch(() => {});
  }
  $('voir').href = lien;
  const adresseFb = (u) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}`;
  $('facebook').href = adresseFb(location.origin + lien);

  // Publication programmée : rien à attendre, la page n'existe pas encore.
  const programme = params.get('programme');
  if (programme && !Number.isNaN(Date.parse(programme))) {
    const quand = new Date(programme).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
    $('en-cours').hidden = true;
    $('en-ligne').hidden = false;
    $('titre-ligne').textContent = 'C’est programmé.';
    $('message-fin').textContent = `Elle paraîtra le ${quand}, au prochain passage du site (chaque matin à 6\u00a0h et à chaque publication).`;
    $('message-fin').hidden = false;
    $('facebook').hidden = true;
    $('whatsapp').hidden = true;
    $('voir').hidden = true;
    document.title = 'C’est programmé · Mon blog';
    return;
  }
  $('whatsapp').href = `https://wa.me/?text=${encodeURIComponent(location.origin + lien)}`;

  try {
    const message = sessionStorage.getItem('dp-message-publication');
    if (message) {
      $('texte-cours').textContent = message;
      sessionStorage.removeItem('dp-message-publication');
    }
  } catch { /* sans stockage, le message de départ suffit */ }

  const portee = $('portee');
  function avancer() {
    if (reduit || termine) return;
    // Elle avance vite au début, puis ralentit sans jamais toucher la fin : on ne promet pas une durée.
    const t = (Date.now() - debut) / 60000;
    const fait = 8 + 82 * (1 - Math.exp(-1.6 * t));
    portee.style.setProperty('--fait', `${fait.toFixed(1)}%`);
  }
  if (reduit) portee.style.setProperty('--fait', '40%');

  let long = false;
  async function sonder() {
    if (termine) return;
    try {
      const r = await fetch(lien, { cache: 'no-store', credentials: 'same-origin' });
      if (r.ok && versionDeLaPage(await r.text()) === version) {
        termine = true;
        $('en-cours').hidden = true;
        $('en-ligne').hidden = false;
        document.title = 'C’est en ligne · Mon blog';
        $('en-ligne').querySelector('a.btn').focus({ preventScroll: true });
        return;
      }
    } catch { /* pas de réseau : on réessaie */ }
    if (!long && Date.now() - debut > DELAI_LONG) {
      long = true;
      $('texte-cours').textContent = 'C’est plus long que prévu. Vous pouvez fermer cette page\u00a0: l’article paraîtra dès que le site sera prêt.';
    }
    setTimeout(sonder, INTERVALLE);
  }
  setInterval(avancer, 1000);
  sonder();
}

if (typeof document !== 'undefined' && document.getElementById('en-cours')) demarrer();
