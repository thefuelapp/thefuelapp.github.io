// The payment screen's promises, read from the source: no price typed in by hand, no old one-off sheet, no made-up pressure.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { nextCharge } from '../iap.js';
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), app = read('app.js');
const screen = app.slice(app.indexOf('// ---------- the paywall.'), app.indexOf('// The pill in the top bar (the iPhone app):'));
test('the payment screen has no price of its own: every amount comes from the store or config.js', () => {
  assert.ok(screen.length > 5000); const code = screen.replace(/^\s*\/\/.*$/gm, ''); assert.deepEqual(code.match(/£\d[\d.]*/g), null); assert.doesNotMatch(code, /\d+% /);
});
test('the old £4.99 one-off sheet is gone from everything the app can show', () => {
  for (const f of ['app.js', 'iap.js', 'index.html', 'terms.html']) assert.doesNotMatch(read(f), /Keep FU£L for life|Pay £|£4\.99/, f);
  assert.doesNotMatch(read('config.js').replace(/\/\/.*$/gm, ''), /4\.99/);
});
test('no fake urgency, no popularity claim, and no reminder the app does not send', () => {
  assert.doesNotMatch(screen, /most popular|best value|ends soon|hurry|limited time|remind you|last chance/i);
});
test('the plan choice is a radio group that says which is chosen, and close, restore, terms and privacy are always there', () => {
  for (const x of ['role="radiogroup"', 'role="radio"', 'aria-checked=', 'aria-label="Close"', 'iap-restore', 'terms.html', 'privacy.html']) assert.ok(screen.includes(x), x);
  assert.match(read('index.html'), /id="paywall" role="dialog" aria-modal="true" aria-labelledby="pw-h"/);
});
test('Restore purchases from Settings never opens the payment screen when nothing is found', () => {
  const done = app.slice(app.indexOf('function iapDone'), app.indexOf('async function applyReminders')); assert.match(done, /if \(!paywallOpen\(\)\)/);
});

test('nothing is pinned over the page: the button scrolls with it, and the list of what Premium adds has a cue', () => {
  const css = read('styles.css'); assert.doesNotMatch(css, /\.pwfoot[^{]*\{[^}]*position: (fixed|sticky|absolute)/); assert.doesNotMatch(css, /\.pwfoot::before/);
  assert.match(screen, /class="pwtop">[^]*class="pwfoot"[^]*class="pwcue" data-action="pw-more"[^]*class="pwmore"/);
});
test('the dates line: paying now shows the amount once and the day it renews; a trial shows free, then the price', () => {
  const src = screen.slice(screen.indexOf('const amt ='), screen.indexOf('const paywallOpen')) + screen.slice(screen.indexOf('function payDates'), screen.indexOf('// The website’s way to pay') > 0 ? screen.indexOf('// The website’s way to pay') : screen.indexOf("// The website's way to pay"));
  const payDates = new Function('esc', 'nextCharge', 'dayName', `${src}; return payDates;`)(String, nextCharge, (d) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''));
  const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), now = new Date('2026-12-30T10:00:00');
  assert.equal(text(payDates({ price: '£19.99', per: 'year' }, 0, now).html), 'Pay today £19.99 Renews Thu 30 Dec 2027');
  assert.equal(text(payDates({ price: '£3.99', per: 'month' }, 0, now).html), 'Pay today £3.99 Renews Sat 30 Jan');
  assert.equal(text(payDates({ price: '£19.99', per: 'year' }, 7, now).html), 'Today Free Trial ends Wed 6 Jan £19.99 a year');
});
test('an amount never breaks across two lines', () => {
  assert.match(read('styles.css'), /\.amt \{ white-space: nowrap; \}/); assert.match(read('styles.css'), /\.pwprice \{[^}]*white-space: nowrap/);
  const loose = screen.replace(/aria-label="[^"]*"/g, '').split('\n').filter((l) => /\$\{esc\((p|f)\.(price|perMonth|yearTotal)/.test(l) && !/class="pwprice"/.test(l)); assert.deepEqual(loose, []);
});
test('the week in the line under the headline: the first with a meal FU£L has a picture for, counting every meal in it', () => {
  const src = screen.slice(screen.indexOf('function pwWeek'), screen.indexOf('// The photo is a real one')), week = (...cells) => ({ grid: cells.map((dinner) => ({ dinner })) });
  const P = { isTub: (v) => !!v?.tub, tubRecipe: (v) => v.tub, isRecipeCell: (v) => typeof v === 'string' && v !== 'out', round2: (n) => n };
  const pick = (weeks) => new Function('S', 'P', 'recById', 'photoOf', 'shopTotals', `${src}; return pwWeek();`)({ activeWeek: 'a', thisMon: 'a', nextMon: 'b', weeks }, P, (id) => (id === 'gone' ? undefined : { id }), (r) => (r && r.id !== 'own' ? 'x.jpg' : ''), () => ({ ranked: [], chosen: null }));
  const got = (weeks) => { const w = pick(weeks); return w && [w.key, w.count]; };
  assert.deepEqual(got({ a: week('own', 'curry', { tub: 'curry' }, 'gone', 'out') }), ['a', 4]);
  assert.deepEqual(got({ a: week('own', 'gone'), b: week('curry') }), ['b', 1]); assert.equal(got({ a: week('own') }), null); assert.equal(got({}), null);
});
test('the photo never shrinks to a strip: 130px at the least, whatever the text size', () => {
  const least = [...screen.slice(screen.indexOf('const fits ='), screen.indexOf('.some(([on, least])')).matchAll(/\], (\d+)\]/g)].map((m) => +m[1]);
  assert.equal(least.length, 5); assert.ok(Math.min(...least) >= 130); assert.match(screen, /photo\(Math\.max\(130, /);
});
test('the photo at the top is one real picture: never named as a meal, nothing to swipe, and its source is on record', () => {
  assert.match(screen, /class="pwphoto"><img src="img\/premium-photo\.jpg" alt=""/); assert.doesNotMatch(screen.slice(screen.indexOf('function pwHero')), /pwbowls|figcaption|photoOf/);
  assert.ok(fs.statSync(new URL('../img/premium-photo.jpg', import.meta.url)).size > 50000);
  assert.match(fs.readFileSync(new URL('../../docs/photo-credits.md', import.meta.url), 'utf8'), /premium-photo\.jpg[^]*Nathan Dumlao[^]*unsplash\.com\/license/);
});
