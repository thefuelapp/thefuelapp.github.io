// The meal list's first photos, fetched while the screen is still (app.js: photosAhead). The real app.js runs here on a pretend page and a pretend phone, so the photos
// fetched ahead can be held against the ones the Plan tab really draws. Run from app/: node --test tests/*.mjs
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
import * as P from '../planner.js'; import * as insights from '../insights.js'; import * as autoplan from '../autoplan.js'; import * as M from '../memory.js'; import { CONFIG } from '../config.js';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), json = (f) => JSON.parse(read(f)).items;
const src = read('app.js'), names = [...src.matchAll(/^import (?:\* as (\w+)|\{([^}]+)\}) from/gm)].flatMap((m) => m[1] || m[2].split(',').map((x) => x.trim()));
const code = `(({ ${names.join(', ')} }) => {${src.replace(/^import .*$/gm, '').replace(/^boot\(\);$/m, '')}\nreturn { S, W, DATA, setupWeeks, renderPlan, photosAhead, still, bustCaches, change: () => { planAdd = true; } }; })`;
const settle = () => new Promise((r) => setImmediate(() => setImmediate(r)));

// got: photos on this phone. screen: photos on the page ({ src, complete }). answer: what the site does with a photo ('ok', 'fail', 'never').
function phone({ saved = {}, native = false, status = 'signed-out' } = {}) {
  const p = { got: new Set(), screen: [], answer: 'ok', asked: [], most: 0, dropped: 0, on: {}, list: false, storage: 'ok' }; let timers = [], id = 0, now = 0, going = 0;
  const any = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : () => undefined) }), el = () => any({ hidden: true, dataset: {}, style: any({}), classList: any({}), querySelectorAll: () => [] }); // an element that takes whatever the app does to it
  const els = p.els = { intro: el(), gate: el(), sheet: el(), view: el(), paywall: el() }, kept = new Map([['fuel:v1', JSON.stringify(saved)]]);
  class Image { set src(u) { this.u = u; this.src_ = u; p.asked.push(u); p.last = this; p.most = Math.max(p.most, ++going); if (p.answer !== 'never') Promise.resolve().then(() => { if (!this.src_) return; going--; if (p.answer === 'ok') { p.got.add(u); this.onload(); } else this.onerror(); }); } get src() { return this.src_; } removeAttribute() { this.src_ = ''; going--; p.dropped++; } }
  const document = p.document = { hidden: false, documentElement: el(), body: el(), createElement: el, querySelector: () => null, addEventListener: (k, fn) => { p.on[k] = fn; },
    getElementById: (i) => (i === 'pick-tabs' ? (p.list ? el() : null) : els[i] ||= el()), querySelectorAll: (q) => (q === 'img' ? p.screen.map((i) => ({ ...i, getBoundingClientRect: () => ({ width: 173, top: i.top ?? 100, bottom: (i.top ?? 100) + 232 }) })) : []) };
  const world = { document, Image, innerHeight: 844, innerWidth: 390, console, URL, URLSearchParams, Intl, Date, Math, JSON, structuredClone, crypto: globalThis.crypto, performance, location: new URL('https://fuel.test/app/'), history: { replaceState() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {},
    navigator: p.nav = { onLine: true, userAgent: '' }, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }, CSS: { escape: (x) => x }, requestAnimationFrame: () => 0, MutationObserver: class { observe() {} }, setInterval: () => 0, clearInterval() {}, getComputedStyle: () => ({ getPropertyValue: () => '' }),
    caches: { match: (u) => (p.storage === 'broken' ? Promise.reject(new Error('SecurityError')) : p.storage === 'silent' ? new Promise(() => {}) : Promise.resolve(p.got.has(u) ? {} : undefined)) },
    setTimeout: (fn, ms = 0) => { timers.push({ id: ++id, fn, at: now + ms }); return id; }, clearTimeout: (i) => { timers = timers.filter((t) => t.id !== i); } };
  world.window = world.self = world;
  const stub = Object.fromEntries(names.map((n) => [n, () => undefined])); const A = vm.runInNewContext(code, world)({ ...stub, P, M, ...insights, ...autoplan, CONFIG, cloud: p.cloud = { enabled: false, status }, isNative: () => native, hasAccess: () => true });
  A.DATA.ingredients = json('data/ingredients.json'); A.DATA.recipes = json('data/recipes.json'); A.bustCaches(); A.setupWeeks();
  // Time passes: whatever is due runs, and what it started gets to finish.
  p.wait = async (ms) => { for (const end = now + ms; ;) { await settle(); const t = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) { now = end; return; } now = t.at; timers = timers.filter((x) => x !== t); t.fn(); } };
  p.drawn = () => { A.change(); return [...A.renderPlan().split('id="plan-pick"')[1].matchAll(/<div class="mtile [^>]*><(?:img class="mph " src="([^"]+)"|span)/g)].slice(0, 6).map((m) => m[1]); };
  return Object.assign(p, { A, S: A.S, tap: (k = 'click') => p.on[k]({ type: k }) });
}
const onMains = () => { const p = phone(); p.S.planFilter = 'mains'; return p; }; // a full first screen: six photos
const portions = (...ids) => (p) => { for (const i of ids) p.A.W().portions[i] = 2; };
const breakfast = json('data/recipes.json').find((r) => r.slots[0] === 'breakfast').id, mains = json('data/recipes.json').filter((r) => r.slots[0] === 'lunch' || r.slots[0] === 'dinner').map((r) => r.id);

for (const [who, set] of Object.entries({
  'nothing planned yet': () => {}, 'a planned week': portions(breakfast, mains[9], mains[14]), 'a week without breakfasts': portions(mains[5]), 'left on Lunch & dinner': (p) => { p.S.planFilter = 'mains'; }, 'left on Snacks': (p) => { p.S.planFilter = 'snack'; },
  'has no oven and no hob': (p) => { p.S.planFilter = 'mains'; p.S.settings.kit = ['microwave']; }, 'does not eat some of it': (p) => { p.S.planFilter = 'mains'; p.S.settings.avoid = ['spicy']; p.S.settings.avoidText = ['beef']; }, 'has their own short list': (p) => { p.S.planFilter = 'mains'; p.S.library = mains.slice(3, 12); },
})) test(`fetches just what the meal list opens with: ${who}`, async () => {
  const p = phone(); set(p); const want = [...new Set(p.drawn())]; assert.ok(want.length >= 3 && want.every((u) => /^img\/meals\/.+\.jpg$/.test(u)), `the Plan tab draws photos: ${want}`);
  p.A.photosAhead(); await p.wait(60000); assert.deepEqual(p.asked, want); assert.equal(p.most, 1, 'one at a time'); assert.equal(p.last.fetchPriority, 'low');
});
test('on the list already: the first of Lunch & dinner', async () => {
  const p = phone(); p.list = true; p.A.photosAhead(); await p.wait(60000); p.S.planFilter = 'mains'; assert.deepEqual(p.asked, [...new Set(p.drawn())]);
});
test('a photo already on the phone is left alone, so the next open asks for nothing', async () => {
  const p = phone(), want = p.drawn(); p.got.add(want[0]).add(want[2]); p.A.photosAhead(); await p.wait(60000); assert.deepEqual(p.asked, want.filter((u, i) => i !== 0 && i !== 2));
  const again = phone(); again.got = p.got; again.A.photosAhead(); await again.wait(60000); assert.deepEqual(again.asked, []);
});
for (const k of ['pointerdown', 'click', 'keydown', 'input', 'scroll', 'visibilitychange', 'load']) test(`${k} starts the wait again, and stops the next photo`, async () => {
  const p = onMains(); p.A.photosAhead(); await p.wait(1400); p.tap(k); await p.wait(1400); assert.equal(p.asked.length, 0);
  p.answer = 'never'; await p.wait(200); p.tap(k); await p.wait(3000); assert.equal(p.asked.length, 1, 'no second one while the first is on its way'); p.tap(k); p.got.add(p.asked[0]); p.last.onload(); await p.wait(1400); assert.equal(p.asked.length, 1, 'the one on its way may land, no other starts'); p.answer = 'ok'; await p.wait(60000); assert.equal(p.asked.length, 6); assert.equal(new Set(p.asked).size, 6, 'none twice');
});
for (const [why, set] of Object.entries({
  'the page is hidden': (p) => { p.document.hidden = true; }, 'no signal': (p) => { p.nav.onLine = false; }, 'data saver': (p) => { p.nav.connection = { saveData: true, effectiveType: '4g' }; }, '2g': (p) => { p.nav.connection = { effectiveType: '2g' }; }, 'slow 2g': (p) => { p.nav.connection = { effectiveType: 'slow-2g' }; },
  'set-up is open': (p) => { p.els.intro.hidden = false; }, 'the payment screen is open': (p) => { p.els.paywall.hidden = false; }, 'the free week is over': (p) => { p.els.gate.hidden = false; }, 'signing in': (p) => { p.cloud.status = 'loading'; }, 'photos on the screen are still coming': (p) => { p.screen = [{ src: 'x', complete: true }, { src: 'y', complete: false }]; },
  'storage is broken': (p) => { p.storage = 'broken'; }, 'storage does not answer': (p) => { p.storage = 'silent'; },
})) test(`nothing is fetched when ${why}, and the Plan tab is the same`, async () => {
  const before = phone().drawn(), p = phone(); set(p); p.A.photosAhead(); await p.wait(60000); p.tap(); await p.wait(60000); assert.deepEqual(p.asked, []); assert.deepEqual(p.drawn(), before);
});
test('a photo below the screen that has not come in holds nothing up', async () => { const p = onMains(); p.screen = [{ src: 'y', complete: false, top: 900 }]; p.A.photosAhead(); await p.wait(60000); assert.equal(p.asked.length, 6); });
test('the list changes: the next still moment goes by the new one', async () => {
  const p = phone(); p.A.photosAhead(); await p.wait(60000); p.S.planFilter = 'mains'; p.A.W().portions[mains[20]] = 2; const more = p.drawn(); p.asked.length = 0; p.tap(); await p.wait(60000); assert.deepEqual(p.asked, [...new Set(more)]);
});
test('nothing in the iPhone app', async () => { const p = phone({ native: true }); p.A.photosAhead(); await p.wait(60000); assert.deepEqual(p.asked, []); assert.equal(p.on.load, undefined); });
test('one that fails, or never answers, is the last until the app is opened again', async () => {
  for (const how of ['fail', 'never']) { const p = phone(); p.answer = how; p.A.photosAhead(); await p.wait(60000); p.answer = 'ok'; p.tap(); await p.wait(60000); assert.equal(p.asked.length, 1, how); assert.equal(p.dropped, how === 'never' ? 1 : 0); }
});
test('a tap while one is on its way: kept if the new screen shows it or waits for nothing, dropped if that screen waits for others', async () => {
  for (const [screen, dropped] of [[[], 0], [[{ src: 'other', complete: true }], 0], [['same', 'other'], 0], [[{ src: 'other', complete: false }], 1]]) {
    const p = onMains(); p.answer = 'never'; p.A.photosAhead(); await p.wait(1600); assert.equal(p.asked.length, 1); p.tap(); p.screen = screen.map((x) => (x === 'same' ? { src: p.asked[0], complete: false } : typeof x === 'string' ? { src: x, complete: false } : x)); await p.wait(10); assert.equal(p.dropped, dropped);
    p.screen = []; p.answer = 'ok'; if (dropped) { await p.wait(60000); assert.equal(p.asked.length, 7, 'fetched later after all'); }
  }
});
test('boot() starts it', () => { assert.match(src.slice(src.indexOf('async function boot()'), src.indexOf('function rollWeeks')), /\n {2}photosAhead\(\);\n\}/); });
