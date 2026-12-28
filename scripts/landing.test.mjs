// The front page (index.html): what it weighs, what it depends on, and the two small scripts of its own. Run from the root: node --test scripts/landing.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), APP = 'https://thefuelapp.github.io/app/';
const plain = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
const phones = [...page.matchAll(/<iframe class="scr"[^>]*? srcdoc="([^"]*)"/g)].map((m) => plain(m[1])), STYLE = /<style>[^]*?<\/style>/;

test('the page carries the phones\' stylesheet and the share card once each', () => {
  assert.equal(phones.length, 9); assert.equal(phones.filter((t) => STYLE.test(t)).length, 1); assert.equal(page.match(/;base64,/g).length, 1);
  const zipped = zlib.gzipSync(page).length; assert.ok(zipped < 130000, `index.html is ${zipped} bytes zipped`);
});

test('every file of ours the page points at is there', () => {
  const urls = [page, ...phones].flatMap((t) => [...t.matchAll(/(?:src|srcset|href)="(landing\/[^"]+)"/g)]).flatMap((m) => m[1].split(/,\s+/).map((u) => u.split(' ')[0]));
  assert.deepEqual([...new Set(urls)].sort(), ['landing/screens.css', 'landing/sunday-tubs-1000.webp', 'landing/sunday-tubs-640.webp']); for (const u of urls) assert.ok(fs.statSync(path.join(ROOT, u)).size, u);
});

test('no stylesheet from another address can hold up the page or a phone', () => {
  for (const t of [page, ...phones]) { const links = [...t.replace(/<noscript>.*?<\/noscript>/gs, '').matchAll(/<link rel="stylesheet"[^>]*>/g)].filter((m) => /https?:/.test(m[0])); assert.equal(links.length, 1); assert.match(links[0][0], /media="print" onload="this\.media='all'"/); }
});

// Eight phones wait in <noscript> until the first is showing, then come in wearing its <style>. landing/screens.css is the same sheet, for JavaScript off or if the copy fails.
const LINK = '<link rel="stylesheet" href="landing/screens.css">', sheet = phones[0].match(STYLE)[0], bringIn = page.match(/<script>\n(\/\/ The other eight phones[^]*?)<\/script>/)[1];
test('the first phone is whole and the other eight have the same look to fall back on', () => {
  assert.equal(page.match(/<noscript><iframe class="scr"[^>]*srcdoc="[^"]*"><\/iframe><\/noscript>/g).length, 8); for (const t of phones.slice(1)) assert.equal(t.split(LINK).length, 2);
  assert.equal(fs.readFileSync(path.join(ROOT, 'landing/screens.css'), 'utf8').replace(/^\/\*.*?\*\/\n/, '').trim(), sheet.slice(7, -8).trim(), 'landing/screens.css and the <style> in the first phone must stay the same');
});

// A page just big enough for that script: `first` is the first phone, `rest` the text inside each <noscript>, `clock` the waits it asked for.
function stage(first, rest, broken) {
  const shown = [], clock = [], waiting = rest.map((textContent) => ({ textContent, set outerHTML(t) { const m = t.match(/srcdoc="([^"]*)"/); if (m) shown.push(plain(m[1])); waiting.splice(waiting.indexOf(this), 1); }, parentNode: { replaceChild: (f, n) => { shown.push(f.srcdoc); waiting.splice(waiting.indexOf(n), 1); } } }));
  const document = { readyState: 'loading', querySelector: (q) => (q === 'iframe.scr' ? first : q === '.phone noscript' ? waiting[0] || null : null), createElement: () => (broken ? null : { content: {}, set innerHTML(t) { this.content.firstChild = { srcdoc: plain(t.match(/srcdoc="([^"]*)"/)[1]) }; } }) };
  vm.runInNewContext(bringIn, { document, setTimeout: (f, ms) => { clock.push(ms); stage.next = f; } });
  return { shown, waiting, document, clock, run: (n) => { while (n-- && stage.next) { const f = stage.next; stage.next = null; f(); } } };
}
const inside = [...page.matchAll(/<noscript>(<iframe class="scr"[^>]*srcdoc="[^"]*"><\/iframe>)<\/noscript>/g)].map((m) => m[1]), card = (complete) => ({ querySelector: () => ({ complete }) });
test('the eight come in one at a time once the first is showing, needing no file', () => {
  const s = stage({ srcdoc: phones[0], contentDocument: card(true) }, inside); assert.equal(s.shown.length, 1); s.document.readyState = 'complete'; s.run(99);
  assert.equal(s.shown.length, 8); for (const [i, t] of s.shown.entries()) { assert.equal(t, phones[i + 1].replace(LINK, () => sheet)); assert.ok(!t.includes('landing/')); }
});
test('they come in even if the first never shows, its <style> is gone, the script fails, or a phone is only half here', () => {
  for (const contentDocument of [card(false), null]) { const s = stage({ srcdoc: phones[0], contentDocument }, inside); assert.equal(s.shown.length, 0); s.document.readyState = 'complete'; s.run(99); assert.equal(s.shown.length, 8); assert.ok(s.clock.slice(0, 40).reduce((a, b) => a + b) <= 2000); }
  const bare = stage({ srcdoc: 'no style here', contentDocument: card(true) }, inside); bare.document.readyState = 'complete'; bare.run(99); assert.deepEqual(bare.shown, phones.slice(1));
  const broken = stage({ srcdoc: phones[0], contentDocument: card(true) }, inside, true); broken.document.readyState = 'complete'; broken.run(99); assert.deepEqual(broken.shown, phones.slice(1), 'an error in the script: the phones as they are, with their link');
  const half = stage({ srcdoc: phones[0], contentDocument: card(true) }, [inside[0].slice(0, 900)]); half.run(5); assert.equal(half.shown.length, 0); half.waiting[0].textContent = inside[0]; half.run(5); assert.equal(half.shown.length, 1);
  const cut = stage({ srcdoc: phones[0], contentDocument: card(true) }, [inside[0], inside[1].slice(0, 900)]); cut.document.readyState = 'complete'; cut.run(99); assert.equal(cut.shown.length, 1); assert.ok(cut.clock.length < 5, 'line lost in the middle of a phone: it must stop asking');
});

// The page's own early script against app/growth.js, which has the last word: the same address on the same phone must give the same app links.
const early = page.match(/<script>\n(\/\/ A friend's or a creator's code[\s\S]*?)<\/script>/)[1];
const phone = (search, saved) => { const m = new Map(saved ? [['fuel:attr', typeof saved === 'string' ? saved : JSON.stringify(saved)]] : []); return { search, storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }; };
const blocked = { get() { throw new Error('SecurityError'); } };
function linkAfter(events, { search, storage }) { // the link once each of `events` (a tap, or the end of the page) has happened; no storage = private mode
  const link = { href: APP }, heard = {}; const box = { location: { search }, URLSearchParams, document: { addEventListener: (t, f) => { heard[t] = f; }, querySelectorAll: (s) => { const [, starts, u] = s.match(/^a\[href(\^?)="([^"]+)"\]$/); return (starts ? link.href.startsWith(u) : link.href === u) ? [link] : []; } } };
  Object.defineProperty(box, 'localStorage', storage ? { value: storage } : blocked); vm.runInNewContext(early, box);
  assert.equal(link.href, APP); events.forEach((t) => heard[t]?.()); return link.href;
}
const G = await import('../app/growth.js');
function growthLink({ search, storage }) { // what the script at the end of the page does with growth.js's answer
  globalThis.location = { href: 'https://thefuelapp.github.io/' + search }; Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...(storage ? { value: storage } : blocked) });
  const a = G.captureAttribution(), q = new URLSearchParams(); if (a.src) q.set('r', a.src); if (a.code) q.set('c', a.code); return APP + (q.toString() && '?' + q);
}
const SEARCHES = ['', '?c=JESS', '?r=tt&c=jess', '?c=JESS&r=ig&utm_source=x', '?r=', '?c=&r=tt', '?c=%26x%3D1%23y', '?c=%3Cscript%3Ealert(1)%3C%2Fscript%3E', '?c=caf%C3%A9%20%F0%9F%8D%9B', '?c=%E0%A4%A&r=%', '?c=a+b&c=second', '?C=JESS', `?c=${'x'.repeat(90)}&r=${'Y'.repeat(90)}`, '?r=T_T-1!', '?r=%22onclick%3D1'];

test('a tap before growth.js has loaded gets the codes growth.js would give, once', () => {
  for (const search of SEARCHES) for (const saved of [null, { src: 'ig', code: 'OLD1', at: 'x' }, { src: '', code: 'OLD1' }, { src: 'ig', code: '' }, {}, 'null', 'not json', '7']) {
    const want = growthLink(phone(search, saved));
    for (const events of [['pointerdown'], ['click'], ['DOMContentLoaded'], ['pointerdown', 'click', 'DOMContentLoaded', 'click']]) assert.equal(linkAfter(events, phone(search, saved)), want, `${search} on a phone holding ${JSON.stringify(saved)}, after ${events}`);
  }
});

test('with storage blocked, the code in the address still goes along', () => {
  for (const search of SEARCHES) assert.equal(linkAfter(['click'], { search }), growthLink({ search }), search);
  assert.equal(linkAfter(['click'], { search: '?c=jess&r=tt' }), APP + '?r=tt&c=JESS');
});
