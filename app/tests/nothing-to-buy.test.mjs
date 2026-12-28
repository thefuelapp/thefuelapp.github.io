// A week with nothing to buy (freezer tubs only, or everything already in Pantry) has no shop left to do, so Home does not send you to an empty list for ever.
// Home, Shop and Cook are drawn in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NOON = '2026-12-28T12:00', grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? 'soy_honey_chicken' : 'bacon_chicken_ranch_pasta', dinner: null }));
const state = (tab) => ({ activeWeek: MON, monFirst: true, tab, tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const list = (app) => app.run('shopTotals(W())').chosen, line = (app, id) => list(app).lines.find((l) => l.id === id);
const week = (cells) => { const s = state('home'), w = s.weeks[MON]; w.grid = w.grid.map(() => ({ breakfast: null, lunch: null, dinner: null })); for (const [d, v] of cells) w.grid[d].dinner = v; w.portions = gridCounts(w.grid); s.tubs = { soy_honey_chicken: 3 }; return s; };
const home = (app) => { const h = app.run('homeTop(W())'); return { done: [...h.matchAll(/<button class="done"[^>]*>(\w+)/g)].map((m) => m[1]), next: (h.match(/class="nextrow".*?<b>(.*?)<\/b>/) || [])[1] }; };

test('only freezer tubs: nothing to shop for or cook, and each page says so', async () => {
  const app = await openApp({ at: NOON, state: week([[1, 'tub:soy_honey_chicken'], [2, 'tub:soy_honey_chicken']]) }); assert.deepEqual(home(app), { done: ['Plan', 'Shop', 'Cook'], next: 'Plan next week' });
  for (const f of ['renderShop()', 'renderCook()']) { assert.match(app.run(f), /out of the freezer/); assert.doesNotMatch(app.run(f), /Nothing to (buy|cook) yet/); }
});
test('everything in Pantry: the shop is done and the cook is next', async () => {
  const app = await openApp({ at: NOON, state: state('home') }); for (const id of Object.keys(app.run('shopTotals(W())').needs)) app.week().pantry[id] = true; assert.deepEqual(home(app).done, ['Plan', 'Shop']); assert.match(home(app).next, /^Cook /);
});
test('a tub and a meal, or one thing to buy: still a shop to do', async () => {
  const app = await openApp({ at: NOON, state: week([[1, 'tub:soy_honey_chicken'], [2, 'bacon_chicken_ranch_pasta']]) }); assert.deepEqual(home(app).done, ['Plan']); assert.match(home(app).next, /^Shop at /);
  const b = await openApp({ at: NOON, state: week([[1, 'tub:soy_honey_chicken']]) }); b.week().extras = [{ id: 'milk', qty: 2000 }]; assert.deepEqual(home(b).done, ['Plan', 'Cook']); assert.match(home(b).next, /^Shop at /);
});
test('one meal out and nothing else planned is not a week that is sorted', async () => { const app = await openApp({ at: NOON, state: week([[4, 'out']]) }); assert.deepEqual(home(app).done, ['Plan']); });
