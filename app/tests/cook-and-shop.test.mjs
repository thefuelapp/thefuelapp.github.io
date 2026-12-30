// Cook and Shop are about the same meals: the ones still to come. Once a planned day had gone, Shop bought for the days left and Cook still asked for the whole week.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const E = 'eggs_toast', T = 'tuna_pasta', B = 'bacon_chicken_ranch_pasta', F = 'egg_fried_rice', H = 'soy_honey_chicken', R = 'sundried_tomato_chicken_rice', MON = '2026-12-28';
const GRID = [[E, T, B], [E, F, H], [E, B, R], [E, H, B], [E, R, H], [E, T, R], [E, F, T]].map(([breakfast, lunch, dinner]) => ({ breakfast, lunch, dinner }));
const saved = (more = {}) => { const grid = JSON.parse(JSON.stringify(GRID)); return { activeWeek: MON, monFirst: true, tab: 'cook', tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: { snack_shake: 3, snack_boiled_eggs: 2 }, overflow: [], ...more } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } }; };
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every day of the week, Cook cooks exactly what Shop buys', async () => {
  for (let d = 0; d < 7; d++) for (const fresh of [{}, { '4-lunch': true, '0-lunch': true }]) {
    const app = await openApp({ at: `${new Date(Date.parse(MON) + d * 864e5).toISOString().slice(0, 10)}T12:00`, state: saved({ fresh, cookDay: Math.min(d, 6) }) }), cook = {};
    const { rs, fresh: made } = app.run('cookData(W())'); for (const x of [...rs.list, ...made]) cook[x.recipe.id] = (cook[x.recipe.id] || 0) + x.portions;
    assert.deepEqual(cook, app.run('({ ...shopTotals(W()).counts })'), `day ${d}`);
  }
});
test('the recipe page, its tubs and the cooking steps say the same number', async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: saved({ cookDay: 1 }) }); app.press('cook-view', { id: T }); const page = plain(app.page.view.innerHTML);
  assert.match(page, /2 portions 25 minutes 2 tubs/); assert.match(page, /Get out, for 2/); assert.doesNotMatch(page, /Mon\b/); app.press('cm-open', { id: T }); assert.match(plain(app.page.cookmode.innerHTML), /2 portions/);
});
test('cooking past midnight does not change the amounts half way through', async () => {
  const s = saved({ cookDay: 0 }); Object.assign(s.weeks[MON].grid[0], { lunch: B, dinner: T }); const app = await openApp({ at: '2026-12-28T23:50', state: s }); app.press('cm-open', { id: T }); assert.match(plain(app.page.cookmode.innerHTML), /3 portions/);
  app.clock('2026-12-29T00:10'); app.press('cm-next'); assert.match(plain(app.page.cookmode.innerHTML), /3 portions/); app.press('cm-close'); app.press('cm-open', { id: T }); assert.match(plain(app.page.cookmode.innerHTML), /2 portions/);
});
test('Home counts the same meals, and a week that was cooked stays done to its last day', async () => {
  const cooked = Object.fromEntries([T, B, F, H, R, 'snack_boiled_eggs'].map((id) => [id, true])), s = saved({ cooked, snacks: {} }); s.weeks[MON].grid[6] = { breakfast: E, lunch: 'out', dinner: 'out' };
  const app = await openApp({ at: '2027-01-03T12:00', state: s }); assert.equal(app.run('cookedAll(W())'), true); app.press('go-tab', { to: 'home' }); assert.match(plain(app.page.view.innerHTML), /On the menu .*×1 Eggs on toast/); assert.doesNotMatch(plain(app.page.view.innerHTML), /Tuna pasta/);
});
