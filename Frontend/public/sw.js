/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM — PRODUCTION AUTO-UPGRADE SERVICE WORKER
Cross-Device Installable PWA (Android, iOS, Windows, macOS, Linux)
Network-First Live App Shell • Zero Stale API Caching • Automatic Live Upgrades
LOCATION: Frontend/public/sw.js
================================================================================
*/

const CACHE_PREFIX = 'gbs-hospital-shell-';
const SHELL_CACHE = `${CACHE_PREFIX}v2`;
const CORE_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon.ico',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/gbs-official-logo.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => undefined)
  );
  // Activate immediately so installed apps auto-upgrade as soon as Render deploys
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== SHELL_CACHE)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event?.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // NEVER cache live hospital API calls, auth, SSE event streams, or health probes
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Never serve stale sw.js or manifest.json from cache — always fetch fresh for auto-upgrades
  if (url.pathname === '/sw.js' || url.pathname === '/manifest.json') {
    event.respondWith(fetch(req, { cache: 'no-store' }).catch(() => caches.match(req)));
    return;
  }

  // Network-first for HTML navigation & Vite assets so installed devices always get the newest Render build
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname.startsWith('/assets/')) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok && networkRes.type === 'basic') {
            const copy = networkRes.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return networkRes;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Stale-while-revalidate for static images/icons
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok && networkRes.type === 'basic') {
            const copy = networkRes.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return networkRes;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
