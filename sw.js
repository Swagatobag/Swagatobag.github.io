const CACHE_NAME = 'mdpl-lab-workspace-v18';
const STATIC_ASSETS = [
  './style.css',
  './utils.js',
  './resilience.js',
  './app-cache.js',
  './auth-config.js',
  './app.js',
  './effects-3d.js',
  './barcode-scanner.js',
  './voice-input.js',
  './cloud-sync.js',
  './firebase-config.js',
  './manifest.json',
  './assets/avatar.webp',
  './assets/avatar.png',
  './assets/logo.webp',
  './assets/logo.jpg'
];

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    );
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          STATIC_ASSETS.map((asset) =>
            fetch(new Request(asset, { cache: 'reload' }))
              .then((res) => (res && res.ok ? cache.put(asset, res) : null))
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/_vercel/')) return;

  const isCodeAsset = /\.(css|js|json)$/i.test(url.pathname);

  if (req.mode === 'navigate' || isCodeAsset) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: isCodeAsset }).then((cached) =>
            cached || (req.mode === 'navigate' ? caches.match('./') : undefined)
          )
        )
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
