// Service worker: funzionamento senza rete e ricezione dei file condivisi da altre app (Android).
const CACHE = 'scrivania-0.3.1-alpha';
const FILE = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'src/ui/app.js', 'src/ui/apertura.js', 'src/ui/mascotte.js', 'src/ui/galleggiante.js',
  'src/storage/fsa.js', 'src/storage/memoria.js',
  'src/core/index.js', 'src/core/scrivania.js', 'src/core/cancello.js', 'src/core/proposte.js',
  'src/core/versioni.js', 'src/core/registro.js', 'src/core/config.js', 'src/core/percorsi.js',
  'src/core/archivio-interno.js', 'src/core/smistamento.js', 'src/core/util.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith('scrivania-0') && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/condividi')) {
    e.respondWith((async () => {
      const dati = await e.request.formData();
      const cache = await caches.open('scrivania-condiviso');
      const base = self.registration.scope;
      let i = 0;
      for (const f of dati.getAll('file')) {
        i += 1;
        await cache.put(new URL(`condiviso/${Date.now()}-${i}-${encodeURIComponent(f.name)}`, base), new Response(f));
      }
      return Response.redirect(`${base}?condiviso=1`, 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    const copia = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copia));
    return r;
  }).catch(() => caches.match(e.request)));
});
