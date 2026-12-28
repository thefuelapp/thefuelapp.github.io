// Asking for more of something ticked in Pantry puts it on the shopping list. The tick still covers what the meals need, and a tick made afterwards still takes the extra off.
// The shop lives in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs) and its own questions are answered.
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

test('1 kg more rice, with rice ticked in Pantry, is on the list and in the price', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }); app.week().pantry.basmati = true; const before = list(app).comparable; assert.equal(line(app, 'basmati'), undefined);
  await add(app, { id: 'basmati' }, ['1000']); assert.equal(line(app, 'basmati')?.need, 1000, 'the meals are still covered by the tick'); assert.equal(list(app).comparable.toFixed(2), (before + line(app, 'basmati').cost).toFixed(2)); assert.doesNotMatch(extrasCard(app), /no price at this shop/);
});
test('with an amount in Pantry, that amount comes off the meals and not off the extra', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }); app.week().pantry.chicken_breast = 99999; await add(app, { id: 'chicken_breast' }, ['500'], 'always'); assert.equal(line(app, 'chicken_breast')?.need, 500);
});
test('ticked in Pantry after it was added: off the list, and the card says why', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }); await add(app, { id: 'milk' }, ['2000'], 'always'); assert.ok(line(app, 'milk')); app.week().pantry.milk = true; assert.equal(line(app, 'milk'), undefined); assert.match(extrasCard(app), /already in your pantry/); assert.doesNotMatch(extrasCard(app), /no price at this shop/);
});
test('an extra of something not in Pantry is as before', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }), need = line(app, 'basmati').need; await add(app, { id: 'basmati' }, ['1000']); assert.equal(line(app, 'basmati').need, need + 1000);
});
