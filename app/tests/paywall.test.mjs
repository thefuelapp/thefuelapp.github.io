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
test('the photo at the top is one real picture: never named as a meal, nothing to swipe, and its source is on record', () => {
  assert.match(screen, /class="pwphoto"><img src="img\/premium-photo\.jpg" alt=""/); assert.doesNotMatch(screen, /pwbowls|figcaption|photoOf/);
  assert.ok(fs.statSync(new URL('../img/premium-photo.jpg', import.meta.url)).size > 50000);
  assert.match(fs.readFileSync(new URL('../../docs/photo-credits.md', import.meta.url), 'utf8'), /premium-photo\.jpg[^]*Leanna Myers[^]*unsplash\.com\/license/);
});
