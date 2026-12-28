// Your own recipe has a third button, Delete. All three shared one line, which left "Add to this week" 32 pixels wide on a small iPhone.
// Widths need a real browser, so this holds what caused it: never more than two buttons on a line, and the main one on its own when there are three.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const MINE = { id: 'c_mine', name: 'Mine', slots: ['dinner'], cookMinutes: 30, ingredients: [{ id: 'tuna', qty: 1 }], method: ['Cook it.'], reheat: 'hob', source: 'yours', notes: '' };
const lines = async (id, library) => { const app = await openApp({ at: '2026-12-28T12:00', state: { customRecipes: [MINE], library, settings: { onboarded: true } } }); app.press('open-recipe', { id }); const html = app.page['sheet-inner'].innerHTML, end = html.slice(html.lastIndexOf('</ol>')); return { all: [...end.matchAll(/data-action="([\w-]+)"/g)].map((m) => m[1]), rows: [...end.matchAll(/<div class="row".*?<\/div>/gs)].map((m) => [...m[0].matchAll(/data-action="([\w-]+)"/g)].map((x) => x[1])), end }; };

test('on your own recipe the main button has a line to itself', async () => {
  const { all, rows, end } = await lines('c_mine', ['c_mine', 'tuna_pasta']); assert.deepEqual(all, ['add-portion', 'lib-remove', 'delete-recipe']); assert.deepEqual(rows, [['lib-remove', 'delete-recipe']]); assert.match(end, /<button class="btn block"[^>]*data-action="add-portion"/);
});
test('one of ours keeps its two buttons side by side, and a recipe of yours that is not in the list can still be added or deleted', async () => {
  assert.deepEqual((await lines('tuna_pasta', ['c_mine', 'tuna_pasta'])).rows, [['add-portion', 'lib-remove']]); assert.deepEqual((await lines('c_mine', ['tuna_pasta'])).all, ['lib-add', 'delete-recipe']);
});
