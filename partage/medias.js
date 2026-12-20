// Reconnaissance des liens vidéo et audio (YouTube, Facebook, SoundCloud) et adresse du lecteur intégré.
export const NOM_DES_SOURCES = { youtube: 'YouTube', facebook: 'Facebook', soundcloud: 'SoundCloud' };

const HOTES_YOUTUBE = ['youtu.be', 'youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'];
const HOTES_FACEBOOK = ['facebook.com', 'm.facebook.com', 'web.facebook.com'];
const HOTES_SOUNDCLOUD = ['soundcloud.com', 'm.soundcloud.com'];
const SOUNDCLOUD_REFUSES = ['discover', 'search', 'stream', 'you', 'upload', 'charts', 'pages', 'feed',
  'settings', 'messages', 'notifications', 'terms-of-use', 'pro', 'popular', 'sets'];
const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;

function lire(adresse) {
  let s = String(adresse ?? '').trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  let url;
  try { url = new URL(s); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const hote = url.hostname.toLowerCase().replace(/^www\./, '');
  return { url, hote };
}

function segments(url) {
  return url.pathname.split('/').filter(Boolean);
}

function depuisYoutube(adresse) {
  const l = lire(adresse);
  if (!l || !HOTES_YOUTUBE.includes(l.hote)) return null;
  const seg = segments(l.url);
  let id = null;
  if (l.hote === 'youtu.be') {
    if (seg.length === 1) id = seg[0];
  } else if (seg.length === 1 && seg[0] === 'watch') {
    id = l.url.searchParams.get('v');
  } else if (seg.length === 2 && ['shorts', 'live', 'embed'].includes(seg[0])) {
    id = seg[1];
  }
  if (!id || !ID_YOUTUBE.test(id)) return null;
  return { source: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}` };
}

function depuisFacebook(adresse) {
  const l = lire(adresse);
  if (!l) return null;
  if (l.hote === 'fb.watch') {
    const seg = segments(l.url);
    return seg.length === 1 && /^[A-Za-z0-9_-]+$/.test(seg[0])
      ? { source: 'facebook', url: `https://fb.watch/${seg[0]}/` } : null;
  }
  if (!HOTES_FACEBOOK.includes(l.hote)) return null;
  const chemin = l.url.pathname;
  const v = l.url.searchParams.get('v');
  const chiffres = /^\d+$/;
  let suite = null;
  if (/^\/[^/]+\/videos\/\d+\/?$/.test(chemin) || /^\/[^/]+\/videos\/[^/]+\/\d+\/?$/.test(chemin)
    || /^\/reel\/\d+\/?$/.test(chemin) || /^\/share\/[vr]\/[A-Za-z0-9_-]+\/?$/.test(chemin)) {
    suite = '';
  } else if (/^\/(watch\/?|video\.php)$/.test(chemin) && v && chiffres.test(v)) {
    suite = `?v=${v}`;
  }
  return suite === null ? null : { source: 'facebook', url: `https://www.facebook.com${chemin}${suite}` };
}

function depuisSoundcloud(adresse) {
  const l = lire(adresse);
  if (!l) return null;
  const seg = segments(l.url);
  if (l.hote === 'on.soundcloud.com') {
    return seg.length === 1 && /^[A-Za-z0-9_-]+$/.test(seg[0])
      ? { source: 'soundcloud', url: `https://on.soundcloud.com/${seg[0]}` } : null;
  }
  if (!HOTES_SOUNDCLOUD.includes(l.hote)) return null;
  const ok = seg.length === 2 || (seg.length === 3 && seg[2].startsWith('s-'));
  if (!ok || SOUNDCLOUD_REFUSES.includes(seg[0]) || seg[1] === 'sets') return null;
  return { source: 'soundcloud', url: `https://soundcloud.com/${seg.join('/')}` };
}

export function reconnaitreVideo(adresse) {
  return depuisYoutube(adresse) ?? depuisFacebook(adresse);
}

export function reconnaitreAudio(adresse) {
  return depuisSoundcloud(adresse) ?? depuisYoutube(adresse) ?? depuisFacebook(adresse);
}

export function adresseDuLecteur(media) {
  const u = encodeURIComponent(media.url);
  if (media.source === 'youtube') return `https://www.youtube-nocookie.com/embed/${media.id}?autoplay=1&rel=0`;
  if (media.source === 'facebook') return `https://www.facebook.com/plugins/video.php?href=${u}&show_text=false&autoplay=true`;
  return `https://w.soundcloud.com/player/?url=${u}&auto_play=true&visual=false&color=%2315255d`;
}

export function vignettesYoutube(id) {
  return [
    { url: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, largeur: 1280, hauteur: 720 },
    { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, largeur: 480, hauteur: 360 },
  ];
}
