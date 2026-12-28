// Network-first, cache fallback. Bump VERSION on every deploy.
const VERSION = 'fuel-v110';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './planner.js', './prices-live.js', './shop-switcher.js', './memory.js', './share-plan.js', './community.js', './config.js', './cloud.js', './growth.js', './autoplan.js', './insights.js', './ios-fit.js', './native.js', './iap.js', './terms.html', './privacy.html', './support.html', './community-guidelines.html', './credits.html', './credits.js', './img/meals/credits.json', './data/ingredients.json', './data/allergens.json', './data/recipes.json', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
// The only things kept: the app's own folder, plus the one library and the font it loads from outside.
const APP = new URL('./', self.location).href, KEEP = [APP, 'https://cdn.jsdelivr.net/npm/', 'https://fonts.googleapis.com/css2', 'https://fonts.gstatic.com/s/'], keeps = (r) => KEEP.some((k) => r.url.startsWith(k));
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => caches.open(VERSION)).then((c) => c.keys().then((all) => Promise.all(all.filter((r) => !keeps(r)).map((r) => c.delete(r))))).then(() => self.clients.claim())); });
// An error answer (429, 503...) is never kept, or it would replace the good copy. For the app's own files the kept copy is used instead of it.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !keeps(e.request)) return;
  const kept = () => caches.match(e.request, { ignoreSearch: true }), own = e.request.url.startsWith(APP);
  e.respondWith(fetch(e.request).then((res) => { if (res.status >= 400) return own ? kept().then((r) => r || res) : res; const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; }).catch(() => kept().then((r) => r || caches.match('./index.html'))));
});
