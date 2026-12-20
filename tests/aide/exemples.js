// Données d’essai, manifestement factices : le site, trois photos, des articles et des commentaires.
// Elles servent aux tests des gabarits, à la fabrication d’essai et au site d’essai local.

const NB = ' '; // espace insécable, devant « : ; ! ? »
const JOUR = 24 * 60 * 60 * 1000;
const PREMIERE_PUBLICATION = Date.parse('2027-01-12T09:00:00Z');

export const SITE_ESSAI = { adresse: 'https://dada-pongui.vercel.app', annee: 2026 };

const PHOTO_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const PHOTO_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const PHOTO_C = 'cccccccc-0000-4000-8000-00000000000c';

export const PHOTOS_ESSAI = [
  { id: PHOTO_A, url_grande: 'https://essai.invalid/photos/a-1600.webp', url_petite: 'https://essai.invalid/photos/a-800.webp', largeur: 1600, hauteur: 1067, octets: 182400 },
  { id: PHOTO_B, url_grande: 'https://essai.invalid/photos/b-1600.webp', url_petite: 'https://essai.invalid/photos/b-800.webp', largeur: 1200, hauteur: 1600, octets: 201600 },
  { id: PHOTO_C, url_grande: 'https://essai.invalid/photos/c-1600.jpg', url_petite: 'https://essai.invalid/photos/c-800.jpg', largeur: 1600, hauteur: 900, octets: 236800 },
];

// Des phrases qui ne disent rien de vrai : elles donnent aux paragraphes une longueur réaliste.
const PHRASES = [
  'Ce paragraphe tient la place d’un vrai texte, qui viendra plus tard.',
  `Il ne dit rien de vrai${NB}: il sert seulement à voir la page telle qu’elle sera lue.`,
  'On y regarde la taille des lettres, la longueur des lignes et l’espace entre les paragraphes.',
  'Sur un téléphone, une ligne trop longue fatigue, et une ligne trop courte hache la lecture.',
  'Le vrai texte prendra sa place, mot pour mot, sans rien changer à la mise en page.',
  'Les phrases se répètent pour donner au paragraphe la longueur d’un vrai paragraphe.',
];

function phrases(nombre, depart = 0) {
  return Array.from({ length: nombre }, (_, i) => PHRASES[(depart + i) % PHRASES.length]).join(' ');
}

const paragraphe = (texte) => ({ type: 'paragraphe', morceaux: [{ texte }] });

function contenuEssai(numero) {
  const titre = `Titre d’essai n° ${numero}`;
  if (numero === 1) {
    return {
      titre,
      resume: `Résumé d’essai n° 1${NB}: une ou deux phrases factices, à la place du vrai résumé de l’article.`,
      couverture: { photo: PHOTO_A },
      blocs: [
        paragraphe(`Texte d’essai${NB}: premier paragraphe de l’article. ${phrases(12)}`),
        { type: 'paragraphe', morceaux: [
          { texte: `Texte d’essai${NB}: un mot en ` },
          { texte: 'gras', gras: true },
          { texte: ' pour insister, et un ' },
          { texte: 'lien d’essai', lien: 'https://exemple.org/' },
          { texte: ` vers une autre page. ${phrases(8, 2)}` },
        ] },
        { type: 'intertitre', texte: 'Intertitre d’essai' },
        { type: 'parole', texte: 'Parole d’essai, mise en valeur en grand au milieu de l’article.', reference: 'Référence d’essai' },
        { type: 'photo', photo: PHOTO_B, legende: 'Légende d’essai de la photo.', description: 'Description d’essai de la photo, lue par les lecteurs d’écran.' },
        { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ', source: 'youtube', titre: 'Titre de la vidéo d’essai' },
        { type: 'audio', url: 'https://soundcloud.com/exemple/enregistrement-d-essai', source: 'soundcloud', titre: 'Titre de l’enregistrement d’essai' },
        paragraphe(`Texte d’essai${NB}: dernier paragraphe, qui conclut l’article. ${phrases(6, 4)}`),
      ],
    };
  }
  if (numero === 2) {
    return {
      titre,
      resume: '',
      couverture: null,
      blocs: [paragraphe(`Texte d’essai${NB}: un article sans couverture ni résumé. ${phrases(3, 1)}`)],
    };
  }
  return {
    titre,
    resume: `Résumé d’essai n° ${numero}.`,
    couverture: numero % 2 === 1 ? { photo: PHOTO_C } : null,
    blocs: [paragraphe(`Texte d’essai${NB}: un court article. ${phrases(4, numero)}`)],
  };
}

// Les lignes de la table articles, du plus récent au plus ancien, un jour d’écart.
export function articlesEssai(n = 12) {
  return Array.from({ length: n }, (_, i) => {
    const numero = i + 1;
    const contenu = contenuEssai(numero);
    const date = new Date(PREMIERE_PUBLICATION - i * JOUR).toISOString();
    return {
      id: `0a000000-0000-4000-8000-${String(numero).padStart(12, '0')}`,
      adresse: `titre-d-essai-${numero}`,
      brouillon: contenu,
      en_ligne: structuredClone(contenu),
      publie_le: date,
      mis_a_jour_le: date,
    };
  });
}

// Les lignes de la table commentaires, toutes sur l’article 1 : deux approuvés, un en attente.
export function commentairesEssai(articles) {
  const article_id = articles[0].id;
  return [
    { prenom: 'Lectrice A', texte: 'Commentaire d’essai, sur deux lignes.\nVoici la seconde ligne de ce commentaire d’essai.', statut: 'approuve', cree_le: '2027-01-12T15:30:00.000Z' },
    { prenom: 'Lecteur B', texte: 'Un second commentaire d’essai, plus court.', statut: 'approuve', cree_le: '2027-01-13T08:15:00.000Z' },
    { prenom: 'Lectrice C', texte: 'Commentaire d’essai en attente de validation.', statut: 'attente', cree_le: '2027-01-13T19:45:00.000Z' },
  ].map((c, i) => ({ id: `0c000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, article_id, ...c }));
}

// La version publiée, comme la calcule la base : AAAAMMJJHHMMSS puis les microsecondes, en UTC.
function versionDe(date) {
  const deux = (n) => String(n).padStart(2, '0');
  return String(date.getUTCFullYear()).padStart(4, '0') + deux(date.getUTCMonth() + 1) + deux(date.getUTCDate())
    + deux(date.getUTCHours()) + deux(date.getUTCMinutes()) + deux(date.getUTCSeconds())
    + String(date.getUTCMilliseconds() * 1000).padStart(6, '0');
}

// Une ligne d’article sous la forme que renvoie la lecture de la base (api/_lib/contenu.js).
export function versLecture(ligne) {
  const date = (v) => (v == null ? null : new Date(v));
  const misAJour = date(ligne.mis_a_jour_le);
  return {
    id: ligne.id,
    adresse: ligne.adresse,
    contenu: ligne.en_ligne,
    publie_le: date(ligne.publie_le),
    mis_a_jour_le: misAJour,
    version_publiee: misAJour ? versionDe(misAJour) : null,
  };
}
