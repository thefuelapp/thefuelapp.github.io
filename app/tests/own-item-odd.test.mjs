// Your own items, typed in ways people really type them: a comma in the price, names in any alphabet or in brackets, the same thing twice.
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

const own = (app) => app.S.customIngredients, names = (app) => [...app.run('renderShop()').matchAll(/<span class="name">(.*?)<\/span>/g)].map((m) => m[1].replace(/<b.*?<\/b>/g, '').trim());

test('a comma is a decimal point, and 1,500 is still fifteen hundred', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }); await add(app, { name: 'Birthday candles' }, ['1,50', '1']); assert.equal(line(app, 'custom_birthday_candles').cost, 1.5);
  await add(app, { id: 'milk' }, ['1,500']); assert.equal(app.week().extras.find((e) => e.id === 'milk').qty, 1500);
});
test('names in another alphabet, or only emoji, are items of their own', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }), typed = { 牛奶: '1.20', 面包: '2', '🧻🧻': '4.50', 'Молоко': '1.10' }; for (const [name, price] of Object.entries(typed)) await add(app, { name }, [price, '1']);
  assert.deepEqual(own(app).map((i) => i.name), Object.keys(typed)); for (const i of own(app)) { assert.equal(line(app, i.id).cost, +typed[i.name], i.name); assert.match(i.id, /^[A-Za-z0-9_-]{1,90}$/); }
  await add(app, { name: '面包' }, ['3', '1']); assert.equal(own(app).length, 4); assert.equal(line(app, own(app)[1].id).cost, 6);
});
test('the same item twice is one row with both', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }); for (let i = 0; i < 2; i++) await add(app, { name: 'Bin bags' }, ['2', '1']); assert.deepEqual(app.week().extras, [{ id: 'custom_bin_bags', qty: 2 }]); assert.equal(line(app, 'custom_bin_bags').cost, 4);
});
test('a name all in brackets still shows on the list', async () => {
  const app = await openApp({ at: NOON, state: state('shop') }); await add(app, { name: '(for Sam)' }, ['1', '1']); assert.ok(names(app).includes('for Sam')); assert.ok(names(app).every(Boolean));
  await add(app, { name: 'Cake (for Sam)' }, ['1', '1']); assert.ok(names(app).includes('Cake'));
});
