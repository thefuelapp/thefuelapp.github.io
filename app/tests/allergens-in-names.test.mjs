// Allergens the app can read in its own product names, and the stand-ins it offers under "Change the ingredients".
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { ALLERGENS } from '../memory.js'; import { openApp } from './helpers/app-in-node.mjs';
const read = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const ingredients = read('ingredients.json').items, recipes = read('recipes.json').items, allergens = read('allergens.json').items;

// The words that name an allergen on a pack. `not` = names with the word but not the food. This reads names only: an ingredient that passes has not been shown to be free of anything.
const SAYS = {
  celery: { is: /celery|celeriac/ }, crustaceans: { is: /prawn|shrimp|crab|lobster|crayfish/ }, lupin: { is: /lupin/ }, mustard: { is: /mustard/ }, sesame: { is: /sesame|tahini|h(ou|u)mm?ous|hummus/ }, sulphites: { is: /sulphite/ },
  gluten: { is: /gluten|wheat|wholemeal|barley|\brye\b|ryvita|\boats?\b|oatcake|flapjack|cereal|biscuit|bread|baguette|bagel|sourdough|crumpet|pitta|\bnaan\b|flour tortilla|(?<!corn)flour\b|semolina|couscous|bulgur|pasta\b|penne|spaghetti|noodle|pastry|pizza base|cream cracker/, not: /rice noodle|pasta (bake )?sauce/ },
  eggs: { is: /\beggs?\b|mayo/ },
  fish: { is: /\bfish\b|\btuna|salmon|\bcod\b|haddock|pollock|mackerel|sardine|anchov|worcester/ },
  milk: { is: /milk|butter|cheese|cheesy|cheddar|parmesan|padano|leicester|mozzarella|halloumi|feta|paneer|yogh?urt|skyr|quark|kvarg|cream\b|whey/, not: /(coconut|almond|oat|soya|soy) (milk|cream|drink)|(peanut|cashew|almond) butter|butter ?beans|butternut|cream cracker|coconut|fruit for skyr/ },
  molluscs: { is: /oyster|mussel|squid|clam\b|scallop/, not: /squid brand/ },
  nuts: { is: /almond|hazelnut|cashew|walnut|pecan|pistachio|macadamia|\bnuts?\b/ },
  peanuts: { is: /peanut|satay/ },
  soya: { is: /\bsoya?\b|tofu|tempeh|edamame|\bmiso\b/ },
};
test('a product whose name shows an allergen has it in allergens.json', () => {
  assert.deepEqual(Object.keys(SAYS).sort(), Object.keys(ALLERGENS).sort(), 'every allergen has its words'); const missing = [];
  for (const i of ingredients) for (const name of [i.name, ...(i.packs || []).map((p) => p.name)]) for (const [a, w] of Object.entries(SAYS)) {
    const low = name.toLowerCase(); if (w.is.test(low) && !w.not?.test(low) && !(allergens[i.id] || []).includes(a)) missing.push(`${i.id}: ${a} ("${name}")`);
  }
  assert.deepEqual(missing, []);
});
test('the words are looked for as words: butternut squash is not milk, chestnut mushrooms are not nuts', () => {
  const found = (name) => Object.keys(SAYS).filter((a) => SAYS[a].is.test(name) && !SAYS[a].not?.test(name));
  for (const [name, want] of [['butternut squash chunks', []], ['chestnut mushrooms', []], ['tender & nutty asparagus', []], ['coconut milk creamy', []], ['butter beans in water', []], ['bake cornflour', []], ['smooth peanut butter', ['peanuts']], ['raisin & almond granola', ['nuts']], ['buttermilk chicken burgers', ['milk']], ['peri peri mayo', ['eggs']]]) assert.deepEqual(found(name), want, name);
});

const offered = (html) => [...html.matchAll(/data-action="tweak-swap"[^>]*data-to="([^"]+)"/g)].map((m) => m[1]);
const swapsOf = async (settings, meal, drop, was = null) => { const app = await openApp({ state: { settings: { weight: 80, goal: 'build', onboarded: true, avoid: [], ...settings }, tweaks: { [meal]: { drop: [drop], add: was ? [{ id: was, qty: 1, for: drop }] : [] } } } }); return offered(app.run(`tweakSheet(${JSON.stringify(meal)})`)); };
const withIt = (id, ...without) => recipes.find((r) => r.ingredients.some((x) => x.id === id) && !r.ingredients.some((x) => without.includes(x.id))).id;
test('a stand-in is never something you have switched off', async () => {
  const coconut = withIt('coconut_milk'), rice = withIt('basmati'), chicken = withIt('chicken_breast'), crumbs = withIt('breadcrumbs');
  assert.deepEqual(await swapsOf({}, coconut, 'coconut_milk'), ['milk'], 'nothing switched off: as before');
  assert.deepEqual(await swapsOf({ allergens: ['milk'] }, coconut, 'coconut_milk'), []);
  assert.deepEqual(await swapsOf({ allergens: ['milk'], milk: 'oat_milk' }, coconut, 'coconut_milk'), [], 'the button still says semi-skimmed milk');
  assert.deepEqual(await swapsOf({ allergens: ['gluten'], milk: 'oat_milk' }, coconut, 'coconut_milk'), [], 'oat milk is what would be bought');
  assert.ok(!(await swapsOf({ allergens: ['milk'] }, crumbs, 'breadcrumbs')).includes('parmesan'));
  assert.deepEqual(await swapsOf({ allergens: ['gluten'] }, rice, 'basmati'), ['rice_noodles', 'baby_potatoes']);
  const birds = ['chicken_thigh', 'chicken_mince', 'turkey_mince']; assert.deepEqual(await swapsOf({ allergens: ['fish', 'crustaceans'] }, chicken, 'chicken_breast'), birds);
  assert.deepEqual(await swapsOf({ avoid: ['fish'] }, chicken, 'chicken_breast'), birds, 'the ticks under "Anything you do not eat?" too');
  assert.ok(!(await swapsOf({ avoidText: ['turkey'] }, chicken, 'chicken_breast')).includes('turkey_mince'), 'and typed foods');
});
test('a stand-in picked before you switched it off stays on the sheet, so it can be taken out', async () => {
  assert.deepEqual(await swapsOf({ allergens: ['milk'] }, withIt('coconut_milk'), 'coconut_milk', 'milk'), ['milk']);
});
