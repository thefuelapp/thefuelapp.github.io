// "Plan my week for me" for people who do not eat something: every tick under "Anything you don't eat?" and every pair, free and Premium, must get a week.
// (v110: Dairy, alone or with anything, failed on the free version, because all five free breakfasts have dairy in them.)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as P from '../planner.js'; import * as M from '../memory.js'; import { planWeek, poolFor, mainsIn } from '../autoplan.js';
const read = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url))).items, ING = read('ingredients.json'), RAW = read('recipes.json'), ALLERGENS = read('allergens.json');
const core = new Set(RAW.filter((r) => r.core).map((r) => r.id)), choiceOf = (id) => ING.find((i) => i.id === id)?.choices?.slice(0, 1) || null, ALL = Array(7).fill(true);
const meals = RAW.filter((r) => !r.slots.includes('snack')), breakfast = new Set(meals.filter((r) => r.slots.join() === 'breakfast').map((r) => r.id));
// as app.js autoPlan: the free version has the core recipes in its list, Premium can have every recipe
const plan = (eats, free, days = ALL) => { const mine = poolFor(eats, (r) => core.has(r.id), days.filter(Boolean).length); const go = (budgetMs) => planWeek({ P, ING, pool: free ? mine : eats, core, days, cookDay: 6, kcal: 3000, protein: 160, budget: 50, choiceOf, budgetMs }); return go(80) || go(1600); }; // a slow machine gets a second go: no week at all does not depend on the time
const total = (r, kind = () => true) => Object.entries(r?.portions || {}).reduce((t, [id, n]) => t + (kind(id) ? n : 0), 0);
const ticks = Object.keys(M.AVOID), sets = [[], ...ticks.map((k) => [k]), ...ticks.flatMap((a, i) => ticks.slice(i + 1).map((b) => [a, b]))];
const eatsWithout = (set) => { const ids = new Set(set.flatMap((k) => M.AVOID[k].ids)); return meals.filter((r) => !r.ingredients.some((x) => ids.has(x.id))); };

for (const free of [true, false]) test(`${free ? 'free' : 'Premium'}: a full week for every tick and every pair of ticks`, (t) => {
  const failed = []; for (const set of sets) { const eats = eatsWithout(set), r = plan(eats, free), ok = total(r) === 21 && total(r, (id) => breakfast.has(id)) === 7; if (!ok) failed.push(set.join(' + ')); for (const id of Object.keys(r?.portions || {})) assert.ok(eats.some((x) => x.id === id), `${set}: ${id}`); }
  t.diagnostic(`${sets.length - failed.length} of ${sets.length} get a week${failed.length ? `. No week: ${failed.join(', ')}` : ''}`); assert.deepEqual(failed, []);
});
test('the free version keeps to its own recipes whenever they can make a week, and opens up only the kind of meal they cannot fill', () => {
  for (const set of sets) { const eats = eatsWithout(set), own = eats.filter((r) => core.has(r.id)), more = poolFor(eats, (r) => core.has(r.id)).filter((r) => !core.has(r.id)), mains = own.filter((r) => !breakfast.has(r.id) && !r.slots.includes('breakfast')).length;
    assert.equal(more.some((r) => breakfast.has(r.id)), !own.some((r) => breakfast.has(r.id)), `${set}: breakfasts`); assert.equal(more.some((r) => !breakfast.has(r.id)), mains < 5, `${set}: ${mains} mains`); }
  assert.ok(sets.filter((set) => poolFor(eatsWithout(set), (r) => core.has(r.id)).every((r) => core.has(r.id))).length > sets.length / 2, 'most people never leave the free recipes');
});
test('no breakfast left at all: lunches and dinners are still planned, and the week says so', () => {
  const noGlutenOrDairy = meals.filter((r) => !M.allergensIn(r, ALLERGENS).some((a) => a === 'gluten' || a === 'milk'));
  for (const eats of [eatsWithout(['eggs', 'dairy', 'nuts']), noGlutenOrDairy]) for (const free of [true, false]) { const r = plan(eats, free); assert.equal(total(r), 14); assert.equal(r.noBreakfast, true); assert.ok(!r.problems.includes('not full'), JSON.stringify(r.problems)); }
  assert.equal(plan(eatsWithout(['dairy']), true).noBreakfast, false);
  assert.equal(plan(eatsWithout(['dairy', 'eggs']).slice(0, 3), true), null, 'three meals cannot make a week'); assert.equal(mainsIn(eatsWithout([]).slice(0, 5)), 3);
});
