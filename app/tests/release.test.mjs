// How a new version reaches a phone (sw.js), on a pretend site and a pretend phone: never two versions mixed, and never stuck on an old one.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { webcrypto } from 'node:crypto';
import { APP, listed, stampOf, upToDate } from '../../scripts/stamp.mjs';

const FILES = listed(), off = !FILES.length && 'the worker is switched off'; const sum = async (s) => Buffer.from(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const stampFor = async (site) => sum((await Promise.all(FILES.map((f) => (site[f] === undefined ? 'none' : sum(site[f]))))).join('\n'));
const release = (v) => Object.fromEntries(FILES.map((f) => [f, `${f} ${v}`]));

function phone() {
  const ROOT = 'https://fuel.test/app/', rel = (x) => String(x.url || new URL(x, ROOT).href); const store = new Map(), on = {}; let now = 1e12, window = 0;
  const p = { site: {}, signal: true, full: false, store };
  const cache = (m) => ({ match: async (k, o) => { const u = rel(k), hit = [...m].find(([x]) => x === u || (o?.ignoreSearch && x.split('?')[0] === u.split('?')[0])); return hit && new Response(hit[1]); }, put: async (k, r) => { if (p.full) throw new Error('QuotaExceededError'); m.set(rel(k), await r.text()); }, delete: async (k) => m.delete(rel(k)), keys: async () => [...m.keys()].map((url) => ({ url })) });
  const caches = { keys: async () => [...store.keys()], open: async (n) => { if (!store.has(n)) store.set(n, new Map()); return cache(store.get(n)); }, delete: async (n) => store.delete(n), match: async (k, o) => { for (const m of store.values()) { const r = await cache(m).match(k, o); if (r) return r; } } };
  const fetch = async (x) => { const f = rel(x).startsWith(ROOT) ? rel(x).slice(ROOT.length).split('?')[0] || 'index.html' : rel(x); if (!p.signal) throw new TypeError('no signal'); const s = typeof p.site === 'function' ? p.site(f) : p.site[f]; return s === undefined ? new Response('not here', { status: 404 }) : new Response(s); };
  const start = () => { const self = { location: new URL('sw.js', ROOT), clients: { claim: async () => {} }, addEventListener: (k, fn) => { on[k] = fn; } }; vm.runInNewContext(fs.readFileSync(path.join(APP, 'sw.js'), 'utf8'), { self, caches, fetch, crypto: webcrypto, Response, URL, TextEncoder, Uint8Array, Array, JSON, Math, Map, Promise, Error, console, Date: { now: () => now } }); }; // = the browser starting the worker, with an empty memory
  const fire = async (k, ev = {}) => { const waits = []; let out; on[k]({ ...ev, waitUntil: (x) => waits.push(x), respondWith: (x) => { out = x; } }); const r = await out; for (let i = 0; i < waits.length; i++) await waits[i]; return r; };
  Object.assign(p, { start, fire, later: (min) => { now += min * 60000; },
    install: async () => { start(); await fire('install'); await fire('activate'); },
    get: async (file, id) => (await fire('fetch', { clientId: id, request: { url: ROOT + file, method: 'GET', mode: 'cors' } })).text(),
    page: async (url = '') => { const id = 'w' + ++window; const r = await fire('fetch', { clientId: '', resultingClientId: id, request: { url: ROOT + url, method: 'GET', mode: 'navigate' } }); return { id, html: await r.text() }; },
    // opens the app and says which version every file came from
    open: async (between = async () => {}) => { const w = await p.page(); await between(); const got = [w.html]; for (const f of FILES.slice(1, 14)) got.push(await p.get(f, w.id)); return [...new Set(got.map((x) => x.split(' ').pop()))].join('+'); } });
  return p;
}
const put = async (p, v, stamp = true) => { p.site = release(v); const s = stamp === true ? await stampFor(p.site) : stamp; if (s) p.site['release.txt'] = s; };

test('app/release.txt matches the app', { skip: off }, () => { assert.ok(upToDate(), 'app/release.txt is out of date. Run:  npm run stamp  and commit app/release.txt'); });
test('the worker\'s list has every file the app opens with', { skip: off }, () => {
  const need = new Set(['index.html', 'manifest.json']); const walk = (f) => { if (need.has(f)) return; need.add(f); for (const m of fs.readFileSync(path.join(APP, f), 'utf8').matchAll(/^import\b[^'"]*['"]\.\/([\w./-]+\.js)['"]/gm)) walk(m[1]); };
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'); for (const m of html.matchAll(/(?:src|href)="(?!https?:)([\w./-]+\.\w+)"/g)) (m[1].endsWith('.js') ? walk : (f) => need.add(f))(m[1]);
  for (const f of [...need].filter((x) => x.endsWith('.js'))) for (const m of fs.readFileSync(path.join(APP, f), 'utf8').matchAll(/fetch\('(data\/[\w.-]+)'\)/g)) need.add(m[1]);
  assert.deepEqual([...need].filter((f) => !FILES.includes(f)), [], 'add these to FILES in app/sw.js, then run:  npm run stamp');
});
test('opens from the phone with no signal, and the site is asked nothing first', { skip: off }, async () => { const p = phone(); await put(p, 'v1'); await p.install(); p.signal = false; assert.equal(await p.open(), 'v1'); assert.equal((await p.page('?r=tt&c=ABC')).html, 'index.html v1'); });
test('a stamped update is there on the next open', { skip: off }, async () => { const p = phone(); await put(p, 'v1'); await p.install(); await put(p, 'v2'); assert.equal(await p.open(), 'v1'); assert.equal(await p.open(), 'v2'); assert.equal([...p.store.keys()].filter((k) => k.startsWith('fuel-release-')).length, 2, 'the last one is kept for windows still open'); p.start(); await p.open(); assert.equal([...p.store.keys()].filter((k) => k.startsWith('fuel-release-')).length, 1); });
test('an update that lands while a window is opening does not reach into that window, nor into another tab', { skip: off }, async () => { const p = phone(); await put(p, 'v1'); await p.install(); const old = await p.page(); await put(p, 'v2'); assert.equal(await p.open(async () => { await p.page(); }), 'v1'); assert.equal(await p.get('planner.js', old.id), 'planner.js v1'); assert.equal(await p.open(), 'v2'); assert.equal(await p.get('planner.js', old.id), 'planner.js v1'); });
for (const [what, stamp] of [['forgotten', 'v1'], ['missing', null], ['nonsense', 'nonsense']]) test(`a stamp that is ${what}: the update still arrives, once it has been seen twice half an hour apart`, { skip: off }, async () => {
  const p = phone(); await put(p, 'v1'); const old = p.site['release.txt']; await p.install(); await put(p, 'v2', stamp === 'v1' ? old : stamp);
  assert.equal(await p.open(), 'v1'); assert.equal(await p.open(), 'v1', 'seen twice within a minute is not enough'); p.later(31); assert.equal(await p.open(), 'v1'); assert.equal(await p.open(), 'v2'); });
test('one old file handed out beside the new ones: never used, and the whole update follows', { skip: off }, async () => {
  const p = phone(); await put(p, 'v1'); const old = p.site; await p.install(); await put(p, 'v2'); const next = p.site; p.site = { ...next, 'planner.js': old['planner.js'] };
  assert.equal(await p.open(), 'v1'); p.later(9); assert.equal(await p.open(), 'v1'); p.site = next; p.later(40); assert.equal(await p.open(), 'v1'); assert.equal(await p.open(), 'v2'); });
test('a file taken away does not stop updates; a site that is down changes nothing', { skip: off }, async () => {
  const p = phone(); await put(p, 'v1'); await p.install(); const good = p.site; p.site = {}; await p.open(); p.site = () => undefined; assert.equal(await p.open(), 'v1'); p.later(60); assert.equal(await p.open(), 'v1'); assert.equal(await p.open(), 'v1');
  p.site = { ...release('v2') }; delete p.site['icon-512.png']; p.site['release.txt'] = await stampFor(p.site); await p.open(); assert.equal(await p.open(), 'v2'); p.site = good; await p.open(); assert.equal(await p.open(), 'v1', 'and an update can be taken back'); });
test('files thrown away by the browser: that copy is not used, and is made whole again', { skip: off }, async () => { const p = phone(); await put(p, 'v1'); await p.install(); await put(p, 'v2'); const m = [...p.store].find(([k]) => k.startsWith('fuel-release-'))[1]; m.delete('https://fuel.test/app/planner.js'); assert.equal(await p.open(), 'v2', 'from the network, all of it'); p.signal = false; assert.equal(await p.open(), 'v2'); });
test('no room for the update: back to the network rather than stuck on the old one', { skip: off }, async () => { const p = phone(); await put(p, 'v1'); await p.install(); await put(p, 'v2'); p.full = true; assert.equal(await p.open(), 'v1'); assert.equal(await p.open(), 'v2'); p.full = false; p.start(); await p.open(); p.signal = false; assert.equal(await p.open(), 'v2'); });
test('the other pages always come fresh, with the files that go with them', { skip: off }, async () => { const p = phone(); await put(p, 'v1'); await p.install(); await put(p, 'v2'); p.site['owner.html'] = 'owner v2'; const w = await p.page('owner.html'); assert.equal(w.html, 'owner v2'); assert.equal(await p.get('config.js', w.id), 'config.js v2'); assert.equal((await p.page('terms.html')).html, 'terms.html v2'); p.signal = false; assert.equal((await p.page('owner.html')).html, 'owner v2'); });
test('the last worker\'s caches are cleared when this one takes over', { skip: off }, async () => { const p = phone(); await put(p, 'v1'); p.store.set('fuel-v103', new Map([['https://fuel.test/app/app.js', 'app.js v0']])); await p.install(); assert.deepEqual([...p.store.keys()].filter((k) => !k.startsWith('fuel-release-')), []); });
test('fonts and photos: the kept one at once, a fresh one behind it; the account server: passed on, not kept, and a plain answer with no signal', { skip: off }, async () => {
  const p = phone(); await put(p, 'v1'); await p.install(); const ask = (url) => p.fire('fetch', { clientId: 'w', request: { url, method: 'GET', mode: 'cors' } }); const font = 'https://fonts.googleapis.com/css2?family=Manrope', account = 'https://x.supabase.co/rest/v1/a';
  Object.assign(p.site, { [font]: 'font 1', 'img/meals/a.jpg': 'photo 1', [account]: '[1]' }); const text = async (u) => (await ask(u)).text(); const photo = 'https://fuel.test/app/img/meals/a.jpg';
  assert.equal(await text(font), 'font 1'); assert.equal(await text(photo), 'photo 1'); assert.equal(await text(account), '[1]'); p.site[font] = 'font 2'; p.site['img/meals/a.jpg'] = 'photo 2'; p.site[account] = '[2]';
  assert.equal(await text(font), 'font 1'); assert.equal(await text(photo), 'photo 1'); assert.equal(await text(account), '[2]'); p.signal = false; assert.equal(await text(font), 'font 2'); assert.equal(await text(photo), 'photo 2'); assert.equal((await ask(account)).status, 504);
  assert.ok(![...p.store.values()].some((m) => [...m.keys()].some((k) => k.includes('supabase')))); });
