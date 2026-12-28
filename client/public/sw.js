// PokeNerds sprite cache: cache-first only for sprite CDN images.
// Never touches API, HTML or app assets, so deploys stay fresh.
const CACHE = 'pn-sprites-v2';
const HOSTS = ['cdn.jsdelivr.net', 'play.pokemonshowdown.com', 'raw.githubusercontent.com'];
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !HOSTS.includes(url.hostname)) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok || res.type === 'opaque') cache.put(e.request, res.clone());
    return res;
  }));
});
