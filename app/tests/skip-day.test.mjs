// Changing a plan that is already under way: days that have gone never change, a skipped day takes out its own meals and brings them back, and a new meal
// only fills free slots from today on. The buttons live in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const E = 'eggs_toast', T = 'tuna_pasta', B = 'bacon_chicken_ranch_pasta', F = 'egg_fried_rice', H = 'soy_honey_chicken', R = 'sundried_tomato_chicken_rice', MON = '2026-12-28';
const GRID = [[E, T, B], [E, F, H], [E, B, R], [E, H, B], [E, R, H], [E, T, R], [E, F, T]].map(([breakfast, lunch, dinner]) => ({ breakfast, lunch, dinner }));
const THU = '2026-12-31T12:00', WED = '2026-12-30T12:00', copy = (x) => JSON.parse(JSON.stringify(x));
function saved(change = () => {}) { const grid = copy(GRID), w = { grid, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] }, s = { activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: w }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } }; change(w, s); w.portions = gridCounts(w.grid); return s; }
const buys = (app) => app.run('shopTotals(W()).counts'), toCome = (w, from) => gridCounts(w.grid.slice(from)); // what Shop buys, and what the week still has in it
const differs = (a, b) => a.flatMap((d, i) => (JSON.stringify(d) === JSON.stringify(b[i]) ? [] : [i]));

test('skipping a day takes out that day and nothing else, and putting it back brings its own meals back', async () => {
  const app = await openApp({ at: THU, state: saved((w) => { w.fresh['5-dinner'] = true; }) }), w = app.week();
  app.press('dayx', { day: '5' });
  assert.deepEqual(differs(w.grid, GRID), [5], 'only Saturday changes'); assert.deepEqual(w.grid[5], { breakfast: null, lunch: null, dinner: null });
  assert.deepEqual(w.portions, { [E]: 6, [T]: 2, [B]: 3, [F]: 2, [H]: 3, [R]: 2 }); assert.deepEqual(w.fresh, {}); assert.deepEqual(buys(app), toCome(w, 3), 'Shop buys what is left');
  app.press('dayx', { day: '5' });
  assert.deepEqual(w.grid, GRID); assert.deepEqual(w.portions, gridCounts(GRID)); assert.deepEqual(w.fresh, { '5-dinner': true });
});
test('a freezer tub on a skipped day goes back in the freezer, and comes out again with the day', async () => {
  const app = await openApp({ at: THU, state: saved((w) => { w.grid[5].dinner = 'tub:chilli'; w.grid[5].lunch = 'out'; }) }), was = copy(app.week().grid);
  app.press('dayx', { day: '5' }); assert.equal(app.S.tubs.chilli, 1); app.press('dayx', { day: '5' }); assert.equal(app.S.tubs.chilli, 0); assert.deepEqual(app.week().grid, was);
  app.press('dayx', { day: '5' }); app.S.tubs = {}; app.press('dayx', { day: '5' }); assert.equal(app.week().grid[5].dinner, null, 'eaten since: the slot is free');
});
test('a meal put on the "do not eat" list since does not come back with the day', async () => {
  const app = await openApp({ at: THU, state: saved() }); app.press('dayx', { day: '5' }); app.S.settings.avoid.push('fish'); app.press('dayx', { day: '5' });
  assert.deepEqual(app.week().grid[5], { breakfast: E, lunch: null, dinner: R });
});
test('midweek, a new meal takes the free slots from today on and moves nothing', async () => {
  const app = await openApp({ at: WED, state: saved((w) => { w.grid[0].dinner = null; w.grid[4].dinner = null; }) }), w = app.week(), was = copy(w.grid);
  app.press('pick-add', { id: 'fajitas' });
  assert.deepEqual(differs(w.grid, was), [4]); assert.equal(w.grid[4].dinner, 'fajitas'); assert.equal(w.portions.fajitas, 1, 'Monday has a gap too, but Monday has gone'); assert.deepEqual(buys(app), toCome(w, 2));
  const full = copy(w); app.press('inc', { id: 'fajitas' }); assert.deepEqual(w, full); app.press('pick-add', { id: 'chilli' }); assert.deepEqual(w, full); assert.match(app.hint(), /full/);
});
test('midweek, one fewer comes out of the days to come, never out of a day that has gone', async () => {
  const app = await openApp({ at: WED, state: saved() }), w = app.week();
  app.press('dec', { id: H }); assert.deepEqual(differs(w.grid, GRID), [4]); assert.equal(w.grid[4].dinner, null); app.press('dec', { id: H }); assert.deepEqual(differs(w.grid, GRID), [3, 4]);
  const was = copy(w); app.press('dec', { id: H }); assert.deepEqual(w, was, 'only Tuesday’s is left'); assert.match(app.hint(), /gone/);
});
test('midweek, a new cook day, Re-arrange and a new plan leave the days that have gone alone', async () => {
  for (const act of [(a) => a.press('cookday', { day: '3' }), (a) => a.press('relayout'), async (a) => { a.press('autoplan', { seed: '2' }); await new Promise((r) => setTimeout(r, 80)); }]) {
    const app = await openApp({ at: THU, state: saved(), swap: { planWeek: () => ({ ok: true, portions: { skyr_bowl: 4, bolognese: 4, chilli: 4 } }) } }), w = app.week(); await act(app);
    assert.deepEqual(w.grid.slice(0, 3), GRID.slice(0, 3)); assert.ok(w.grid.slice(3).every((d) => d.breakfast && d.lunch && d.dinner), 'no holes from today on'); assert.deepEqual(w.portions, gridCounts(w.grid)); assert.deepEqual(buys(app), toCome(w, 3));
  }
});
test('Clear week still clears the whole week', async () => {
  const app = await openApp({ at: THU, state: saved() }); app.press('dayx', { day: '5' }); app.press('clear-week'); await app.answer(1); assert.deepEqual(app.week().portions, {}); assert.deepEqual(gridCounts(app.week().grid), {});
  app.press('dayx', { day: '5' }); assert.deepEqual(app.week().grid[5], { breakfast: null, lunch: null, dinner: null }, 'a cleared meal does not come back with the day');
});
