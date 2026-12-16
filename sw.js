// Network-first so updates arrive; falls back to cache when offline.
const CACHE = 'dailyos-v21';
const FILES = ['app.js', 'styles.css', 'index.html', 'manifest.webmanifest', 'firebase-config.js', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => /^dailyos-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? 'index.html' : request;
    try {
      const response = await fetch(request);
      if (response.ok && response.status !== 206) {
        try { await cache.put(key, response.clone()); } catch {}
      }
      return response;
    } catch {
      return await cache.match(key) || Response.error();
    }
  })());
});
