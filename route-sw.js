// Mise en cache de la page de consultation des feuilles de route (Tour Management, chantier v2 §63) : portée limitée à route.html
// (enregistré avec scope « ./route ») ; réseau d'abord, copie gardée en secours hors connexion. Les données de la feuille de route
// ne passent jamais par ce cache (appel POST à route_get, gardé par la page dans le stockage de l'appareil).
const CACHE = 'route-v1';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('route-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: false}).then(r => r || caches.match(e.request, {ignoreSearch: true}))));
});
