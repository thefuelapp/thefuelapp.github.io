// Cooked rice keeps ONE day in the fridge: the day it is cooked and the next. The rest of the batch is frozen, and a rice dish that does not freeze is
// cooked again on the day. However the meal got into the week. The page is drawn inside app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { openApp } from './helpers/app-in-node.mjs';
import * as P from '../planner.js'; import { planWeek } from '../autoplan.js'; import { planPayload, readPlan, importPlan } from '../share-plan.js';
const json = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8')).items, RECIPES = json('recipes.json'), INGREDIENTS = json('ingredients.json');
const RICE = INGREDIENTS.filter((i) => /basmati|\brice\b/i.test(i.name) && !/noodle|cake|vinegar|paper/i.test(i.name)).map((i) => i.id);
const DISHES = RECIPES.filter((r) => r.cookMinutes > 0 && r.ingredients.some((x) => RICE.includes(x.id))), NO_FREEZE = ['bang_bang_salad', 'prawn_coconut_curry', 'tuna_egg_rice_bowl'];
const MON = '2026-12-28', ALL = [true, true, true, true, true, true, true];
const state = (more = {}) => ({ activeWeek: MON, monFirst: true, tab: 'cook', settings: { onboarded: true }, ...more });
const open = (more) => openApp({ at: `${MON}T08:00`, state: state(more) });
const slotOf = (r) => r.slots.find((s) => s === 'lunch' || s === 'dinner'), cells = (fill) => Array.from({ length: 7 }, (_, d) => ({ breakfast: null, lunch: null, dinner: null, ...fill(d) }));
const put = (w, r, days, cookDay = 6) => { w.grid = cells((d) => (days.includes(d) ? { [slotOf(r)]: r.id } : {})); w.portions = { [r.id]: days.length }; w.cookDay = cookDay; w.fresh = {}; };
/** where the app sends each portion of a dish: how many days after the cook the fridge ones are eaten, the days that are frozen, too old, or cooked on the day */
const boxes = (app, id) => { const w = app.week(), t = app.run(`P.tubPlan(recById(${JSON.stringify(id)}), W().grid, W().cookDay, freshMap(W()))`), f = app.run('freshMap(W())'); return { fridge: t.fridge.map((d) => P.cookAge(d, w.cookDay)), freezer: t.freezer, late: t.late, onTheDay: P.freshCells(w.grid, f).filter((c) => c.id === id).map((c) => c.day) }; };
const safe = (app, id, why = '') => { const b = boxes(app, id); assert.ok(b.fridge.every((age) => age <= 1), `${id} ${why}: eaten from the fridge ${Math.max(...b.fridge)} days after the cook`); assert.deepEqual(b.late, [], `${id} ${why}: planned from a batch that is too old`); return b; };
const cookPage = (app, id) => app.run(`cookView = ${JSON.stringify(id)}, renderCook()`).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('no rice dish is eaten from the fridge more than a day after its cook, whatever the cook day', async () => {
  const app = await open(); assert.ok(DISHES.length >= 46); assert.deepEqual(DISHES.filter((r) => !r.freezer).map((r) => r.id).sort(), NO_FREEZE);
  for (const r of DISHES) for (let cookDay = 0; cookDay < 7; cookDay++) {
    put(app.week(), r, [0, 1, 2, 3, 4, 5, 6], cookDay); const b = safe(app, r.id, `cook day ${cookDay}`);
    assert.equal(b.fridge.length + b.freezer.length + b.onTheDay.length, 7, `${r.id}: a portion went missing`); if (cookDay === 6) assert.equal(r.freezer ? b.onTheDay.length : b.freezer.length, 0, r.id);
  }
});
test('Cook says which tubs to freeze, and a dish that does not freeze is only batched for the first day', async () => {
  const app = await open(), dish = (id) => DISHES.find((r) => r.id === id);
  put(app.week(), dish('soy_honey_chicken'), [0, 1, 3]); assert.match(cookPage(app, 'soy_honey_chicken'), /1 tub for Mon\. Eat by Mon\..*2 tubs for Tue, Thu\. Move each one to the fridge the night before\./);
  put(app.week(), dish('tuna_egg_rice_bowl'), [0, 1, 3]); const page = cookPage(app, 'tuna_egg_rice_bowl'), list = app.run('cookView = null, renderCook()').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(page, /Get out, for 1 /); assert.match(page, /1 tub for Mon\. Eat by Mon\./); assert.doesNotMatch(page, /Freezer/); assert.match(list, /Made fresh, not batched .*2 portions · on Tue, Thu/);
  assert.match(page, /Tue, Thu: past its fridge life by then and it does not freeze\. Cook those fresh/);
  assert.match(app.run('lateWarnings(W())'), /keeps 1 day and can't be frozen, so the Tue, Thu portions need a second cook midweek/);
});
test('a meal moved to a later day, and a cook moved to midweek', async () => {
  const app = await open(), set = (day, slot, v) => { app.fill('cell-pick', v); app.press('cell-set', { day: String(day), slot }); };
  for (const id of ['soy_honey_chicken', ...NO_FREEZE]) {
    const r = DISHES.find((x) => x.id === id), slot = slotOf(r); put(app.week(), r, [0]); assert.deepEqual(safe(app, id).fridge, [1]);
    set(2, slot, id); set(0, slot, ''); assert.equal(app.week().grid[2][slot], id); const b = safe(app, id, 'moved to Wednesday'); assert.deepEqual(r.freezer ? b.freezer : b.onTheDay, [2]);
    app.press('cookday', { day: '2' }); assert.equal(app.week().cookDay, 2); put(app.week(), r, [3, 4, 5], 2); assert.deepEqual(safe(app, id, 'Wednesday cook').fridge, [1]);
  }
});
const OWN = (o = {}) => ({ id: 'custom_mine', name: 'My stir fry', slots: ['lunch', 'dinner'], cold: false, reheat: 'microwave', fridgeDays: 5, freezer: true, cookMinutes: 20, equipment: [], source: '', ingredients: [{ id: 'chicken_breast', qty: 150 }, { id: 'c_grain', qty: 75 }], method: ['Cook it.'], notes: '', ...o });
const GRAIN = (name) => ({ id: 'c_grain', name, unit: 'g', category: 'cupboard', store: 'cupboard', protein: 8, kcal: 350, packs: [] });
test('a person\'s own recipe with rice in it, whatever they called the rice and whatever fridge days they typed', async () => {
  for (const [name, freezer] of [['Long grain rice', true], ['Pilau Rice', false], ['Basmati', false], ['Arborio', true], ['Cooked rice', false]]) {
    const app = await open({ customRecipes: [OWN({ freezer })], customIngredients: [GRAIN(name)] }); put(app.week(), OWN(), [0, 1, 2, 5]);
    const b = safe(app, 'custom_mine', name); assert.deepEqual(freezer ? b.freezer : b.onTheDay, [1, 2, 5], name); assert.equal(app.S.customRecipes[0].fridgeDays, 5, 'what they typed is not changed');
  }
  for (const name of ['Rice noodles', 'Rice cakes', 'Rice vinegar', 'Cauliflower rice', 'Rice paper', 'Quinoa', 'Liquorice']) {
    const app = await open({ customRecipes: [OWN()], customIngredients: [GRAIN(name)] }); put(app.week(), OWN(), [0, 1, 2, 5]); assert.deepEqual(boxes(app, 'custom_mine').fridge, [1, 2, 3], name);
  }
});
test('changing the ingredients of a dish: rice put in counts, rice taken out does not', async () => {
  const pasta = RECIPES.find((r) => r.fridgeDays === 3 && r.freezer && slotOf(r) && !DISHES.includes(r) && r.cookMinutes > 0), app = await open({ tweaks: { [pasta.id]: { drop: [], add: [{ id: 'basmati', qty: 60 }] }, soy_honey_chicken: { drop: ['basmati'], add: [] } } });
  put(app.week(), pasta, [0, 1, 2]); assert.deepEqual(safe(app, pasta.id).fridge, [1]);
  put(app.week(), DISHES.find((r) => r.id === 'soy_honey_chicken'), [0, 1, 2]); assert.deepEqual(boxes(app, 'soy_honey_chicken').fridge, [1, 2]);
});
test('a week imported from a link, with the app\'s rice dishes and somebody else\'s', async () => {
  const app = await open(), theirs = { grid: cells((d) => ({ lunch: d < 3 ? 'custom_mine' : 'tuna_egg_rice_bowl', dinner: 'soy_honey_chicken' })), days: ALL, cookDay: 6 };
  const payload = planPayload(theirs, { recipes: [OWN({ freezer: false })], ingredients: [GRAIN('Jasmine rice, dry')] }), plan = readPlan({ ok: true, id: 'abcd1234', payload: JSON.parse(JSON.stringify(payload)) });
  app.run('putSharedWeek')(MON, importPlan(plan, { known: new Set(RECIPES.map((r) => r.id)) }), 'This week');
  assert.deepEqual(app.week().grid, theirs.grid); assert.deepEqual(safe(app, 'custom_mine').onTheDay, [1, 2]); assert.deepEqual(safe(app, 'soy_honey_chicken').freezer, [1, 2, 3, 4, 5, 6]); assert.deepEqual(safe(app, 'tuna_egg_rice_bowl').onTheDay, [3, 4, 5, 6]);
});
test('"Plan my week for me" never needs a rice dish to keep longer, and still fills the week', async () => {
  const app = await open(), pool = app.run('RAW()').filter((r) => !r.slots.includes('snack') && (r.slots[0] === 'breakfast' || DISHES.some((d) => d.id === r.id))), ING = app.run('ING()'); // rice for every lunch and dinner
  for (const cookDay of [6, 0, 2]) {
    const r = planWeek({ P, ING, pool, days: ALL, cookDay, kcal: 2800, protein: 150, budget: 60, seed: cookDay + 1, budgetMs: 700 }), w = app.week(); assert.ok(r && !r.problems.includes('too old by then') && !r.problems.includes('not full'), JSON.stringify(r?.problems));
    Object.assign(w, { portions: r.portions, cookDay, fresh: {}, grid: cells(() => ({})) }); app.run('relayout()');
    for (const id of Object.keys(r.portions)) if (DISHES.some((d) => d.id === id)) assert.deepEqual(safe(app, id, `cook day ${cookDay}`).onTheDay.filter((d) => cookDay === 6 || d > cookDay), [], `${id} needs a second cook`);
  }
});
test('a week saved before this opens exactly as it was: same meals, same days', async () => {
  const grid = cells((d) => ({ breakfast: 'eggs_toast', lunch: d < 3 ? 'bang_bang_salad' : 'chilli', dinner: d % 2 ? 'soy_honey_chicken' : 'tuna_egg_rice_bowl' })), week = { portions: P.gridCounts(grid), grid, days: ALL, cookDay: 6, fresh: { '4-lunch': true }, cooked: { chilli: true }, ticks: {}, pantry: {}, snacks: {}, choices: {}, overflow: [] };
  const app = await open({ weeks: { [MON]: JSON.parse(JSON.stringify(week)) } }), w = app.week(); app.run('renderPlan()'); app.run('renderCook()'); app.run('renderHome()');
  for (const k of ['grid', 'portions', 'fresh', 'cooked', 'cookDay', 'days']) assert.deepEqual(w[k], week[k], k); assert.deepEqual(app.saved().weeks[MON].grid, grid); for (const id of ['bang_bang_salad', 'soy_honey_chicken', 'chilli']) safe(app, id);
});
test('how long it keeps is said as one day wherever the app says it', async () => {
  const app = await open(); for (const id of NO_FREEZE) { app.run(`globalThis.__r = recById('${id}')`); assert.match(app.run('recipeDetail(__r)'), /fridge 1 day, no freezer/); assert.match(app.run('mealTile(__r, W(), { breakfast: 7, lunch: 7, dinner: 7 }, {})'), /fridge 1 day\b/); assert.match(app.run('mealMeta(__r)'), /fridge 1d/); }
  const salad = app.run("recById('cucumber_tuna_salad')"); assert.ok(salad.fridgeDays !== 1); // one that has no rice in it says what it always said
  app.run('globalThis.__r = recById(\'cucumber_tuna_salad\')'); assert.match(app.run('recipeDetail(__r)'), new RegExp(salad.freezer ? 'freezes' : salad.fridgeDays ? `fridge ${salad.fridgeDays} days, no freezer` : 'make fresh')); delete globalThis.__r;
  for (const r of DISHES) for (const t of [...r.method, r.notes || '']) assert.doesNotMatch(t, /(fridge|within) [2-9] days/i, `${r.id}: "${t}"`);
});
test('a money tip never swaps in a rice dish that would not keep where the old meal sits', async () => {
  const app = await open(); app.S.library = ['chilli', 'tuna_egg_rice_bowl']; const tips = (days) => { put(app.week(), DISHES.find((r) => r.id === 'chilli'), days); return app.run('saveIdeas(W())').list.map((x) => x.to); };
  assert.ok(tips([0]).includes('tuna_egg_rice_bowl'), 'the day after the cook it is a fair swap'); assert.ok(!tips([2, 3, 4]).includes('tuna_egg_rice_bowl'));
});
test('no freezer: "Make fresh each time" takes a rice dish out of the batch, so nothing is sent to the freezer', async () => {
  const app = await open(); put(app.week(), DISHES.find((r) => r.id === 'chilli'), [0, 1, 3]); app.press('fresh-default', { id: 'chilli', on: '1' });
  assert.deepEqual(boxes(app, 'chilli'), { fridge: [], freezer: [], late: [], onTheDay: [0, 1, 3] }); assert.doesNotMatch(cookPage(app, 'chilli'), /Freezer|Fridge/); assert.equal(app.run('weekCounts(W())').chilli, 3, 'still on the shop list');
});
