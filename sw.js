// AS-Connect service worker — self-destruct mode
// This SW intentionally does NOT cache anything and removes all legacy caches.
self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  // Always go to the network; never serve from cache.
  event.respondWith(fetch(event.request).catch(() => new Response('Network error', { status: 503, statusText: 'Service Unavailable' })));
});
