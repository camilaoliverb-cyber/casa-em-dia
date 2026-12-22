// Casa em Dia - service worker: funciona sem internet, instalação no celular e notificações.
const CACHE = 'casa-em-dia-v2';
const OFFLINE = '/offline.html';
// Telas guardadas no celular para abrir sem internet
const PAGES = ['/', '/cartoes', '/mercado', '/pessoal', '/mais', '/nova-compra', '/contas', '/relatorios', '/parcelamentos', '/compras', '/configuracoes', '/login'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, '/icons/icon-192.png', '/manifest.webmanifest'])).then(() => warm()));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

/** Baixa as telas e os arquivos delas (e apaga os de versões antigas) */
async function warm() {
  const cache = await caches.open(CACHE);
  const assets = new Set();
  for (const page of PAGES) {
    try {
      const res = await fetch(page, { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) continue;
      const html = await res.clone().text();
      await cache.put(page, res);
      for (const m of html.matchAll(/\/_next\/static\/[^"'\\\s)]+/g)) assets.add(m[0]);
    } catch { /* sem internet: fica para depois */ }
  }
  if (!assets.size) return;
  for (const a of assets) {
    if (!(await cache.match(a))) {
      try { const r = await fetch(a); if (r.ok) await cache.put(a, r); } catch { /* ignora */ }
    }
  }
  // remove arquivos de versões antigas do app
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith('/_next/static/') && !assets.has(path)) await cache.delete(req);
  }
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'warm') event.waitUntil(warm());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // dados do Supabase: o app cuida
  if (url.pathname.startsWith('/api/')) return;

  // Telas: busca na internet (sempre a versão mais nova); sem internet, usa a guardada
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !url.search) caches.open(CACHE).then((c) => c.put(url.pathname, res.clone()));
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE);
          return (await cache.match(url.pathname)) || (await cache.match(req, { ignoreSearch: true })) || (await cache.match('/')) || cache.match(OFFLINE);
        }),
    );
    return;
  }

  // Arquivos do app (nunca mudam de conteúdo): guardados de vez
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  const title = data.title || 'Casa em Dia';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag,
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) { c.navigate(url); return c.focus(); }
      }
      return self.clients.openWindow(url);
    }),
  );
});
