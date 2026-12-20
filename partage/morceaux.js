// Morceaux de texte (gras, lien) : échappement, liens sûrs et rendu en HTML.
export function echapper(texte) {
  return String(texte ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PROTOCOLES_SURS = ['https:', 'http:', 'mailto:'];

export function lienSur(adresse) {
  try {
    const url = new URL(String(adresse ?? '').trim());
    return PROTOCOLES_SURS.includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function morceauxEnHtml(morceaux) {
  return (morceaux ?? []).filter(Boolean).map((m) => {
    let html = echapper(m.texte).replace(/\r\n|\n/g, '<br>');
    if (m.gras) html = `<strong>${html}</strong>`;
    const href = m.lien ? lienSur(m.lien) : null;
    if (href) html = `<a href="${echapper(href)}">${html}</a>`;
    return html;
  }).join('');
}

export function texteDesMorceaux(morceaux) {
  return (morceaux ?? []).filter(Boolean).map((m) => m.texte ?? '').join('');
}
