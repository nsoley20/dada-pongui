// Tests du rendu des blocs d’un article : chaque type, l’échappement, les blocs vides ou inconnus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocEnHtml, corpsEnHtml } from '../modeles/blocs.js';

const PB = {
  id: 'pb', url_grande: 'https://essai.invalid/pb-1600.webp', url_petite: 'https://essai.invalid/pb-800.webp',
  largeur: 1200, hauteur: 1600,
};
const ID = 'dQw4w9WgXcQ';
const VIGNETTE = { chemin: `/blog/medias/youtube-${ID}.jpg`, largeur: 1280, hauteur: 720 };
const CTX = { photos: new Map([[PB.id, PB]]), vignettes: new Map([[`youtube:${ID}`, VIGNETTE]]) };
const SANS_VIGNETTE = { photos: CTX.photos, vignettes: new Map() };

const MAL = `<b>"x" & 'y'</b>`;
const MAL_HTML = '&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;';
const MONOGRAMME = '<img src="/assets/charte/dp-monogramme-blanc.svg" alt="" width="29" height="30">';
const IMAGE_PB = 'src="/blog/photos/pb-800.webp" srcset="/blog/photos/pb-800.webp 600w, /blog/photos/pb-1600.webp 1200w" sizes="(min-width: 820px) 736px, 90vw" width="1200" height="1600"';

test('paragraphe : gras et lien', () => {
  const bloc = { type: 'paragraphe', morceaux: [
    { texte: 'Un mot en ' }, { texte: 'gras', gras: true }, { texte: ' et un ' }, { texte: 'lien', lien: 'https://exemple.org/' },
  ] };
  assert.equal(blocEnHtml(bloc, CTX), '<p>Un mot en <strong>gras</strong> et un <a href="https://exemple.org/">lien</a></p>');
});

test('paragraphe : échappé, et un lien javascript: neutralisé', () => {
  assert.equal(blocEnHtml({ type: 'paragraphe', morceaux: [{ texte: MAL }] }, CTX), `<p>${MAL_HTML}</p>`);
  assert.equal(blocEnHtml({ type: 'paragraphe', morceaux: [{ texte: 'clic', lien: 'javascript:alert(1)' }] }, CTX), '<p>clic</p>');
});

test('paragraphe vide : rien', () => {
  for (const morceaux of [[], [{ texte: '' }], [{ texte: '  \n ', gras: true }], undefined, null])
    assert.equal(blocEnHtml({ type: 'paragraphe', morceaux }, CTX), '', JSON.stringify(morceaux));
});

test('intertitre', () => {
  assert.equal(blocEnHtml({ type: 'intertitre', texte: ' Un intertitre ' }, CTX), '<h2>Un intertitre</h2>');
  assert.equal(blocEnHtml({ type: 'intertitre', texte: MAL }, CTX), `<h2>${MAL_HTML}</h2>`);
  for (const texte of ['', '   ', null, undefined]) assert.equal(blocEnHtml({ type: 'intertitre', texte }, CTX), '');
});

const parole = (texte) => `<blockquote class="parole"><p class="texte">«&nbsp;${texte}&nbsp;»</p><div class="pied-carte"><p class="capitales">Référence d’essai</p>${MONOGRAMME}</div></blockquote>`;

test('parole avec sa référence', () => {
  assert.equal(blocEnHtml({ type: 'parole', texte: 'Une parole d’essai', reference: 'Référence d’essai' }, CTX), parole('Une parole d’essai'));
});

test('parole : les guillemets qu’elle aurait tapés sont retirés', () => {
  for (const texte of [
    ' « Une parole » ', '« Une parole »', '"Une parole"', '“Une parole”', '”Une parole“',
    '« « Une parole » »', '« "Une parole" »', '\n“ Une parole ”\n',
  ]) assert.equal(blocEnHtml({ type: 'parole', texte, reference: 'Référence d’essai' }, CTX), parole('Une parole'), texte);
});

test('parole : les guillemets du milieu restent', () => {
  assert.equal(
    blocEnHtml({ type: 'parole', texte: '« Il dit « oui » et part »', reference: 'Référence d’essai' }, CTX),
    parole('Il dit « oui » et part'),
  );
});

test('parole : la référence est facultative', () => {
  const attendu = `<blockquote class="parole"><p class="texte">«&nbsp;Une parole&nbsp;»</p><div class="pied-carte">${MONOGRAMME}</div></blockquote>`;
  for (const reference of ['', '   ', null, undefined])
    assert.equal(blocEnHtml({ type: 'parole', texte: 'Une parole', reference }, CTX), attendu, String(reference));
});

test('parole : rien s’il ne reste rien', () => {
  for (const texte of ['', '   ', '« »', '""', '“”', ' « » ', null, undefined])
    assert.equal(blocEnHtml({ type: 'parole', texte, reference: 'Référence d’essai' }, CTX), '', String(texte));
});

test('parole : texte et référence échappés', () => {
  assert.equal(
    blocEnHtml({ type: 'parole', texte: MAL, reference: MAL }, CTX),
    `<blockquote class="parole"><p class="texte">«&nbsp;${MAL_HTML}&nbsp;»</p><div class="pied-carte"><p class="capitales">${MAL_HTML}</p>${MONOGRAMME}</div></blockquote>`,
  );
});

test('photo avec légende et description', () => {
  assert.equal(
    blocEnHtml({ type: 'photo', photo: 'pb', legende: 'Une légende', description: 'Une description' }, CTX),
    `<figure class="photo"><img ${IMAGE_PB} alt="Une description" decoding="async" loading="lazy"><figcaption>Une légende</figcaption></figure>`,
  );
});

test('photo : la légende est facultative', () => {
  for (const legende of ['', '  ', null, undefined])
    assert.equal(
      blocEnHtml({ type: 'photo', photo: 'pb', legende }, CTX),
      `<figure class="photo"><img ${IMAGE_PB} alt="" decoding="async" loading="lazy"></figure>`,
      String(legende),
    );
});

test('photo : légende et description échappées', () => {
  assert.equal(
    blocEnHtml({ type: 'photo', photo: 'pb', legende: MAL, description: MAL }, CTX),
    `<figure class="photo"><img ${IMAGE_PB} alt="${MAL_HTML}" decoding="async" loading="lazy"><figcaption>${MAL_HTML}</figcaption></figure>`,
  );
});

test('photo inconnue : rien', () => {
  assert.equal(blocEnHtml({ type: 'photo', photo: 'inconnue', legende: 'Une légende' }, CTX), '');
  assert.equal(blocEnHtml({ type: 'photo', photo: 'pb' }, {}), '');
});

const LECTEUR_YT = `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&amp;rel=0`;

test('vidéo YouTube avec sa vignette', () => {
  assert.equal(
    blocEnHtml({ type: 'video', url: `https://youtu.be/${ID}`, source: 'youtube', titre: ' Titre de la vidéo ' }, CTX),
    `<div class="video" data-lecteur="${LECTEUR_YT}" data-titre="Titre de la vidéo"><div class="image"><img src="/blog/medias/youtube-${ID}.jpg" alt="" width="1280" height="720" loading="lazy" decoding="async"></div><div class="bas"><p><span class="capitales">Vidéo · YouTube</span>Titre de la vidéo</p><a class="btn" href="https://www.youtube.com/watch?v=${ID}">Lire la vidéo</a></div></div>`,
  );
});

test('vidéo sans vignette : l’aplat et sa source', () => {
  assert.equal(
    blocEnHtml({ type: 'video', url: `https://www.youtube.com/watch?v=${ID}`, source: 'youtube', titre: 'Titre' }, SANS_VIGNETTE),
    `<div class="video" data-lecteur="${LECTEUR_YT}" data-titre="Titre"><div class="image"><span class="capitales">Vidéo · YouTube</span></div><div class="bas"><p><span class="capitales">Vidéo · YouTube</span>Titre</p><a class="btn" href="https://www.youtube.com/watch?v=${ID}">Lire la vidéo</a></div></div>`,
  );
});

test('vidéo Facebook sans titre', () => {
  assert.equal(
    blocEnHtml({ type: 'video', url: 'https://www.facebook.com/reel/42', source: 'facebook', titre: '' }, CTX),
    '<div class="video" data-lecteur="https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F42&amp;show_text=false&amp;autoplay=true" data-titre="Vidéo"><div class="image"><span class="capitales">Vidéo · Facebook</span></div><div class="bas"><p><span class="capitales">Vidéo · Facebook</span></p><a class="btn" href="https://www.facebook.com/reel/42">Lire la vidéo</a></div></div>',
  );
});

test('vidéo : la source enregistrée ne compte pas, le lien est reconnu', () => {
  const html = blocEnHtml({ type: 'video', url: `https://youtu.be/${ID}`, source: 'facebook', titre: 'Titre' }, CTX);
  assert.ok(html.includes('<span class="capitales">Vidéo · YouTube</span>Titre'));
  assert.ok(html.includes(`data-lecteur="${LECTEUR_YT}"`));
});

test('vidéo : titre, lien et vignette échappés', () => {
  const vignettes = new Map([[`youtube:${ID}`, { chemin: '/x".jpg', largeur: '1"', hauteur: '<2>' }]]);
  assert.equal(
    blocEnHtml({ type: 'video', url: `https://youtu.be/${ID}`, titre: MAL }, { vignettes }),
    `<div class="video" data-lecteur="${LECTEUR_YT}" data-titre="${MAL_HTML}"><div class="image"><img src="/x&quot;.jpg" alt="" width="1&quot;" height="&lt;2&gt;" loading="lazy" decoding="async"></div><div class="bas"><p><span class="capitales">Vidéo · YouTube</span>${MAL_HTML}</p><a class="btn" href="https://www.youtube.com/watch?v=${ID}">Lire la vidéo</a></div></div>`,
  );
  const fb = blocEnHtml({ type: 'video', url: "https://www.facebook.com/a'b&c/videos/123" }, CTX);
  assert.ok(fb.includes('href="https://www.facebook.com/a&#39;b&amp;c/videos/123"'));
  assert.ok(fb.includes('data-lecteur="https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fa&#39;b%26c%2Fvideos%2F123&amp;show_text=false&amp;autoplay=true"'));
});

test('vidéo non reconnue : rien', () => {
  for (const url of ['https://exemple.org/video', 'javascript:alert(1)', 'https://soundcloud.com/exemple/titre', '', null, undefined])
    assert.equal(blocEnHtml({ type: 'video', url, source: 'youtube', titre: 'Titre' }, CTX), '', String(url));
});

test('audio SoundCloud', () => {
  assert.equal(
    blocEnHtml({ type: 'audio', url: 'https://soundcloud.com/exemple/enregistrement-d-essai', source: 'soundcloud', titre: 'Titre de l’enregistrement' }, CTX),
    '<div class="audio" data-lecteur="https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fexemple%2Fenregistrement-d-essai&amp;auto_play=true&amp;visual=false&amp;color=%2315255d" data-source="soundcloud" data-titre="Titre de l’enregistrement"><a class="btn" href="https://soundcloud.com/exemple/enregistrement-d-essai">Écouter</a><p><span class="capitales">Audio · SoundCloud</span>Titre de l’enregistrement</p></div>',
  );
});

test('audio YouTube sans titre, la source enregistrée ne compte pas', () => {
  assert.equal(
    blocEnHtml({ type: 'audio', url: `https://youtu.be/${ID}`, source: 'soundcloud', titre: '  ' }, CTX),
    `<div class="audio" data-lecteur="${LECTEUR_YT}" data-source="youtube" data-titre="Enregistrement"><a class="btn" href="https://www.youtube.com/watch?v=${ID}">Écouter</a><p><span class="capitales">Audio · YouTube</span></p></div>`,
  );
});

test('audio : titre échappé', () => {
  const html = blocEnHtml({ type: 'audio', url: 'https://soundcloud.com/exemple/titre', titre: MAL }, CTX);
  assert.ok(html.includes(`data-titre="${MAL_HTML}"`));
  assert.ok(html.includes(`<span class="capitales">Audio · SoundCloud</span>${MAL_HTML}</p>`));
});

test('audio non reconnu : rien', () => {
  for (const url of ['https://exemple.org/son.mp3', 'javascript:alert(1)', 'https://soundcloud.com/discover', '', null])
    assert.equal(blocEnHtml({ type: 'audio', url, source: 'soundcloud', titre: 'Titre' }, CTX), '', String(url));
});

test('type inconnu : rien', () => {
  for (const bloc of [{ type: 'html', html: '<script>alert(1)</script>' }, { type: 'texte', texte: 'Texte' }, {}, null, undefined])
    assert.equal(blocEnHtml(bloc, CTX), '', JSON.stringify(bloc));
});

test('corpsEnHtml : les blocs non vides, séparés par un saut de ligne', () => {
  const blocs = [
    { type: 'paragraphe', morceaux: [{ texte: 'Un' }] },
    { type: 'inconnu' },
    { type: 'paragraphe', morceaux: [] },
    { type: 'intertitre', texte: 'Deux' },
    { type: 'photo', photo: 'inconnue' },
  ];
  assert.equal(corpsEnHtml(blocs, CTX), '<p>Un</p>\n<h2>Deux</h2>');
  assert.equal(corpsEnHtml([], CTX), '');
  assert.equal(corpsEnHtml(null, CTX), '');
});
