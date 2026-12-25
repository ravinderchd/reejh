// Service worker: caches the app shell so it opens fast and works on a weak connection.
// API calls are never cached (always live data).
const CACHE = 'rc-shell-v5';
// relative to this file, so it works at a domain root and in a folder (/crm/)
const SHELL = ['./', 'index.html', 'css/app.css', 'manifest.json', 'img/icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.includes('/api/')) return;
  // Network first, fall back to cache (so updates show immediately when online)
  e.respondWith(
    // no-cache: ask the server every time, never take an old copy from the browser cache
    (e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request, { cache: 'no-cache' })).then(res => {
      if (res.ok && url.origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match(new URL('index.html', self.location).href)))
  );
});
