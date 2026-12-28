// The app opens from the copy kept on the phone, and looks behind that for a newer one, ready for the next time it is opened.
//  - A release is every file in FILES as the site had them at one moment, kept together. A window only gets files from the release it was
//    opened with, so old and new code never run together, whatever the signal does and however many tabs are open.
//  - A new release is trusted at once when release.txt (written by `npm run stamp`) matches its files. If it does not match, either nobody ran
//    the stamp or a delivery server is still handing out an old file beside a new one: then the same files must be found again SETTLE later.
//    So a forgotten stamp never stops an update, it only makes it one open slower.
//  - Kept: the releases, and pages, photos, fonts and the Supabase library as they are used. Not kept: anything the account server says.
// How to switch it off: README, "If the kept copy ever goes wrong".
const FILES = [
  'index.html',
  'styles.css',
  'app.js',
  'planner.js',
  'config.js',
  'cloud.js',
  'growth.js',
  'autoplan.js',
  'insights.js',
  'ios-fit.js',
  'native.js',
  'iap.js',
  'data/ingredients.json',
  'data/recipes.json',
  'terms.html',
  'privacy.html',
  'support.html',
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
];
const SETTLE = 30 * 60000; // GitHub's delivery servers may keep an old file for 10 minutes, and so may the browser
const REST = 'fuel-rest', RELEASE = 'fuel-release-', NOTE = 'release-note';
const ROOT = new URL('./', self.location).href;

const hash = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
const names = async () => (await caches.keys()).filter((k) => k.startsWith(RELEASE));
// Every release on this phone. `turn` is there once it may be used (highest = newest; a count, because a phone's clock can be put back).
const releases = async () => Promise.all((await names()).map(async (name) => { const box = await caches.open(name), note = await box.match(NOTE); return { name, box, files: (await box.keys()).length - 1, ...(note ? await note.json() : {}) }; }));
const newest = (all) => all.filter((r) => r.turn && r.files === r.count).sort((a, b) => b.turn - a.turn)[0] || null; // one the browser has thrown files out of does not count
const write = (box, note) => box.put(NOTE, new Response(JSON.stringify(note)));

// Has the site got something newer? (The browser's own 10-minute rule applies, so opening the app twice in a row asks nothing.)
async function look() {
  const got = await Promise.all(FILES.map(async (file) => {
    const r = await fetch(file);
    if (!r.ok && (r.status !== 404 || file === 'index.html')) throw new Error(`${file}: ${r.status}`); // the site is poorly: change nothing. One missing file is only a file that was taken away.
    return { file, copy: r.ok && r.clone(), sum: r.ok ? await hash(await r.arrayBuffer()) : 'none' };
  }));
  const id = await hash(new TextEncoder().encode(got.map((g) => g.sum).join('\n')));
  const all = await releases(), now = newest(all), inUse = [...held.values()].map((r) => r?.name);
  for (const r of all) if (r.name !== now?.name && r.id !== id && !inUse.includes(r.name)) await caches.delete(r.name);
  if (now?.id === id) return;
  const name = RELEASE + id, there = all.find((r) => r.id === id && r.files === r.count), stamp = await fetch('release.txt').then((r) => (r.ok ? r.text() : ''), () => '');
  try {
    const box = await caches.open(name), files = got.filter((g) => g.copy), note = { id, count: files.length, since: there?.since || Date.now() };
    if (!there) await Promise.all(files.map((g) => box.put(g.file, g.copy)));
    if (stamp.trim() === id || Math.abs(Date.now() - note.since) >= SETTLE) note.turn = (now?.turn || 0) + 1;
    await write(box, note);
  } catch { await caches.delete(name); if (now) await now.box.delete(NOTE); } // no room for it: stop using the old one too, so the next open comes from the network and not from a copy that can never be replaced
}
let looking = null;
const lookOnce = () => (looking ||= look().catch(() => {}).finally(() => { looking = null; }));

const held = new Map(); // window -> the release it was opened with, or null if it was opened from the network and gets everything from there
async function own(e, file) {
  let r = held.get(e.clientId);
  if (e.request.mode === 'navigate') { r = file === 'index.html' ? newest(await releases()) : null; held.set(e.resultingClientId, r); if (file === 'index.html') e.waitUntil(lookOnce()); } // the other pages (owner, partner, terms...) always come fresh
  else if (r === undefined) r = newest(await releases());
  return (r && await r.box.match(file)) || (file.startsWith('img/') ? keptFirst(e) : freshFirst(e));
}
// From the network, with the last copy for when there is no signal.
async function freshFirst(e) {
  try {
    const r = await fetch(e.request), copy = r.clone();
    if (r.ok || r.type === 'opaque') e.waitUntil(caches.open(REST).then((c) => c.put(e.request, copy)).catch(() => {}));
    return r;
  } catch (err) {
    const page = e.request.mode === 'navigate', kept = await caches.match(e.request, { ignoreSearch: page }) || (page && await caches.match('index.html'));
    if (kept) return kept; throw err;
  }
}
// The last copy at once, and a fresh one behind it for next time: photos, and the font and library the app cannot draw or sign in without.
async function keptFirst(e) { const kept = await caches.match(e.request), fresh = freshFirst(e); if (!kept) return fresh; e.waitUntil(fresh.catch(() => {})); return kept; }

self.addEventListener('install', (e) => { e.waitUntil(look()); }); // no skipWaiting: a new worker takes over when no window is using the old one
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== REST && !k.startsWith(RELEASE)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', (e) => { if (e.data === 'look') e.waitUntil(lookOnce()); }); // the app came back to the front (someone who never closes it)
self.addEventListener('fetch', (e) => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET') return;
  if (q.url.startsWith(ROOT)) e.respondWith(own(e, u.pathname.slice(new URL(ROOT).pathname.length) || 'index.html').catch(() => fetch(q))); // whatever goes wrong in here, the network is still tried
  else if (['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'].includes(u.hostname)) e.respondWith(keptFirst(e));
  else if (u.hostname.endsWith('.supabase.co')) e.respondWith(fetch(q).catch(() => new Response('{"message":"No signal"}', { status: 504, headers: { 'Content-Type': 'application/json' } }))); // a plain answer: a dropped connection makes the library try again for 7 seconds before the app may open
});
