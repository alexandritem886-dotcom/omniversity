/* OMNIVERSITY service worker — online-first shell with full offline fallback. */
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

function connectingPage() {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Omniversity</title>
<style>html,body{margin:0;height:100%;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#F3EEE4;color:#241F1A}main{min-height:100%;display:grid;place-content:center;text-align:center;gap:10px;padding:24px}h1{font-size:1.5rem;margin:0}p{margin:0;opacity:.72;max-width:34ch}button{margin-top:6px;padding:10px 18px;border-radius:999px;border:0;background:#8C3B2E;color:#FFF8F1;font-weight:700;cursor:pointer}</style></head>
<body><main><h1>Omniversity</h1><p id="msg">Connecting to your university…</p><button onclick="location.reload()">Open now</button></main>
<script>
var msg=document.getElementById('msg');
function set(){msg.textContent=navigator.onLine===false?'You are offline. Omniversity will open by itself as soon as your connection returns.':'Connecting to your university…';}
set();window.addEventListener('online',function(){location.reload();});window.addEventListener('offline',set);
setInterval(function(){if(navigator.onLine===false)return;fetch(location.href,{cache:'no-store'}).then(function(r){if(r&&r.ok)location.reload();}).catch(function(){});},3000);
</script></body></html>`;
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function handleNavigation(req, url) {
  const cache = await caches.open(VERSION);
  const indexUrl = abs('./index.html');
  let fresh = null;
  try {
    fresh = await fetch(req);
  } catch {
    fresh = null;
  }
  if (fresh && fresh.type === 'opaqueredirect') {
    // Installed apps can launch a URL that redirects (for example without a trailing
    // slash). Follow it explicitly so the live page is used whenever the network is up.
    try {
      fresh = await fetch(url.href, { redirect: 'follow', credentials: 'same-origin', cache: 'no-store' });
    } catch {
      fresh = null;
    }
  }
  if (fresh && fresh.ok) {
    const type = fresh.headers.get('content-type') || '';
    if (!url.pathname.includes('/assets/') && type.includes('text/html')) {
      try {
        const body = await fresh.clone().arrayBuffer();
        await cache.put(indexUrl, new Response(body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
      } catch {
        /* caching the newest shell is best-effort */
      }
    }
    return fresh;
  }
  const cached = (await cache.match(indexUrl)) || (await cache.match(abs('./'))) || (await caches.match(indexUrl));
  if (cached) return cached;
  return connectingPage();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages: always try the network first, so an installed app opens the live site
  // whenever there is internet. The cached shell is only a fallback for no network.
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(handleNavigation(req, url));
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
        return new Response('', { status: 504, statusText: 'Unavailable' });
      }
    })(),
  );
});
