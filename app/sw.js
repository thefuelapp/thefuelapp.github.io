// Network-first, cache fallback. Bump VERSION on every deploy.
const VERSION = 'fuel-v104';
const PHOTOS = 'fuel-photos', MOST = 150; // the meal photos a phone keeps, across updates. All of them today: 82 files, 4 MB.
const ASSETS = ['./', './index.html', './styles.css', './app.js', './planner.js', './config.js', './cloud.js', './growth.js', './autoplan.js', './insights.js', './ios-fit.js', './native.js', './iap.js', './terms.html', './privacy.html', './support.html', './data/ingredients.json', './data/recipes.json', './fonts/manrope-latin.woff2', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const FONTS = new URL('./fonts/', self.location).href;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== PHOTOS).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// A meal photo: the one on the phone at once, and a look for a newer one behind it. So a changed photo is seen the time after, with nothing to remember.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function photo(e) {
  const kept = Promise.race([caches.open(PHOTOS).then((c) => c.match(e.request)), wait(1000)]).catch(() => {}); // storage broken, or not answering: use the network
  const fresh = kept.then(() => fetch(e.request)).then((res) => ({ res, copy: res.clone() }));
  e.respondWith(kept.then((k) => k || fresh.then((f) => f.res, () => caches.match(e.request).then((r) => r || Response.error()))));
  e.waitUntil(Promise.race([Promise.all([kept, fresh]).then(([k, f]) => keep(e.request, k, f.copy)), wait(10000)]).catch(() => {})); // no longer than that: an app update waits for this to end
}
async function keep(req, kept, res) {
  const etag = res.headers.get('etag'); if (kept && res.ok && etag && etag === kept.headers.get('etag')) return; // the same photo: nothing to write
  const c = await caches.open(PHOTOS); if (!res.ok) { if (res.status === 404) await c.delete(req); return; } // taken off the site: off the phone too
  const whole = await res.blob(); // stopped half way: this throws, and what was kept stays
  try { await c.put(req, new Response(whole, { headers: res.headers })); } catch { await c.delete(req); return; } // no room: let the old one go, or it would be shown for ever
  await Promise.all((await c.keys()).slice(0, -MOST).map((k) => c.delete(k))); // oldest first
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // A font file never changes, so the saved copy is used first: asking the server again would show the wrong lettering for a moment on every open.
  if (e.request.url.startsWith(FONTS)) { e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); } return res; }))); return; }
  if (e.request.url.startsWith(new URL('img/', self.location).href)) { photo(e); return; }
  e.respondWith(fetch(e.request).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))));
});
