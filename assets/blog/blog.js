/* Le script des pages du blog : un module ES, sans dépendance.
   Rien ne part chez YouTube, Facebook ou SoundCloud avant qu'on touche ; le son ne part jamais tout seul.
   Cinq choses, dont chacune ne fait rien si ses éléments manquent :
   1. la ronde de lecture, sur un article ;
   2. les lecteurs vidéo et audio, mis en place au toucher ;
   3. « Copier le lien » ;
   4. le formulaire de commentaire : le temps écoulé, puis l'envoi sur place ;
   5. le comptage de la lecture, sans cookie. */

/* 1. La ronde de lecture : de 0 % au début du texte à 100 % à sa fin. Elle reste cachée quand
   le téléphone demande moins de mouvement. */
const corps = document.querySelector('.article-corps');
const ronde = document.querySelector('.progression');
if (corps && ronde && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  ronde.hidden = false;
  let demande = 0;
  const maj = () => {
    demande = 0;
    const r = corps.getBoundingClientRect();
    const debut = r.top + scrollY - innerHeight * .3;
    const bout = r.bottom + scrollY - innerHeight * .8;
    // Un texte plus court que la moitié de l'écran se lit d'un coup, dès que son début est passé
    const lu = bout - debut > 0
      ? Math.min(1, Math.max(0, (scrollY - debut) / (bout - debut)))
      : Number(scrollY >= debut);
    ronde.style.setProperty('--lu', (lu * 100).toFixed(2) + '%');
  };
  // Une mise à jour par image au plus, quel que soit le nombre d'événements
  const demander = () => { if (!demande) demande = requestAnimationFrame(maj); };
  addEventListener('scroll', demander, { passive: true });
  addEventListener('resize', demander);
  maj();
}

/* 2. Les lecteurs : « Lire la vidéo » ou « Écouter » met en place le lecteur, qui démarre
   aussitôt. Sans JavaScript, ou pour un clic qui demande un nouvel onglet, le bouton reste un
   lien vers la vidéo ou l'enregistrement d'origine. */
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const bouton = e.target instanceof Element ? e.target.closest('[data-lecteur] .btn') : null;
  if (!bouton) return;
  const bloc = bouton.closest('[data-lecteur]');
  const image = bloc.classList.contains('video') ? bloc.querySelector('.image') : null;
  if (!image && !bloc.classList.contains('audio')) return;
  // Seulement une adresse complète en https : jamais un script ni une page du site
  let adresse;
  try { adresse = new URL(bloc.dataset.lecteur); } catch { return; }
  if (adresse.protocol !== 'https:') return;
  e.preventDefault();

  const cadre = document.createElement('iframe');
  cadre.src = adresse.href;
  cadre.title = bloc.dataset.titre || 'Lecteur';
  cadre.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
  cadre.setAttribute('allowfullscreen', '');
  cadre.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');

  if (image) {
    image.replaceChildren(cadre);
    bouton.remove();
    bloc.classList.add('lecture');
  } else {
    const lecteur = document.createElement('div');
    lecteur.className = `audio-lecteur ${bloc.dataset.source || ''}`.trim();
    lecteur.append(cadre);
    bloc.replaceWith(lecteur);
  }
  cadre.focus();
});

/* 3. « Copier le lien » : le bouton ne paraît que si le navigateur sait copier, puis il dit ce
   qui s'est passé pendant 2,5 s. */
if (navigator.clipboard?.writeText) {
  for (const bouton of document.querySelectorAll('[data-copier]')) {
    const texte = bouton.textContent;
    let minuterie = 0;
    bouton.hidden = false;
    bouton.addEventListener('click', async () => {
      let message = 'Lien copié';
      try { await navigator.clipboard.writeText(bouton.dataset.copier); } catch { message = 'Copie impossible'; }
      bouton.textContent = message;
      clearTimeout(minuterie);
      minuterie = setTimeout(() => { bouton.textContent = texte; }, 2500);
    });
  }
}

/* 4. Le commentaire. Le champ « duree » dit depuis combien de temps la page est affichée : un envoi
   trop rapide est un robot. Avec JavaScript, l'envoi part en fetch et la réponse s'affiche sur place ;
   sans JavaScript, le formulaire part tel quel et la redirection montre #merci ou #refus. */
const affichee = Date.now();
const formulaire = document.getElementById('commentaire');
if (formulaire) {
  const merci = document.getElementById('merci');
  const refus = document.getElementById('refus');
  const bouton = document.querySelector('button[form="commentaire"]');
  const MESSAGE_REFUS = refus?.textContent ?? '';
  const MESSAGE_RESEAU = 'Votre commentaire n’est pas parti : le réseau ne répond pas. Vérifiez votre connexion, puis touchez « Envoyer le commentaire » de nouveau.';
  const montrer = (cible, texte) => {
    for (const p of [merci, refus]) p?.classList.remove('visible');
    if (!cible) return;
    if (texte) cible.textContent = texte;
    cible.classList.add('visible');
    cible.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    cible.focus({ preventScroll: true });
  };

  formulaire.addEventListener('submit', async (e) => {
    formulaire.elements.duree.value = String(Date.now() - affichee);
    if (!window.fetch) return; // l'envoi classique prend le relais
    e.preventDefault();
    if (!formulaire.reportValidity()) return;
    const champs = Object.fromEntries(new FormData(formulaire));
    if (bouton) bouton.disabled = true;
    try {
      const reponse = await fetch(formulaire.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(champs),
      });
      let donnees = null;
      try { donnees = await reponse.json(); } catch { /* réponse sans corps lisible */ }
      if (reponse.ok && donnees?.ok) {
        formulaire.reset();
        montrer(merci);
      } else {
        montrer(refus, donnees?.erreur || MESSAGE_REFUS);
      }
    } catch {
      montrer(refus, MESSAGE_RESEAU);
    } finally {
      if (bouton) bouton.disabled = false;
    }
  });
}

/* 5. La lecture : comptée une fois par page et par onglet, quand la personne a lu (15 secondes
   à l'écran, ou 60 % du texte défilé). Seulement sur un article (data-article), sans cookie ni
   identifiant : l'adresse IP, hachée côté serveur, ne sert qu'à ne pas compter deux fois. */
const page = document.querySelector('article[data-article]');
if (page) {
  const id = page.dataset.article;
  const cle = `lu:${id}`;
  let deja = false;
  try { deja = sessionStorage.getItem(cle) === '1'; } catch { /* stockage fermé : on compte quand même */ }
  if (!deja) {
    let ecoule = 0;
    let minuterie = 0;
    const envoyer = () => {
      removeEventListener('scroll', verifier);
      clearInterval(minuterie);
      try { sessionStorage.setItem(cle, '1'); } catch { /* sans importance */ }
      const corpsJson = JSON.stringify({ article: id });
      if (navigator.sendBeacon?.('/api/lecture', new Blob([corpsJson], { type: 'text/plain' }))) return;
      fetch('/api/lecture', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: corpsJson, keepalive: true }).catch(() => {});
    };
    function verifier() {
      const texte = document.querySelector('.article-corps') || page;
      const r = texte.getBoundingClientRect();
      if (r.height > 0 && (innerHeight - r.top) / r.height >= 0.6) envoyer();
    }
    minuterie = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      ecoule += 1;
      if (ecoule >= 15) envoyer();
    }, 1000);
    addEventListener('scroll', verifier, { passive: true });
  }
}
