// The app always runs as one whole version. Each time it is opened the site is asked for every file in ASSETS. All of them arrive: they replace the kept
// copy together. Any of them does not (signal lost halfway, the site down): the app runs from the copy it had. Half of each is a blank app.
// Bump VERSION on every deploy.
const VERSION = 'fuel-v111';
const PHOTOS = 'fuel-photos', MOST = 150; // the meal photos a phone keeps, across updates
const ASSETS = ['./', './index.html', './styles.css', './app.js', './planner.js', './prices-live.js', './shop-switcher.js', './memory.js', './share-plan.js', './community.js', './config.js', './cloud.js', './growth.js', './autoplan.js', './insights.js', './ios-fit.js', './native.js', './iap.js', './terms.html', './privacy.html', './support.html', './community-guidelines.html', './credits.html', './credits.js', './img/meals/credits.json', './data/ingredients.json', './data/allergens.json', './data/recipes.json', './fonts/manrope-latin.woff2', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './sw.js'];
// The only things kept: the app's own folder, plus the one library and the font it loads from outside.
const APP = new URL('./', self.location).href, KEEP = [APP, 'https://cdn.jsdelivr.net/npm/', 'https://fonts.googleapis.com/css2', 'https://fonts.gstatic.com/s/'], keeps = (r) => KEEP.some((k) => r.url.startsWith(k));
const path = (r) => r.url.split(/[?#]/)[0], isPage = (r) => r.mode === 'navigate' && [APP, APP + 'index.html'].includes(path(r)), place = (r) => ASSETS.findIndex((a) => new URL(a, APP).href === path(r));
const PATIENCE = 3000, wait = (ms) => new Promise((r) => setTimeout(r, ms)); // a line that is there but lets nothing through (a supermarket) must not keep the app shut
let from = VERSION, fresh; // the files of a version newer than this worker, straight from the site: the app that is open runs on these and never on a kept one. [] = everything comes from the site. null = the kept files.
// Also noted in the cache, because the browser may stop this worker while the app is loading (it does when a newer one is ready) and start it again with an empty memory.
const NOTE = './runs-on', noted = async (k) => (await (await caches.open(k)).match(NOTE))?.text(), others = async () => (await caches.keys()).filter((k) => k !== VERSION && k !== PHOTOS);
const runsOn = async (files) => { fresh = files; from = VERSION; await (await caches.open(VERSION)).put(NOTE, new Response(files ? 'site' : 'kept')).catch(() => {}); const last = await lastKept(); if (last) await caches.delete(last); };
// A new worker takes over right after the last one has answered the page, before the page has asked for its scripts. If that page came from the last version's kept copy, its files do too: that copy stays until this worker opens the app itself.
const lastKept = async () => { for (const k of await others()) if (await noted(k) === 'kept') return k; };

// Every file as the site has it now, each one complete, or an error. A 404 is let through (a newer version may have dropped a file) unless it is the page itself.
// They leave here without the site's "keep for 10 minutes": the browser would reuse them in the same tab without asking this worker, and mix the last version with the new one.
const askSite = (cache) => Promise.all(ASSETS.map(async (a) => {
  const r = await fetch(a, { cache, redirect: 'manual' }); if (r.type === 'opaqueredirect') return r; if (r.status >= 400 && (r.status !== 404 || a === './')) throw new Error(`${a}: ${r.status}`);
  const same = (k) => (r.headers.has(k) ? { [k]: r.headers.get(k) } : {}); return new Response(await r.arrayBuffer(), { status: r.status, headers: { ...same('content-type'), ...same('etag'), 'cache-control': 'no-cache' } });
}));
const tag = (r) => r && r.headers.get('etag');
// The kept files, or null unless every one is there. Asked each time: after a worker was stopped while it was writing (the app closed during an update), iPhone Safari can list files it no longer has.
const keptSet = async (c) => { const all = await Promise.all(ASSETS.map((a) => c.match(a))); return all.every(Boolean) ? all : null; };
// The page goes first and comes back last, so a copy that was cut short while being written is never taken for a whole one. A copy that did not take is thrown away, so that the next try starts clean.
async function keepAll(files) {
  if (!files.every((f) => f.ok)) throw new Error('not whole');
  const c = await caches.open(VERSION); await c.delete('./'); await Promise.all(files.map((f, i) => i && c.put(ASSETS[i], f.clone()))); await c.put('./', files[0].clone());
  const set = await keptSet(c); if (!set || !set.every((r, i) => tag(r) === tag(files[i]))) { await caches.delete(VERSION); throw new Error('not kept'); }
}
// The site's files if any of them is new, null if none is. The browser's own copies may be up to 10 minutes old, some older than others, so once one file is new all of them are checked with the site.
async function news(had) {
  const files = await askSite('default');
  return had && files.every((f, i) => tag(f) && tag(f) === tag(had[i])) ? null : askSite('no-cache');
}
async function openApp(request) {
  const had = await keptSet(await caches.open(VERSION)), kept = had && had[0];
  const files = await (kept ? Promise.race([news(had), wait(PATIENCE)]) : news(had)).catch(() => null); // too slow counts as nothing new: a new version's own worker keeps downloading behind this
  if (!files) { await runsOn(kept ? null : []); return kept || fetch(request); }
  if (files[0].type === 'opaqueredirect') { await runsOn([]); return fetch(request); } // the site has moved: let the browser follow
  const same = (await files[ASSETS.indexOf('./sw.js')].clone().text()).includes(`'${VERSION}'`); // if not, that version's own worker, which knows all its files, does the keeping
  await runsOn(same && await keepAll(files).then(() => true, () => false) ? null : files); // not kept: no room on the phone, or a file is missing
  return files[0].clone();
}
async function appFile(request) {
  if (fresh === undefined) { const own = await noted(VERSION), last = own ? null : await lastKept(); if (fresh === undefined) { fresh = own === 'site' ? [] : null; from = last || VERSION; } }
  const c = await caches.open(from); return (fresh ? fresh[place(request)]?.clone() : await c.match(request, { ignoreSearch: true })) || fetch(request);
}
// The other pages: the site first, the kept copy if that fails or takes too long. The library and the fonts: the kept copy at once, a fresh one behind it.
// An error answer (429, 503...) is never kept, or it would replace the good copy.
async function other(request) {
  const own = request.url.startsWith(APP), kept = await caches.match(request, { ignoreSearch: true });
  const site = fetch(request).then((res) => { if (res.status >= 400) return (own && kept) || res; const copy = res.clone(); caches.open(VERSION).then((c) => c.put(request, copy)); return res; });
  if (!kept) return site.catch(() => (request.mode === 'navigate' ? openApp(request) : fetch(request)));
  return Promise.race([site.catch(() => kept), wait(own && !request.url.startsWith(APP + 'fonts/') ? PATIENCE : 0).then(() => kept)]);
}
// A photo: the one on the phone at once, and a look for a newer one behind it. So a changed photo is seen the time after.
function photo(e) {
  const kept = Promise.race([caches.open(PHOTOS).then((c) => c.match(e.request)), wait(1000)]).catch(() => {}); // storage broken, or not answering: use the network
  const fresh = kept.then(async (k) => (k && await unchanged(e.request, k) ? null : fetch(e.request).then((res) => ({ res, copy: res.clone() }))));
  e.respondWith(kept.then((k) => k || fresh.then((f) => f.res, () => caches.match(e.request).then((r) => r || Response.error()))));
  e.waitUntil(Promise.race([Promise.all([kept, fresh]).then(([k, f]) => f && keep(e.request, k, f.copy)), wait(10000)]).catch(() => {})); // no longer than that: an app update waits for this to end
}
// Every release gives every file on the site a new etag, so fetching a photo again brings the whole of it, even when no photo has changed. So the site is first asked how big it is now (HEAD: an answer with no photo in it). As big as the one here: the same photo.
// One that came more than 30 days ago is fetched all the same. That is how a new photo of exactly the same size gets here, and how anything else that went wrong puts itself right.
// The browser asks nobody about a file it fetched in the last ten minutes. A HEAD does not count as fetching, so the photos asked about in the last ten minutes are noted in ASKED. (no-store: otherwise a HEAD that is refused makes the browser drop its own copy.)
const TEN = 6e5, MONTH = 30 * 864e5, ASKED = './photos-asked', size = (r) => r.headers.get('content-length'), age = (r) => Math.abs(Date.now() - Date.parse(r.headers.get('date'))); let asked;
async function unchanged(req, kept) {
  if (!size(kept) || !(age(kept) < MONTH)) return false; // it does not say how big or how old it is: fetch it
  const c = await caches.open(PHOTOS), at = await (asked ||= c.match(ASKED).then((r) => r.json()).catch(() => ({}))), recent = (t) => Math.abs(Date.now() - t) < TEN; if (age(kept) < TEN || recent(at[req.url])) return true;
  const now = await fetch(req.url, { method: 'HEAD', cache: 'no-store' }); if (now.status === 429 || now.status >= 500) return true; // the site is poorly: it is not asked twice
  if (!now.ok || size(now) !== size(kept)) return false;
  at[req.url] = Date.now(); for (const u in at) if (!recent(at[u])) delete at[u];
  await c.put(ASKED, new Response(JSON.stringify(at))); return true;
}
async function keep(req, kept, res) {
  const etag = tag(res); if (kept && res.ok && etag && etag === tag(kept) && !(age(kept) > MONTH)) return; // the same photo: nothing to write, but once a month its new date
  const c = await caches.open(PHOTOS); if (!res.ok) { if (res.status === 404) await c.delete(req); return; } // taken off the site: off the phone too
  const whole = await res.blob(); // stopped half way: this throws, and what was kept stays
  try { await c.put(req, new Response(whole, { headers: res.headers })); } catch { await c.delete(req); return; } // no room: let the old one go, or it would be shown for ever
  await Promise.all((await c.keys()).slice(0, -MOST).map((k) => c.delete(k))); // oldest first
}
self.addEventListener('install', (e) => { e.waitUntil(askSite('no-cache').then(keepAll).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(Promise.all([others(), lastKept()]).then(([all, last]) => Promise.all(all.filter((k) => k !== last).map((k) => caches.delete(k)))).then(() => caches.open(VERSION)).then((c) => c.keys().then((all) => Promise.all(all.filter((r) => !keeps(r)).map((r) => c.delete(r))))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || !keeps(r)) return;
  if (r.url.startsWith(APP + 'img/') && place(r) < 0) return photo(e);
  const answer = isPage(r) ? openApp(r) : place(r) >= 0 && r.mode !== 'navigate' ? appFile(r) : other(r);
  e.respondWith(answer.then((res) => res || fetch(r), () => fetch(r))); // whatever goes wrong in here, the site is still tried
});
