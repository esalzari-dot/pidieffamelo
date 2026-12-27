// Offline + ricezione delle foto condivise dalla galleria.
// Per pubblicare un aggiornamento aumenta questo numero: senza, i telefoni
// che hanno già l'app continuano a usare la versione scaricata.
const VERSION = 2;
const CACHE = `app-${VERSION}`;
const ASSETS = ['./', 'style.css', 'app.js', 'pdf.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('app-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) return e.respondWith(receive(e.request));
  if (e.request.method === 'GET') e.respondWith(serve(e));
});

async function receive(request) {
  const files = (await request.formData()).getAll('foto');
  await caches.delete('condivise');
  const cache = await caches.open('condivise');
  for (const [i, f] of files.entries()) {
    await cache.put(`condivisa-${i}`, new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream' } }));
  }
  return Response.redirect('./', 303);
}

// Tutto dalla copia sul telefono. La rete serve solo se un file manca.
async function serve(e) {
  const cache = await caches.open(CACHE);
  return (await cache.match(e.request.mode === 'navigate' ? './' : e.request)) ?? fetch(e.request);
}
