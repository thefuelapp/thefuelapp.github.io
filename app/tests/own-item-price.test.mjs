// Your own item added again at a new price costs the new price.
// The questions live in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs) and they are answered.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NOON = '2026-12-28T12:00', grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? 'soy_honey_chicken' : 'bacon_chicken_ranch_pasta', dinner: null }));
const state = (tab) => ({ activeWeek: MON, monFirst: true, tab, tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } });
const list = (app) => app.run('shopTotals(W())').chosen, line = (app, id) => list(app).lines.find((l) => l.id === id);
/** "Add something to this shop", answered on the app's own sheets: the numbers it asks for (price first for an own item, then how many), then which weeks */
async function add(app, what, answers, scope = 'week') {
  const form = {}, sheet = app.page['sheet-inner'], turn = () => new Promise((r) => setTimeout(r, 0)); sheet.querySelector = () => form; app.fill('ask-num-v', '');
  app.press(what.id ? 'extra-pick' : 'extra-custom', what); for (const v of answers) { await turn(); app.fill('ask-num-v', v); form.onsubmit({ preventDefault() {}, stopPropagation() {} }); } await turn(); await app.answer(scope); await turn();
}
const extrasCard = (app) => (app.run('renderShop()').match(/<h2>Extras<\/h2><div class="card">(.*?)<\/div><\/div>|<h2>Extras<\/h2>.*/s) || [''])[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('added again at a new price: that is what it costs, on the list and in the total', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }), id = 'custom_loo_roll', before = list(app).comparable; await add(app, { name: 'Loo roll' }, ['4.50', '1']); assert.equal(line(app, id).cost, 4.5);
  app.press('extra-remove', { id, scope: 'week' }); await add(app, { name: 'loo roll' }, ['6', '2']); assert.equal(line(app, id).cost, 12); assert.equal(list(app).comparable.toFixed(2), (before + 12).toFixed(2)); assert.equal(app.S.customIngredients.length, 1);
});
test('an own food from the recipe page, sold by weight, is not given a price for one', async () => {
  const s = state('shop'); s.customIngredients = [{ id: 'custom_oats', name: 'Oats', unit: 'g', protein: 10, category: 'carb', store: 'cupboard', packs: [{ shop: 'any', name: 'Oats', size: 1000, price: 1.2 }] }]; const app = await openApp({ at: NOON, state: s });
  await add(app, { name: 'Oats' }, ['3', '500']); assert.equal(line(app, 'custom_oats').cost, 1.2);
});
