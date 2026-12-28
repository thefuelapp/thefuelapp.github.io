// The service worker (app/sw.js) keeps a copy of the app for when there is no signal. Run here as it is, in a small stand-in for the browser:
// a website that can fail on purpose, and the phone's kept copies.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const SW = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), APP = 'https://fuel.test/app/';
const abs = (r) => new URL(typeof r === 'string' ? r : r.url, APP).href, bare = (u) => u.split('?')[0];
// site(url) -> a Response, or an error thrown for no signal
function phone(site, src = SW) {
  const boxes = new Map(), on = {}, asked = [];
  const find = (box, r, o) => { for (const [u, res] of box) if (o?.ignoreSearch ? bare(u) === bare(abs(r)) : u === abs(r)) return res.clone(); };
  const open = async (name) => { if (!boxes.has(name)) boxes.set(name, new Map()); const box = boxes.get(name); const c = {
    match: async (r, o) => find(box, r, o), keys: async () => [...box.keys()].map((url) => ({ url })), delete: async (r) => box.delete(abs(r)),
    put: async (r, res) => { await res.clone().arrayBuffer(); box.set(abs(r), res); }, // a body cut off halfway is refused, as in a browser
    addAll: async (list) => { const got = await Promise.all(list.map(async (u) => { const r = await get(u); if (!r.ok) throw new TypeError('bad answer'); return [u, r]; })); for (const [u, r] of got) await c.put(u, r); } }; return c; };
  const caches = { open, keys: async () => [...boxes.keys()], delete: async (n) => boxes.delete(n), match: async (r, o) => { for (const b of boxes.values()) { const hit = find(b, r, o); if (hit) return hit; } } };
  const get = async (r, o) => { asked.push(abs(r)); return site(abs(r), o); };
  const self = { location: new URL('sw.js', APP), addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, clients: { claim() {} } };
  vm.runInNewContext(src, { self, caches, fetch: get, URL, Response, setTimeout, console });
  const run = (k) => { let p; on[k]({ waitUntil: (x) => { p = x; } }); return p; };
  return { boxes, asked, install: async () => { await run('install'); await run('activate'); },
    ask: async (url, o = {}) => { let p; on.fetch({ request: { url: abs(url), method: 'GET', mode: 'cors', ...o }, respondWith: (x) => { p = x; }, waitUntil() {} }); const r = p ? await p : await get(url); await new Promise((d) => setTimeout(d, 5)); return r; } };
}
const page = (v) => (u) => new Response(`${bare(u).slice(APP.length) || 'page'} ${v}`); // every file says which version it is from

test('one error answer from the website: the kept copy is used, and the error is never kept', async () => {
  let down = false; const p = phone((u) => (down && /planner/.test(u) ? new Response('Too many requests', { status: 429 }) : page('v1')(u)));
  await p.install(); down = true;
  const r = await p.ask('planner.js'); assert.equal(r.status, 200); assert.equal(await r.text(), 'planner.js v1');
  const off = phone(() => { throw new TypeError('no signal'); }); off.boxes.set(...[...p.boxes][0]); // later, no signal at all, with what was kept
  assert.equal(await (await off.ask('planner.js')).text(), 'planner.js v1');
});
test('an error for something that was never kept is passed on as it is', async () => {
  const p = phone((u) => (/nothing/.test(u) ? new Response('no', { status: 404 }) : page('v1')(u))); await p.install();
  assert.equal((await p.ask('img/nothing.jpg')).status, 404);
  assert.equal([...p.boxes.values()].some((b) => [...b.keys()].some((u) => /nothing/.test(u))), false);
});
test('only the site\'s own files are kept, plus the one library and the font it uses', async () => {
  const p = phone((u) => page('v1')(u)); await p.install();
  const lib = 'https://cdn.jsdelivr.net/npm/thing@1/+esm', font = 'https://fonts.gstatic.com/s/manrope/v1/a.woff2';
  for (const u of ['img/meals/curry.jpg', lib, font, 'https://server.test/thing?id=1']) await p.ask(u);
  const kept = [...p.boxes.values()].flatMap((b) => [...b.keys()]);
  assert.ok(kept.includes(abs('img/meals/curry.jpg')) && kept.includes(lib) && kept.includes(font));
  assert.deepEqual(kept.filter((u) => u.startsWith('https://server.test/')), []);
});
test('what older versions kept is cleared when this one takes over', async () => {
  const p = phone((u) => page('v1')(u)), other = 'https://server.test/thing?id=1';
  const name = SW.match(/VERSION = '([^']+)'/)[1];
  p.boxes.set('fuel-v103', new Map([[other, new Response('old')]])); p.boxes.set(name, new Map([[other, new Response('old')]])); // one from another version, one under this version's own name
  await p.install();
  assert.deepEqual([...p.boxes.keys()], [name]); assert.equal(p.boxes.get(name).has(other), false); assert.ok(p.boxes.get(name).has(abs('app.js')));
});
