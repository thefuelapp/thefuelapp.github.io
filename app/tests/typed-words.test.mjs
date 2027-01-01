// Words typed under "Anything else?" (memory.js typedFoods, typedMeans, typedHides), run over the real recipes and allergen list.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as M from '../memory.js';
const read = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const recipes = read('recipes.json').items, ingredients = read('ingredients.json').items, allergens = read('allergens.json').items;

// v110: "gluten" showed as accepted and hid nothing, because typed words were only looked for in names.
const byId = Object.fromEntries(ingredients.map((i) => [i.id, i])), foodNames = [...ingredients, ...recipes].map((x) => x.name);
const ticks = { fish: { ids: ['tuna', 'salmon', 'prawns'] }, pork: { ids: ['pork_mince_5', 'nduja', 'bacon'] }, beef: { ids: ['beef_mince_5', 'beef_bowl', 'beef_jerky'] }, eggs: { ids: ['egg'] }, dairy: { ids: ['milk', 'cheddar'] }, spicy: { ids: ['sriracha', 'jalapenos'] }, nuts: { ids: ['peanut_butter', 'mixed_nuts'] } };
const hiddenBy = (text, resolve) => new Set(recipes.filter((r) => M.typedHides(r, [M.typedMeans(text, foodNames)], { byId, resolve, allergens, groups: ticks })).map((r) => r.id));
test('a typed allergy hides every meal known to contain it, however it is put', () => {
  const says = { gluten: ['gluten', 'wheat', 'Coeliac', 'celiac', 'gluten free', 'gluten-free', 'glutenfree', 'no gluten'], milk: ['dairy', 'diary', 'lactose', 'lactose intolerant', 'milk', "cow's milk", 'dairy free'], eggs: ['egg', 'eggs', 'egg allergy'],
    nuts: ['nuts', 'nut', 'tree nuts', 'nut allergy', 'cashews', 'almonds'], peanuts: ['peanuts', 'peanut', 'nuts', 'groundnuts'], fish: ['fish', 'seafood'], crustaceans: ['shellfish', 'shell fish', 'seafood', 'prawns', 'shrimp', 'crustaceans'], molluscs: ['shellfish', 'molluscs'],
    soya: ['soya', 'soy', 'soybeans'], sesame: ['sesame'], mustard: ['mustard'], celery: ['celery'], sulphites: ['sulphites', 'sulfites'] };
  const missed = {}; for (const [a, words] of Object.entries(says)) for (const w of words) { const hid = hiddenBy(w), left = recipes.filter((r) => M.allergensIn(r, allergens).includes(a) && !hid.has(r.id)); if (left.length) missed[`${w} (${a})`] = left.length; }
  assert.deepEqual(missed, {});
});
test('a typed word also means the ticks, and foods without the word in their name', () => {
  for (const [w, id] of [['pork', 'bacon_chicken_ranch_pasta'], ['beef', 'steak_egg_yumyum_bowl'], ['spicy', 'chipotle_chicken_egg_smash'], ['chilli', 'jacket_sp_tuna'], ['meat', 'bolognese'], ['meat', 'chicken_curry'], ['red meat', 'pork_stirfry'], ['cheese', 'chilli'], ['yogurt', 'fajitas'], ['yoghurt', 'skyr_bowl'], ['pasta', 'chicken_meatballs'], ['potatoes', 'loaded_sweet_potato'], ['strawberry', 'skyr_bowl'], ['jalapeno', 'burrito_bowl'], ['mushrooms', 'pork_mushroom_ragu']]) assert.ok(hiddenBy(w).has(id), `${w}: ${id}`);
  assert.ok(hiddenBy('almond', (id) => (id === 'milk' ? 'almond_milk' : id)).has('protein_porridge'), 'what is really bought counts');
});
test('the name of one food means that food, not everything the word could', () => {
  assert.deepEqual([...hiddenBy('coconut milk')].sort(), recipes.filter((r) => r.ingredients.some((x) => /coconut_milk/.test(x.id))).map((r) => r.id).sort());
  assert.ok(!hiddenBy('cottage cheese').has('chilli') && hiddenBy('cottage cheese').has('tuna_pasta')); assert.ok(!hiddenBy('shellfish').has('tuna_pasta')); assert.ok(!hiddenBy('red meat').has('fajitas'));
});
test('a word nothing matches hides nothing, so the app can say so; several foods at once are split', () => {
  for (const w of ['glutin', 'vegan', 'aubergine', 'tuna steak', '!!', '']) assert.equal(hiddenBy(w).size, 0, w);
  assert.deepEqual(M.typedFoods(' Nuts, eggs and Milk '), ['nuts', 'eggs', 'milk']); assert.deepEqual(M.typedFoods('mushrooms'), ['mushrooms']); assert.deepEqual(M.typedFoods(' , '), []); assert.deepEqual(M.typedFoods(undefined), []);
});
