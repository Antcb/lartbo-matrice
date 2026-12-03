// Mise en cache de la page de consultation des feuilles de route (Tour Management, chantier v2 §63) : portée limitée à route.html
// (enregistré avec scope « ./route ») ; réseau d'abord, copie gardée en secours hors connexion. Les données de la feuille de route
// ne passent jamais par ce cache (appel POST à route_get, gardé par la page dans le stockage de l'appareil).
const CACHE = 'route-v2';   // v2 : anciennes copies (clés avec jeton) supprimées à l'activation
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('route-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // (relecture) copie rangée SANS la partie « ?t=… » de l'adresse : le jeton du lien n'est jamais écrit dans le cache de l'appareil
  const cle = u.origin + u.pathname;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(cle, c)); } return r; })
    .catch(() => caches.match(cle)));
});
