/* LIFEGRID offline shell Service Worker.
 * Caches public static UI assets (CSS, JS, fonts, vector world map, Safety Pack engine)
 * so the platform shell and offline tools stay fast on 2G/3G networks.
 * Never caches authenticated HTML, session tokens, admin/account endpoints, or private check-ins.
 */
const CACHE_NAME = 'lifegrid-static-v2';
const PRECACHE_URLS = [
  '/static/css/style.css',
  '/static/css/polish.css',
  '/static/css/refresh.css',
  '/static/css/advanced.css',
  '/static/js/i18n.js',
  '/static/js/map-geo.js',
  '/static/js/world-map.js',
  '/static/js/help-pack.js',
  '/static/js/advanced.js',
  '/static/js/maplibre-loader.js',
  '/static/img/world-map.svg',
  '/static/lifegrid-mark.svg',
  '/static/fonts/manrope-latin-wght-normal.woff2',
  '/static/fonts/dm-sans-latin-wght-normal.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith('/static/')) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req).then((networkResp) => {
        if (networkResp && networkResp.ok) {
          const clone = networkResp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return networkResp;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
