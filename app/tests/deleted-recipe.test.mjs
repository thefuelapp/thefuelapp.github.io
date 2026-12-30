// A recipe's edits are kept under its id, and an own recipe's id is made from its name. Delete one, type it in again, and the old edits came back.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const ID = 'c_tuna_bowl';
async function own(settle = {}) {
  const app = await openApp({ at: '2026-12-28T12:00', state: { settings: { onboarded: true }, ...settle }, swap: { FormData: class { constructor(f) { this.f = f; } get(k) { return this.f.typed[k] ?? null; } getAll() { return ['dinner']; } } } });
  const type = (...ings) => app.run('onSubmit')({ target: { id: 'recipe-form', typed: { name: 'Tuna bowl', method: 'Mix.', cookMinutes: '10' }, querySelectorAll: () => ings.map(([id, qty]) => ({ querySelector: (s) => ({ value: s === '[name=ing]' ? id : String(qty) }) })) }, preventDefault() {} });
  const uses = () => app.run(`recById('${ID}')`).ingredients.map((x) => x.id); return { app, type, uses };
}
const edit = (app) => app.run(`setTweak('${ID}', (t) => { t.drop.push('tuna'); t.add.push({ id: 'egg', qty: 2 }); })`);

test('delete an edited recipe, type it in again, and it is as typed', async () => {
  const { app, type, uses } = await own(); type(['tuna', 1], ['basmati', 75]); edit(app); assert.deepEqual(uses(), ['basmati', 'egg']); app.S.freshDefault[ID] = true;
  app.press('delete-recipe', { id: ID }); await app.answer(1); assert.equal(app.S.tweaks[ID], undefined); assert.equal(app.S.freshDefault[ID], undefined); assert.equal(app.saved().tweaks?.[ID], undefined);
  type(['tuna', 1], ['basmati', 75]); assert.deepEqual(uses(), ['tuna', 'basmati']);
});
test('edits left behind by a delete before this fix do not come back either, nor when the same name is typed over', async () => {
  const { app, type, uses } = await own({ tweaks: { [ID]: { drop: ['tuna'], add: [] } } }); type(['tuna', 1], ['basmati', 75]); assert.deepEqual(uses(), ['tuna', 'basmati']); edit(app); type(['tuna', 2]); assert.deepEqual(uses(), ['tuna']);
});
test('Cancel keeps the recipe and its edits, and other recipes keep theirs', async () => {
  const { app, type, uses } = await own({ tweaks: { bolognese: { drop: ['onion'], add: [] } } }); type(['tuna', 1], ['basmati', 75]); edit(app); app.press('delete-recipe', { id: ID }); await app.answer(0); assert.deepEqual(uses(), ['basmati', 'egg']);
  app.press('delete-recipe', { id: ID }); await app.answer(1); assert.deepEqual({ ...app.S.tweaks }, { bolognese: { drop: ['onion'], add: [] } });
});
