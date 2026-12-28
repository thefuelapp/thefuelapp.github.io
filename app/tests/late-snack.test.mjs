// Add a snack and you get one for each day still to come, not seven whatever day it is.
// The buttons live in app.js, run here with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', NEXT = '2027-01-04', POT = 'snack_skyr_pot', on = Array(7).fill(true);
const saved = (more = {}) => ({ activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: { grid: Array.from({ length: 7 }, () => ({ breakfast: 'eggs_toast', lunch: null, dinner: 'chilli' })), portions: { eggs_toast: 7, chilli: 7 }, cookDay: 6, days: [...on], ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], ...more } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } });
const day = (n) => `${new Date(Date.parse(MON) + n * 864e5).toISOString().slice(0, 10)}T12:00`;
const PROTEIN = async () => { const app = await openApp({ at: day(0), state: saved() }); return app.run(`metaFor(recById('${POT}')).pp`); };

test('one for every day left this week, seven for next week, and Shop buys that many', async () => {
  for (const [d, n] of [[0, 7], [1, 6], [5, 2], [6, 1]]) { const app = await openApp({ at: day(d), state: saved() }); app.press('snack-add', { id: POT }); assert.equal(app.week().snacks[POT], n, `day ${d}`); assert.equal(app.run('shopTotals(W()).counts')[POT], n); }
  const off = await openApp({ at: day(3), state: saved({ days: on.map((_, i) => i !== 5) }) }); off.press('snack-add', { id: POT }); assert.equal(off.week().snacks[POT], 3, 'none for a skipped day');
  const next = await openApp({ at: day(5), state: saved() }); next.press('week', { week: NEXT }); next.press('snack-add', { id: POT }); assert.equal(next.S.weeks[NEXT].snacks[POT], 7);
});
test('one a day counts as one a day, whenever it was added', async () => {
  const pp = await PROTEIN(); for (const d of [0, 1, 5, 6]) { const app = await openApp({ at: day(d), state: saved() }); app.press('snack-add', { id: POT }); assert.equal(app.run('snackExtra(W()).protein').toFixed(2), pp.toFixed(2), `added on day ${d}`); }
  for (const [n, a] of [[7, 1], [14, 2]]) { const app = await openApp({ at: day(5), state: saved({ snacks: { [POT]: n } }) }); assert.equal(app.run('snackExtra(W()).protein').toFixed(2), (pp * a).toFixed(2), `${n} added on Monday, seen on Saturday`); }
});
