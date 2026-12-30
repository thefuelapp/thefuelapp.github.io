// The page must never wait for another website before it can be drawn, and its own font must really be there.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const read = (f) => fs.readFileSync(path.join(app, f), 'utf8');
const html = read('index.html');

test('index.html loads no stylesheet, script or font from another website', () => {
  const tags = html.replace(/<!--[\s\S]*?-->/g, '').match(/<(link|script|style)\b[^>]*>/g); assert.ok(tags.length > 3);
  for (const t of tags) assert.doesNotMatch(t, /(href|src)=["']?(https?:)?\/\//, t);
  assert.doesNotMatch(html + read('styles.css'), /url\(\s*["']?(https?:)?\/\//); assert.doesNotMatch(html + read('styles.css'), /@import/);
  assert.doesNotMatch(html, /fonts\.(googleapis|gstatic)\.com/);
});

test('every font file named in index.html exists, is a woff2, and the licence is beside it', () => {
  const files = [...html.matchAll(/url\((fonts\/[^)]+)\)/g)].map((m) => m[1]); assert.equal(files.length, 6);
  for (const f of files) assert.equal(fs.readFileSync(path.join(app, f)).toString('latin1', 0, 4), 'wOF2', f);
  assert.deepEqual(fs.readdirSync(path.join(app, 'fonts')).filter((f) => !f.startsWith('.')).sort(), files.map((f) => f.slice(6)).concat('OFL.txt').sort());
  assert.match(read('fonts/OFL.txt'), /^Copyright \d{4} The Manrope Project Authors[\s\S]*SIL OPEN FONT LICENSE Version 1\.1/);
});

// The service worker, run with a pretend cache and a pretend network.
function worker(answer) {
  const on = {}, store = new Map(), asked = [];
  const cache = { put: async (r, res) => { store.set(r.url, res); }, addAll: async () => {} };
  const ctx = { URL, Promise, self: { location: 'https://x.test/app/sw.js', addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, clients: {} }, setTimeout, caches: { open: async () => cache, match: async (r) => store.get(r.url || r), keys: async () => [] }, fetch: async (r) => { asked.push(r.url); return answer(r.url); } };
  vm.runInNewContext(read('sw.js'), ctx);
  const get = async (p) => { let out; on.fetch({ request: { method: 'GET', url: 'https://x.test/app/' + p }, respondWith: (x) => { out = x; } }); const r = await out; await new Promise((f) => setImmediate(f)); return r; };
  return { get, asked };
}
const reply = (ok) => () => ({ ok, status: ok ? 200 : 503, clone() { return this; } });

test('a font file kept on the phone is used at once, however slow the site is', async () => {
  let quiet = false; const w = worker(() => (quiet ? new Promise(() => {}) : reply(true)())); await w.get('fonts/manrope-greek.woff2'); quiet = true;
  const r = await Promise.race([w.get('fonts/manrope-greek.woff2'), new Promise((f) => setTimeout(f, 500, 'never came'))]); assert.equal(r.ok, true);
});

test('a font file that failed to load is not kept, so the next open tries again', async () => {
  const w = worker(reply(false)); await w.get('fonts/manrope-latin.woff2'); await w.get('fonts/manrope-latin.woff2'); assert.equal(w.asked.length, 2);
});

test('the latin font is saved for offline when the app installs, and every file on that list exists', () => {
  const list = [...read('sw.js').match(/const ASSETS = \[(.*?)\]/)[1].matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]); assert.ok(list.includes('fonts/manrope-latin.woff2'));
  for (const f of list) assert.ok(fs.existsSync(path.join(app, f)), f);
});
