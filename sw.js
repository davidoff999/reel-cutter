// Reel cutter · service worker · GNU AGPL v3.0 or later
// Keeps the app, its libraries and its fonts available offline. The speech model is cached by
// transformers.js itself (Cache Storage "transformers-cache"), so it is not handled here.
const SHELL_CACHE = 'rc-shell-v1';
const CDN_CACHE = 'rc-cdn';
const SHELL = ['./', './index.html', './asr-worker.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-64.png'];
// pinned library versions and font files never change, so they are served from the cache first
const CDN = /^https:\/\/(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('rc-') && k !== SHELL_CACHE && k !== CDN_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return; // the Claude API and anything else that posts go straight to the network
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // the app's own files: network first, so updates show at once; the cache when offline
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL_CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
    return;
  }
  if (CDN.test(req.url)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CDN_CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});
