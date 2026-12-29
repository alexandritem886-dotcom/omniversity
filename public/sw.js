/* OMNIVERSITY service worker — offline app shell with versioned caches. */
const VERSION = 'omniversity-__SW_VERSION__';
const PRECACHE = /*__PRECACHE__*/ ['./index.html'];

const scope = self.registration.scope;

function abs(path) {
  return new URL(path, scope).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      // Add entries one by one so one bad URL cannot fail the whole install.
      await Promise.all(
        PRECACHE.map(async (path) => {
          try {
            const url = abs(path);
            const res = await fetch(new Request(url, { cache: 'reload' }));
            if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
          } catch {
            /* asset skipped; runtime cache will pick it up when online */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // App shell navigations: serve cached index.html for every route (hash routing),
  // falling back to the network when online so updates are picked up.
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const indexUrl = abs('./index.html');
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok && !url.pathname.includes('/assets/')) {
            const body = await fresh.clone().arrayBuffer();
            const type = fresh.headers.get('content-type') || 'text/html; charset=utf-8';
            await cache.put(indexUrl, new Response(body, { status: 200, headers: { 'Content-Type': type } }));
            return fresh;
          }
          if (fresh && fresh.ok) return fresh;
        } catch {
          /* offline: fall through to cache */
        }
        const cached = (await cache.match(indexUrl)) || (await caches.match(indexUrl));
        if (cached) return cached;
        const shell = await cache.match(abs('./'));
        if (shell) return shell;
        return new Response('Omniversity is offline and its app shell is not cached yet.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })(),
    );
    return;
  }

  // Static assets: cache-first, then network (and remember what we fetch).
  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match(req, { ignoreSearch: false });
      if (cached) return cached;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone()).catch(() => undefined);
        }
        return fresh;
      } catch {
        const fallback = await cache.match(req, { ignoreSearch: true });
        if (fallback) return fallback;
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })(),
  );
});
