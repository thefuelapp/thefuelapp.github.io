// Home is drawn on every tap there: the run of check-ins and the short dates give the same words as before, for work that does not pile up over the years.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { streakFor } from '../memory.js'; import { openApp } from './helpers/open-app.mjs';
const back = (k, n) => { const d = new Date(k + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); }, MON = '2026-12-28';
/** the slow, plain way: from every week that counts, walk back for as long as weeks count */
function slowBest(s, thisMon) { const ok = (k) => { const c = s.checkins[k], sum = (o) => Object.values(o || {}).reduce((t, n) => t + (n > 0 ? +n : 0), 0); return !!c && Math.max(sum(c.planned), sum(s.weeks[k]?.portions)) >= 7; };
  let best = +s.streak?.best || 0; for (const k of Object.keys(s.checkins)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k <= thisMon) { let n = 0; for (let w = k; ok(w); w = back(w, 7)) n++; best = Math.max(best, n); } return best; }
test('the best run is the one a plain count finds, on 2,000 made-up histories', () => {
  let x = 7; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const s = { checkins: {}, weeks: {} }, miss = rnd() * .5, long = rnd() * 60; if (rnd() < .2) s.streak = { best: Math.floor(rnd() * 12) };
    for (let w = -2; w < long; w++) if (rnd() > miss) { const k = back(MON, w * 7 + (rnd() < .05 ? 1 + Math.floor(rnd() * 6) : 0)), meals = rnd() < .1 ? 6 : 7; if (rnd() < .3) { s.checkins[k] = {}; s.weeks[k] = { portions: { a: meals } }; } else s.checkins[k] = { planned: { a: meals - 3, b: 3 } }; }
    if (rnd() < .1) s.checkins.junk = { planned: { a: 9 } }; const got = streakFor(s, MON).best; assert.equal(got, slowBest(s, MON), JSON.stringify(s)); seen.add(got);
  }
  assert.ok(seen.size > 15, 'the histories are all alike');
});
test('ten times the check-ins is about ten times the work, not a hundred', () => {
  const steps = (n) => { const s = { weeks: {}, checkins: Object.fromEntries(Array.from({ length: n }, (_, w) => [back(MON, 7 * w), { planned: { a: 7 } }])) }, was = Date.prototype.toISOString; let c = 0; Date.prototype.toISOString = function () { c++; return was.call(this); }; try { assert.equal(streakFor(s, MON).weeks, n); } finally { Date.prototype.toISOString = was; } return c; };
  assert.ok(steps(260) < steps(26) * 12, `${steps(26)} date steps for half a year, ${steps(260)} for five years`);
});
test('a short date reads as it always did, and a missing one does not stop the page', async () => {
  const { run } = await openApp({ settings: { onboarded: true } }), fmt = run('fmtDate');
  for (let k = '2028-03-02', i = 0; i < 900; i++, k = back(k, 1)) assert.equal(fmt(k), new Date(k + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }));
  assert.equal(fmt('2026-09-01'), new Date('2026-09-01T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })); for (const none of [undefined, null, '', 'soon']) assert.equal(fmt(none), 'Invalid Date');
});
