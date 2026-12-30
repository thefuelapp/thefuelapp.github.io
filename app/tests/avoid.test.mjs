// "Anything you don't eat?": the lists behind the ticks (memory.js AVOID).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as M from '../memory.js';
const read = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const recipes = read('recipes.json').items, ingredients = read('ingredients.json').items, allergens = read('allergens.json').items;

// What puts an ingredient in one of the groups people tick under "Anything you don't eat?": an allergen, a word in its name, or its category. A new
// ingredient that fits one of these and is not in the list fails here, instead of being planned for someone who ticked it off (Pork used to plan bacon).
const GROUPS = {
  fish: { allergens: ['fish', 'crustaceans', 'molluscs'], name: /fish|tuna|salmon|\bcod\b|haddock|prawn|shrimp|crab|squid|mussel|anchov|mackerel|sardine|oyster/i },
  pork: { name: /pork|bacon|\bham\b|gammon|sausage|chorizo|pepperoni|salami|prosciutto|pancetta|nduja/i },
  beef: { name: /beef|steak|jerky|meatball/i, not: /turkey|pork|gammon|chicken/i },
  thigh: { name: /thigh/i },
  eggs: { allergens: ['eggs'], name: /\begg|mayo/i },
  dairy: { allergens: ['milk'], category: 'dairy', name: /cheese|cheddar|yog|skyr|\bcream\b|milk|\bbutter\b|whey|protein (bar|shake|powder)/i, not: /coconut|almond|oat|soya|peanut|butter beans|crackers|skyr bowls/i },
  spicy: { name: /chill?i|sriracha|jalap|cayenne|harissa|gochujang|peri-peri|chipotle|\bhot\b|cajun|curry|salsa|taco|fajita|enchilada sauce|chorizo|pepperoni|nduja/i },
  nuts: { allergens: ['peanuts'], name: /peanut|satay|mixed nuts/i },
  coconut: { name: /coconut/i },
};
test('things you do not eat: every list has every ingredient that belongs in it', () => {
  assert.deepEqual(Object.keys(GROUPS), Object.keys(M.AVOID), 'a group with no rule here'); const known = new Set(ingredients.map((i) => i.id)), missing = {};
  for (const [k, g] of Object.entries(GROUPS)) {
    const ids = new Set(M.AVOID[k].ids); assert.equal(ids.size, M.AVOID[k].ids.length, `${k}: something twice`); for (const id of ids) assert.ok(known.has(id), `${k}: ${id} is not an ingredient`);
    const belongs = (i) => (allergens[i.id] || []).some((a) => g.allergens?.includes(a)) || ((g.name.test(i.name) || i.category === g.category) && !g.not?.test(i.name));
    const gaps = ingredients.filter((i) => !ids.has(i.id) && (belongs(i) || (i.choices || []).some((c) => ids.has(c)))).map((i) => i.id); if (gaps.length) missing[k] = gaps;
  }
  assert.deepEqual(missing, {});
});
test('things you do not eat: no recipe slips through (the bacon pasta, the steak bowls, the mayo sandwiches)', () => {
  const left = (k) => recipes.filter((r) => !r.ingredients.some((x) => M.AVOID[k].ids.includes(x.id)));
  for (const [k, id] of [['pork', 'bacon_chicken_ranch_pasta'], ['pork', 'bbq_bacon_chicken_wraps'], ['beef', 'steak_egg_yumyum_bowl'], ['beef', 'snack_beef_jerky'], ['dairy', 'cucumber_tuna_salad'], ['dairy', 'oven_chicken_biryani'], ['dairy', 'snack_babybel_apple'], ['eggs', 'tuna_melt'], ['nuts', 'snack_nuts'], ['coconut', 'oven_chicken_biryani'], ['spicy', 'chipotle_chicken_egg_smash']]) assert.ok(!left(k).some((r) => r.id === id), `${k}: ${id}`);
  for (const [k, a] of [['fish', ['fish', 'crustaceans', 'molluscs']], ['eggs', ['eggs']], ['dairy', ['milk']], ['nuts', ['peanuts']]]) assert.deepEqual(left(k).filter((r) => M.allergensIn(r, allergens).some((x) => a.includes(x))).map((r) => r.id), [], k);
});
