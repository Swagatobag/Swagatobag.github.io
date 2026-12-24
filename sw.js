const CACHE_NAME = 'mdpl-lab-workspace-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './firebase-config.js',
  './manifest.json',
  './assets/avatar.png',
  './dashboard.html',
  './qc-matrix.html',
  './analyzers.html',
  './safety-sop.html',
  './critical-alerts.html',
  './credentials.html',
  './reagent-inventory.html',
  './temp-log.html',
  './eqas-capa.html',
  './tat-monitor.html',
  './shift-handover.html',
  './reference-ranges.html',
  './sample-rejection.html',
  './microscopy-bench.html',
  './patient-prep.html',
  './forms.html',
  './settings.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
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
  // Skip Firebase Auth/API and Vercel Speed Insights live requests
  if (url.pathname.startsWith('/_vercel/') || url.hostname.includes('googleapis.com') && url.pathname.includes('identitytoolkit')) {
    return;
  }
  if (url.origin !== location.origin) return;

  // Stale-while-revalidate for same-origin pages & assets
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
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
