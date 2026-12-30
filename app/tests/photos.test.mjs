// The meal photos a phone keeps (sw.js), on a pretend site and a pretend phone. Whatever breaks, the photo still comes from the network, as it did before.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';

const ROOT = 'https://fuel.test/app/', A = ROOT + 'img/meals/a.jpg'; const code = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
function phone() {
  const store = new Map(), on = {}, p = { site: {}, signal: true, full: false, storage: 'ok', asked: 0, writes: 0, store }; const url = (x) => String(x.url || new URL(x, ROOT).href);
  const back = ([body, etag]) => new Response(body, { headers: etag ? { etag } : {} });
  const cache = (m) => ({ match: async (k) => m.has(url(k)) ? back(m.get(url(k))) : undefined, delete: async (k) => m.delete(url(k)), keys: async () => [...m.keys()].map((u) => ({ url: u })), addAll: async () => {},
    put: async (k, r) => { const body = await r.text(); if (p.full) throw new Error('QuotaExceededError'); p.writes++; m.delete(url(k)); m.set(url(k), [body, r.headers.get('etag')]); } });
  const caches = { keys: async () => [...store.keys()], delete: async (n) => store.delete(n), open: (n) => { if (p.storage === 'broken') return Promise.reject(new Error('SecurityError')); if (p.storage === 'silent') return new Promise(() => {}); if (!store.has(n)) store.set(n, new Map()); return Promise.resolve(cache(store.get(n))); },
    match: async (k) => { for (const m of store.values()) if (m.has(url(k))) return back(m.get(url(k))); } };
  const fetch = async (x) => { p.asked++; if (!p.signal) throw new TypeError('no signal'); const s = p.site[url(x)]; if (s === undefined) return new Response('not here', { status: 404 }); if (typeof s === 'number') return new Response('poorly', { status: s });
    if (s === 'half') return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('ha')); }, pull(c) { c.error(new TypeError('dropped')); } }), { headers: { etag: 'h' } }); return new Response(s, { headers: { etag: `"${s}"` } }); };
  const self = { location: new URL('sw.js', ROOT), clients: { claim: async () => {} }, skipWaiting: async () => {}, addEventListener: (k, fn) => { on[k] = fn; } }; vm.runInNewContext(code, { self, caches, fetch, Response, URL, Promise, setTimeout: (f, ms) => (p.storage === 'silent' ? setTimeout(f, 20) : setTimeout(f, ms).unref()) }); // only storage that never answers is hurried along: on a busy machine 20 ms made good storage look silent too
  const fire = async (k, ev = {}) => { const waits = []; let out; on[k]({ ...ev, waitUntil: (x) => waits.push(x), respondWith: (x) => { out = x; } }); const r = await out; const text = r && r.type !== 'error' ? await r.text().catch(() => 'cut short') : null; await Promise.all(waits); return text; };
  p.update = () => fire('activate'); p.see = (u = A) => fire('fetch', { request: { url: u, method: 'GET' } });
  p.kept = () => [...(store.get('fuel-photos') || new Map()).keys()].length; return p;
}
const seen = async (body = 'one') => { const p = phone(); p.site[A] = body; await p.see(); return p; };

test('seen before: shown from the phone with no signal, and an unchanged photo is not written again', async () => { const p = await seen(); assert.equal(await p.see(), 'one'); assert.equal(p.writes, 1); p.signal = false; assert.equal(await p.see(), 'one'); });
test('a photo changed under the same name: the old one once, then the new one', async () => { const p = await seen(); p.site[A] = 'two'; assert.equal(await p.see(), 'one'); assert.equal(await p.see(), 'two'); assert.equal(p.kept(), 1); });
test('an app update keeps the photos and clears the last version', async () => { const p = await seen(); p.store.set('fuel-v1', new Map()); await p.update(); assert.deepEqual([...p.store.keys()].sort(), ['fuel-photos', code.match(/VERSION = '([^']+)'/)[1]]); assert.equal(p.kept(), 1); });
test('a photo that stops half way is not kept, and does not push out a good one', async () => { const p = await seen('half'); assert.equal(p.kept(), 0); p.site[A] = 'one'; await p.see(); p.site[A] = 'half'; assert.equal(await p.see(), 'one'); assert.equal(await p.see(), 'one'); });
test('a photo taken off the site goes from the phone; a site that is poorly changes nothing', async () => { const p = await seen(); p.site[A] = 503; await p.see(); assert.equal(await p.see(), 'one'); delete p.site[A]; await p.see(); assert.equal(p.kept(), 0); });
test('storage full: photos still show, and an old one is not shown for ever', async () => { const p = await seen(); p.full = true; p.site[A] = 'two'; assert.equal(await p.see(), 'one'); assert.equal(await p.see(), 'two'); assert.equal(await p.see(ROOT + 'img/none.jpg'), 'not here'); });
for (const how of ['broken', 'silent']) test(`storage ${how}: every photo comes from the network, and an app update is not held up`, async () => { const p = await seen(); p.storage = how; p.site[A] = 'two'; assert.equal(await Promise.race([p.see(), new Promise((r) => setTimeout(r, 2000, 'never came'))]), 'two'); });
test('storage thrown away by the browser: fetched again', async () => { const p = await seen(); p.store.clear(); assert.equal(await p.see(), 'one'); assert.equal(p.kept(), 1); });
test('no more than 150 are kept, the oldest going first', async () => { const p = phone(); for (let i = 0; i < 160; i++) { p.site[`${ROOT}img/${i}.jpg`] = `p${i}`; await p.see(`${ROOT}img/${i}.jpg`); } assert.equal(p.kept(), 150); assert.ok(!p.store.get('fuel-photos').has(`${ROOT}img/9.jpg`)); assert.ok(p.store.get('fuel-photos').has(`${ROOT}img/10.jpg`)); });
test('another page is asked for the way it always was: the site first, the kept copy without a signal', async () => { const p = phone(), u = ROOT + 'partner.html'; p.site[u] = 'v1'; await p.see(u); p.site[u] = 'v2'; assert.equal(await p.see(u), 'v2'); p.signal = false; assert.equal(await p.see(u), 'v2'); assert.equal(p.kept(), 0); });
