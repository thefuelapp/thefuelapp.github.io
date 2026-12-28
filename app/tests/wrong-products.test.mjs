// A product sold under the wrong ingredient: the wrong thing, the wrong price and, for butter, an allergen nobody expects.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { openApp } from './helpers/app-in-node.mjs';
const read = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const ingredients = read('ingredients.json').items, allergens = read('allergens.json').items;

test('a spice is never a butter, a cheese, a sauce or a mayo', () => {
  const wrong = ingredients.filter((i) => i.category === 'spice').flatMap((i) => i.packs.filter((p) => /\b(butter|cheese|cream|mayo|sauce|crisps|oil)\b/i.test(p.name)).map((p) => `${i.id}: ${p.name}`));
  assert.deepEqual(wrong, []); assert.equal(allergens.smoked_paprika, undefined, 'milk was only there because of the butter');
});
test('at ASDA, smoked paprika has no price on file: it is named, it is not in the total, and ASDA is not called cheapest because of it', async () => {
  const meal = 'chipotle_chicken_egg_smash', none = { breakfast: null, lunch: null, dinner: null }, app = await openApp({ at: '2026-12-28T12:00', state: { settings: { weight: 80, goal: 'build', onboarded: true, avoid: [] } } });
  const w = app.week(); w.portions = { [meal]: 1 }; w.grid = [{ ...none, dinner: meal }, ...Array.from({ length: 6 }, () => ({ ...none }))];
  const { asda, ranked } = app.run('(() => { const T = shopTotals(W()); return { asda: T.byShop.asda, ranked: T.ranked }; })()');
  assert.deepEqual(asda.unpriced.map((m) => m.id), ['smoked_paprika']); assert.ok(!asda.lines.some((l) => l.id === 'smoked_paprika')); assert.equal(asda.total, Math.round(asda.lines.reduce((t, l) => t + l.cost, 0) * 100) / 100);
  assert.notEqual(ranked[0].shop, 'asda'); for (const b of ranked.filter((x) => ['aldi', 'tesco', 'sainsburys'].includes(x.shop))) assert.ok(b.lines.some((l) => l.id === 'smoked_paprika'), b.shop);
});
