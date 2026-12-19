/* ==========================================================================
   Nocturna Libri - Service Worker (cache offline do app shell)
   ========================================================================== */
const CACHE_NAME = 'nocturna-libri-v2.1.0';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/favicon-32.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './css/styles.css',
  './css/base.css',
  './css/desk.css',
  './css/welcome.css',
  './css/book.css',
  './css/layers.css',
  './css/controls.css',
  './css/thumbnails.css',
  './css/study.css',
  './css/loading.css',
  './css/focus.css',
  './css/responsive.css',
  './js/vendor/pdf.min.js',
  './js/vendor/pdf.worker.js',
  './js/logic/spread-math.js',
  './js/logic/study-logic.js',
  './js/logic/collab-logic.js',
  './js/logic/reading-list-logic.js',
  './js/fingerprint.js',
  './js/storage.js',
  './js/core.js',
  './js/layers.js',
  './js/render.js',
  './js/layout.js',
  './js/page-turn.js',
  './js/thumbnails.js',
  './js/search.js',
  './js/study.js',
  './js/collab.js',
  './js/loader.js',
  './js/controls.js',
  './js/app.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL);
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (response) {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(req, clone);
        });
        return response;
      }).catch(function () {
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return undefined;
      });
    })
  );
});
