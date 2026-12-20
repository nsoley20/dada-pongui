/* Le script des pages du blog : un module ES, sans dépendance.
   Rien ne part chez YouTube, Facebook ou SoundCloud avant qu'on touche ; le son ne part jamais tout seul.
   Trois choses, dont chacune ne fait rien si ses éléments manquent :
   1. la ronde de lecture, sur un article ;
   2. les lecteurs vidéo et audio, mis en place au toucher ;
   3. « Copier le lien ». */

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
