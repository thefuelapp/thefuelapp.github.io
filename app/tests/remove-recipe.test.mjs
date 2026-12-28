// "Remove from my recipes" also takes the meal out of the plan. It did that in one tap, and only said "Removed from your recipes".
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const T = 'tuna_pasta', B = 'bolognese', N = 'snack_shake', MON = '2026-12-28', NEXT = '2027-01-04';
const wk = (dinner, snacks = {}) => { const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: null, dinner: i < 3 ? dinner : null })); return { grid, portions: gridCounts(grid), snacks, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, overflow: [] }; };
const open = () => openApp({ at: `${MON}T12:00`, state: { activeWeek: MON, monFirst: true, tab: 'recipes', tubs: {}, library: [T, B, N, 'egg_fried_rice'], weeks: { [MON]: wk(T, { [N]: 2 }), [NEXT]: wk(T) }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } } });
const planned = (app) => [MON, NEXT].map((k) => app.S.weeks[k].portions[T] || 0);

test('a planned recipe asks first and says what goes with it; Cancel changes nothing', async () => {
  const app = await open(); app.press('lib-remove', { id: T }); assert.deepEqual(planned(app), [3, 3]); assert.ok(app.S.library.includes(T));
  assert.match(app.page['sheet-inner'].innerHTML, /Tuna pasta.*3 this week.*3 next week/s); await app.answer(0); assert.deepEqual(planned(app), [3, 3]); assert.ok(app.S.library.includes(T));
});
test('yes takes it out of the list and the plan, as before', async () => { const app = await open(); app.press('lib-remove', { id: T }); await app.answer(1); assert.deepEqual(planned(app), [0, 0]); assert.ok(!app.S.library.includes(T)); });
test('a planned snack asks too', async () => { const app = await open(); app.press('lib-remove', { id: N }); assert.equal(app.S.weeks[MON].snacks[N], 2); assert.match(app.page['sheet-inner'].innerHTML, /2 this week/); });
test('a recipe that is not planned goes in one tap, with no question', async () => { const app = await open(); app.press('lib-remove', { id: 'egg_fried_rice' }); assert.ok(!app.S.library.includes('egg_fried_rice')); assert.deepEqual(planned(app), [3, 3]); });
