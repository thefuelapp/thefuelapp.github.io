// "Plan my week for me" looks at thousands of weeks with a quick scorer (look and price in autoplan.js) and has the judge (evaluate, all planner.js) check the
// week it picks. The two must agree exactly: same shop, same pounds, as many problems, same score. If the quick one ever fails, the old search answers instead.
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
function person(rand, noBreakfasts = false, fine = false) { // fine: small packs and amounts to two decimals, so what a week needs is often a hair under or over full packs
  const pick = (xs) => xs[Math.floor(rand() * xs.length)], some = (xs, p) => xs.filter(() => rand() < p);
  const own = Array.from({ length: 12 }, (_, i) => ({ id: `own_${i}`, name: `Own ${i}`, unit: pick(['g', 'ml', 'each']), protein: Math.round(rand() * 30), kcal: Math.round(rand() * 400), category: pick(['protein', 'carb', 'veg', 'cupboard']), staple: rand() < 0.3,
    packs: i === 0 ? [] : i === 1 ? undefined : some([...P.SHOPS, 'any', 'lidl'], 0.5).map((shop) => ({ shop, name: 'x', size: pick(fine ? [2, 7.5, 10, 25] : [1, 6, 250, 500]), price: pick([0, 1.5, 2.35, 1.505, 0.333]) })), ...(rand() < 0.4 ? { unavailable: some(P.SHOPS, 0.5) } : {}) }));
  const all = ING.concat(own), ids = all.map((i) => i.id).concat('gone_from_the_list', 'beef_bowl', 'frozen_fruit'); // an ingredient deleted since, and the two "your pick" lines
  const mine = Array.from({ length: 25 }, (_, i) => ({ id: `my_${i}`, name: `Mine ${i}`, slots: pick([['breakfast'], ['lunch', 'dinner'], ['lunch', 'dinner'], ['dinner', 'lunch'], ['lunch'], ['dinner'], ['breakfast', 'lunch']]), freezer: rand() < 0.4, fridgeDays: Math.floor(rand() * 5), cookMinutes: pick([0, 20, 40]), ingredients: Array.from({ length: Math.floor(rand() * 9) }, () => ({ id: fine ? pick(own).id : pick(ids), qty: Math.round(rand() * (fine ? 1000 : 2500)) / (fine ? 100 : 10), ...(rand() < 0.1 ? { side: true } : {}) })) }));
  const avoid = new Set(some(['tuna', 'salmon', 'prawns', 'pork_mince_5', 'beef_mince_5', 'egg', 'cheddar', 'skyr', 'milk', 'chilli_powder'], 0.15));
  const pool = RAW.filter((r) => !r.slots.includes('snack') && (rand() < 0.6 || r.core)).concat(mine).filter((r) => !r.ingredients.some((x) => avoid.has(x.id)) && !(noBreakfasts && r.slots.join() === 'breakfast')).map((r) => P.riceKeeps(r, all));
  const days = Array.from({ length: 7 }, () => rand() < 0.8); if (!days.some(Boolean)) days[6] = true;
  const thigh = rand() < 0.4, milk = pick([null, 'oat_milk', 'soya_milk']), choices = {}; for (const it of ING) if (it.choices?.length) choices[it.id] = some(it.choices, 0.5).concat(it.choices[0]).filter((x, i, l) => l.indexOf(x) === i);
  const pantry = {}; for (const id of some(ids, 0.15)) pantry[id] = pick([true, true, 0, 2, 50, 400.5]);
  return { P, ING: all, pool, days, cookDay: Math.floor(rand() * 7), kcal: pick([0, 1800, 2500, 3400]), protein: pick([90, 150, 200]), budget: pick([10, 30, 60, Infinity]), pantry, core: new Set(RAW.filter((r) => r.core).map((r) => r.id)), liked: new Set(some(pool, 0.1).map((r) => r.id)),
    resolve: (id) => (id === 'chicken_breast' && thigh ? 'chicken_thigh' : id === 'milk' && milk ? milk : id), choiceOf: (id) => choices[id] || null, differentFrom: rand() < 0.5 ? Object.fromEntries(some(pool, 0.1).map((r) => [r.id, 3])) : null };
}

const facts = (e, problems) => ({ shop: e.shop, total: e.total, stock: e.stock, weekly: e.weekly, avg: e.avg, avgKcal: e.avgKcal, problems, short: e.short, over: e.over, score: e.score.toFixed(9), overlap: e.overlap.toFixed(12) });
// What the quick scorer makes of a week given by name, asked the way the search asks: the week as numbers, in the order it was made and in order.
const quickOf = ({ code, quickly }) => { const { look, price } = quickly(); return ({ b, m }) => { const c = [...b.map(([id, n]) => code(id, false, n)), ...m.map(([id, n]) => code(id, true, n))]; return price(look(c, [...c].sort((x, y) => x - y))); }; };

test('the quick scorer agrees with planner.js on 4,500 made-up weeks for 90 made-up people', () => {
  const rand = rng(41), seen = {};
  for (let p = 0; p < 90; p++) {
    if (p % 9 === 4) P.SHOPS.push(...P.NEW_SHOPS); // Waitrose and M&S on
    try {
      const o = person(rand, p % 6 === 1, p % 3 === 2), score = weekScorer(o), quick = quickOf(score), D = o.days.filter(Boolean).length;
      const breakfasts = o.pool.filter((r) => r.slots.join() === 'breakfast'), mains = o.pool.filter((r) => !r.slots.includes('breakfast'));
      for (let k = 0; k < 50; k++) {
        const draw = (from, count, portions) => { const out = new Map(); for (let i = 0; i < count; i++) out.set(from[Math.floor(rand() * from.length)].id, portions()); return [...out]; };
        const few = rand() < 0.5, c = { b: draw(breakfasts, !breakfasts.length ? 0 : few ? 1 : 2, () => (few ? D : Math.ceil(D / 2))), m: draw(mains, 2 + Math.floor(rand() * 4), () => 2 + Math.floor(rand() * 3)) };
        const e = quick(c), slow = score.evaluate(c);
        assert.deepEqual(facts(e, e.problems), facts(slow, slow.problems.length), `person ${p}, week ${k}: ${JSON.stringify(c)}, ${slow.problems}`);
        assert.ok(e.floor <= e.score, 'the score before pricing is never above the real one, or a good week could be skipped');
        for (const x of slow.problems) seen[x] = 1; for (const x of ['stock', 'over', 'short', 'ok', 'overlap']) if (slow[x]) seen[x] = 1; if (!breakfasts.length && !slow.problems.includes('not full')) seen['full without breakfasts'] = 1; seen[e.shop] = 1;
      }
    } finally { P.SHOPS.splice(4); }
  }
  for (const x of ['not full', 'too old by then', 'something has no price', 'too many lunch-only portions', 'cuisine', 'same lunch and dinner', 'protein family', 'stock', 'over', 'short', 'ok', 'overlap', 'full without breakfasts', 'aldi', 'asda']) assert.ok(seen[x], `the made-up weeks never had: ${x}`); // or the comparison above proves less than it says
});
const thing = (id, more) => ({ id, name: id, unit: 'g', protein: 20, kcal: 200, category: 'veg', packs: [{ shop: 'aldi', size: 100, price: 2 }], ...more }), meal = (id, slots, uses, qty = 100) => ({ id, name: id, slots, freezer: true, fridgeDays: 3, cookMinutes: 20, ingredients: [{ id: uses, qty }] });
test('a tick on a "your pick" line covers the pick in that recipe only, not the same amount bought for another', () => {
  const score = weekScorer({ P, ING: [thing('any_fruit'), thing('mango'), thing('oats'), thing('rice')], pool: [meal('oats', ['breakfast'], 'oats'), meal('rice', ['lunch', 'dinner'], 'rice'), meal('with_any', ['lunch', 'dinner'], 'any_fruit'), meal('with_mango', ['lunch', 'dinner'], 'mango')], days: Array(7).fill(true), kcal: 0, protein: 60, budget: 40, pantry: { any_fruit: true }, choiceOf: (id) => (id === 'any_fruit' ? ['mango'] : null) });
  const quick = quickOf(score), week = (id) => ({ b: [['oats', 7]], m: [['rice', 4], [id, 4]] });
  assert.ok(score.evaluate(week('with_mango')).total > score.evaluate(week('with_any')).total); for (const id of ['with_any', 'with_mango', 'with_any']) assert.equal(quick(week(id)).total, score.evaluate(week(id)).total, id);
});
test('one food in two meals: as many packs as the two need together, right up to the edge of a pack', () => {
  const amounts = [12.4, 12.49, 12.5, 12.505, 12.51, 12.515, 12.52, 12.53, 12.6, 25, 25.01, 25.02, 37.5, 37.51], score = weekScorer({ P, ING: [thing('oats'), thing('beans')], pool: [meal('oats', ['breakfast'], 'oats'), meal('beans', ['lunch', 'dinner'], 'beans', 12.5), ...amounts.map((q) => meal(`beans_${q}`, ['lunch', 'dinner'], 'beans', q))], days: Array(7).fill(true), kcal: 0, protein: 60, budget: 40 });
  const quick = quickOf(score), week = (q) => ({ b: [['oats', 7]], m: [['beans', 4], [`beans_${q}`, 4]] }), costs = new Set();
  for (const q of [...amounts, ...[...amounts].reverse(), ...amounts.flatMap((q) => [q, 12.5])]) { const slow = score.evaluate(week(q)).total; costs.add(slow); assert.equal(quick(week(q)).total, slow, `${q}g`); }
  assert.ok(costs.size > 2);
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
  for (const [what, change] of [['breaks while setting up', { proteinPerPortion: broken }], ['breaks half way', { packsFor: broken }], ['10% too cheap', { packsFor: (...a) => P.packsFor(...a) * 0.9 }]]) {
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

// Whole plans for people whose food is all made up, so that new prices in the app do not change them.
function stranger(no) {
  const rand = rng(no * 7919 + 5), pick = (xs) => xs[Math.floor(rand() * xs.length)], some = (xs, p) => xs.filter(() => rand() < p);
  const food = Array.from({ length: 60 }, (_, i) => ({ id: `food_${i}`, name: `Food ${i}`, unit: pick(['g', 'g', 'each']), protein: Math.round(rand() * 30), kcal: Math.round(rand() * 350), category: pick(['protein', 'carb', 'veg']), staple: rand() < 0.3, packs: some([...P.SHOPS, ...P.SHOPS], 0.7).map((shop) => ({ shop, size: pick([5, 12, 250, 500]), price: Math.round(50 + rand() * 400) / 100 })), unavailable: some(P.SHOPS, 0.3) }));
  const pool = Array.from({ length: 16 + (no % 3) * 12 }, (_, i) => ({ id: `${pick(['b', 'B', 'a-', '_'])}${i}`, name: `Meal ${i}`, slots: i % 5 === 0 && no % 4 !== 3 ? ['breakfast'] : pick([['lunch', 'dinner'], ['lunch', 'dinner'], ['dinner', 'lunch'], ['lunch'], ['dinner']]), freezer: rand() < 0.7, fridgeDays: 1 + Math.floor(rand() * 4), cookMinutes: pick([0, 20, 40]), tags: some(['asian', 'italian', 'mexican', 'curry', 'british'], 0.4), ingredients: Array.from({ length: 3 + Math.floor(rand() * 6) }, () => ({ id: pick(food).id, qty: Math.round(rand() * 1500) / 10 })) }));
  const days = Array.from({ length: 7 }, (_, i) => no % 2 === 0 || rand() < 0.6 || i === 6);
  return { ING: food, pool, days, cookDay: no % 7, kcal: pick([0, 2000, 2900]), protein: pick([80, 120, 160]), budget: pick([15, 30, 60]), seed: no + 1, core: new Set(some(pool, 0.4).map((r) => r.id)), liked: new Set(some(pool, 0.2).map((r) => r.id)), pantry: Object.fromEntries(some(food, 0.1).map((x) => [x.id, pick([true, 40])])), resolve: (id) => (id === 'food_1' ? 'food_2' : id), choiceOf: (id) => (id === 'food_3' ? ['food_4', 'food_5'] : null), differentFrom: no % 3 === 1 ? Object.fromEntries(some(pool, 0.3).map((r) => [r.id, 2])) : null };
}
test('the quick search and the old one pick the same week, after looking at the same weeks', () => {
  for (let no = 0; no < 8; no++) { const quick = plan(stranger(no)), old = plan(stranger(no), { proteinPerPortion: () => { throw new Error('broken on purpose'); } }); assert.ok(quick.slow === 1 && old.slow > 20, `person ${no}: ${quick.slow}, ${old.slow}`); assert.deepEqual(quick.week, old.week, `person ${no}`); }
});
test('the search goes the way it went in v111: the same seed gives the same week', () => { // recorded with v111. A change to the rules, the score or the order of the search changes these on purpose; a speed-up must not
  const full = [
    'b0:7 B6:4 a-14:4 b13:4 a-11:2 £96.74 sainsburys 675',
    'a-5:4 _8:3 b11:3 B4:2 £28.9 tesco 1060',
    '_5:7 _1:4 a-19:4 _4:3 b2:3 £82.04 tesco 1794',
    '_12:4 a-0:2 a-15:2 £24.02 sainsburys 353',
    '_20:7 B13:4 B6:4 B4:3 b12:3 £219.01 sainsburys 1386',
    'b30:4 B36:4 b1:4 £21.13 tesco 1449',
    '_0:7 a-4:4 b6:4 b7:4 _13:2 £60.65 asda 959',
    'B13:4 a-15:4 _19:2 £17.13 aldi 1381',
  ], cut = { // the clock cuts the search after a few hundred weeks and then stands still, so most of the work is left to the last step, which tries every single swap
    2: '_5:7 _4:3 a-19:3 a-3:3 b2:3 _1:2 £168.24 tesco 323',
    4: '_20:7 b12:4 B4:3 B6:3 B13:2 b21:2 £235.83 sainsburys 709',
    5: 'B35:4 _9:4 b34:2 b6:2 £33.08 sainsburys 464',
    8: 'B25:4 a-5:3 a-27:4 a-7:4 _23:3 _26:3 £37.57 asda 366',
    9: '_10:5 a-7:3 b9:3 B2:2 a-8:2 £86.51 aldi 134',
    11: '_16:4 a-12:4 b7:2 £19.36 aldi 279',
    13: '_25:6 _22:3 a-21:3 a-23:3 b6:3 £86.43 tesco 425',
    76: 'B5:4 B10:3 B24:4 B7:3 _27:3 _11:2 b9:2 £110.95 sainsburys 529',
    100: '_15:4 _20:3 _22:4 _27:4 a-26:3 a-9:3 £106.8 asda 463',
    170: '_10:4 b35:3 _26:4 b11:3 b34:3 b13:2 b28:2 £156.4 asda 839',
  };
  const told = (o) => { const { portions, tried, total, shop } = plan(o).week; return `${Object.entries(portions).map(([id, n]) => `${id}:${n}`).join(' ')} £${total} ${shop} ${tried}`; }, real = Date.now;
  full.forEach((x, no) => assert.equal(told(stranger(no)), x, `person ${no}`));
  for (const [no, x] of Object.entries(cut)) { let t = 0; Date.now = () => (t < 10 ? ++t : t); try { assert.equal(told({ ...stranger(+no), budgetMs: 8 }), x, `person ${no}, cut short`); } finally { Date.now = real; } }
});
