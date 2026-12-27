import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as P from '../planner.js';
import { kcalTargetFor, retargetFor, kcalPerPortion, scaleRecipes, portionFactor, proteinTargetFor, freshCells, freeSlots, roomFor, gridCounts, costPerPortion, aggregateNeeds, netPantry, packsFor, basketAt, compareShops, cheapestSplit, autoLayout, gridStats, tubPlan, proteinPerPortion, runSheet, unitPrice, budgetVerdict, swapRecipe, keepsInPlace, daysBetween, useByState, useByDay, useByLabel, mealColour, mealColours, dayProteinState, MEAL_COLOURS, mealSplit, sizeFor, sizeAll, SIZE_LIMITS } from '../planner.js';

const ingredients = [
  { id: 'chicken', name: 'Chicken breast', unit: 'g', protein: 22.5, packs: [
    { shop: 'tesco', size: 1000, price: 6.69, checked: '2026-09-06' },
    { shop: 'asda', size: 1000, price: 6.86, checked: '2026-09-01' },
  ] },
  { id: 'rice', name: 'Basmati', unit: 'g', protein: 8, packs: [
    { shop: 'tesco', size: 2000, price: 3.6, checked: '2026-09-06' },
    { shop: 'asda', size: 2000, price: 3.6, checked: '2026-09-06' },
    { shop: 'aldi', size: 1000, price: 1.5, checked: '2026-09-06' },
  ] },
  { id: 'egg', name: 'Egg', unit: 'each', protein: 6.3, packs: [
    { shop: 'tesco', size: 15, price: 2.49, checked: '2026-09-06' },
    { shop: 'any', size: 6, price: 1.5, checked: '2026-09-06' },
  ] },
  { id: 'soy', name: 'Soy', unit: 'ml', protein: 8, packs: [] },
];
const recipes = [
  { id: 'curry', name: 'Curry', slots: ['dinner'], fridgeDays: 3, freezer: true, cookMinutes: 40, ingredients: [{ id: 'chicken', qty: 175 }, { id: 'rice', qty: 75 }] },
  { id: 'salad', name: 'Salad', slots: ['lunch'], fridgeDays: 3, freezer: false, cookMinutes: 25, ingredients: [{ id: 'chicken', qty: 150 }, { id: 'rice', qty: 60 }, { id: 'soy', qty: 10 }] },
  { id: 'eggs', name: 'Eggs', slots: ['breakfast'], fridgeDays: 1, freezer: false, cookMinutes: 0, ingredients: [{ id: 'egg', qty: 3 }] },
  { id: 'wrap', name: 'Wrap', slots: ['lunch', 'dinner'], fridgeDays: 2, freezer: false, cookMinutes: 10, ingredients: [{ id: 'chicken', qty: 120 }] },
];

test('protein per portion', () => {
  assert.equal(proteinPerPortion(recipes[0], ingredients), Math.round(175 * 0.225 + 75 * 0.08));
  assert.equal(proteinPerPortion(recipes[2], ingredients), 19);
});

test('aggregate and net pantry', () => {
  const needs = aggregateNeeds({ curry: 4, salad: 3 }, recipes);
  assert.deepEqual(needs, { chicken: 4 * 175 + 3 * 150, rice: 4 * 75 + 3 * 60, soy: 30 });
  assert.deepEqual(netPantry(needs, { rice: true }), { chicken: 1150, soy: 30 });
  // a number in the pantry is netted off; enough on hand removes the line entirely
  assert.deepEqual(netPantry(needs, { rice: 200, chicken: 2000 }), { rice: 280, soy: 30 });
});

test('packs round up, never zero', () => {
  assert.equal(packsFor(1150, 1000), 2);
  assert.equal(packsFor(1000, 1000), 1);
  assert.equal(packsFor(1, 1000), 1);
});

test('basket picks cheapest pack including branded any-shop packs', () => {
  const b = basketAt('tesco', { egg: 15, chicken: 1150, soy: 10 }, ingredients);
  const egg = b.lines.find((l) => l.id === 'egg');
  assert.equal(egg.n, 1); assert.equal(egg.cost, 2.49); // 15-pack beats 3×6-pack at 4.50
  const chicken = b.lines.find((l) => l.id === 'chicken');
  assert.equal(chicken.n, 2); assert.equal(chicken.cost, 13.38);
  assert.deepEqual(b.missing.map((m) => m.id), ['soy']);
  assert.equal(b.total, 15.87);
  assert.equal(b.oldest, '2026-09-06');
});

test('compareShops ranks full coverage first then price', () => {
  const ranked = compareShops({ rice: 1000, egg: 6 }, ingredients, ['tesco', 'asda', 'aldi']);
  // aldi: rice 1.5 + eggs any 1.5 = 3.0; tesco: 3.6 + 1.5 = 5.1; asda: 3.6+1.5
  assert.equal(ranked[0].shop, 'aldi');
  assert.equal(ranked[0].total, 3.0);
});

test('cheapestSplit only reported when it saves the threshold', () => {
  // chicken cheaper at tesco (6.69), rice cheaper at aldi (1.5 vs 3.6 for 1000g)
  const split = cheapestSplit({ chicken: 1000, rice: 1000 }, ingredients, ['tesco', 'aldi'], 1);
  assert.ok(split, 'split should exist');
  assert.equal(split.total, 8.19);
  assert.equal(split.saving, 2.1);
  const none = cheapestSplit({ chicken: 1000 }, ingredients, ['tesco', 'asda'], 1);
  assert.equal(none, null);
});

test('autoLayout respects slot types and places short-life recipes first', () => {
  const { grid, overflow } = autoLayout({ curry: 4, wrap: 3, salad: 3, eggs: 7 }, recipes);
  assert.deepEqual(overflow, []);
  const dinners = grid.map((d) => d.dinner);
  const all = grid.flatMap((d) => [d.lunch, d.dinner]);
  assert.equal(dinners.filter((x) => x === 'curry').length, 4);
  assert.equal(all.filter((x) => x === 'wrap').length, 3); // wrap may sit at lunch or dinner
  // wraps keep 2 days and can't be frozen: every wrap lands on the cook day or the day after
  grid.forEach((d, i) => { if (d.lunch === 'wrap' || d.dinner === 'wrap') assert.ok(i <= 1, `wrap on day ${i}`); });
  assert.equal(grid.every((d) => d.breakfast === 'eggs'), true);
  assert.equal(grid.filter((d) => d.lunch === 'salad').length, 3);
});

test('autoLayout reports overflow when a slot type is full', () => {
  const { overflow } = autoLayout({ curry: 9 }, recipes);
  assert.deepEqual(overflow, [{ id: 'curry', unplaced: 2 }]);
});

test('autoLayout front-loads fridge-only recipes and keeps freezer ones for later', () => {
  const recs = [
    { id: 'bang', slots: ['lunch'], fridgeDays: 3, freezer: false, cookMinutes: 45, ingredients: [] },
    { id: 'box', slots: ['lunch'], fridgeDays: 3, freezer: true, cookMinutes: 35, ingredients: [] },
  ];
  const { grid } = autoLayout({ bang: 3, box: 3 }, recs, 0);
  assert.deepEqual(grid.map((d) => d.lunch), ['bang', 'bang', 'bang', 'box', 'box', 'box', null]);
  const four = autoLayout({ bang: 4, box: 3 }, recs, 0).grid.map((d) => d.lunch);
  assert.equal(four.slice(0, 3).every((x) => x === 'bang'), true);
  assert.equal(four.filter((x) => x === 'bang').length, 4); // one is unavoidably late, but only one
  // cook day shifts the sequence
  const shifted = autoLayout({ bang: 2 }, recs, 3).grid.map((d) => d.lunch);
  assert.deepEqual(shifted, [null, null, null, 'bang', 'bang', null, null]);
});

test('gridStats sums protein per day', () => {
  const { grid } = autoLayout({ curry: 7, eggs: 7 }, recipes);
  const s = gridStats(grid, recipes, ingredients, 24);
  assert.equal(s.filled, 14);
  assert.equal(s.distinct, 2);
  assert.equal(s.perDay[0], 24 + 45 + 19);
});

test('tubPlan splits fridge/freezer around cook day and flags unfreezable late portions', () => {
  const grid = Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: null }));
  [0, 1, 3, 5].forEach((d) => (grid[d].dinner = 'curry'));
  const t = tubPlan(recipes[0], grid, 0);
  assert.deepEqual(t.fridge, [0, 1]);
  assert.deepEqual(t.freezer, [3, 5]);
  assert.equal(t.eatBy, 'Wed'); // cooked Monday, keeps 3 days
  [0, 2, 4].forEach((d) => (grid[d].lunch = 'salad'));
  const s = tubPlan(recipes[1], grid, 0);
  assert.deepEqual(s.fridge, [0, 2]);
  assert.deepEqual(s.late, [4]);
});

test('tubPlan with a Sunday cook (index 6) feeds the Mon–Sun week that follows', () => {
  const grid = Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: null }));
  [0, 1, 3, 6].forEach((d) => (grid[d].dinner = 'curry')); // Mon, Tue, Thu, Sun
  const t = tubPlan(recipes[0], grid, 6);
  assert.deepEqual(t.fridge, [0, 1]); // Mon and Tue are 1–2 days after the Sunday cook
  assert.deepEqual(t.freezer, [3, 6]); // the week's own Sunday is seven days after the cook (the Sunday BEFORE the week), so it's a freezer tub
  [5, 6].forEach((d) => (grid[d].lunch = 'salad'));
  assert.deepEqual(tubPlan(recipes[1], grid, 6).late, [5, 6]); // a salad that can't be frozen is too old by the weekend
  assert.equal(t.eatBy, 'Tue');
});

test('autoLayout with a Sunday cook puts food that cannot be frozen at the start of the week, never on the Sunday a week later', () => {
  const { grid } = autoLayout({ salad: 2, curry: 7, eggs: 7 }, recipes, 6);
  const days = grid.flatMap((d, i) => ['breakfast', 'lunch', 'dinner'].filter((s) => d[s] === 'salad').map(() => i));
  assert.equal(days.length, 2);
  assert.ok(days.every((d) => d <= 1), 'salad on ' + days.join(','));
  assert.deepEqual(tubPlan(recipes[1], grid, 6).late, []);
});

test('runSheet orders longest cook first and skips no-cook recipes', () => {
  const r = runSheet({ eggs: 7, salad: 3, curry: 4 }, recipes);
  assert.deepEqual(r.list.map((x) => x.recipe.id), ['curry', 'salad']);
  assert.equal(r.minutes, 65);
});

test('costPerPortion uses cheapest unit price and lists unpriced', () => {
  const c = costPerPortion(recipes[1], ingredients); // 150g chicken @ 6.69/kg, 60g rice @ 1.5/kg (aldi), soy unpriced
  assert.equal(c.cost, Math.round((150 * 0.00669 + 60 * 0.0015) * 100) / 100);
  assert.deepEqual(c.unpriced, ['Soy']);
});

test('autoLayout skips disabled days and gridCounts reflects what is placed', () => {
  const days = [false, true, true, true, true, true, true]; // Sunday off
  const { grid, overflow } = autoLayout({ curry: 7, eggs: 7 }, recipes, 0, days);
  assert.equal(grid[0].dinner, null); assert.equal(grid[0].breakfast, null);
  assert.equal(grid.filter((d) => d.dinner === 'curry').length, 6);
  assert.deepEqual(overflow.sort((a, b) => a.id.localeCompare(b.id)), [{ id: 'curry', unplaced: 1 }, { id: 'eggs', unplaced: 1 }]);
  assert.deepEqual(gridCounts(grid), { eggs: 6, curry: 6 });
  const s = gridStats(grid, recipes, ingredients, 0, days);
  assert.equal(s.slots, 18); assert.equal(s.activeDays, 6); assert.equal(s.perDay[0], 0);
});

test('aggregateNeeds resolves choices and freeSlots/roomFor gate adding', () => {
  const needs = aggregateNeeds({ curry: 2 }, recipes, (id) => (id === 'chicken' ? 'thigh' : id));
  assert.deepEqual(needs, { thigh: 350, rice: 150 });
  const { grid } = autoLayout({ curry: 7, eggs: 7 }, recipes, 0);
  const free = freeSlots(grid);
  assert.deepEqual(free, { breakfast: 0, lunch: 7, dinner: 0 });
  assert.equal(roomFor(recipes[0], free), 0); // dinner-only curry: no room
  assert.equal(roomFor(recipes[3], free), 7); // wrap can go at lunch
});

test('markers: out and tub cells are kept through relayout, excluded from counts, counted for protein', () => {
  const locked = { '0-dinner': 'out', '1-dinner': 'tub:curry' };
  const { grid } = autoLayout({ curry: 3 }, recipes, 0, undefined, locked);
  assert.equal(grid[0].dinner, 'out'); assert.equal(grid[1].dinner, 'tub:curry');
  assert.equal(grid.filter((d) => d.dinner === 'curry').length, 3);
  assert.deepEqual(gridCounts(grid), { curry: 3 });
  const fresh = { '2-dinner': true };
  assert.deepEqual(gridCounts(grid, { fresh, skipFresh: true }), { curry: 2 });
  assert.deepEqual(freshCells(grid, fresh).map((c) => c.day), [2]);
  const s = gridStats(grid, recipes, ingredients, 0);
  assert.equal(s.perDay[1], 45); // the tub still feeds you
  assert.equal(s.perDay[0], 0);
  assert.equal(tubPlan(recipes[0], grid, 0, fresh).total, 2);
});

test('kcal, scaling and targets', () => {
  const ing2 = ingredients.map((i) => ({ ...i, kcal: i.id === 'chicken' ? 106 : i.id === 'rice' ? 350 : i.id === 'egg' ? 70 : 0 }));
  assert.equal(kcalPerPortion(recipes[0], ing2), Math.round(175 * 1.06 + 75 * 3.5));
  const big = scaleRecipes(recipes, 1.2);
  assert.equal(big[0].ingredients[0].qty, 210);
  assert.equal(recipes[0].ingredients[0].qty, 175); // untouched
  assert.equal(portionFactor(85, 'build'), 1.15);
  assert.equal(portionFactor(60, 'lose'), 0.75);
  assert.equal(proteinTargetFor(85, 'build'), 170);
  assert.equal(proteinTargetFor(85, 'lose'), 185);
  const s = gridStats([{ breakfast: 'eggs', lunch: null, dinner: 'curry' }, ...Array.from({ length: 6 }, () => ({ breakfast: null, lunch: null, dinner: null }))], recipes, ing2, { protein: 10, kcal: 100 });
  assert.equal(s.perDay[0], 10 + 19 + 45);
  assert.equal(s.kcalPerDay[0], 100 + 210 + Math.round(175 * 1.06 + 75 * 3.5));
});

test('kcal target from weight and goal', () => { assert.equal(kcalTargetFor(85, 'build'), 3000); assert.equal(kcalTargetFor(68, 'lose'), 1800); });
test('changing goal or weight moves the targets, and hand-set targets are flagged', () => {
  assert.equal(kcalTargetFor(85, 'eatwell'), 2600); assert.equal(proteinTargetFor(85, 'eatwell'), 120);
  // untouched targets (still what the old goal suggests): move without asking
  assert.deepEqual(retargetFor({ weight: 85, goal: 'build', kcalTarget: 2600, proteinTarget: 120 }, 85, 'eatwell'), { kcal: 3000, prot: 170, byHand: false });
  assert.deepEqual(retargetFor({ weight: 70, goal: 'build', kcalTarget: 3000, proteinTarget: 170 }, 85, 'build'), { kcal: 2550, prot: 140, byHand: false });
  // a slider was moved by hand: flagged so the app asks first
  assert.equal(retargetFor({ weight: 85, goal: 'lose', kcalTarget: 2200, proteinTarget: 170 }, 85, 'build').byHand, true);
  // already right, or no sensible weight (old data): nothing to do
  assert.equal(retargetFor({ weight: 85, goal: 'build', kcalTarget: 3000, proteinTarget: 170 }, 85, 'lean'), null);
  assert.equal(retargetFor({ goal: 'build', kcalTarget: 3000, proteinTarget: 170 }, undefined, 'lean'), null);
});

test('unitPrice ignores packs from shops that are not compared (Lidl receipt prices on file)', () => {
  const it = { id: 'x', unit: 'g', packs: [{ shop: 'lidl', size: 500, price: 0.1 }, { shop: 'aldi', size: 500, price: 0.5 }, { shop: 'any', size: 500, price: 0.4 }] };
  assert.equal(unitPrice(it), 0.4 / 500);
});

// The ingredient/recipe lookup is remembered per array (it used to be rebuilt on every call, which made ticking meals lag). These pin what it must still notice.
test('remembered lookup: a price edited in place shows up in the next costing', () => {
  const ing = [{ id: 'a', unit: 'g', protein: 10, kcal: 100, packs: [{ shop: 'aldi', size: 1000, price: 2 }] }, { id: 'b', unit: 'g', protein: 20, kcal: 200, packs: [{ shop: 'aldi', size: 1000, price: 4 }] }];
  const r = { id: 'r', slots: ['dinner'], ingredients: [{ id: 'a', qty: 100 }, { id: 'b', qty: 100 }] };
  const before = costPerPortion(r, ing).cost; ing[0].packs[0].price = 12;
  assert.ok(costPerPortion(r, ing).cost > before + 0.9, 'same array, same objects, new price');
});
test('remembered lookup: an ingredient pushed onto the same array is found', () => {
  const ing = [{ id: 'a', unit: 'g', protein: 10, kcal: 100, packs: [] }];
  const r = { id: 'r', slots: ['dinner'], ingredients: [{ id: 'a', qty: 100 }, { id: 'b', qty: 100 }] };
  assert.equal(proteinPerPortion(r, ing), 10);
  ing.push({ id: 'b', unit: 'g', protein: 20, kcal: 200, packs: [] });
  assert.equal(proteinPerPortion(r, ing), 30); assert.equal(kcalPerPortion(r, ing), 300);
});
test('remembered lookup: replacing the first or last item is noticed (replacing a middle item in place is not supported: the app swaps the whole array instead)', () => {
  const ing = [{ id: 'a', unit: 'g', protein: 10, packs: [] }, { id: 'b', unit: 'g', protein: 20, packs: [] }, { id: 'c', unit: 'g', protein: 30, packs: [] }];
  const r = { id: 'r', slots: ['dinner'], ingredients: [{ id: 'a', qty: 100 }, { id: 'c', qty: 100 }] };
  assert.equal(proteinPerPortion(r, ing), 40);
  ing[0] = { id: 'a', unit: 'g', protein: 50, packs: [] }; assert.equal(proteinPerPortion(r, ing), 80);
  ing[2] = { id: 'c', unit: 'g', protein: 0, packs: [] }; assert.equal(proteinPerPortion(r, ing), 50);
});
test('remembered lookup: same list gives the same answer twice, and two lists sharing ids do not mix', () => {
  const r = { id: 'r', slots: ['dinner'], ingredients: [{ id: 'a', qty: 200 }] };
  const one = [{ id: 'a', unit: 'g', protein: 10, kcal: 100, packs: [] }], two = [{ id: 'a', unit: 'g', protein: 10, kcal: 250, packs: [] }];
  assert.equal(kcalPerPortion(r, one), 200); assert.equal(kcalPerPortion(r, two), 500); assert.equal(kcalPerPortion(r, one), 200); assert.equal(kcalPerPortion(r, two), 500);
});

test('budgetVerdict: one total, three kind states', () => {
  assert.deepEqual(budgetVerdict(38.18, 0, 45), { state: 'ok', left: 6.82, pct: 85 });
  const st = budgetVerdict(48.10, 8.60, 45); assert.equal(st.state, 'stock'); assert.equal(st.over, 3.1); assert.equal(st.pct, 100);
  const ov = budgetVerdict(52, 3, 45); assert.equal(ov.state, 'over'); assert.equal(ov.over, 7);
  assert.deepEqual(budgetVerdict(45, 0, 45), { state: 'ok', left: 0, pct: 100 });
  const zero = budgetVerdict(10, 0, 0); assert.equal(zero.pct, 100); assert.equal(zero.state, 'over'); assert.ok(!Number.isNaN(zero.over));
});

test('swapRecipe: swaps only from the given day and keeps every slot, tubs and skipped meals', () => {
  const blank = () => ({ breakfast: null, lunch: null, dinner: null });
  const grid = [0, 1, 2, 3, 4, 5, 6].map(blank);
  grid[0].dinner = 'curry'; grid[1].dinner = 'curry'; grid[3].dinner = 'curry'; grid[2].dinner = 'out'; grid[4].dinner = 'tub:curry'; grid[1].lunch = 'salad';
  const cells = swapRecipe(grid, 'curry', 'wrap', 1);
  assert.deepEqual(cells, [[1, 'dinner'], [3, 'dinner']]);
  assert.equal(grid[0].dinner, 'curry'); assert.equal(grid[2].dinner, 'out'); assert.equal(grid[4].dinner, 'tub:curry'); assert.equal(grid[1].lunch, 'salad');
  const c = gridCounts(grid); assert.equal(c.curry, 1); assert.equal(c.wrap, 2);
});

test('keepsInPlace: a meal that would go off where it sits is not a fair swap', () => {
  const blank = () => ({ breakfast: null, lunch: null, dinner: null });
  const at = (id, day, slot = 'dinner') => { const g = [0, 1, 2, 3, 4, 5, 6].map(blank); g[day][slot] = id; return g; };
  const [curry, , eggs, wrap] = recipes;
  assert.equal(keepsInPlace(wrap, at('wrap', 0), 0), true);
  assert.equal(keepsInPlace(wrap, at('wrap', 3), 0), false); // keeps 2 days, can't be frozen
  assert.equal(keepsInPlace(curry, at('curry', 6), 0), true); // freezes
  assert.equal(keepsInPlace(eggs, at('eggs', 5, 'breakfast'), 0), true); // made on the day
  assert.equal(keepsInPlace(wrap, at('wrap', 3), 0, { '3-dinner': true }), true); // flagged make fresh
});

test('use-by dates: day maths is safe across the clock change, soon means within 3 days, bad input is ignored', () => {
  assert.equal(daysBetween('2026-10-24', '2026-10-26'), 2); // clocks go back on the 25th
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2); // and forward on the 29th
  const T = '2026-09-21'; // a Monday
  assert.deepEqual(useByState('2026-09-24', T), { days: 3, state: 'soon' });
  assert.equal(useByState('2026-09-25', T).state, 'ok');
  assert.deepEqual(useByState('2026-09-21', T), { days: 0, state: 'soon' });
  assert.equal(useByState('2026-09-20', T).state, 'past');
  for (const bad of ['', undefined, null, '24/09/2026', '2026-13-45']) assert.equal(useByState(bad, T), null);
  assert.equal(useByDay('2026-09-23', T), 'Wed');
});
test('use-by labels: amber wording names the day, red says past, far-off dates stay quiet', () => {
  const T = '2026-09-21';
  assert.equal(useByLabel('2026-09-24', T), 'Use by Thu');
  assert.equal(useByLabel('2026-09-22', T), 'Use by tomorrow');
  assert.equal(useByLabel('2026-09-21', T), 'Use today');
  assert.equal(useByLabel('2026-09-19', T), 'Past its date');
  assert.equal(useByLabel('2026-10-30', T), '');
  assert.equal(useByLabel('', T), '');
});
test('netPantry: a ticked item the week does not need changes nothing', () => {
  assert.deepEqual(netPantry({ rice: 300 }, { tuna: true, rice: undefined }), { rice: 300 });
});

// v88: one bright colour per meal, and the per-day protein state behind the grid's protein column
test('mealColour is stable per id and uses the eight-colour palette', () => {
  assert.equal(MEAL_COLOURS.length, 8);
  const a = mealColour('chilli'), b = mealColour('chilli');
  assert.deepEqual(a, b);
  assert.ok(MEAL_COLOURS.some(([bg, fg]) => bg === a.bg && fg === a.fg));
  assert.ok(['#ffffff', '#14122a', '#06301a'].includes(a.fg));
});
test('mealColours gives every id in a week its own colour when there are 8 or fewer', () => {
  const ids = ['eggs', 'soy', 'curry', 'tuna', 'eggrice', 'redcurry'];
  const m = mealColours(ids);
  assert.equal(m.size, 6);
  assert.equal(new Set([...m.values()].map((c) => c.bg)).size, 6);
  for (const id of ids) assert.ok(m.get(id).bg && m.get(id).fg);
});
test('mealColours is deterministic and keeps a lone id on its hash colour', () => {
  assert.deepEqual([...mealColours(['tuna', 'eggs']).entries()], [...mealColours(['eggs', 'tuna']).entries()]);
  assert.deepEqual(mealColours(['tuna']).get('tuna'), mealColour('tuna'));
});
test('dayProteinState: off when the day is not live, ok at or above target, low under', () => {
  assert.equal(dayProteinState(214, 170, true), 'ok');
  assert.equal(dayProteinState(170, 170, true), 'ok');
  assert.equal(dayProteinState(169, 170, true), 'low');
  assert.equal(dayProteinState(240, 170, false), 'off');
});

// v90: carbs fill the calories, everything else is sized to the protein target
const SZ_ING = [
  { id: 'steak', unit: 'g', protein: 30, kcal: 150, category: 'protein' },
  { id: 'rice', unit: 'g', protein: 7, kcal: 350, category: 'carb' },
  { id: 'oil', unit: 'g', protein: 0, kcal: 900, category: 'cupboard' },
  { id: 'egg', unit: 'each', protein: 6, kcal: 70, category: 'protein' },
];
const steakRice = { id: 'sr', slots: ['lunch', 'dinner'], ingredients: [{ id: 'steak', qty: 200 }, { id: 'rice', qty: 50 }, { id: 'oil', qty: 5 }] };
const eggsOnly = { id: 'eo', slots: ['breakfast'], ingredients: [{ id: 'egg', qty: 3 }] };
const snackR = { id: 'sn', slots: ['snack'], ingredients: [{ id: 'egg', qty: 2 }] };
test('mealSplit puts carbs on one side and everything else on the other', () => {
  const s = mealSplit(steakRice, SZ_ING);
  assert.equal(s.ck, 175); assert.equal(s.cg, 3.5);
  assert.equal(s.pk, 300 + 45); assert.equal(s.pg, 60);
});
// v94: one size per recipe for the person, from the two targets alone (never from the week): protein first, then the carbs to the
// calories, quarter steps, 0.5–1.5× the recipe as written.
test('sizeFor: protein first, then the carbs fill the calories, both in quarter steps within 0.5–1.5×', () => {
  // 2,000 kcal / 120 g: a main is 740 kcal and 44 g. Steak and rice has 60 g (+3.5 g in the rice) at 1×, so the steak comes down to 0.75× and the rice goes up for the calories.
  assert.deepEqual(sizeFor(steakRice, { kcal: 2000, protein: 120 }, SZ_ING), { p: 0.75, c: 1.5 });
  // eggs only (18 g) for a 31 g breakfast share wants 1.73×: capped at 1.5×; with no carbs c stays at 1
  assert.deepEqual(sizeFor(eggsOnly, { kcal: 2000, protein: 120 }, SZ_ING), { p: 1.5, c: 1 });
  assert.deepEqual(sizeFor(snackR, { kcal: 2000, protein: 120 }, SZ_ING), { p: 1, c: 1 });
  assert.deepEqual(sizeFor(steakRice, { kcal: 0, protein: 0 }, SZ_ING), { p: 1, c: 1 });
  assert.deepEqual(sizeFor(steakRice, { kcal: 9000, protein: 600 }, SZ_ING), { p: 1.5, c: 1.5 });
  assert.deepEqual(sizeFor(steakRice, { kcal: 500, protein: 20 }, SZ_ING), { p: 0.5, c: 0.5 });
});
test('sizeAll scales the carbs by c and the rest by p, hands back snacks and 1× recipes as the same object, and is the same whatever the week', () => {
  const [a, b] = sizeAll([steakRice, snackR], { kcal: 2000, protein: 120 }, SZ_ING);
  assert.deepEqual(a.ingredients.map((x) => x.qty), [150, 75, 3.75]);
  assert.equal(b, snackR);
  assert.deepEqual(sizeAll([steakRice], { kcal: 2000, protein: 120 }, SZ_ING), sizeAll([steakRice], { kcal: 2000, protein: 120 }, SZ_ING));
  assert.equal(sizeAll([steakRice], { kcal: 0, protein: 0 }, SZ_ING)[0], steakRice);
});
test('real data: the cucumber tuna salad on a 3,000 kcal / 195 g target keeps its two tins (v94: four salads need 8 tins, not 16), and nothing leaves 0.5–1.5×', () => {
  const ING = JSON.parse(fs.readFileSync(new URL('../data/ingredients.json', import.meta.url))).items;
  const RAW = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url))).items;
  const t = { kcal: 3000, protein: 195 };
  const tuna = sizeAll(RAW, t, ING).find((r) => r.id === 'cucumber_tuna_salad');
  assert.equal(tuna.ingredients.find((x) => x.id === 'tuna').qty, 2);
  assert.ok(tuna.ingredients.find((x) => x.id === 'bread').qty <= 3);
  assert.ok(proteinPerPortion(tuna, ING) <= 80 && kcalPerPortion(tuna, ING) <= 800, `${proteinPerPortion(tuna, ING)} g, ${kcalPerPortion(tuna, ING)} kcal`);
  for (const r of RAW) for (const tt of [t, { kcal: 1500, protein: 100 }, { kcal: 3500, protein: 230 }]) { const f = sizeFor(r, tt, ING); assert.ok(f.p >= SIZE_LIMITS.min && f.p <= SIZE_LIMITS.max && f.c >= SIZE_LIMITS.min && f.c <= SIZE_LIMITS.max, r.id); }
});
test('a side (side: true) is left out of the sizing and never resized, so adding one cannot shrink the main (v97: the burrito bowl with its corn salad never has less protein or chicken than the bowl alone)', () => {
  const ING = JSON.parse(fs.readFileSync(new URL('../data/ingredients.json', import.meta.url))).items;
  const bowl = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url))).items.find((r) => r.id === 'burrito_bowl');
  const sides = bowl.ingredients.filter((x) => x.side); assert.ok(sides.length >= 3);
  const plain = { ...bowl, ingredients: bowl.ingredients.filter((x) => !x.side) };
  for (let protein = 100; protein <= 260; protein += 5) for (const kcal of [1800, 2500, 3000, 3500]) {
    const t = { kcal, protein }; assert.deepEqual(sizeFor(bowl, t, ING), sizeFor(plain, t, ING));
    const [a] = sizeAll([bowl], t, ING), [b] = sizeAll([plain], t, ING);
    assert.ok(proteinPerPortion(a, ING) >= proteinPerPortion(b, ING));
    assert.equal(a.ingredients.find((x) => x.id === 'chicken_breast').qty, b.ingredients.find((x) => x.id === 'chicken_breast').qty);
    for (const s of sides) assert.equal(a.ingredients.find((x) => x.id === s.id).qty, s.qty);
  }
});

test('packLeftovers, useUpIdeas and overlapScore', () => {
  const line = (id, need, n, size, unit = 'g') => ({ id, name: id, need, unit, n, pack: { size } });
  const left = P.packLeftovers([line('chicken', 600, 1, 1000), line('rice', 950, 1, 1000), line('egg', 4, 2, 6, 'each')]);
  assert.deepEqual(left.map((l) => [l.id, l.bought, l.leftover, Math.round(l.share * 100)]), [['chicken', 1000, 400, 40], ['rice', 1000, 50, 5], ['egg', 12, 8, 67]]);
  assert.deepEqual([P.about(400, 'g'), P.about(1240, 'g'), P.about(37, 'g'), P.about(2.4, 'each'), P.about(168, 'ml')], ['400g', '1.2kg', '35g', '2', '150ml']);
  const rec = (id, ingredients, slots = ['dinner']) => ({ id, slots, ingredients: Object.entries(ingredients).map(([i, qty]) => ({ id: i, qty })) });
  const R = [rec('curry', { chicken: 300 }), rec('wrap', { chicken: 100 }), rec('omelette', { egg: 3 }), rec('snack', { egg: 1 }, ['snack']), rec('risotto', { rice: 100 })];
  const ids = (o) => P.useUpIdeas(left, R, o).map((x) => [x.leftover.id, x.recipe.id]);
  assert.deepEqual(ids(), [['egg', 'omelette'], ['chicken', 'curry']], 'one each, the best user of it, and rice has too little over');
  assert.deepEqual(ids({ planned: new Set(['curry']) }), [['egg', 'omelette'], ['chicken', 'wrap']]);
  assert.deepEqual(ids({ ok: (r) => r.id !== 'omelette', max: 1 }), [['chicken', 'curry']]);
  assert.equal(P.overlapScore(rec('x', { chicken: 1, egg: 1 }), { chicken: 5 }), 0.5); assert.equal(P.overlapScore(rec('x', {}), {}), 0);
});
