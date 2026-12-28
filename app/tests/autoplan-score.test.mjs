// "Plan my week for me" scores thousands of weeks with a fast scorer (autoplan.js weekScorer). Here the same weeks are scored the long way round, with
// planner.js's own layout, basket and shop comparison, and the two must agree exactly: same shop, same pounds, same reasons, same score.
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
const FAMILY = { chicken_breast: 'chicken', chicken_thigh: 'chicken', chicken_mince: 'chicken' };

// The long way round: one week, priced and judged with planner.js alone.
function slowScore(o, portions) {
  const { ING, pool, days, cookDay, kcal, protein, budget, pantry, resolve, choiceOf, core, liked, differentFrom } = o;
  const ing = Object.fromEntries(ING.map((i) => [i.id, i])), raw = Object.fromEntries(pool.map((r) => [r.id, r])), sized = P.sizeAll(pool, { kcal, protein }, ING), D = days.filter(Boolean).length;
  const { grid } = P.autoLayout(portions, pool, cookDay, days, {}), counts = P.gridCounts(grid), st = P.gridStats(grid, sized, ING, { protein: 0, kcal: 0 }, days);
  const needsAll = P.aggregateNeeds(counts, sized, resolve), pf = {}, from = {};
  for (const id of Object.keys(needsAll)) { const picks = choiceOf(id); if (!picks) continue; const q = needsAll[id]; delete needsAll[id]; for (const c of picks) { needsAll[c] = (needsAll[c] || 0) + q / picks.length; from[c] = id; } }
  for (const id of Object.keys(needsAll)) pf[id] = pantry[id] !== undefined ? pantry[id] : from[id] ? pantry[from[id]] : undefined;
  const ranked = P.compareShops(P.netPantry(needsAll, pf), ING).map((b) => { const notSold = b.missing.filter((m) => (ing[m.id].unavailable || []).includes(b.shop)); return { ...b, notSold, unpriced: b.missing.length - notSold.length }; });
  const elsewhere = (id, not) => Math.min(...ranked.filter((b) => b.shop !== not).flatMap((b) => b.lines.filter((l) => l.id === id).map((l) => l.cost)), Infinity);
  const sum = (list, f) => list.reduce((t, x) => t + f(x), 0), away = (b, list) => sum(list, (m) => { const c = elsewhere(m.id, b.shop); return c === Infinity ? 0 : c; });
  for (const b of ranked) { b.comparable = P.round2(b.total + away(b, b.notSold)); b.stock = P.round2(sum(b.lines.filter((l) => ing[l.id].staple), (l) => l.cost) + away(b, b.notSold.filter((m) => ing[m.id].staple))); }
  const shop = ranked.sort((a, b) => (a.unpriced - b.unpriced) || (a.comparable - b.comparable))[0], weekly = P.round2(shop.comparable - shop.stock);
  const mains = Object.entries(portions).filter(([id]) => raw[id].slots[0] !== 'breakfast'), problems = [];
  const main = (r) => { const by = r.ingredients.filter((x) => ing[x.id]).map((x) => ({ id: x.id, p: ing[x.id].unit === 'each' ? ing[x.id].protein * x.qty : (ing[x.id].protein * x.qty) / 100 })); const top = by.find((x) => x.p === Math.max(...by.map((y) => y.p))); return top && (FAMILY[top.id] || top.id); };
  if (st.filled !== st.slots) problems.push('not full');
  if (Object.keys(counts).some((id) => P.tubPlan(raw[id], grid, cookDay, {}).late.length)) problems.push('too old by then');
  if (shop.unpriced) problems.push('something has no price');
  if (sum(mains.filter(([id]) => raw[id].slots.join() === 'lunch'), ([, n]) => n) > D) problems.push('too many lunch-only portions');
  for (const tag of ['asian', 'italian', 'mexican', 'curry', 'british']) if (mains.filter(([id]) => (raw[id].tags || []).includes(tag)).length > 3) problems.push('cuisine');
  if (grid.some((d, i) => days[i] && d.lunch && d.lunch === d.dinner)) problems.push('same lunch and dinner');
  const fam = mains.map(([id]) => main(raw[id])); if (fam.some((f) => fam.filter((x) => x === f).length > 3)) problems.push('protein family');
  const short = Math.max(0, protein - st.avg), over = Math.max(0, P.round2(weekly - budget));
  const score = shop.comparable + problems.length * 1000 + (over > 0 ? 200 + over * 50 : 0) + short * 20 + (kcal ? Math.max(0, Math.round(kcal * 0.93 - st.avgKcal)) : 0) * 0.02
    - 0.6 * (sum(Object.entries(portions), ([id, n]) => (core.has(id) ? n : 0)) + sum(mains, ([id, n]) => (liked.has(id) ? n * 0.7 : 0))) - 0.3 * Math.max(0, Math.min(st.avg, Math.round(protein * 1.25)) - protein) + 6 * mains.filter(([id]) => differentFrom?.[id]).length;
  return { shop: shop.shop, total: shop.comparable, stock: shop.stock, weekly, avg: st.avg, avgKcal: st.avgKcal, problems, short, over, ok: !problems.length && !short && !over, score: score.toFixed(6) };
}

// One made-up person: their own ingredients and recipes, what they avoid, what is in the pantry, the days they are in, their switches.
function person(rand) {
  const pick = (xs) => xs[Math.floor(rand() * xs.length)], some = (xs, p) => xs.filter(() => rand() < p);
  const own = Array.from({ length: 12 }, (_, i) => ({ id: `own_${i}`, name: `Own ${i}`, unit: pick(['g', 'ml', 'each']), protein: Math.round(rand() * 30), kcal: Math.round(rand() * 400), category: pick(['protein', 'carb', 'veg', 'cupboard']), staple: rand() < 0.3,
    packs: i === 0 ? [] : i === 1 ? undefined : some([...P.SHOPS, 'any', 'lidl'], 0.5).map((shop) => ({ shop, name: 'x', size: pick([1, 6, 250, 500]), price: pick([0, 1.5, 2.35, 1.505, 0.333]) })), ...(rand() < 0.4 ? { unavailable: some(P.SHOPS, 0.5) } : {}) }));
  const all = ING.concat(own), ids = all.map((i) => i.id).concat('gone_from_the_list', 'beef_bowl', 'frozen_fruit'); // an ingredient deleted since, and the two "your pick" lines
  const mine = Array.from({ length: 25 }, (_, i) => ({ id: `my_${i}`, name: `Mine ${i}`, slots: pick([['breakfast'], ['lunch', 'dinner'], ['lunch', 'dinner'], ['dinner', 'lunch'], ['lunch'], ['dinner'], ['breakfast', 'lunch']]), freezer: rand() < 0.4, fridgeDays: Math.floor(rand() * 5), cookMinutes: pick([0, 20, 40]), ingredients: Array.from({ length: Math.floor(rand() * 9) }, () => ({ id: pick(ids), qty: Math.round(rand() * 2500) / 10, ...(rand() < 0.1 ? { side: true } : {}) })) }));
  const avoid = new Set(some(['tuna', 'salmon', 'prawns', 'pork_mince_5', 'beef_mince_5', 'egg', 'cheddar', 'skyr', 'milk', 'chilli_powder'], 0.15));
  const pool = RAW.filter((r) => !r.slots.includes('snack') && (rand() < 0.6 || r.core)).concat(mine).filter((r) => !r.ingredients.some((x) => avoid.has(x.id)));
  const days = Array.from({ length: 7 }, () => rand() < 0.8); if (!days.some(Boolean)) days[6] = true;
  const thigh = rand() < 0.4, milk = pick([null, 'oat_milk', 'soya_milk']), choices = {}; for (const it of ING) if (it.choices?.length) choices[it.id] = some(it.choices, 0.5).concat(it.choices[0]).filter((x, i, l) => l.indexOf(x) === i);
  const pantry = {}; for (const id of some(ids, 0.15)) pantry[id] = pick([true, true, 0, 2, 50, 400.5]);
  return { P, ING: all, pool, days, cookDay: Math.floor(rand() * 7), kcal: pick([0, 1800, 2500, 3400]), protein: pick([90, 150, 200]), budget: pick([10, 30, 60, Infinity]), pantry, core: new Set(RAW.filter((r) => r.core).map((r) => r.id)), liked: new Set(some(pool, 0.1).map((r) => r.id)),
    resolve: (id) => (id === 'chicken_breast' && thigh ? 'chicken_thigh' : id === 'milk' && milk ? milk : id), choiceOf: (id) => choices[id] || null, differentFrom: rand() < 0.5 ? Object.fromEntries(some(pool, 0.1).map((r) => [r.id, 3])) : null };
}

test('the fast scorer agrees with planner.js on 3,000 made-up weeks for 60 made-up people', () => {
  const rand = rng(41), seen = {};
  for (let p = 0; p < 60; p++) {
    const o = person(rand), scorer = weekScorer(o), D = o.days.filter(Boolean).length;
    const breakfasts = o.pool.filter((r) => r.slots.join() === 'breakfast'), mains = o.pool.filter((r) => !r.slots.includes('breakfast'));
    for (let k = 0; k < 50; k++) {
      const draw = (from, count, portions) => { const out = new Map(); for (let i = 0; i < count; i++) out.set(from[Math.floor(rand() * from.length)].id, portions()); return [...out].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };
      const few = rand() < 0.5, b = draw(breakfasts, few ? 1 : 2, () => (few ? D : Math.ceil(D / 2))), m = draw(mains, 2 + Math.floor(rand() * 4), () => 2 + Math.floor(rand() * 3));
      const place = (xs) => xs.map(([id, n]) => [scorer.at.get(id), n]), c = { b: place(b), m: place(m) };
      const e = scorer.start(c, [...c.b, ...c.m]), floor = e.floor; scorer.price(e);
      const fast = { shop: e.shop, total: e.total, stock: e.stock, weekly: e.weekly, avg: e.avg, avgKcal: e.avgKcal, problems: e.problems, short: e.short, over: e.over, ok: e.ok, score: e.score.toFixed(6) };
      assert.deepEqual(fast, slowScore(o, Object.fromEntries([...b, ...m])), `person ${p}, week ${k}: ${JSON.stringify([...b, ...m])}`);
      assert.ok(floor <= e.score, 'the score before pricing is never above the real one, or a good week could be skipped');
      for (const x of fast.problems) seen[x] = (seen[x] || 0) + 1; if (e.stock) seen.stock = 1; if (e.over) seen.over = 1; if (e.short) seen.short = 1; seen[e.shop] = 1; if (fast.ok) seen.ok = 1;
    }
  }
  for (const x of ['not full', 'too old by then', 'something has no price', 'too many lunch-only portions', 'cuisine', 'same lunch and dinner', 'protein family', 'stock', 'over', 'short', 'ok', 'aldi', 'asda']) assert.ok(seen[x], `the made-up weeks never had: ${x}`); // or the comparison above proves less than it says
});

test('a tick on a "your pick" line covers the pick in that recipe only, not the same amount bought for another', () => {
  const thing = (id) => ({ id, name: id, unit: 'g', protein: 20, kcal: 200, category: 'veg', packs: [{ shop: 'aldi', size: 100, price: 2 }] }), meal = (id, slots, uses) => ({ id, name: id, slots, freezer: true, fridgeDays: 3, cookMinutes: 20, ingredients: [{ id: uses, qty: 100 }] });
  const o = { P, ING: [thing('any_fruit'), thing('mango'), thing('oats'), thing('rice')], pool: [meal('oats', ['breakfast'], 'oats'), meal('rice', ['lunch', 'dinner'], 'rice'), meal('with_any', ['lunch', 'dinner'], 'any_fruit'), meal('with_mango', ['lunch', 'dinner'], 'mango')], days: Array(7).fill(true), cookDay: 6, kcal: 0, protein: 60, budget: 40, pantry: { any_fruit: true }, core: new Set(), liked: new Set(), resolve: (id) => id, choiceOf: (id) => (id === 'any_fruit' ? ['mango'] : null), differentFrom: null };
  const scorer = weekScorer(o), cost = (id) => { const c = { b: [[0, 7]], m: [[1, 4], [scorer.at.get(id), 4]].sort((x, y) => y[1] - x[1] || x[0] - y[0]) }; return scorer.price(scorer.start(c, [...c.b, ...c.m])).total; };
  const slow = (id) => slowScore(o, { oats: 7, rice: 4, [id]: 4 }).total;
  assert.ok(slow('with_mango') > slow('with_any')); for (const id of ['with_any', 'with_mango', 'with_any']) assert.equal(cost(id), slow(id), id);
});

const plan = (o) => planWeek({ P, ING, pool: RAW.filter((r) => !r.slots.includes('snack') && r.core), core: new Set(RAW.filter((r) => r.core).map((r) => r.id)), days: Array(7).fill(true), cookDay: 6, kcal: 2900, protein: 170, budget: 45, choiceOf: (id) => { const it = ING.find((i) => i.id === id); return it?.choices?.length ? [it.choices[0]] : null; }, seed: 1, budgetMs: 1e9, ...o });
test('the plan comes back breakfasts first, then mains, most portions first, then by id: the week is laid out in that order', () => {
  const raw = Object.fromEntries(RAW.map((r) => [r.id, r])), list = Object.entries(plan({}).portions), want = [...list].sort((a, b) => (raw[a[0]].slots[0] !== 'breakfast') - (raw[b[0]].slots[0] !== 'breakfast') || b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  assert.deepEqual(list, want);
});
test('what a plan says it costs is what planner.js says those meals cost', () => {
  const rand = rng(7); let plans = 0;
  for (let p = 0; p < 12; p++) {
    const o = person(rand), r = planWeek({ ...o, seed: p + 1, budgetMs: 1e9 }); if (!r) continue; plans++;
    const { shop, total, stock, weekly, avg, avgKcal, problems, short, over, ok } = slowScore(o, r.portions);
    assert.deepEqual([r.shop, r.total, r.stock, r.weekly, r.protein, r.kcal, r.problems, r.shortProtein, r.overBudget, r.ok], [shop, total, stock, weekly, avg, avgKcal, problems, short, over, ok]);
  }
  assert.ok(plans >= 8, `only ${plans} plans`);
});
test('the first recipe in the list can be the second breakfast, like any other', () => { // recipes are known by their place, and the first place is 0: easy to mistake for "no second breakfast"
  const mains = RAW.filter((r) => r.core && !r.slots.includes('breakfast') && !r.slots.includes('snack')), egg = RAW.find((r) => r.slots.join() === 'breakfast');
  const oats = (id, size) => ({ id, name: id, unit: 'g', protein: 60, kcal: 100, category: 'carb', packs: [{ shop: 'tesco', size, price: 1 }] }); // one pack does 3 mornings of the first and 4 of the second: the cheapest week has both
  const pool = [{ ...egg, id: 'first', ingredients: [{ id: 'three', qty: 50 }] }, { ...egg, id: 'second', ingredients: [{ id: 'four', qty: 50 }] }, ...mains];
  const weeks = [1, 2, 3, 4].map((seed) => plan({ ING: [...ING, oats('three', 150), oats('four', 200)], pool, core: new Set(), kcal: 0, seed }).portions);
  assert.ok(weeks.some((w) => w.first === 3 && w.second === 4), JSON.stringify(weeks));
});
test('the time limit still stops a search that is taking too long', () => {
  const real = Date.now, full = plan({}); let t = 0;
  try { Date.now = () => (t += 100); const cut = plan({ budgetMs: 1600 }); assert.ok(cut, 'it still answers with the best week so far'); assert.ok(cut.tried < full.tried / 2, `tried ${cut.tried} of ${full.tried}`); } finally { Date.now = real; }
});
