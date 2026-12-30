// The service worker (app/sw.js) keeps a copy of the app for when there is no signal. Run here as it is, in a small stand-in for the browser:
// a website that can fail on purpose, and the phone's kept copies.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const SW = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), APP = 'https://fuel.test/app/';
const abs = (r) => new URL(typeof r === 'string' ? r : r.url, APP).href, bare = (u) => u.split('?')[0];
// site(url) -> a Response, or an error thrown for no signal
function phone(site, src = SW) {
  const boxes = new Map(), on = {}, asked = [], clock = [], lost = new Set(); // clock: what the worker is waiting for. lost: files the phone lists but no longer has, until that whole copy is deleted
  const find = (box, r, o) => { for (const [u, res] of box) if (!lost.has(u) && (o?.ignoreSearch ? bare(u) === bare(abs(r)) : u === abs(r))) return res.clone(); };
  const open = async (name) => { if (!boxes.has(name)) boxes.set(name, new Map()); const box = boxes.get(name); const c = {
    match: async (r, o) => find(box, r, o), keys: async () => [...box.keys()].map((url) => ({ url })), delete: async (r) => box.delete(abs(r)),
    put: async (r, res) => { await res.clone().arrayBuffer(); box.set(abs(r), res); }, // a body cut off halfway is refused, as in a browser
    addAll: async (list) => { const got = await Promise.all(list.map(async (u) => { const r = await get(u); if (!r.ok) throw new TypeError('bad answer'); return [u, r]; })); for (const [u, r] of got) await c.put(u, r); } }; return c; };
  const caches = { open, keys: async () => [...boxes.keys()], delete: async (n) => { lost.clear(); return boxes.delete(n); }, match: async (r, o) => { for (const b of boxes.values()) { const hit = find(b, r, o); if (hit) return hit; } } };
  const get = async (r, o) => { asked.push(abs(r)); return site(abs(r), o); };
  const self = { location: new URL('sw.js', APP), addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const start = (code = src) => vm.runInNewContext(code, { self, caches, fetch: get, URL, Response, console, setTimeout: (f, ms) => { clock.push({ f, ms }); } }); start(); // the browser may stop the worker and start it again at any moment: what is kept stays, its memory does not
  const run = (k) => { let p; on[k]({ waitUntil: (x) => { p = x; } }); return p; };
  const pass = (ms) => { for (const c of clock.splice(0)) if (c.ms <= ms) c.f(); else clock.push({ ...c, ms: c.ms - ms }); };
  return { boxes, asked, lost, restart: start, pass, install: async () => { await run('install'); await run('activate'); },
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

// ---------- one whole version at a time ----------
const LIST = eval(SW.match(/ASSETS = (\[[^\]]+\])/)[1]), NAME = SW.match(/VERSION = '([^']+)'/)[1];
// The site at version v. `gone` = the addresses that fail, `extra` = files this worker has never heard of. sw.js names the version, as the real one does.
const siteAt = (v, { gone = () => false, name = NAME } = {}) => (u) => { if (gone(u)) throw new TypeError('no signal'); return new Response(/sw\.js$/.test(u) ? `const VERSION = '${name}'; // ${v}` : `${bare(u).slice(APP.length) || 'page'} ${v}`, { headers: { etag: v } }); };
const nav = { mode: 'navigate' };
// Open the app and load its files: which versions ran, or 'failed' if a file did not come.
async function openApp(p, files = ['app.js', 'planner.js', 'data/recipes.json']) {
  const got = []; for (const [f, o] of [['./', nav], ...files.map((f) => [f, {}])]) got.push(await p.ask(f, o).then((r) => r.text()).then((x) => x.split(' ').pop(), () => 'failed'));
  return [...new Set(got)].join('+');
}
function phoneOn(first, src) { const now = { site: first }; const p = phone((u, o) => now.site(u, o), src); return { p, now }; }

test('signal lost halfway through an update: the whole old version runs, then and afterwards with no signal', async () => {
  for (const cut of [/index\.html/, /planner/, /recipes/, /sw\.js/, /icon-512/]) { const { p, now } = phoneOn(siteAt('v1')); await p.install();
    now.site = siteAt('v2', { gone: (u) => cut.test(u), name: 'fuel-next' }); assert.equal(await openApp(p), 'v1', String(cut));
    now.site = () => { throw new TypeError('no signal'); }; assert.equal(await openApp(p), 'v1', `${cut}, then no signal`); }
});
test('a file that stops halfway counts as not there', async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); const v2 = siteAt('v2', { name: 'fuel-next' });
  now.site = (u) => (/planner/.test(u) ? new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1])); c.error(new TypeError('cut')); } }), { headers: { etag: 'v2' } }) : v2(u));
  assert.equal(await openApp(p), 'v1');
});
test('a new version is used the first time the app is opened with signal', async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); now.site = siteAt('v2', { name: 'fuel-next' });
  assert.equal(await openApp(p, ['app.js', 'planner.js', 'brand-new-file.js']), 'v2');
  now.site = () => { throw new TypeError('no signal'); }; assert.equal(await openApp(p), 'v1'); // its own worker keeps it, not this one: this one does not know its files
});
test('a new version whose signal goes after the page is open never gets old files mixed in', async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); now.site = siteAt('v2', { name: 'fuel-next' }); await p.ask('./', nav);
  now.site = () => { throw new TypeError('no signal'); }; assert.match(await (await p.ask('planner.js')).text(), /v2$/); await assert.rejects(p.ask('brand-new-file.js')); assert.equal(await openApp(p), 'v1');
});
test('a second window opening while the first is still loading does not mix versions in the first', { timeout: 5000 }, async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); now.site = siteAt('v2', { name: 'fuel-next' });
  assert.match(await (await p.ask('./', nav)).text(), /v2$/); now.site = () => new Promise(() => {}); p.ask('./', nav); await new Promise((r) => setTimeout(r, 10)); // the second one has asked and has no answer yet
  assert.match(await (await p.ask('app.js')).text(), /v2$/);
});
test('the worker is stopped and started again while the app is loading: still one version', async () => { // Chromium does this to the old worker as soon as a new one is ready
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); now.site = siteAt('v2', { name: 'fuel-next' });
  assert.match(await (await p.ask('./', nav)).text(), /v2$/); p.restart(); assert.match(await (await p.ask('app.js')).text(), /v2$/); assert.match(await (await p.ask('data/recipes.json')).text(), /v2$/);
  now.site = () => { throw new TypeError('no signal'); }; assert.match(await (await p.ask('./', nav)).text(), /v1$/); p.restart(); assert.match(await (await p.ask('app.js')).text(), /v1$/); // and the other way round
});
test('a new version taking over while the app is still loading leaves that page on the version it started with', async () => { // it does so right after the last worker has answered the page, before the page has asked for its scripts
  const last = SW.replace(`VERSION = '${NAME}'`, "VERSION = 'fuel-last'"), v2 = siteAt('v2'); for (const [line, v] of [[siteAt('v2', { gone: (u) => /planner/.test(u) }), 'v1'], [v2, 'v2']]) { // the page came from the kept copy, or from the site
    const { p, now } = phoneOn(siteAt('v1', { name: 'fuel-last' }), last); await p.install(); now.site = line; assert.match(await (await p.ask('./', nav)).text(), new RegExp(v + '$'));
    now.site = v2; p.restart(SW); await p.install(); for (const f of ['app.js', 'planner.js']) assert.match(await (await p.ask(f)).text(), new RegExp(v + '$'), f); p.restart(SW); assert.match(await (await p.ask('data/recipes.json')).text(), new RegExp(v + '$'));
    assert.equal(await openApp(p), 'v2'); assert.deepEqual([...p.boxes.keys()], [NAME], 'the last copy goes at the next open'); now.site = () => { throw new TypeError('no signal'); }; p.restart(SW); assert.equal(await openApp(p), 'v2'); }
});
test('opening the app never throws away the copy a newer version has just downloaded', async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); p.boxes.set('fuel-next', new Map([[abs('./'), new Response('page v2')]])); // its worker is ready but not in charge yet
  for (const site of [siteAt('v1'), siteAt('v2', { name: 'fuel-next' }), () => { throw new TypeError('no signal'); }]) { now.site = site; await openApp(p); assert.ok(p.boxes.has('fuel-next')); }
});
test('nobody is stuck on an old version when VERSION was not bumped, or a file was dropped', async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); now.site = siteAt('v2'); assert.equal(await openApp(p), 'v2');
  now.site = () => { throw new TypeError('no signal'); }; assert.equal(await openApp(p), 'v2', 'kept as the whole copy');
  const v3 = siteAt('v3', { name: 'fuel-next' }); now.site = (u) => (/credits\.js$/.test(u) ? new Response('gone', { status: 404 }) : v3(u)); assert.equal(await openApp(p), 'v3');
  now.site = (u) => (/sw\.js$/.test(u) ? new Response('gone', { status: 404 }) : siteAt('v4')(u)); assert.equal(await openApp(p), 'v4', 'even with the worker taken off the site');
});
test('the browser handing over some of its own older copies does not make a mix', async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); const v1 = siteAt('v1'), v2 = siteAt('v2');
  now.site = (u, o) => (/planner/.test(u) && o?.cache !== 'no-cache' ? v1(u) : v2(u)); assert.equal(await openApp(p), 'v2');
});
test('a copy cut short while it was being written, or with no room for it, is never used', async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); const box = p.boxes.get(NAME), set = box.set; let n = 0;
  box.set = function (...a) { if (++n > 5) throw new Error('QuotaExceededError'); return set.apply(this, a); }; now.site = siteAt('v2'); assert.equal(await openApp(p), 'v2');
  now.site = () => { throw new TypeError('no signal'); }; assert.equal(await openApp(p), 'failed'); // the browser's own no-signal page, not a blank app
  delete box.set; now.site = siteAt('v2'); assert.equal(await openApp(p), 'v2'); now.site = () => { throw new TypeError('no signal'); }; assert.equal(await openApp(p), 'v2');
});
test('the browser is told to ask the worker for every file, every time, or it reuses the ones of the last version in the same tab', async () => {
  const site = (v, name) => async (u) => { const r = siteAt(v, { name })(u); r.headers.set('cache-control', 'max-age=600'); r.headers.set('content-type', 'text/x'); return r; }; const { p, now } = phoneOn(site('v1')); await p.install();
  for (const s of [site('v1'), site('v2', 'fuel-next')]) { now.site = s; await p.ask('./', nav); for (const f of ['app.js', 'data/recipes.json']) { const r = await p.ask(f); assert.equal(r.headers.get('cache-control'), 'no-cache'); assert.equal(r.headers.get('content-type'), 'text/x'); } }
});
test('files the phone lists but no longer has are not taken for a whole copy, and the next open puts it right', async () => { // iPhone Safari does this after a worker was stopped while it was writing (the app closed during an update)
  const { p, now } = phoneOn(siteAt('v1')); p.lost.add(abs('app.js')); await p.install().catch(() => {}); assert.equal(p.boxes.size, 0, 'nothing is kept rather than half');
  assert.equal(await openApp(p), 'v1'); now.site = () => { throw new TypeError('no signal'); }; assert.equal(await openApp(p), 'v1', 'kept whole by now');
  p.lost.add(abs('planner.js')); now.site = siteAt('v1'); assert.equal(await openApp(p), 'v1'); assert.equal(p.lost.size, 0); await openApp(p); now.site = () => { throw new TypeError('no signal'); }; assert.equal(await openApp(p), 'v1'); // lost later on
});
test('the list of kept files has every file the app needs to start', () => {
  const here = (f) => new URL('../' + f, import.meta.url), seen = new Set(); const walk = (f) => { if (seen.has(f)) return; seen.add(f); for (const [, g] of fs.readFileSync(here(f), 'utf8').matchAll(/^\s*(?:import|export)[^'"\n]*from '\.\/([\w-]+\.js)'/gm)) walk(g); }; walk('app.js');
  assert.ok(seen.size > 8); for (const f of seen) assert.ok(LIST.includes('./' + f), f); for (const f of LIST) assert.ok(fs.existsSync(here(f)), f);
});

// ---------- a line that is there but lets nothing through ----------
const never = () => new Promise(() => {}), tick = () => new Promise((r) => setTimeout(r, 60));
test('nothing gets through: the kept copy opens after about three seconds, the library and the font with it', { timeout: 5000 }, async () => {
  const lib = 'https://cdn.jsdelivr.net/npm/thing@1/+esm', font = 'https://fonts.googleapis.com/css2?family=x';
  for (const stuck of [/./, /app\.js/, /sw\.js/]) { const { p, now } = phoneOn(siteAt('v1')); await p.install(); await p.ask(lib); await p.ask(font); await p.ask('img/meals/curry.jpg');
    now.site = (u) => (stuck.test(u) ? never() : siteAt('v2', { name: 'fuel-next' })(u)); let page = null; p.ask('./', nav).then((r) => r.text()).then((x) => { page = x; });
    await tick(); p.pass(2000); await tick(); assert.equal(page, null, 'it gives the line a moment'); p.pass(1500); await tick(); assert.match(page || '', /v1$/, String(stuck));
    now.site = never; const got = []; for (const f of ['app.js', 'data/recipes.json', lib, font]) p.ask(f).then(() => got.push(f)); await tick(); p.pass(0); await tick(); assert.deepEqual(got.sort(), ['app.js', 'data/recipes.json', lib, font].sort(), 'no second wait for these');
    let photo = false; p.ask('img/meals/curry.jpg').then(() => { photo = true; }); await tick(); p.pass(3000); await tick(); assert.ok(photo); }
});
test('files that arrive after the wait never replace the copy the app is running from', { timeout: 5000 }, async () => {
  const { p, now } = phoneOn(siteAt('v1')); await p.install(); const late = []; now.site = (u) => new Promise((r) => { late.push(() => r(siteAt('v2')(u))); });
  const page = p.ask('./', nav); await tick(); p.pass(3000); assert.match(await (await page).text(), /v1$/);
  for (let i = 0; i < 3; i++) { late.splice(0).forEach((f) => f()); await tick(); } assert.match(await (await p.ask('planner.js')).text(), /v1$/);
});
test('a first visit on a slow line is never cut short: there is no copy to fall back on', { timeout: 5000 }, async () => {
  let go; const p = phone((u) => new Promise((r) => { go = () => r(siteAt('v1')(u)); })); let page = null; p.ask('about-this.html', nav).then(async (r) => { page = await r.text(); });
  await tick(); p.pass(60000); await tick(); assert.equal(page, null); go(); await tick(); assert.match(page, /v1$/);
});
