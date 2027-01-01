// "Plan my week for me" with one day left: on the free iPhone version next week is locked, so that one day is planned. It used to jump to the locked week, jump
// back, and say "No meals". autoplan.js is tested directly; the button lives in app.js, run here with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import * as P from '../planner.js'; import { planWeek } from '../autoplan.js'; import fs from 'node:fs';
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url))), list = (x) => (Array.isArray(x) ? x : Object.values(x).find(Array.isArray));
const MON = '2026-12-28', NEXT = '2027-01-04', FREE = { iapWanted: () => true, storePremium: () => null };
const saved = (on) => ({ activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: { grid: null, portions: {}, cookDay: 6, days: Array.from({ length: 7 }, (_, i) => on.includes(i)), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const plan = async (o) => { const app = await openApp({ at: '2026-12-29T12:00', ...o }); app.press('autoplan', { seed: '1' }); await new Promise((r) => setTimeout(r, 120)); return app; };

test('one day can be planned: a breakfast and a different lunch and dinner', () => {
  const pool = list(read('recipes.json')).filter((r) => r.core && !r.slots.includes('snack')), days = [false, false, false, true, false, false, false];
  const r = planWeek({ P, ING: list(read('ingredients.json')), pool, days, cookDay: 3, kcal: 2850, protein: 160, budget: 50 }); assert.ok(r);
  const { grid } = P.autoLayout(r.portions, pool, 3, days), d = grid[3]; assert.ok(d.breakfast && d.lunch && d.dinner); assert.notEqual(d.lunch, d.dinner);
});
test('free, with only Thursday switched on: Thursday is planned and next week is left alone', async () => {
  const app = await plan({ state: saved([3]), swap: FREE }); assert.equal(app.run('isLocked()'), true); assert.equal(app.S.activeWeek, MON);
  const d = app.week().grid[3]; assert.ok(d.breakfast && d.lunch && d.dinner); assert.match(app.page['sheet-inner'].innerHTML, /Three meals/); assert.deepEqual(app.S.weeks[NEXT].portions, {});
});
test('free, with no day left on: it says why, and nothing changes', async () => {
  const app = await plan({ state: saved([0]), swap: FREE }); assert.equal(app.S.activeWeek, MON); assert.match(app.hint(), /skipped/); assert.deepEqual(app.S.weeks[NEXT].portions, {}); assert.deepEqual(app.week().portions, {});
});
test('when next week is open, one day left still means next week, as before', async () => {
  const app = await plan({ state: saved([3]) }); assert.equal(app.S.activeWeek, NEXT); assert.ok(Object.keys(app.week().portions).length);
});
