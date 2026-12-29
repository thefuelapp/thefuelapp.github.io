// Network-first, cache fallback. Bump VERSION on every deploy.
const VERSION = 'fuel-v104';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './planner.js', './config.js', './cloud.js', './growth.js', './autoplan.js', './insights.js', './ios-fit.js', './native.js', './iap.js', './terms.html', './privacy.html', './support.html', './data/ingredients.json', './data/recipes.json', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => Promise.race([kept().then((now) => now || look(null, {})), wait(2000)]).catch(() => {}))); }); // no skipWaiting: taking over in the middle of an open would mix two versions
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && !k.startsWith(WHOLE)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fromPhone(e).catch(() => null).then((r) => r || network(e.request)));
});
const network = (q) => fetch(q).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(q, copy)); return res; }).catch(() => caches.open(VERSION).then((c) => c.match(q, { ignoreSearch: true }).then((r) => r || c.match('./index.html')))); // only in its own cache: the whole copies below must not mix with it

// In front of that: a whole copy of the app on the phone, for when the site is slow to answer or says nothing.
//  - Opening the app asks the site for all its files at once (the same requests as ever, not one after another). Nothing new: the app opens from
//    the copy. Something new: it is fetched whole and opened now. No answer in ANSWER ms (slow 3G needs about 1400): the app opens from the copy, and what comes is for next time.
//  - A window gets all its files from the copy it was opened from, so old and new code never run together.
//  - If anything in here fails, the line above does the work, as if this part did not exist.
const ANSWER = 2000, ARRIVE = 8000, WHOLE = 'fuel-whole-', NOTE = 'whole', HOME = new URL('./', self.location), FILES = ASSETS.slice(1);
const held = new Map(); // window -> the copy it was opened from
let off = false; // storage did not answer once: do without the copy until the browser next starts this worker
const wait = (ms, x) => new Promise((ok) => { setTimeout(ok, ms, x); }), soon = async (p) => { const late = {}, x = await Promise.race([p, wait(2000, late)]); if (x !== late) return x; off = true; return null; };
const NO_ANSWER = new Error('no answer'), silent = () => { throw NO_ANSWER; };
async function fromPhone(e) {
  if (off) return null;
  const u = new URL(e.request.url), file = './' + (u.pathname.slice(HOME.pathname.length) || 'index.html');
  if (e.request.mode !== 'navigate') {
    const from = held.get(e.clientId); if (!from) return null;
    if (u.origin === HOME.origin && FILES.includes(file)) return soon(from.box.match(file));
    return from.late && !u.hostname.endsWith('.supabase.co') ? soon(caches.match(e.request)) : null; // the site is not answering: photos and fonts from the phone too. Never the account.
  }
  if (file !== './index.html' || !e.resultingClientId) return null; // the owner, partner, terms... pages: always from the site
  const now = await soon(kept()), ask = {}, next = look(now, ask); e.waitUntil(next.catch(() => {})); if (!now) return null;
  const late = { ...now, late: true };
  const from = await Promise.race([next.catch((err) => (err === NO_ANSWER ? late : null)), wait(ANSWER).then(() => (ask.news ? wait(ARRIVE, late) : late))]);
  const page = from && await soon(from.box.match(file)); if (page) held.set(e.resultingClientId, from); return page;
}
// The newest whole copy on this phone. The note goes in last and says how many files belong, so one that was cut short, or that the browser has thrown files out of, is not used. Nor one that lacks a file on the list: the worker before this one did not know of it, and it would come from the network, late, or from another version.
const turn = (name) => parseInt(name.slice(WHOLE.length), 10);
async function kept() {
  for (const name of (await caches.keys()).filter((k) => k.startsWith(WHOLE)).sort((a, b) => turn(b) - turn(a))) { const box = await caches.open(name), note = await box.match(NOTE); const has = (await box.keys()).map((q) => q.url); if (note && +(await note.text()) === has.length && FILES.every((f) => has.includes(new URL(f, HOME).href))) return { name, box }; }
  return null;
}
const tag = (r) => (r?.ok ? r.headers.get('etag') || r.headers.get('last-modified') || NaN : 'none'); // no tag at all: never the same, so always fetched
// Asks the site for every file, and gives back the copy to open from: the one there is, or a newer one, whole and stored.
async function look(now, ask) {
  const stop = new AbortController(); setTimeout(() => stop.abort(), 60000);
  const got = await Promise.all(FILES.map(async (file) => {
    const r = await fetch(file, { signal: stop.signal }).catch(silent); if (!r.ok && (r.status !== 404 || file === './index.html')) silent();
    if (tag(r) !== tag(now && await now.box.match(file))) ask.news = true; return { file, r };
  }));
  if (now && !ask.news) return now;
  for (const g of got) g.copy = g.r.clone(); await Promise.all(got.map((g) => g.r.blob().catch(silent))); if (mixed(got.map((g) => g.r))) return now;
  const files = got.filter((g) => g.r.ok), name = `${WHOLE}${(now ? turn(now.name) : 0) + 1}-${Math.random()}`, box = await caches.open(name);
  try { await Promise.all(files.map((g) => box.put(g.file, g.copy))); await box.put(NOTE, new Response(String(files.length + 1))); } catch (err) { await caches.delete(name); throw err; } // no room: from the network, as before
  const inUse = [name, now?.name, ...[...held.values()].map((c) => c.name)]; for (const k of await caches.keys()) if (k.startsWith(WHOLE) && !inUse.includes(k)) await caches.delete(k);
  return { name, box };
}
// Just after a deploy a delivery server can still hand out an old file beside new ones, for 20 minutes at the most (10 there, 10 in the browser).
// So: files put on the site at different times, or one missing, are not taken as one version until the newest has been up for 25.
function mixed(all) {
  const ok = all.filter((r) => r.ok), at = (h) => ok.map((r) => Date.parse(r.headers.get(h))), up = at('last-modified'), newest = Math.max(...up);
  return (newest - Math.min(...up) > 30000 || ok.length < all.length) && Math.max(...at('date')) - newest < 25 * 60000;
}
