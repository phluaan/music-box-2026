/* Keeps the last good copy so the music box works without a connection.
 * The network comes first, so a new version is never held back. */
const CACHE = 'music-box-2';
const FILES = ['./', 'index.html', 'style.css', 'favicon.svg', 'fonts/besley.woff2', 'fonts/barlow-400.woff2', 'fonts/barlow-600.woff2',
  'js/boxes.js', 'js/year.js', 'js/github.js', 'js/mapping.js', 'js/synth.js', 'js/files.js', 'js/print.js', 'js/player.js', 'js/stage.js', 'js/app.js',
  'data/phluaan-2026.js'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('music-box-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || Response.error())),
  );
});
