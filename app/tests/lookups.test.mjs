// The remembered lists in app.js (ING, RAW, REC) and the look-ups by id on top of them: an edit must show in the very next look-up.
// app.js draws a page when it is imported, so the block is read out of the file and run here on its own. Run from app/: node --test tests/*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as P from '../planner.js';

const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const from = src.indexOf('let ING_C ='), last = src.indexOf('const recById ='), block = src.slice(from, src.indexOf('\n', last));
const item = (id, name = id) => ({ id, name, unit: 'g', protein: 10, kcal: 100, category: 'veg', packs: [] });
const rec = (id, name = id, ings = ['rice']) => ({ id, name, slots: ['dinner'], method: ['Cook it.'], ingredients: ings.map((x) => ({ id: x, qty: 100 })) });
function app(S = {}) {
  S = { settings: {}, customRecipes: [], customIngredients: [], ...S }; const DATA = { ingredients: [item('rice'), item('peas'), item('leek')], recipes: [rec('stew', 'Stew', ['rice', 'peas']), rec('soup', 'Soup')] };
  return { S, DATA, ...new Function('P', 'S', 'DATA', 'META', `${block}\nreturn { ING, RAW, REC, ingById, recById, bustCaches };`)(P, S, DATA, new Map()) };
}
const ids = (r) => r.ingredients.map((x) => x.id).join();

test('look-ups: same answer as walking the list, nothing for an id that is not there', () => {
  const a = app({ customRecipes: [rec('mine')], customIngredients: [item('own')] });
  for (const r of a.REC()) assert.equal(a.recById(r.id), r); for (const i of a.ING()) assert.equal(a.ingById(i.id), i);
  for (const id of ['gone', '', undefined, null, 'constructor', '__proto__']) { assert.equal(a.recById(id), undefined); assert.equal(a.ingById(id), undefined); }
});
test('look-ups: two with the same id, the first wins', () => {
  const a = app({ customRecipes: [rec('stew', 'My stew'), rec('mine', 'One'), rec('mine', 'Two')], customIngredients: [item('rice', 'My rice')] });
  assert.equal(a.recById('stew').name, 'Stew'); assert.equal(a.recById('mine').name, 'One'); assert.equal(a.ingById('rice').name, 'rice');
});
test('look-ups: a tweak made, changed, taken off or swapped for another phone\'s shows straight away', () => {
  const a = app(); assert.equal(ids(a.recById('stew')), 'rice,peas');
  a.S.tweaks = {}; a.S.tweaks.stew = { drop: ['peas'], add: [] }; a.bustCaches(); assert.equal(ids(a.recById('stew')), 'rice');
  a.S.tweaks.stew.add.push({ id: 'leek', qty: 50 }); a.bustCaches(); assert.equal(ids(a.recById('stew')), 'rice,leek');
  delete a.S.tweaks.stew; a.bustCaches(); assert.equal(ids(a.recById('stew')), 'rice,peas');
  a.S.tweaks = { stew: { drop: ['rice'], add: [] } }; assert.equal(ids(a.recById('stew')), 'peas'); // replaced whole: seen even without bustCaches()
  a.S.tweaks = { gone: { drop: ['x'], add: [] }, stew: { drop: ['nope'], add: [{ id: 'nope2', qty: 5 }] } }; assert.equal(ids(a.recById('stew')), 'rice,peas,nope2'); // points at things that no longer exist
});
test('look-ups: own recipes and ingredients added, replaced or deleted show straight away, and so do new targets', () => {
  const a = app(); assert.equal(a.recById('mine'), undefined); assert.equal(a.ingById('own'), undefined);
  a.S.customIngredients.push(item('own')); assert.equal(a.ingById('own').name, 'own');
  a.S.customRecipes = [rec('mine', 'One')]; assert.equal(a.recById('mine').name, 'One'); a.S.customRecipes = [rec('mine', 'Two')]; assert.equal(a.recById('mine').name, 'Two');
  a.S.customRecipes = []; assert.equal(a.recById('mine'), undefined);
  const before = a.recById('stew').ingredients[0].qty; a.S.settings.kcalTarget = 3000; a.S.settings.proteinTarget = 180; assert.notEqual(a.recById('stew').ingredients[0].qty, before);
});
test('look-ups: whatever in app.js edits the tweaks calls bustCaches() on that line or the next', () => {
  const lines = src.split('\n'), edits = lines.map((l, i) => [l, lines[i + 1]]).filter(([l]) => !l.startsWith('//') && /S\.tweaks(\[[^\]]+\])?\s*(\|\|)?=[^=]|delete \(?S\.tweaks/.test(l));
  assert.ok(edits.length >= 4); for (const two of edits) assert.match(two.join('\n'), /bustCaches\(\)/);
});
