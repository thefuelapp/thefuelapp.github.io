// When the app checks for a payment after a Buy tap (app.js, payCheckDue). The rule is read out of app.js, which needs a page to run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const payCheckDue = new Function(`${src.match(/^const payCheckDue = .*$/m)[0]} return payCheckDue;`)();
const SEC = 1000, MIN = 60 * SEC, BUY = Date.UTC(2026, 11, 28, 9);
// Every 4 seconds from the Buy tap, as the app asks. Hands back the seconds after the tap at which it would have checked.
function checks({ backAt = 0, waiting = () => true, hidden = (t) => t < backAt, until = 60 * MIN } = {}) {
  const at = []; let lastAt = 0;
  for (let t = 4 * SEC; t <= until; t += 4 * SEC) if (payCheckDue({ now: BUY + t, buyAt: BUY, shownAt: BUY + backAt, lastAt, waiting: waiting(t), hidden: hidden(t) })) { lastAt = BUY + t; at.push(t / SEC); }
  return at;
}
const between = (at, from, to) => at.filter((s) => s >= from && s < to).length;

test('back after five minutes at Stripe: every 4 seconds for two minutes, then about every 15, and it stops half an hour after the tap', () => {
  const at = checks({ backAt: 5 * MIN });
  assert.equal(at[0], 300); assert.equal(between(at, 300, 420), 30);
  const slow = at.filter((s) => s >= 420); assert.ok(slow.every((s, i) => !i || s - slow[i - 1] === 16));
  assert.ok(at.at(-1) < 1800 && at.at(-1) >= 1780);
});
test('no Pay button on screen: it stops after 90 seconds, or as soon as the button goes', () => {
  assert.equal(checks({ waiting: () => false }).at(-1), 88);
  assert.ok(checks({ waiting: (t) => t < 5 * MIN }).at(-1) < 300);
});
test('never while the app is out of sight, even just after the tap', () => {
  assert.deepEqual(checks({ hidden: () => true }), []);
  assert.equal(between(checks({ hidden: (t) => t > 10 * MIN && t < 20 * MIN }), 601, 1200), 0);
});
test('a phone that never says it came back still checks, only less often', () => { const at = checks({ backAt: 0, hidden: (t) => t < 10 * MIN }); assert.equal(at[0], 600); assert.ok(between(at, 600, 660) >= 4); });
test('a Pay button counts wherever the app draws one: the closed door, the payment screen and a sheet', () => {
  const asked = src.match(/waiting = !!document\.querySelector\((.*)\);$/m)[1], sel = new Function(`return ${asked};`)();
  assert.equal(sel, ['gate', 'paywall', 'sheet'].map((x) => `#${x}:not([hidden]) [data-action="buy"]`).join()); assert.match(src, /data-action="buy"/);
  const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'); for (const x of ['gate', 'paywall', 'sheet']) assert.ok(page.includes(`id="${x}"`), x);
});
