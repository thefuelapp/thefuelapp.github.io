// An own recipe's id is made from the a to z and 0 to 9 in its name. A name with none (Arabic, Chinese, emoji) always got the same id, so each new recipe replaced the last.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
async function own() {
  const app = await openApp({ at: '2026-12-28T12:00', state: { settings: { onboarded: true } }, swap: { FormData: class { constructor(f) { this.f = f; } get(k) { return this.f.typed[k] ?? null; } getAll() { return ['dinner']; } }, Option: class {} } });
  const list = { options: [], add() {} }; app.page['ing-rows'] = { querySelectorAll: () => [] }; app.page['ing-row-t'] = { content: { querySelector: () => list } };
  const recipe = (name, qty = 1) => app.run('onSubmit')({ target: { id: 'recipe-form', typed: { name, method: 'Mix.' }, querySelectorAll: () => [{ querySelector: (s) => ({ value: s === '[name=ing]' ? 'tuna' : String(qty) }) }] }, preventDefault() {} });
  const food = (name) => app.run('onSubmit')({ target: { id: 'ing-form', typed: { name, unit: 'g', category: 'protein', store: 'fridge' } }, preventDefault() {} });
  return { app, recipe, food, names: () => app.saved().customRecipes.map((r) => r.name), ids: () => app.S.customRecipes.map((r) => r.id) };
}
const NAMES = ['🍕🍕', '🍔', 'بيتزا', '炒饭', 'Tacos 🌮', 'Tacos 🌶️', 'Crème brûlée oats'];

test('recipes with different names never replace each other, in any script', async () => { const { recipe, names, ids } = await own(); for (const n of NAMES) recipe(n); assert.deepEqual(names(), NAMES); assert.equal(new Set(ids()).size, NAMES.length); });
test('the same name still replaces its own recipe, whatever has been deleted since', async () => {
  const { app, recipe, names } = await own(); recipe('Tuna bowl'); const id = app.S.customRecipes[0].id; assert.equal(id, 'c_tuna_bowl', 'ids people already have do not change'); recipe('tuna bowl', 2); assert.deepEqual(names(), ['tuna bowl']);
  recipe('🍕🍕'); recipe('🍔'); app.press('delete-recipe', { id: app.S.customRecipes.find((r) => r.name === '🍕🍕').id }); await app.answer(1); recipe('🍔', 3); assert.deepEqual(names(), ['tuna bowl', '🍔']); assert.equal(app.S.customRecipes[1].ingredients[0].qty, 3);
});
test('new ingredients too', async () => { const { app, food } = await own(); for (const n of ['سيتان', '豆腐', 'Seitan']) food(n); assert.deepEqual(app.S.customIngredients.map((i) => i.name), ['سيتان', '豆腐', 'Seitan']); assert.equal(new Set(app.S.customIngredients.map((i) => i.id)).size, 3); });
