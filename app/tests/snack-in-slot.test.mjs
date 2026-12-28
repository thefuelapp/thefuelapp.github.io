// A snack picked for a breakfast, lunch or dinner slot (a shake for lunch) stays where it was put. The layout only knew three kinds of meal, so it threw,
// and the week's buttons did nothing until the snack was swapped out. The buttons live in app.js, run here with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { autoLayout, gridCounts } from '../planner.js';
const E = 'eggs_toast', T = 'tuna_pasta', C = 'chilli', SHAKE = 'snack_shake', MON = '2026-12-28';
const saved = (change = () => {}) => { const w = { grid: Array.from({ length: 7 }, () => ({ breakfast: E, lunch: T, dinner: C })), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] }; change(w); w.portions = gridCounts(w.grid); return { activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: w }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } }; };
const ACTS = { 'one fewer': (a) => a.press('dec', { id: T }), 'skip a day': (a) => a.press('dayx', { day: '5' }), 'cook day': (a) => a.press('cookday', { day: '1' }), 're-arrange': (a) => a.press('relayout') };

for (const [when, at] of [['before the week starts', '2026-12-28T08:00'], ['midweek', '2026-12-30T12:00']]) test(`a shake picked for Friday lunch stays there whatever is changed next, ${when}`, async () => {
  for (const [name, act] of Object.entries(ACTS)) {
    const app = await openApp({ at, state: saved((w) => { w.grid[4].lunch = null; }) }); app.press('cell', { day: '4', slot: 'lunch' }); app.fill('cell-pick', SHAKE); app.press('cell-set', { day: '4', slot: 'lunch' });
    const w = app.week(); assert.equal(w.grid[4].lunch, SHAKE); act(app);
    assert.equal(w.grid[4].lunch, SHAKE, name); assert.equal(w.portions[SHAKE], 1, name); assert.deepEqual(w.portions, gridCounts(w.grid), name); assert.equal(app.run('shopTotals(W()).counts')[SHAKE], 1, 'and Shop buys it');
  }
});
test('a week saved with a shake in a slot works again as soon as the app is opened', async () => {
  const app = await openApp({ at: '2026-12-28T08:00', state: saved((w) => { w.grid[1].lunch = SHAKE; }) }), w = app.week();
  app.press('dec', { id: C }); assert.equal(w.portions[C], 6); assert.equal(w.grid[1].lunch, SHAKE); app.press('dec', { id: SHAKE }); assert.equal(w.portions[SHAKE], undefined); assert.notEqual(w.grid[1].lunch, SHAKE);
});
test('a snack with no slot of its own is left over, not an error', () => {
  const rec = [{ id: 'm', slots: ['lunch', 'dinner'], fridgeDays: 3, cookMinutes: 10 }, { id: 's', slots: ['snack'], fridgeDays: 3, cookMinutes: 0 }], { grid, overflow } = autoLayout({ m: 2, s: 1 }, rec);
  assert.deepEqual(gridCounts(grid), { m: 2 }); assert.deepEqual(overflow, [{ id: 's', unplaced: 1 }]);
});
