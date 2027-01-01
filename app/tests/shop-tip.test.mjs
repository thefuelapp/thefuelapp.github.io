// The first-visit tip on Shop says what the big number is: the food for the week. Cupboard basics are priced on their own line under it, so it is not the till.
// Shop is drawn in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NOON = '2026-12-28T12:00', grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? 'soy_honey_chicken' : 'bacon_chicken_ranch_pasta', dinner: null }));
const state = (tab) => ({ activeWeek: MON, monFirst: true, tab, tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const list = (app) => app.run('shopTotals(W())').chosen, line = (app, id) => list(app).lines.find((l) => l.id === id);

test('the tip agrees with the number it is about', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }), c = list(app), big = app.run('renderShop()').match(/class="bigtotal">£([\d.]+)/)[1]; assert.equal(+big, c.weekly); assert.ok(c.comparable > c.weekly + 5, 'the till is more: basics are on top');
  const tip = app.run("tipCard('shop')"); assert.match(tip, /How Shop works/); assert.match(tip, /big number is <b>the week's food<\/b>/); assert.doesNotMatch(tip, /at the till/);
});
