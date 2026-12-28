// A phone whose date is wrong for a while, then put right, still has this week's plan. The app used to delete every week older than last week the moment it opened.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const plus = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10), THIS = '2026-12-28', NEXT = '2027-01-04', NOW = '2026-12-30T12:00';
const week = (dinner) => ({ grid: Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner })), portions: { [dinner]: 7 }, cookDay: 6, days: Array(7).fill(true), ticks: { a: true }, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] });
const saved = (weeks) => ({ activeWeek: THIS, monFirst: true, tab: 'plan', tubs: {}, weeks, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } });
const again = (app, at) => openApp({ at, state: JSON.parse(JSON.stringify(app.S)) }); // closed and opened, with whatever the phone had saved

test('a clock that jumps weeks or years ahead and is put right loses nothing, and the app is on this week or next', async () => {
  for (const days of [8, 15, 30, 400, 4000]) {
    const wrong = await openApp({ at: `${plus(THIS, days)}T12:00`, state: saved({ [THIS]: week('chilli'), [NEXT]: week('bolognese') }) }); assert.notEqual(wrong.S.activeWeek, THIS);
    const right = await again(wrong, NOW); assert.equal(right.S.activeWeek, days === 8 ? NEXT : THIS, `${days} days ahead`); assert.equal(right.S.weeks[THIS].portions.chilli, 7); assert.deepEqual(right.S.weeks[THIS].ticks, { a: true }); assert.equal(right.S.weeks[NEXT].portions.bolognese, 7);
  }
});
test('the same when the date is put right with the app still open', async () => {
  const app = await openApp({ at: `${plus(THIS, 30)}T12:00`, state: saved({ [THIS]: week('chilli') }) }); app.clock(NOW); app.back(); assert.equal(app.S.activeWeek, THIS); assert.equal(app.week().portions.chilli, 7);
});
test('only a few planned weeks are kept, and nothing asks about the old ones', async () => {
  const weeks = {}; for (let i = 1; i <= 12; i++) weeks[plus(THIS, -7 * i)] = i === 3 ? { ...week('chilli'), portions: {}, grid: null } : week('chilli'); weeks[THIS] = week('bolognese');
  const app = await openApp({ at: NOW, state: saved(weeks) }); const last = plus(THIS, -7);
  assert.deepEqual(Object.keys(app.S.weeks).sort(), [6, 5, 4, 2, 1, 0, -1].map((n) => plus(THIS, -7 * n)), 'last week, this week, next week, and the four planned ones before them');
  assert.deepEqual(app.run('checkinWeeks()'), [last]); assert.deepEqual(app.run('spendSeries().map((p) => p.key)'), [last, THIS]);
});
