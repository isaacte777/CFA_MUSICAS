// Vite supplies the revision and the exact set of public files for this build.
const home = self.registration.scope;
const prefix = 'cfa-shell-' + home + '-';
const cacheName = prefix + revision;
const urls = new Set(files.map(file => new URL(file, home).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...urls].map(url => new Request(url, { cache: 'reload', credentials: 'omit' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await caches.delete('cfa-public-lists-v1');
    await caches.delete('cfa-musicas-v1');
    await self.clients.claim();
  })());
});

async function navigate(request) {
  try {
    const response = await fetch(new Request(request, { cache: 'no-store' }));
    if (response.status < 500) return response;
  } catch {
    // A fresh navigation without a network connection can use the public shell.
  }
  return (await caches.match(home, { cacheName })) || Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (url.href.startsWith(home)) event.respondWith(navigate(request));
  } else if (urls.has(url.href) && url.href !== home) {
    event.respondWith(caches.match(url.href, { cacheName }).then(hit => hit || fetch(request)));
  }
});
