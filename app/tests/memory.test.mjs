import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as M from '../memory.js'; import { kcalTargetFor, proteinTargetFor } from '../planner.js';
const read = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const recipes = read('recipes.json').items, ingredients = read('ingredients.json').items, allergens = read('allergens.json').items;

test('kit: everything by default, and never a recipe that needs something missing', () => {
  assert.deepEqual(M.kitOf({}), M.KIT); assert.deepEqual(M.kitOf({ kit: [] }), []);
  assert.equal(recipes.filter((r) => M.missingKit(r, M.kitOf({})).length).length, 0, 'default hides nothing');
  for (const kit of [[], ['microwave'], ['hob'], ['oven', 'hob'], ['air-fryer']]) for (const r of recipes.filter((x) => !M.missingKit(x, kit).length)) assert.ok(r.equipment.every((e) => kit.includes(e) || (r.either || []).includes(e)) && (!r.either || r.either.some((e) => kit.includes(e))), r.id);
  assert.ok(recipes.some((r) => !M.missingKit(r, []).length), 'something can always be made'); assert.deepEqual(M.missingKit({ equipment: ['blender'] }, []), []); assert.deepEqual(M.missingKit({}, []), []);
  assert.equal(M.needsText(['oven']), 'Needs an oven'); assert.equal(M.needsText(['hob', 'air-fryer']), 'Needs a hob and an air fryer'); assert.equal(M.needsText([]), '');
});
test('allergens.json: real ingredients, real allergens, nothing twice', () => {
  const ids = new Set(ingredients.map((i) => i.id));
  for (const [id, list] of Object.entries(allergens)) { assert.ok(ids.has(id), id); assert.ok(list.length && list.every((a) => a in M.ALLERGENS) && new Set(list).size === list.length, id); }
  assert.equal(Object.keys(M.ALLERGENS).length, 14);
  for (const [id, a] of [['milk', 'milk'], ['egg', 'eggs'], ['peanut_butter', 'peanuts'], ['prawns', 'crustaceans'], ['bread', 'gluten'], ['soy_sauce', 'gluten'], ['tahini', 'sesame']]) assert.ok(allergens[id].includes(a), id);
});
test('allergensIn follows what is really bought, and says nothing about the rest', () => {
  const r = { ingredients: [{ id: 'milk' }, { id: 'penne' }, { id: 'not_in_the_file' }] };
  assert.deepEqual(M.allergensIn(r, allergens), ['gluten', 'milk']); assert.deepEqual(M.allergensIn(r, allergens, (id) => (id === 'milk' ? 'soya_milk' : id)), ['gluten', 'soya']); assert.deepEqual(M.allergensIn({ ingredients: [{ id: 'not_in_the_file' }] }, allergens), []);
});
test('carriedOver: check-in amounts, then staples that were there last week', () => {
  const week = { pantry: { chicken: 200, basmati: true, oil: true, new_staple: true, typed: 50 }, rolled: { chicken: 'half', gone: 'most' } }, last = { pantry: { oil: true }, ticks: { 'aldi:basmati': true, 'aldi:chicken': true } };
  assert.deepEqual(M.carriedOver(week, last, (id) => id !== 'chicken'), [{ id: 'chicken', amount: 200 }, { id: 'basmati', amount: true }, { id: 'oil', amount: true }]);
  assert.deepEqual(M.carriedOver({ pantry: {} }, undefined), []); assert.deepEqual(M.carriedOver(undefined, undefined), []);
});
test('a weigh-in offers new targets from 1 kg, once, and knows hand-set ones', () => {
  const s = { weight: 85, goal: 'lose', kcalTarget: kcalTargetFor(85, 'lose'), proteinTarget: proteinTargetFor(85, 'lose') };
  assert.equal(M.weighInOffer(s, 84.1), null); assert.equal(M.weighInOffer(s, 85), null); assert.equal(M.weighInOffer(s, 500), null);
  assert.deepEqual(M.weighInOffer(s, 83), { weight: 83, kcal: kcalTargetFor(83, 'lose'), prot: proteinTargetFor(83, 'lose'), byHand: false });
  assert.ok(M.weighInOffer(s, 86)); assert.equal(M.weighInOffer(s, 83, 83.4), null, 'already said no'); assert.ok(M.weighInOffer(s, 82.2, 83.4));
  assert.equal(M.weighInOffer({ ...s, kcalTarget: 2600 }, 83).byHand, true);
});
const wk = (...ks) => Object.fromEntries(ks.map((k) => [k, { planned: { a: 4, b: 3 }, eaten: { a: 4, b: 2 }, till: null }]));
test('streak: planned and checked in, in a row', () => {
  const MON = '2027-01-25'; const f = (checkins, o = {}) => { const r = M.streakFor({ checkins, ...o }, MON); return [r.weeks, r.best, r.due]; };
  assert.deepEqual(f({}), [0, 0, false]); assert.deepEqual(f(undefined), [0, 0, false]);
  assert.deepEqual(f(wk('2027-01-18')), [1, 1, false]); assert.deepEqual(f(wk('2027-01-11', '2027-01-18', '2027-01-25')), [3, 3, false]);
  assert.deepEqual(f(wk('2026-12-28', '2027-01-04', '2027-01-18')), [1, 2, false], 'a missed week starts it again; the best stays');
  assert.deepEqual(f(wk('2026-12-28', '2027-01-04', '2027-01-11')), [0, 3, false], 'last week missed');
  assert.deepEqual(f(wk('2027-01-04', '2027-01-11'), { weeks: { '2027-01-18': { portions: { a: 7 } } } }), [2, 2, true], 'last week can still be checked in');
  assert.deepEqual(f({ ...wk('2027-01-11'), '2027-01-18': { planned: { a: 6 }, eaten: { a: 6 } } }), [0, 1, false], '6 meals is not a planned week');
  assert.deepEqual(f({}, { streak: { best: 4 } }), [0, 4, false]); assert.equal(M.streakFor({ checkins: wk('2027-01-18') }, MON).lastWeek, '2027-01-18');
  assert.equal(M.streakFor({ checkins: wk('2026-12-21', '2026-12-28', '2027-01-04') }, '2027-01-04').weeks, 3, 'across new year');
});
test('money saved: till first, then the list, never negative, unknown weeks left out', () => {
  const checkins = { a: { eaten: { x: 10 }, till: 30 }, b: { eaten: { x: 10 }, till: null }, c: { eaten: { x: 2 }, till: 50 }, d: { eaten: { x: 9 }, till: null }, e: { eaten: {}, till: 0 } }, log = { a: { total: 99 }, b: { total: 20 } };
  assert.deepEqual(M.savedTotal(log, checkins, 4.25), { saved: 35, weeks: 4, meals: 22, spent: 100 });
  assert.equal(M.savedTotal(log, checkins, null).saved, 0); assert.equal(M.savedTotal(undefined, undefined, 4.25).weeks, 0);
  assert.equal(M.benchmarkOf({}), 4.25); assert.equal(M.benchmarkOf({ savedClubcard: true }), 3.85); assert.equal(M.benchmarkOf({ savedVs: 'takeaway' }), null); assert.equal(M.benchmarkOf({ savedVs: 'takeaway', takeawayPrice: 11 }), 11);
});
