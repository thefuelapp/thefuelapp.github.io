// Settings → Money and Home must agree on whether a week was on budget. The budget is for the week's food; the one-off cupboard basics are in the total but not judged.
// moneyCard lives in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs) and its own tick boxes are ticked.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', A = 'soy_honey_chicken', B = 'bacon_chicken_ranch_pasta';
const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? A : B, dinner: i % 2 ? B : A }));
const shopped = async (budget) => { const app = await openApp({ at: '2026-12-28T12:00', state: { activeWeek: MON, monFirst: true, tab: 'shop', tubs: {}, weeks: { [MON]: { grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, budget, kcalTarget: 2600, proteinTarget: 160, weight: 80, goal: 'build', avoid: [], allergens: [] } } });
  const c = app.run('shopTotals(W())').chosen; for (const l of c.lines) app.run('onChange')({ target: { dataset: { tick: `aldi:${l.id}`, what: l.id }, checked: true, closest: () => null } }); assert.ok(app.S.spendLog[MON].total > 0); return { app, c }; };
const onBudget = (html) => html.match(/<b>(\d+)<span>\/(\d+)<\/span><\/b><span>weeks on budget/).slice(1).join('/'), red = (html) => /class="cost over"/.test(html);

test('food under the budget and basics on top: the week is on budget, and the whole total is still shown', async () => {
  const { app, c } = await shopped(25); assert.ok(c.weekly < 25 && c.comparable > 25, 'food under, food and basics over'); const html = app.run('moneyCard()');
  assert.equal(onBudget(html), '1/1'); assert.ok(!red(html), 'not in red'); assert.ok(html.includes(`£${c.comparable.toFixed(2)}`));
});
test('food over the budget is still over', async () => { const { app, c } = await shopped(15); assert.ok(c.weekly > 15); const html = app.run('moneyCard()'); assert.equal(onBudget(html), '0/1'); assert.ok(red(html)); });
test('a week logged before the food was kept apart is judged on its total', async () => { const { app } = await shopped(25); app.S.spendLog = { [MON]: { shop: 'aldi', total: 31, budget: 25 } }; assert.equal(onBudget(app.run('moneyCard()')), '0/1'); });
