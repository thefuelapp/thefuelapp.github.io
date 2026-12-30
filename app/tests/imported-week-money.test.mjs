// A finished shop is money already spent, so copying a mate's week over that week must not take it out of Settings → Money.
// putSharedWeek lives in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs) and its own tick boxes are ticked.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', A = 'soy_honey_chicken', B = 'bacon_chicken_ranch_pasta', C = 'tuna_pasta';
const week = (x, y) => Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? x : y, dinner: i % 2 ? y : x })), grid = week(A, B), mates = week(C, B);
const saved = () => ({ activeWeek: MON, monFirst: true, tab: 'shop', tubs: {}, library: [A, B], weeks: { [MON]: { grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, budget: 60, kcalTarget: 2600, proteinTarget: 160, weight: 80, goal: 'build', avoid: [], allergens: [] } });
const lines = (app) => app.run('shopTotals(W())').chosen.lines, tick = (app, id) => app.run('onChange')({ target: { dataset: { tick: `aldi:${id}`, what: id }, checked: true, closest: () => null } });
const copyIn = (app) => app.run('putSharedWeek')(MON, { portions: gridCounts(mates), grid: structuredClone(mates), days: Array(7).fill(true), cookDay: 6, snacks: {}, recipes: [], foods: [], dropped: 0 }, 'This week');

test('a shop already paid for stays in Money when a shared week replaces that week', async () => {
  const app = await openApp({ at: '2026-12-30T12:00', state: saved() }); for (const l of lines(app)) tick(app, l.id);
  const paid = structuredClone(app.S.spendLog[MON]); assert.ok(paid.total > 0); copyIn(app);
  assert.ok(app.week().portions[C] > 0, 'the shared week is in'); assert.ok(!app.week().done, 'and its own list is still to buy');
  assert.deepEqual(app.S.spendLog[MON], paid); assert.match(app.run('moneyCard()'), new RegExp(`£${paid.total.toFixed(2)}`));
  tick(app, lines(app)[0].id); assert.deepEqual(app.S.spendLog[MON], paid, 'starting on the new list changes nothing');
});
