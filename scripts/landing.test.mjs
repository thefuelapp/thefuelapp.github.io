// The front page (index.html) and the saved phone screens it shows (landing/). Run from the root: node --test scripts/landing.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), L = path.join(ROOT, 'landing');
const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), screens = fs.readdirSync(L).filter((f) => f.endsWith('.html')), read = (f) => fs.readFileSync(path.join(L, f), 'utf8');
const APP = 'https://thefuelapp.github.io/app/';

test('the front page stays light: screens and pictures are files of their own, not pasted into it', () => {
  assert.ok(!/srcdoc=|;base64,/.test(page), 'a screen or a picture is pasted into index.html');
  assert.ok(Buffer.byteLength(page) < 60000, `index.html is ${Buffer.byteLength(page)} bytes`);
});

test('every file the page and its screens point at is there', () => {
  const need = (from, dir, text) => { for (const m of text.matchAll(/(?:src|href|srcset)="([^"]+)"|url\(([^)]+)\)/g)) for (const u of (m[1] || m[2]).split(/,\s+/).map((x) => x.trim().split(' ')[0])) { if (/^(https?:|#|data:|mailto:)/.test(u)) continue; const f = path.join(dir, u); assert.ok(fs.existsSync(f) && fs.statSync(f).size, `${from} needs ${u}`); } };
  need('index.html', ROOT, page); for (const f of [...screens, 'screens.css']) need(f, L, read(f));
  assert.deepEqual([...page.matchAll(/<iframe[^>]* src="landing\/([^"]+)"/g)].map((m) => m[1]).sort(), screens.sort(), 'the page shows every screen once');
});

test('no stylesheet from another address can hold up the page or a screen', () => {
  for (const [f, t] of [['index.html', page], ...screens.map((s) => [s, read(s)])]) for (const m of t.replace(/<noscript>.*?<\/noscript>/gs, '').matchAll(/<link rel="stylesheet"[^>]*href="https?:[^>]*>/g)) assert.match(m[0], /media="print" onload="this\.media='all'"/, f);
});

test('a screen opened on its own is harmless: not in search results, no scripts, nothing to submit or follow', () => {
  for (const f of screens) { const t = read(f); assert.match(t, /<meta name="robots" content="noindex">/, f); assert.ok(!/<(script|form|a|iframe)[\s>]/.test(t), f); }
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
