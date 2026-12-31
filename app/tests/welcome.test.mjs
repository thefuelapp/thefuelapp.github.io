// The welcome screen that is in index.html, for somebody new while app.js is still coming (ios-fit.js). It has to be the one app.js draws, or the page would jump.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm'; import { openApp } from './helpers/open-app.mjs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), page = read('index.html'), fit = read('ios-fit.js'), src = read('app.js');
const inPage = page.match(/<div id="intro" hidden>(.*)<\/div>\n/)[1], DOTS = /<div aria-hidden="true"[^>]*>(\.+)<\/div>/;

test('it is the screen app.js draws for somebody new, letter by letter, apart from the photos and the dots', async () => {
  const { run, el } = await openApp({}, { cloud: { enabled: true, user: null } }); run('introStep(0)');
  assert.equal(inPage.replace(DOTS, ''), el('intro').innerHTML.replace(/<img[^>]*>/g, '')); assert.match(inPage, /Build my week/);
});
test('in the colours app.js starts with', async () => {
  const { run } = await openApp({}), d = { dataset: {}, css: [], style: { setProperty: (k, v) => d.css.push(`${k}: ${v};`) } }, own = src.match(/^function applyTheme\(\) \{[\s\S]*?^\}/m)[0];
  run(`(document) => { ${own} applyTheme(); }`)({ documentElement: d, querySelector: () => null }); const w = open(); assert.equal(w.d.style.cssText, d.css.join(' ')); assert.deepEqual({ ...w.d.dataset }, d.dataset);
});
test('enough letters for an iPhone to draw it at once: it waits for every script when a page has 200 or fewer', () => assert.ok(inPage.match(DOTS)[1].length > 200));
test('what is asked for ahead is what app.js needs, no more and no less', () => {
  const all = new Set(), todo = ['app.js']; while (todo.length) for (const [, f] of read(todo.pop()).matchAll(/^\s*(?:import|export)\b[^'"\n]*['"]\.\/([^'"]+)['"]/gm)) if (!all.has(f)) { all.add(f); todo.push(f); }
  const w = open(); assert.deepEqual(w.links.map((l) => l.href).sort(), [...all].sort()); assert.ok(w.links.every((l) => l.rel === 'modulepreload')); assert.deepEqual(w.asked.sort(), [...src.matchAll(/\bfile\('([^']+)'\)/g)].map((m) => m[1]).sort());
});

// ios-fit.js in a pretend page
function open({ saved = null, search = '', hash = '', native = false, noStorage = false } = {}) {
  const heard = {}, links = [], asked = [], cls = new Set(), waits = [], under = { style: {} }, d = { classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: () => {} }, dataset: {}, style: { cssText: '' }, appendChild: () => {} };
  const box = { navigator: {}, location: { search, hash }, localStorage: { getItem: () => { if (noStorage) throw new Error('blocked'); return saved; } }, matchMedia: () => ({ matches: false }), addEventListener: (t, f, early) => { heard[t] = { f, early }; }, setTimeout: (f, ms) => waits.push([f, ms]), fetch: (f) => { asked.push(f); return Promise.reject(new Error('no signal')); },
    document: { documentElement: d, querySelector: (s) => (s === '#view > div' ? under : null), createElement: () => ({}), head: { appendChild: (l) => links.push(l) } }, Capacitor: native ? { isNativePlatform: () => true } : undefined };
  box.window = box; box.top = box.self = box; vm.runInNewContext(fit, box); return { d, under, cls, heard, links, asked, waits, box, isNew: () => cls.has('is-new') };
}
test('only for somebody new, and not when the address opens something else first', () => {
  for (const o of [{}, { search: '?c=TOM' }, { search: '?r=tt' }]) assert.ok(open(o).isNew(), JSON.stringify(o));
  for (const o of [{ saved: '{}' }, { search: '?plan=abcdefg', saved: '{}' }, { hash: '#type=recovery' }, { native: true }, { noStorage: true }]) { const w = open(o); assert.ok(!w.isNew(), JSON.stringify(o)); assert.deepEqual([w.links, w.asked, w.waits, w.d.style.cssText], [[], [], [], '']); }
});
test('a link to a shared week or the challenge: no welcome screen, but the files are asked for early all the same', () => {
  const plain = open(); for (const search of ['?plan=abcdefg', '?r=tt&challenge=january']) { const w = open({ search }); assert.ok(!w.isNew(), search); assert.deepEqual([w.links.length, w.asked], [plain.links.length, plain.asked]); assert.equal(tapOn(w, 'intro-start').went, true); w.waits[0][0](); assert.equal(w.under.style.visibility, undefined); }
});
const tapOn = (w, action) => { let went = true; const b = { dataset: { action }, textContent: '' }; w.heard.click.f({ target: { closest: (s) => (s === '#intro[hidden] button' && action ? b : null) }, stopPropagation: () => { went = false; } }); return { b, went }; };
test('a tap before app.js has come is kept, says so, and goes no further; any other tap is left alone', () => {
  const w = open(); assert.equal(w.heard.click.early, true); const t = tapOn(w, 'intro-start'); assert.deepEqual([w.box.earlyTap, t.b.textContent, t.went], ['intro-start', 'One moment…', false]);
  const other = open(); assert.equal(tapOn(other, null).went, true); assert.equal(other.box.earlyTap, undefined);
});
test('app.js does not come: the screen goes, so the page under it can say so. At once when that is certain, else after 15 seconds', () => {
  const a = open(); a.heard.error.f({ target: { type: 'text/css' } }); assert.ok(a.isNew()); a.heard.error.f({ target: { type: 'module' } }); assert.ok(!a.isNew()); assert.equal(a.under.style.visibility, 'visible', 'said now, not after 8 seconds'); assert.equal(tapOn(a, 'intro-start').went, true);
  const b = open(); assert.equal(b.waits[0][1], 15000); b.waits[0][0](); assert.ok(!b.isNew()); assert.match(page, /FU£L has not opened yet/);
});
const hand = (early, introOpen) => { const did = [], w = { earlyTap: early }, cls = { remove: (c) => did.push('off ' + c) }; new Function('window', 'document', 'introOpen', 'closeIntro', `${src.match(/^function takeOver\(\) \{[\s\S]*?^\}/m)[0]} takeOver();`)(w, { documentElement: { classList: cls }, querySelector: (s) => ({ click: () => did.push(s) }) }, () => introOpen, () => did.push('cleared')); return [did, w.earlyTap]; };
test('app.js takes over: the early tap is done now, once, and only on its own welcome screen', () => {
  assert.deepEqual(hand('account', true), [['off is-new', '#intro [data-action="account"]'], null]); assert.deepEqual(hand(undefined, true), [['off is-new'], null]); assert.deepEqual(hand('intro-start', false), [['off is-new', 'cleared'], null]);
  assert.match(src, /if \(canUse\(\)\) ensureIntro\(\);\n  takeOver\(\);/);
});
test('food and recipes: what was asked for ahead is used once, and asked for again when it failed', async () => {
  const asked = [], w = { early: { a: Promise.resolve('ahead'), b: Promise.reject(new Error('cut')) } }, file = new Function('window', 'fetch', `${src.match(/^const file = .*$/m)[0]}\nreturn file;`)(w, async (f) => { asked.push(f); return 'now'; });
  assert.deepEqual([await file('a'), await file('a'), await file('b'), await file('c')], ['ahead', 'now', 'now', 'now']); assert.deepEqual(asked, ['a', 'b', 'c']);
});
test('they did not come: tried again by itself, sooner when the signal is back, never while nobody is looking', async () => {
  mock.timers.enable({ apis: ['setTimeout'] }); try { const on = {}, doc = { hidden: false, addEventListener: (t, f) => { on[t] = f; }, removeEventListener: (t) => { delete on[t]; } }, again = new Function('window', 'document', `${src.match(/^const beforeNextTry = [\s\S]*?^\}\);/m)[0]} return beforeNextTry;`)(doc, doc);
    let n = 0; const wait = (k) => again(k).then(() => { n++; }), turn = () => new Promise((r) => setImmediate(r)); wait(0); mock.timers.tick(1999); await turn(); assert.equal(n, 0); mock.timers.tick(1); await turn(); assert.equal(n, 1);
    wait(9); mock.timers.tick(29999); await turn(); assert.equal(n, 1); on.online(); await turn(); assert.equal(n, 2); wait(0); doc.hidden = true; mock.timers.tick(60000); await turn(); assert.equal(n, 2); doc.hidden = false; on.visibilitychange(); await turn(); assert.equal(n, 3); assert.deepEqual(Object.keys(on), []);
  } finally { mock.timers.reset(); } const boot = src.slice(src.indexOf('async function boot()')); assert.match(boot, /catch \(e\) \{\n    document\.documentElement\.classList\.remove\('is-new'\);.*\n    await beforeNextTry\(n\);/);
});
