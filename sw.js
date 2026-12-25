// Legt die App selbst auf dem Handy ab. Kartenkacheln verwaltet js/offline.js.
// Bei jeder Änderung VERSION erhöhen, sonst bleibt die alte Fassung auf dem Handy.
const VERSION = 'obt-6';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/map.js', 'js/offline.js', 'js/plan.js', 'js/route.js', 'js/share.js', 'js/events.js', 'vendor/jsQR.js', 'vendor/qrcode.js',
  'fonts/anybody.woff2', 'fonts/schibsted-grotesk.woff2', 'data/race.js', 'data/route.json', 'data/probe.js', 'data/route-probe.json', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'icons/icon-180.png', 'icons/icon-192.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('obt-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
