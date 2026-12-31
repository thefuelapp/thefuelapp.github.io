// "Plan my week for me" looks at thousands of weeks with a quick scorer (look and price in autoplan.js) and has the judge (evaluate, all planner.js) check the
// week it picks. The two must agree exactly: same shop, same pounds, same reasons, same score. If the quick one ever fails, the old search answers instead.
// Freezer tubs and meals locked in place are not in here: planWeek is never given them, app.js puts them back into the week afterwards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as P from '../planner.js';
import { planWeek, weekScorer } from '../autoplan.js';
const ING = JSON.parse(fs.readFileSync(new URL('../data/ingredients.json', import.meta.url))).items;
const RAW = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url))).items;

// Made-up numbers from a fixed seed, so every run tests the same weeks.
function rng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// One made-up person: their own ingredients and recipes, what they avoid, what is in the pantry, the days they are in, their switches.
function person(rand, noBreakfasts = false) {
  const pick = (xs) => xs[Math.floor(rand() * xs.length)], some = (xs, p) => xs.filter(() => rand() < p);
  const own = Array.from({ length: 12 }, (_, i) => ({ id: `own_${i}`, name: `Own ${i}`, unit: pick(['g', 'ml', 'each']), protein: Math.round(rand() * 30), kcal: Math.round(rand() * 400), category: pick(['protein', 'carb', 'veg', 'cupboard']), staple: rand() < 0.3,
    packs: i === 0 ? [] : i === 1 ? undefined : some([...P.SHOPS, 'any', 'lidl'], 0.5).map((shop) => ({ shop, name: 'x', size: pick([1, 6, 250, 500]), price: pick([0, 1.5, 2.35, 1.505, 0.333]) })), ...(rand() < 0.4 ? { unavailable: some(P.SHOPS, 0.5) } : {}) }));
  const all = ING.concat(own), ids = all.map((i) => i.id).concat('gone_from_the_list', 'beef_bowl', 'frozen_fruit'); // an ingredient deleted since, and the two "your pick" lines
  const mine = Array.from({ length: 25 }, (_, i) => ({ id: `my_${i}`, name: `Mine ${i}`, slots: pick([['breakfast'], ['lunch', 'dinner'], ['lunch', 'dinner'], ['dinner', 'lunch'], ['lunch'], ['dinner'], ['breakfast', 'lunch']]), freezer: rand() < 0.4, fridgeDays: Math.floor(rand() * 5), cookMinutes: pick([0, 20, 40]), ingredients: Array.from({ length: Math.floor(rand() * 9) }, () => ({ id: pick(ids), qty: Math.round(rand() * 2500) / 10, ...(rand() < 0.1 ? { side: true } : {}) })) }));
  const avoid = new Set(some(['tuna', 'salmon', 'prawns', 'pork_mince_5', 'beef_mince_5', 'egg', 'cheddar', 'skyr', 'milk', 'chilli_powder'], 0.15));
  const pool = RAW.filter((r) => !r.slots.includes('snack') && (rand() < 0.6 || r.core)).concat(mine).filter((r) => !r.ingredients.some((x) => avoid.has(x.id)) && !(noBreakfasts && r.slots.join() === 'breakfast')).map((r) => P.riceKeeps(r, all));
  const days = Array.from({ length: 7 }, () => rand() < 0.8); if (!days.some(Boolean)) days[6] = true;
  const thigh = rand() < 0.4, milk = pick([null, 'oat_milk', 'soya_milk']), choices = {}; for (const it of ING) if (it.choices?.length) choices[it.id] = some(it.choices, 0.5).concat(it.choices[0]).filter((x, i, l) => l.indexOf(x) === i);
  const pantry = {}; for (const id of some(ids, 0.15)) pantry[id] = pick([true, true, 0, 2, 50, 400.5]);
  return { P, ING: all, pool, days, cookDay: Math.floor(rand() * 7), kcal: pick([0, 1800, 2500, 3400]), protein: pick([90, 150, 200]), budget: pick([10, 30, 60, Infinity]), pantry, core: new Set(RAW.filter((r) => r.core).map((r) => r.id)), liked: new Set(some(pool, 0.1).map((r) => r.id)),
    resolve: (id) => (id === 'chicken_breast' && thigh ? 'chicken_thigh' : id === 'milk' && milk ? milk : id), choiceOf: (id) => choices[id] || null, differentFrom: rand() < 0.5 ? Object.fromEntries(some(pool, 0.1).map((r) => [r.id, 3])) : null };
}

const facts = (e) => ({ shop: e.shop, total: e.total, stock: e.stock, weekly: e.weekly, avg: e.st.avg, avgKcal: e.st.avgKcal, problems: [...e.problems].sort(), short: e.short, over: e.over, ok: e.ok, score: e.score.toFixed(6) });

test('the quick scorer agrees with planner.js on 3,000 made-up weeks for 60 made-up people', () => {
  const rand = rng(41), seen = {};
  for (let p = 0; p < 60; p++) {
    const o = person(rand, p % 6 === 1), { evaluate, quickly } = weekScorer(o), { look, price } = quickly(), D = o.days.filter(Boolean).length;
    const breakfasts = o.pool.filter((r) => r.slots.join() === 'breakfast'), mains = o.pool.filter((r) => !r.slots.includes('breakfast'));
    for (let k = 0; k < 50; k++) {
      const draw = (from, count, portions) => { const out = new Map(); for (let i = 0; i < count; i++) out.set(from[Math.floor(rand() * from.length)].id, portions()); return [...out]; };
      const few = rand() < 0.5, c = { b: draw(breakfasts, !breakfasts.length ? 0 : few ? 1 : 2, () => (few ? D : Math.ceil(D / 2))), m: draw(mains, 2 + Math.floor(rand() * 4), () => 2 + Math.floor(rand() * 3)) };
      const e = look(c), quick = facts(price(e));
      assert.deepEqual(quick, facts(evaluate(c)), `person ${p}, week ${k}: ${JSON.stringify(c)}`);
      assert.ok(e.floor <= e.score, 'the score before pricing is never above the real one, or a good week could be skipped');
      for (const x of quick.problems) seen[x] = 1; for (const x of ['stock', 'over', 'short', 'ok', 'overlap']) if (e[x]) seen[x] = 1; if (!breakfasts.length && !quick.problems.includes('not full')) seen['full without breakfasts'] = 1; seen[e.shop] = 1;
    }
  }
  for (const x of ['not full', 'too old by then', 'something has no price', 'too many lunch-only portions', 'cuisine', 'same lunch and dinner', 'protein family', 'stock', 'over', 'short', 'ok', 'overlap', 'full without breakfasts', 'aldi', 'asda']) assert.ok(seen[x], `the made-up weeks never had: ${x}`); // or the comparison above proves less than it says
});
test('a tick on a "your pick" line covers the pick in that recipe only, not the same amount bought for another', () => {
  const thing = (id) => ({ id, name: id, unit: 'g', protein: 20, kcal: 200, category: 'veg', packs: [{ shop: 'aldi', size: 100, price: 2 }] }), meal = (id, slots, uses) => ({ id, name: id, slots, freezer: true, fridgeDays: 3, cookMinutes: 20, ingredients: [{ id: uses, qty: 100 }] });
  const { evaluate, quickly } = weekScorer({ P, ING: [thing('any_fruit'), thing('mango'), thing('oats'), thing('rice')], pool: [meal('oats', ['breakfast'], 'oats'), meal('rice', ['lunch', 'dinner'], 'rice'), meal('with_any', ['lunch', 'dinner'], 'any_fruit'), meal('with_mango', ['lunch', 'dinner'], 'mango')], days: Array(7).fill(true), kcal: 0, protein: 60, budget: 40, pantry: { any_fruit: true }, choiceOf: (id) => (id === 'any_fruit' ? ['mango'] : null) });
  const { look, price } = quickly(), week = (id) => ({ b: [['oats', 7]], m: [['rice', 4], [id, 4]] });
  assert.ok(evaluate(week('with_mango')).total > evaluate(week('with_any')).total); for (const id of ['with_any', 'with_mango', 'with_any']) assert.equal(price(look(week(id))).total, evaluate(week(id)).total, id);
});

// One whole plan. slow = how many weeks planner.js's own shop comparison was asked about: one when the quick search ran, hundreds when the old search did.
const CORE = RAW.filter((r) => !r.slots.includes('snack') && r.core);
function plan(o = {}, change = {}) {
  let slow = 0; const { ms, ...week } = planWeek({ P: { ...P, compareShops: (...a) => { slow++; return P.compareShops(...a); }, ...change }, ING, pool: CORE, core: new Set(CORE.map((r) => r.id)), days: Array(7).fill(true), kcal: 2900, protein: 170, budget: 45, choiceOf: (id) => ING.find((i) => i.id === id)?.choices?.slice(0, 1) || null, budgetMs: 1e9, ...o });
  return { week, slow };
}
test('if the quick scorer breaks or gets a price wrong, the old search runs and gives the same week', () => {
  const quick = plan(); assert.equal(quick.slow, 1);
  const broken = () => { throw new Error('broken on purpose'); }; // planner.js itself does not go through P, so these break the quick scorer only
  for (const [what, change] of [['breaks while setting up', { proteinPerPortion: broken }], ['breaks half way', { bestPack: broken }], ['10% too cheap', { bestPack: (...a) => { const b = P.bestPack(...a); return b && { ...b, cost: b.cost * 0.9 }; } }]]) {
    const old = plan({}, change); assert.ok(old.slow > 100, what); assert.deepEqual(old.week, quick.week, what);
  }
});
test('a recipe id made only of digits goes to the old search: objects put such ids first, whatever order they were added in', () => {
  assert.ok(plan({ pool: CORE.map((r, i) => (i === 3 ? { ...r, id: '42' } : r)) }).slow > 100);
});
test('a slow phone gets the same week as a fast one, and the time limit still stops a search that would never end', () => {
  const real = Date.now, at = (msPerLook, o) => { let t = 0; Date.now = () => (t += msPerLook); try { return plan({ budgetMs: undefined, ...o }).week; } finally { Date.now = real; } };
  const fast = at(0); for (const msPerLook of [1, 6, 20]) assert.deepEqual(at(msPerLook), fast, `${msPerLook} ms`); // the clock is looked at about 200 times
  const cut = at(1000); assert.ok(cut.tried < fast.tried / 2, `tried ${cut.tried} of ${fast.tried}`); assert.ok(Object.keys(cut.portions).length);
});
