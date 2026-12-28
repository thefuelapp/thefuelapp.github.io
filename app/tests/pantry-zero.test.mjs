// In Pantry, an amount of 0 means there is none, so the food goes back on the shopping list. An empty box still means plenty, as it says.
// The row lives in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs); the row here finds its own tick box, as the real one does.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NOON = '2026-12-28T12:00', grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? 'soy_honey_chicken' : 'bacon_chicken_ranch_pasta', dinner: null }));
const state = (tab) => ({ activeWeek: MON, monFirst: true, tab, tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const list = (app) => app.run('shopTotals(W())').chosen, line = (app, id) => list(app).lines.find((l) => l.id === id);
const row = (app, id) => { const tick = { dataset: { pantry: id }, checked: true, closest: () => null }; return { tick, type: (value) => app.run('onChange')({ target: { dataset: { pantryQty: id }, value, closest: (sel) => (sel === '.prow' ? { querySelector: () => tick } : null) } }) }; };

test('0 in Pantry unticks the food and puts it back on the list', async () => {
  for (const none of ['0', '0.0', '-5']) { const app = await openApp({ at: NOON, state: state('pantry') }), want = list(app).comparable, r = row(app, 'chicken_breast'); app.run('onChange')({ target: r.tick }); assert.equal(line(app, 'chicken_breast'), undefined);
    r.type(none); assert.equal(app.week().pantry.chicken_breast, undefined, none); assert.equal(r.tick.checked, false); assert.ok(line(app, 'chicken_breast')); assert.equal(list(app).comparable, want); }
});
test('an amount still comes off, and an empty box is still plenty', async () => {
  const app = await openApp({ at: NOON, state: state('pantry') }), need = line(app, 'chicken_breast').need, r = row(app, 'chicken_breast'); app.run('onChange')({ target: r.tick });
  r.type('300'); assert.equal(line(app, 'chicken_breast').need, Math.round((need - 300) * 10) / 10); r.type(''); assert.equal(app.week().pantry.chicken_breast, true); assert.equal(line(app, 'chicken_breast'), undefined);
});
