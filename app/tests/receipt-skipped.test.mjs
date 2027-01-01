// The budget is judged on the week's food, never on the one-off cupboard basics. Home and Shop do that all week, so a check-in with no new receipt has to as well: the January Challenge and the budget post read what it saves.
// The check-in lives in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs) and its own buttons are pressed.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js'; import { lastShop } from '../community.js';
const MON = '2026-12-28', SUN = '2027-01-03T19:00', A = 'soy_honey_chicken', B = 'bacon_chicken_ranch_pasta';
const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? A : B, dinner: i % 2 ? B : A }));
const saved = () => ({ activeWeek: MON, monFirst: true, tab: 'shop', tubs: {}, weeks: { [MON]: { grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, budget: 25, kcalTarget: 2600, proteinTarget: 160, weight: 80, goal: 'build', avoid: [], allergens: [] } });
const monday = async () => { const app = await openApp({ at: '2026-12-28T12:00', state: saved() }), c = app.run('shopTotals(W())').chosen; assert.ok(c.weekly < 25 && c.comparable > 25, 'food under the budget, food and basics over it'); return { app, food: c.weekly, all: c.comparable, lines: c.lines }; };
const checkIn = (app, receipt) => { app.clock(SUN); app.press('checkin-start', { week: MON }); app.press('checkin-next'); if (receipt === 'skip') app.press('checkin-skip-till'); else { app.fill('ci-till', receipt ?? app.run('CI').till ?? ''); app.press('checkin-next'); } app.press('checkin-plan'); return app.S.spendLog[MON]; };

test('Skip, no receipt: the food is what counts against the budget, as it did all week', async () => {
  const { app, food, all } = await monday(), log = checkIn(app, 'skip'); assert.equal(log.total, all, 'Money still has the whole shop'); assert.equal(log.weekly, food); assert.equal(lastShop(app.S.spendLog).spend, food);
});
test('Next with the box left empty is the same as skipping', async () => { const { app, food } = await monday(); assert.equal(checkIn(app).weekly, food); });
test('a shop ticked off first, with its own total left in the box, is still judged on the food', async () => {
  const { app, food, all, lines } = await monday(); for (const l of lines) app.run('onChange')({ target: { dataset: { tick: `aldi:${l.id}`, what: l.id }, checked: true, closest: () => null } }); assert.equal(app.S.spendLog[MON].weekly, food);
  const log = checkIn(app); assert.equal(log.total, all); assert.equal(log.weekly, food);
});
test('a receipt typed in is what was paid', async () => { const { app } = await monday(), log = checkIn(app, 31.2); assert.equal(log.total, 31.2); assert.equal(log.weekly, 31.2); });
