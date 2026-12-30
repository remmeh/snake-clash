
const CACHE = "snake-clash-3d-838436c9f9df";
const FILES = ["./.nojekyll","./apple-touch-icon.png","./assets/ambient-TTaX2t8m.wav","./assets/death-DJWg0iud.wav","./assets/dot-0-CZ6iafUg.wav","./assets/dot-1-pBKaARm_.wav","./assets/dot-2-kmlIQj9X.wav","./assets/dot-3-DJnLE_1L.wav","./assets/dot-4-DiCzhFSp.wav","./assets/index-CDnf1ffr.css","./assets/index-DABR1cvQ.js","./assets/power-appetite-DUVEKAQ7.wav","./assets/power-bigBite-BV4Zjecd.wav","./assets/power-chill-BrsJnxkU.wav","./assets/power-dash-CDwsTd5k.wav","./assets/power-ghost-LmLQyxXr.wav","./assets/power-magnet-zGmdrWtj.wav","./assets/power-quickTurn-oVa-l4gQ.wav","./assets/power-shield-BCmahBzf.wav","./assets/shield-break-CSh3BdE-.wav","./assets/snake-uf8K8oCg.wav","./icon.svg","./index.html","./manifest.webmanifest"];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key !== CACHE && (key.startsWith('snake-clash-3d-') || key === 'snake-clash-v1'))
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    if (event.request.mode === 'navigate') {
      try { return await fetch(event.request); }
      catch { return (await cache.match('./index.html')) || Response.error(); }
    }
    const cached = await cache.match(event.request);
    if (!cached) return fetch(event.request);
    // Safari requests byte ranges when playing a WAV, including offline.
    const range = event.request.headers.get('range');
    if (!range || !new URL(event.request.url).pathname.endsWith('.wav')) return cached;
    const bytes = await cached.arrayBuffer();
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    const size = bytes.byteLength;
    const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
    const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
    if (!match || (!match[1] && !match[2]) || start > end || start >= size) {
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
    }
    return new Response(bytes.slice(start, end + 1), { status: 206, headers: {
      'Content-Type': 'audio/wav',
      'Content-Length': String(end - start + 1),
      'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
      'Accept-Ranges': 'bytes'
    } });
  }));
});
