// "+ new ingredient" sits half way down the Add a recipe form. Saving one gave back an empty form: name, slots, amounts and method all gone.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs). The sheet here keeps a list of what is in it, as a page does.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
async function typing() {
  const list = () => ({ options: [{ value: 'tuna' }], add(o) { this.options.push(o); } }), row = list(), spare = list(), form = { id: 'recipe-form', name: 'Seitan bowl' };
  const app = await openApp({ at: '2026-12-28T12:00', state: { settings: { onboarded: true } }, swap: { FormData: class { constructor(f) { this.f = f; } get(k) { return this.f.typed[k] ?? null; } }, Option: class { constructor(text, value) { Object.assign(this, { text, value }); } } } });
  const sheet = app.page['sheet-inner']; app.page['ing-row-t'] = { content: { cloneNode: () => ({}), querySelector: () => spare } }; app.page['ing-rows'] = { appendChild() {}, querySelectorAll: () => [row] };
  let html = ''; Object.defineProperty(sheet, 'innerHTML', { get: () => html, set: (v) => { html = v; sheet.childNodes = v ? [{ html: v }] : []; } }); sheet.append = (...n) => { sheet.childNodes.push(...n); };
  app.press('add-recipe'); sheet.childNodes = [form]; app.press('new-ingredient'); assert.match(html, /New ingredient/);
  return { app, form, row, spare, inSheet: () => [...sheet.childNodes], save: (typed) => app.run('onSubmit')({ target: { id: 'ing-form', typed }, preventDefault() {} }) };
}

test('saving a new ingredient goes back to the recipe as it was typed, with the ingredient in its lists', async () => {
  const { app, form, row, spare, inSheet, save } = await typing(); save({ name: 'Seitan', unit: 'g', protein: '25', category: 'protein', store: 'fridge' });
  assert.equal(app.S.customIngredients[0].id, 'c_seitan'); assert.deepEqual(inSheet(), [form]); assert.equal(app.page.sheet.hidden, false);
  for (const l of [row, spare]) assert.deepEqual(l.options.map((o) => [o.value, o.text]), [['tuna', undefined], ['c_seitan', 'Seitan (g)']]);
});
test('changing your mind about the ingredient goes back to the recipe too, and closing that closes it', async () => {
  const { app, form, inSheet } = await typing(); app.run('dismissSheet()'); assert.deepEqual(inSheet(), [form]); assert.equal(app.page.sheet.hidden, false); app.run('dismissSheet()'); assert.equal(app.page.sheet.hidden, true);
});
