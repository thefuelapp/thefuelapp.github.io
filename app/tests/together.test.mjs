// Places where two fixes meet: each was right alone, and these hold them together. The real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NEXT = '2027-01-04', A = 'soy_honey_chicken', B = 'bacon_chicken_ranch_pasta';
const state = (more = {}) => { const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? A : B, dinner: i % 2 ? B : A })), wk = () => ({ grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' });
  return { activeWeek: MON, thisMon: MON, nextMon: NEXT, monFirst: true, tab: 'home', tubs: {}, owner: 'me', updatedAt: '2026-12-28T08:00:00.000Z', planEdit: '2026-12-28T08:00:00.000Z', weeks: { [MON]: wk(), [NEXT]: wk() }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 }, ...more }; };
const tick = (app, k, checked = true) => app.run('onChange')({ target: { dataset: { tick: k, what: k }, checked, closest: () => null } });
const lookRound = (app) => { for (const week of [MON, NEXT, MON]) { app.press('week', { week }); for (const to of ['home', 'plan', 'shop', 'cook', 'more', 'recipes', 'pantry', 'settings', 'lockin', 'home']) app.press('go-tab', { to }); } };
const stamps = (app) => [app.S.updatedAt, app.S.planEdit];

// Two phones, one plan: a copy of the plan is only newer when the person changed something. Basics follow this week's ticks into next week by themselves, whenever next week is priced.
test('looking round after ticking a basic does not count as changing the plan', async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: state() }); app.press('go-tab', { to: 'shop' }); const l = app.run('shopTotals(W())').chosen.lines.find((x) => app.run('ingById')(x.id).staple);
  tick(app, `aldi:${l.id}`); const was = stamps(app); assert.ok(was[0] > '2026-12-28T08:00'); assert.equal(was[1], '2026-12-28T08:00:00.000Z', 'a tick is not a change to the plan');
  lookRound(app); assert.equal(app.S.weeks[NEXT].pantry[l.id], true); assert.deepEqual(stamps(app), was);
});
test('opening the app, looking round, coming back and a new Monday are not changes', async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: state() }), was = stamps(app); assert.equal(was[0], '2026-12-28T08:00:00.000Z'); lookRound(app); assert.deepEqual(stamps(app), was);
  app.back(); lookRound(app); assert.deepEqual(stamps(app), was); app.clock('2027-01-04T08:00'); app.back(); assert.equal(app.S.thisMon, NEXT); lookRound(app); assert.deepEqual(stamps(app), was);
});
