// The front page (index.html) fetches the app's files ahead of the tap. This runs that script in a pretend page, against the app's real files.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), SITE = 'https://thefuelapp.github.io/', APP = SITE + 'app/';
const script = read('index.html').match(/<script type="module">\n(\/\/ A head start for the app[\s\S]*?)<\/script>/)[1];

// What the app itself loads before its first screen can be drawn: its page's own files, everything those import, and the data its scripts fetch by name.
function needed() {
  const page = read('app/index.html').replace(/<!--[\s\S]*?-->/g, ''), todo = [], all = new Set();
  for (const [tag] of page.matchAll(/<(?:script|link)\b[^>]*>/g)) if (/^<script|rel="stylesheet"/.test(tag)) todo.push(tag.match(/(?:src|href)="([^"]+)"/)[1]);
  for (const [, face] of page.matchAll(/@font-face\s*{([^}]*)}/g)) if (/unicode-range:[^;]*U\+0000-00FF/i.test(face)) todo.push(face.match(/url\(["']?([^"')]+)/)[1]);
  while (todo.length) {
    const f = todo.pop(); if (all.has(f)) continue; all.add(f); if (!/\.js$/.test(f) || /^https:/.test(f)) continue; const js = read('app/' + f);
    for (const m of js.matchAll(/^\s*(?:import|export)\b[^'"\n]*['"]\.\/([^'"]+)['"]/gm)) todo.push(m[1]);
    for (const m of js.matchAll(/fetch\(\s*['"`](?:\.\/)?([\w/-]+\.\w+)['"`]/g)) todo.push(m[1]);
  }
  return [...all].map((f) => new URL(f, APP).href).sort();
}

// Opens the front page in a pretend browser and gives back every address it asked for, in order. `during` is called at each request, to tap, scroll or fail part way.
async function visit({ link = APP, origin = SITE.slice(0, -1), connection, answerMs = 100, loaded = true, idle = true, during = () => {} } = {}) {
  const asked = [], heard = {}, waits = [], a = Object.freeze({ href: link }), errors = [], note = (e) => errors.push(e); let clock = 1e6; process.on('unhandledRejection', note);
  const on = { tap: () => heard.click({ target: { closest: (s) => (s === 'a[data-app]' ? a : null) } }), clickElsewhere: () => heard.click({ target: { closest: () => null } }), scroll: () => heard.scroll(), clock: () => clock };
  const ask = (u) => { asked.push(u); during(u, on, asked.length); };
  const box = { URL, Promise, Object, Date: { now: () => clock }, location: { origin }, navigator: { connection }, performance: { getEntriesByType: () => [{ requestStart: 10, responseStart: 10 + answerMs }] }, setTimeout: (f, ms = 0) => { waits.push([f, ms]); },
    fetch: async (u) => { ask(u); return { text: async () => read('app/' + (new URL(u).pathname.slice(5) || 'index.html')) }; }, addEventListener: (t, f) => { heard[t] = f; },
    document: { readyState: 'loading', querySelector: (s) => (s === 'a[data-app]' ? a : null), createElement: () => ({}), head: { append: (l) => { assert.equal(l.rel, 'stylesheet'); ask(l.href); } }, fonts: { ready: Promise.resolve(), load: async () => {} } } };
  if (idle) box.requestIdleCallback = (f) => { waits.push([f, 0]); }; box.window = box; vm.runInNewContext(script, box); if (loaded) heard.load(); assert.equal(asked.length, 0, 'nothing before the page has loaded and gone quiet');
  for (let i = 0; i < 300; i++) { await new Promise((r) => setImmediate(r)); if (waits.length) { const [f, ms] = waits.shift(); clock += ms; f(); } }
  process.off('unhandledRejection', note); assert.deepEqual(errors, []); return asked;
}
const files = (asked) => asked.slice(1).sort();

test('the list is exactly what the app loads for its first screen: add a new file to FILES in index.html, take a retired one out', async () => {
  const asked = await visit(); assert.equal(asked[0], APP); assert.deepEqual(files(asked), needed());
  assert.ok(needed().length > 12 && needed().includes(APP + 'planner.js') && needed().includes(APP + 'data/recipes.json'), 'this test still reads the app properly');
});

test("a friend's or creator's code: the page is fetched exactly as the tap will open it, the files without the code", async () => {
  const asked = await visit({ link: APP + '?r=tt&c=JESS' }); assert.equal(asked[0], APP + '?r=tt&c=JESS'); assert.deepEqual(files(asked), files(await visit()));
});

test('it asks for nothing before the load, with data saver on, on a very slow connection, or on a copy of the page that is not the live site', async () => {
  for (const o of [{ loaded: false }, { connection: { saveData: true } }, { connection: { effectiveType: '2g' } }, { connection: { effectiveType: 'slow-2g' } }, { answerMs: 1500 }, { origin: 'http://localhost:8765' }]) assert.deepEqual(await visit(o), [], JSON.stringify(o));
  for (const o of [{ connection: { effectiveType: '4g', saveData: false } }, { idle: false }]) assert.deepEqual(files(await visit(o)), files(await visit()), JSON.stringify(o)); // Safari has neither navigator.connection nor requestIdleCallback
});

test('after a tap on the app it asks for nothing more; a click elsewhere changes nothing', async () => {
  assert.equal((await visit({ during: (u, on) => on.tap() })).length, 1);
  const half = await visit({ during: (u, on) => { if (u.endsWith('/app.js')) on.tap(); } }); assert.ok(half.at(-1).endsWith('/app.js'), half.at(-1));
  assert.deepEqual(files(await visit({ during: (u, on) => on.clickElsewhere() })), files(await visit()));
});

test('while the visitor scrolls it waits, then carries on', async () => {
  const at = {}; const asked = await visit({ during: (u, on) => { at[u] = on.clock(); if (u.endsWith('/app.js')) on.scroll(); } });
  assert.ok(at[APP + 'planner.js'] - at[APP + 'app.js'] >= 500); assert.deepEqual(files(asked), files(await visit()));
});

test('if a file cannot be fetched it stops, quietly', async () => {
  for (const [n, most] of [[1, 1], [4, 4], [6, 13]]) { const asked = await visit({ during: (u, on, k) => { if (k >= n) throw new Error('no signal'); } }); assert.ok(asked.length <= most, `${asked.length} asked for after request ${n} failed`); }
});
