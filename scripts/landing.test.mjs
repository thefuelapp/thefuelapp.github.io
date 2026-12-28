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

// Eight phones copy the first one's <style> (look() in the page), so nothing has to be fetched. landing/screens.css is the same sheet for visitors with JavaScript off.
const sheet = phones[0].match(STYLE)[0], look = page.match(/<script>\n[^\n]*\n(function look[^]*?)<\/script>/)[1];
const dress = (srcdoc) => { const out = {}; const box = { document: { querySelector: (q) => (q === 'iframe.scr' ? { srcdoc } : null) } }; vm.runInNewContext(look, box); box.look({ head: { insertAdjacentHTML: (at, t) => { out[at] = t; } }, write: (t) => { out.write = t; } }); return out; };
test('the other phones wear the first one\'s look, with or without JavaScript', () => {
  assert.deepEqual(dress(phones[0]), { beforeend: sheet });
  for (const t of phones.slice(1)) assert.match(t, /<script>parent\.look\(document\)<\/script><noscript><link rel="stylesheet" href="landing\/screens\.css"><\/noscript><\/head>/);
  assert.equal(fs.readFileSync(path.join(ROOT, 'landing/screens.css'), 'utf8').replace(/^\/\*.*?\*\/\n/, '').trim(), sheet.slice(7, -8).trim(), 'landing/screens.css and the <style> in the first phone must stay the same');
});
test('if the copy cannot be made, a phone asks for the stylesheet instead', () => { for (const t of [undefined, '', 'no style here']) assert.deepEqual(dress(t), { write: '<link rel="stylesheet" href="landing/screens.css">' }); });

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
