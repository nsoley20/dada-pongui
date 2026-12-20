// Tests de la reconnaissance des liens vidéo et audio (YouTube, Facebook, SoundCloud).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  reconnaitreVideo, reconnaitreAudio, adresseDuLecteur, NOM_DES_SOURCES, vignettesYoutube,
} from '../partage/medias.js';

const ID = 'dQw4w9WgXcQ';
const yt = { source: 'youtube', id: ID, url: `https://www.youtube.com/watch?v=${ID}` };

test('YouTube : chaque forme', () => {
  for (const a of [
    `https://www.youtube.com/watch?v=${ID}&t=42s`,
    `youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `http://youtu.be/${ID}`,
    `  HTTPS://WWW.YOUTUBE.COM/watch?v=${ID} `,
  ]) assert.deepEqual(reconnaitreVideo(a), yt, a);
});

test('YouTube : pièges', () => {
  for (const a of [
    `https://youtube.com.exemple.com/watch?v=${ID}`,
    `https://exemple.com/?u=youtube.com/watch?v=${ID}`,
    'javascript:alert(1)',
    'https://youtu.be/dQw4w9WgXc',
    'https://youtu.be/dQw4w9WgXcQQ',
    'https://www.youtube.com/watch?v=dQw4w9WgXc',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQQ',
    'https://youtu.be/',
    `ftp://youtu.be/${ID}`,
    '', '   ', null, undefined, 'http://',
  ]) assert.equal(reconnaitreVideo(a), null, String(a));
});

test('Facebook : chaque forme', () => {
  const cas = [
    ['https://www.facebook.com/page/videos/123456', 'https://www.facebook.com/page/videos/123456'],
    ['https://www.facebook.com/page/videos/123456/', 'https://www.facebook.com/page/videos/123456/'],
    ['https://web.facebook.com/page/videos/un-titre/123456', 'https://www.facebook.com/page/videos/un-titre/123456'],
    ['https://m.facebook.com/page/videos/123456?foo=1', 'https://www.facebook.com/page/videos/123456'],
    ['https://www.facebook.com/watch/?v=987', 'https://www.facebook.com/watch/?v=987'],
    ['https://www.facebook.com/watch?v=987&x=2', 'https://www.facebook.com/watch?v=987'],
    ['https://www.facebook.com/video.php?v=555', 'https://www.facebook.com/video.php?v=555'],
    ['https://www.facebook.com/reel/42', 'https://www.facebook.com/reel/42'],
    ['https://www.facebook.com/reel/42/', 'https://www.facebook.com/reel/42/'],
    ['https://www.facebook.com/share/v/AbC_-1', 'https://www.facebook.com/share/v/AbC_-1'],
    ['https://www.facebook.com/share/r/AbC_-1/', 'https://www.facebook.com/share/r/AbC_-1/'],
  ];
  for (const [a, url] of cas) assert.deepEqual(reconnaitreVideo(a), { source: 'facebook', url }, a);
});

test('Facebook : fb.watch', () => {
  assert.deepEqual(reconnaitreVideo('https://fb.watch/aB-c_9'), { source: 'facebook', url: 'https://fb.watch/aB-c_9/' });
  assert.deepEqual(reconnaitreVideo('fb.watch/aB-c_9/'), { source: 'facebook', url: 'https://fb.watch/aB-c_9/' });
});

test('Facebook : pièges', () => {
  for (const a of [
    'https://www.facebook.com/profile.php?id=1',
    'https://www.facebook.com/watch',
    'https://www.facebook.com/watch?v=abc',
    'https://www.facebook.com/video.php',
    'https://www.facebook.com/page/videos/abc',
    'https://www.facebook.com/reel/abc',
    'https://facebook.com.exemple.com/reel/42',
    'https://fb.watch/',
  ]) assert.equal(reconnaitreVideo(a), null, a);
});

test('SoundCloud', () => {
  assert.deepEqual(reconnaitreAudio('https://soundcloud.com/artiste/titre?si=1#t'), { source: 'soundcloud', url: 'https://soundcloud.com/artiste/titre' });
  assert.deepEqual(reconnaitreAudio('soundcloud.com/artiste/titre/'), { source: 'soundcloud', url: 'https://soundcloud.com/artiste/titre' });
  assert.deepEqual(reconnaitreAudio('https://soundcloud.com/artiste/titre/s-AbC123'), { source: 'soundcloud', url: 'https://soundcloud.com/artiste/titre/s-AbC123' });
  assert.deepEqual(reconnaitreAudio('https://m.soundcloud.com/artiste/titre'), { source: 'soundcloud', url: 'https://soundcloud.com/artiste/titre' });
  assert.deepEqual(reconnaitreAudio('https://on.soundcloud.com/AbC9'), { source: 'soundcloud', url: 'https://on.soundcloud.com/AbC9' });
});

test('SoundCloud : pièges', () => {
  for (const a of [
    'https://soundcloud.com/discover',
    'https://soundcloud.com/discover/titre',
    'https://soundcloud.com/artiste',
    'https://soundcloud.com/artiste/sets',
    'https://soundcloud.com/artiste/titre/autre',
    'https://soundcloud.com/',
    'https://soundcloud.com.exemple.com/artiste/titre',
    'https://on.soundcloud.com/',
  ]) assert.equal(reconnaitreAudio(a), null, a);
  for (const p of ['search', 'stream', 'you', 'upload', 'charts', 'pages', 'feed', 'settings', 'messages', 'notifications', 'terms-of-use', 'pro', 'popular', 'sets'])
    assert.equal(reconnaitreAudio(`https://soundcloud.com/${p}/x`), null, p);
});

test('audio et vidéo se croisent', () => {
  assert.deepEqual(reconnaitreAudio(`https://youtu.be/${ID}`), yt);
  assert.equal(reconnaitreAudio('https://www.facebook.com/reel/42').source, 'facebook');
  assert.equal(reconnaitreVideo('https://soundcloud.com/artiste/titre'), null);
  assert.equal(reconnaitreAudio('https://exemple.com'), null);
});

test('adresseDuLecteur', () => {
  assert.equal(adresseDuLecteur(yt), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0`);
  const fb = { source: 'facebook', url: 'https://www.facebook.com/reel/42' };
  assert.equal(adresseDuLecteur(fb),
    'https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F42&show_text=false&autoplay=true');
  const sc = { source: 'soundcloud', url: 'https://soundcloud.com/artiste/titre' };
  assert.equal(adresseDuLecteur(sc),
    'https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fartiste%2Ftitre&auto_play=true&visual=false&color=%2315255d');
});

test('noms et vignettes', () => {
  assert.deepEqual(NOM_DES_SOURCES, { youtube: 'YouTube', facebook: 'Facebook', soundcloud: 'SoundCloud' });
  assert.deepEqual(vignettesYoutube(ID), [
    { url: `https://i.ytimg.com/vi/${ID}/maxresdefault.jpg`, largeur: 1280, hauteur: 720 },
    { url: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`, largeur: 480, hauteur: 360 },
  ]);
});
