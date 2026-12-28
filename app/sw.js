// Network-first, cache fallback. Bump VERSION on every deploy.
const VERSION = 'fuel-v104';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './planner.js', './config.js', './cloud.js', './growth.js', './autoplan.js', './insights.js', './ios-fit.js', './native.js', './iap.js', './terms.html', './privacy.html', './support.html', './data/ingredients.json', './data/recipes.json', './fonts/manrope-latin.woff2', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const FONTS = new URL('./fonts/', self.location).href;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // A font file never changes, so the saved copy is used first: asking the server again would show the wrong lettering for a moment on every open.
  if (e.request.url.startsWith(FONTS)) { e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); } return res; }))); return; }
  e.respondWith(fetch(e.request).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))));
});
