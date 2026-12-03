// Keeps a copy of the app so the installed version opens without a network connection.
// Network first (so updates show up straight away), cached copy when offline.
const CACHE = 'hoops-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch('./', { cache: 'no-cache' });
      const html = await page.clone().text();
      await cache.put('./', page);
      // Cache everything the page links to (scripts, styles, icons, manifest).
      // De-duplicated: addAll() rejects the whole batch if the same address appears twice (the icon is linked twice).
      const linked = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
      // Plus every other built file (any parts of the app that load later): see precache.json in vite.config.ts.
      const built = await fetch('./precache.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
      const assets = [...new Set([...linked, ...built])];
      await cache.addAll(assets);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      // Drop copies saved by older versions of this file.
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      } catch {
        const cached = (await cache.match(request)) ?? (request.mode === 'navigate' ? await cache.match('./') : undefined);
        return cached ?? Response.error();
      }
    })(),
  );
});
