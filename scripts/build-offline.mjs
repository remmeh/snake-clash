import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve('dist');
const files = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => resolve(entry.parentPath, entry.name).slice(root.length + 1))
  .sort();
const digest = createHash('sha256');
for (const file of files) digest.update(file).update(await readFile(resolve(root, file)));
const cache = 'snake-clash-3d-' + digest.digest('hex').slice(0, 12);
await writeFile(resolve(root, 'sw.js'), `
const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify(files.map(file => './' + file))};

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
    const match = /^bytes=(\\d*)-(\\d*)$/.exec(range);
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
`);
