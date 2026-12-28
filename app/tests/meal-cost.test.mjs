// "A meal costs" is what the meals cost: loo roll and other extras are in the shop's total, not in the price of a meal.
// Home and Shop are drawn in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NOON = '2026-12-28T12:00', grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? 'soy_honey_chicken' : 'bacon_chicken_ranch_pasta', dinner: null }));
const state = (tab) => ({ activeWeek: MON, monFirst: true, tab, tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const list = (app) => app.run('shopTotals(W())').chosen, line = (app, id) => list(app).lines.find((l) => l.id === id);
const LOO = { id: 'custom_loo_roll', name: 'Loo roll', unit: 'each', protein: 0, kcal: 0, category: 'cupboard', packs: [{ shop: 'any', name: 'Loo roll', size: 1, price: 4.5 }] };
const meal = (app) => ['renderHome()', 'renderShop()'].map((f) => app.run(f).match(/A meal costs<\/(?:span|small)><b>£([\d.]+)/)?.[1]);

test('adding loo roll, or more chicken, leaves the price of a meal alone', async () => {
  const s = state('shop'); s.customIngredients = [LOO]; const app = await openApp({ at: NOON, state: s }), was = meal(app), total = list(app).weekly; assert.ok(was[0] > 0); assert.equal(was[0], was[1], 'Home and Shop say the same');
  app.week().extras = [{ id: LOO.id, qty: 1 }]; assert.deepEqual(meal(app), was); assert.equal(list(app).weekly.toFixed(2), (total + 4.5).toFixed(2), 'the shop still counts it');
  app.S.extras = [{ id: 'chicken_breast', qty: 3000 }]; assert.deepEqual(meal(app), was); assert.ok(list(app).weekly > total + 5);
});
test('with only extras and no meals there is no price of a meal', async () => {
  const s = state('shop'); s.customIngredients = [LOO]; s.extras = [{ id: LOO.id, qty: 1 }]; const w = s.weeks[MON]; w.grid = w.grid.map(() => ({ breakfast: null, lunch: null, dinner: null })); w.portions = {}; const app = await openApp({ at: NOON, state: s }); assert.equal(meal(app)[1], undefined); assert.equal(list(app).weekly, 4.5);
});
