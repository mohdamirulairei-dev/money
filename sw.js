// Keeps the app working without internet. Change VERSION whenever files change.
const VERSION = 'v15';
const SHELL = ['./', 'index.html', 'app.js', 'store.js', 'receipt.js', 'manifest.webmanifest', 'jakarta.woff2', '192.png', '180.png'];
const HEAVY = ['tesseract.min.js', 'worker.min.js', 'eng.traineddata.gz'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== VERSION && k !== 'vendor') await caches.delete(k);
  await self.clients.claim();
  const c = await caches.open('vendor'); for (const u of HEAVY) if (!await c.match(u)) await c.add(u).catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const vendor = /\.(gz|woff2)$|(wasm|min)\.js$/.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(vendor ? 'vendor' : VERSION);
    if (vendor) { const hit = await caches.match(e.request); if (hit) return hit; }
    try { const r = await fetch(e.request, vendor ? undefined : { cache: 'no-cache' }); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (err) { const hit = await caches.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await caches.match('index.html')); if (hit) return hit; throw err; }
  })());
});
