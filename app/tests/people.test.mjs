// v112: cooking for more than one. The week, the targets and a share stay one person's; the list, the pots and the cost are for everybody.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as M from '../memory.js'; import * as P from '../planner.js'; import { openApp } from './helpers/app-in-node.mjs'; import { planWeek } from '../autoplan.js'; import { ING, RAW, ALL } from './helpers/plan-week.mjs';
const AT = '2027-01-04T12:00', PORTIONS = { chilli: 4, soy_honey_chicken: 4, tuna_pasta: 4, eggs_toast: 7 };
const app = async (people, more = {}) => { const a = await openApp({ at: AT, state: { settings: { onboarded: true, weight: 80, goal: 'lean', kcalTarget: 2500, proteinTarget: 150, avoid: [], budget: 50, ...(people ? { people } : {}), ...more } } }); a.S.activeWeek = a.S.nextMon; a.week().portions = { ...PORTIONS }; a.run('relayout(W())'); return a; };
const num = (a, code) => a.run(code);

test('the list is for everybody, and packs are shared, so four do not pay four times', async () => {
  const one = await app(1), four = await app(4), n1 = num(one, 'shopTotals(W())'), n4 = num(four, 'shopTotals(W())');
  for (const id of Object.keys(n1.needsAll)) assert.ok(Math.abs(n4.needsAll[id] - 4 * n1.needsAll[id]) < 1e-6, id);
  assert.ok(n4.chosen.weekly > 2 * n1.chosen.weekly && n4.chosen.weekly < 4 * n1.chosen.weekly, `${n1.chosen.weekly} → ${n4.chosen.weekly}`);
  assert.deepEqual(num(await app(0), 'shopTotals(W())').needsAll, n1.needsAll, 'never asked = one');
});
test('targets, portions and protein a day are still one person\'s', async () => {
  const one = await app(1), three = await app(3), stats = 'P.gridStats(W().grid, REC(), ING(), snackExtra(W()), W().days)'; assert.deepEqual(num(three, stats), num(one, stats)); assert.deepEqual(num(three, 'REC().map((r) => r.ingredients)'), num(one, 'REC().map((r) => r.ingredients)')); assert.deepEqual([three.S.settings.kcalTarget, three.S.settings.proteinTarget], [2500, 150]);
});
test('something added to the shop is not multiplied', async () => { const a = await app(3); a.S.extras = [{ id: 'milk', qty: 2000 }]; const before = num(a, "shopNeeds(W(), REC()).needsAll.milk"); a.S.settings.people = 1; const now = num(a, "shopNeeds(W(), REC()).needsAll.milk"); const meals = now - 2000; assert.ok(Math.abs(before - (2000 + 3 * meals)) < 1e-6); });
test('Cook scales the pot, the tubs and the amounts, for a batch and for a meal made fresh', async () => {
  const a = await app(3), cooked = (x) => { const d = num(x, 'cookData(W())'); return Object.fromEntries([...d.rs.list.map((y) => [`batch ${y.recipe.id}`, y.portions]), ...d.fresh.map((y) => [`fresh ${y.recipe.id}`, y.portions])]); }, one = cooked(await app(1)), three = cooked(a); assert.ok(one['batch chilli'] === 4 && one['fresh eggs_toast'] === 7, JSON.stringify(one)); assert.deepEqual(three, Object.fromEntries(Object.entries(one).map(([k, n]) => [k, n * 3])));
  const page = num(a, "(() => { const { rs, fm, fresh } = cookData(W()); return cookPage(W(), 'chilli', rs, fm, fresh) + cookPage(W(), 'eggs_toast', rs, fm, fresh); })()"); assert.match(page, /Get out, for 12</); assert.match(page, /3 each time/); assert.match(page, /12 portions is a lot for one pan/); assert.match(page, /Get out, for all 3 of you/); assert.doesNotMatch(page, /not in the week grid/);
  const mince = (await app(1)).run("P.scaleIngredients(asBought(recById('chilli')), 12, ING()).find((x) => x.id === 'beef_mince_5').qty"); assert.ok(page.includes(P.fmtQty(mince, 'g')), 'the amount for twelve');
});
test('a meal costs what one plate costs, not what the table does', async () => { const one = await app(1), four = await app(4), pm = (a) => +num(a, 'renderHome()').match(/A meal costs<\/span><b>£([\d.]+)/)[1]; assert.ok(pm(four) <= pm(one) && pm(four) > pm(one) / 2, `${pm(one)} → ${pm(four)}`); assert.match(num(four, 'renderHome()'), /19 each|\d+ each/); });
test('a shared week is priced for one, whoever shares it', async () => { assert.deepEqual(num(await app(4), 'weekNumbers(W())'), num(await app(1), 'weekNumbers(W())')); });
test('Fuel plans inside the budget for everybody', () => {
  const core = new Set(RAW.filter((r) => r.core).map((r) => r.id)), by = Object.fromEntries(ING.map((i) => [i.id, i])), choiceOf = (id) => (by[id]?.choices?.length ? [by[id].choices[0]] : null), base = { P, ING, pool: RAW.filter((r) => r.core && !r.slots.includes('snack')), core, days: ALL, cookDay: 6, kcal: 2400, protein: 140, pantry: {}, choiceOf, budgetMs: 30000 };
  for (const [people, budget] of [[2, 75], [4, 140]]) { const w = planWeek({ ...base, people, budget }); assert.ok(w.ok, `${people}: ${w.problems} £${w.weekly}`); assert.ok(w.weekly <= budget && w.weekly > budget / 3); assert.ok(w.protein >= 140, 'protein a person'); assert.equal(Object.values(w.portions).reduce((t, n) => t + n, 0), 21, 'the week itself is one person\'s'); }
});
test('set-up: one tap picks it and moves on, and the budgets offered are for that many', async () => {
  const a = await openApp({ at: AT }), html = () => a.page.intro.innerHTML; a.press('intro-start'); a.run('introStep(STEP.people)'); assert.match(html(), /Cooking for how many/); assert.doesNotMatch(html(), /opt head on/, 'nothing looks chosen yet'); a.press('intro-people', { n: 2 });
  assert.match(html(), /For both of you together/); assert.deepEqual([...html().matchAll(/data-budget="(\d+)"/g)].map((m) => +m[1]), [60, 80, 100, 120]); assert.equal(a.saved().settings.people, 2); assert.equal(a.S.settings.budget, 100, 'the starting budget grows too'); a.press('intro-back'); assert.match(html(), /opt head on" data-action="intro-people" data-n="2"/);
  a.press('intro-people', { n: 6 }); assert.deepEqual([...html().matchAll(/data-budget="(\d+)"/g)].map((m) => +m[1]), [180, 240, 300]);
});
test('Settings changes it later, the budget goes with it, and money that has to last does not', async () => {
  const a = await app(1); assert.match(num(a, 'renderSettings()'), /Cooking for[^]*?Just me/); a.press('people', { n: 3 }); assert.deepEqual([a.S.settings.people, a.S.settings.budget], [3, 150]); assert.match(num(a, "settingsSheet('people')"), /about £50 each/); a.press('people', { n: 1 }); assert.equal(a.S.settings.budget, 50);
  a.S.loan = { left: 200, until: '2027-02-01', perWeek: 50 }; a.press('people', { n: 2 }); assert.equal(a.S.settings.budget, 50);
  for (const bad of [0, 7, 2.5, '2', null]) assert.equal((await openApp({ at: AT, state: { settings: { onboarded: true, avoid: [], people: bad } } })).S.settings.people, undefined, String(bad));
});
test('money saved counts everybody\'s meals', () => { const log = { '2027-01-04': { total: 60 } }; assert.equal(M.savedTotal(log, { '2027-01-04': { eaten: { chilli: 10 }, people: 2 } }, 4).saved, 20); assert.equal(M.savedTotal(log, { '2027-01-04': { eaten: { chilli: 10 } } }, 4).saved, 0); });
test('more people after the shopping was ticked: the line opens again for the extra', async () => {
  const a = await app(1); a.week().shop = 'tesco'; a.week().ticks = { 'tesco:beef_mince_5': true }; a.run('noteBought(W())'); assert.ok(num(a, "shopTotals(W()).chosen.lines.find((l) => l.id === 'beef_mince_5').got")); a.press('people', { n: 4 }); const l = num(a, "shopTotals(W()).chosen.lines.find((l) => l.id === 'beef_mince_5')"); assert.equal(l.got, false); assert.ok(l.more.need < l.need);
});
