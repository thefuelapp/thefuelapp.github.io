// The payment screen's promises, read from the source: no price typed in by hand, no old one-off sheet, no made-up pressure.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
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
