// The calorie calculator: the sums (planner.js), its place in the set-up questions, and what happens to the answers afterwards (the real app.js, in Node).
import test from 'node:test'; import assert from 'node:assert/strict';
import * as P from '../planner.js'; import { weighInOffer } from '../memory.js'; import { openApp } from './helpers/app-in-node.mjs'; import { openApp as openFns } from './helpers/open-app.mjs';
const man = { sex: 'm', age: 22, height: 180, weight: 80, activity: 'active' }, woman = { sex: 'f', age: 25, height: 165, weight: 62, activity: 'light' };
const adds = (e) => e.prot * 4 + e.carbs * 4 + e.fat * 9, words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('maintenance is Mifflin-St Jeor times the activity factor', () => {
  assert.equal(P.energyFor({ ...man, goal: 'lean' }).bmr, 1820); // 10 × 80 + 6.25 × 180 − 5 × 22 + 5
  assert.equal(P.energyFor({ ...woman, goal: 'lean' }).bmr, 1365); // 10 × 62 + 6.25 × 165 − 5 × 25 − 161 = 1365.25
  assert.deepEqual(Object.entries(P.ACTIVITY), [['sitting', 1.2], ['light', 1.375], ['active', 1.55], ['very', 1.725], ['athlete', 1.9]]);
  assert.equal(P.energyFor({ ...man, goal: 'lean' }).maintenance, 2800); // 1820 × 1.55 = 2821, to the nearest 50
});
test('the goal moves it: 20% under, 10% over, or not at all', () => {
  const kcal = (goal) => P.energyFor({ ...man, goal }).kcal;
  assert.equal(kcal('lose'), 2250); assert.equal(kcal('build'), 3100); assert.equal(kcal('lean'), 2800); assert.equal(kcal('eatwell'), 2800);
  assert.equal(P.energyFor({ ...man, goal: 'lose' }).prot, 160); assert.equal(P.energyFor({ ...man, goal: 'build' }).prot, 160); // 2 g a kilo
});
test('for everybody the calculator takes: the macros add up to the calories, and the target stays inside the limits', () => {
  for (const sex of ['m', 'f']) for (let age = 16; age <= 80; age += 16) for (let height = 120; height <= 220; height += 10) for (let weight = 30; weight <= 200; weight += 8.5) for (const activity in P.ACTIVITY) for (const goal in P.GOAL_CHANGE) {
    const who = { sex, age, height, weight, activity, goal }, e = P.energyFor(who); if (!e) { assert.ok(P.bodyProblem(who)); continue; }
    const at = JSON.stringify([who, e]); assert.equal(adds(e), e.kcal, at); assert.ok(e.kcal >= 1200 && e.kcal <= 4500, at); for (const g of [e.prot, e.carbs, e.fat]) assert.ok(Number.isInteger(g) && g > 0, at);
    assert.ok(e.prot * 4 <= e.kcal * 0.4, at); if (goal === 'lose' && e.kcal > 1200) assert.ok(e.kcal <= e.maintenance && e.kcal >= Math.min(P.kcalFloor(sex), e.maintenance), at);
  }
});
test('macros for targets set by hand add up too, and never go below nothing', () => {
  for (let kcal = 1200; kcal <= 4500; kcal += 50) for (let p = 80; p <= 260; p += 5) { const m = P.macrosFor(kcal, p); assert.equal(p * 4 + m.carbs * 4 + m.fat * 9, kcal, `${kcal} ${p}`); assert.ok(m.carbs >= 0 && m.fat >= 0); }
  assert.deepEqual(P.macrosFor(300, 100), { fat: 0, carbs: 0 });
});
test('who is not given a cut: under 18, or already light. And how low it goes', () => {
  const young = P.energyFor({ ...man, age: 17, goal: 'lose' }); assert.equal(young.held, 'young'); assert.equal(young.kcal, young.maintenance);
  const light = P.energyFor({ ...woman, height: 172, weight: 50, goal: 'lose' }); assert.equal(light.held, 'light'); assert.equal(light.kcal, light.maintenance);
  assert.deepEqual([P.energyFor({ ...woman, age: 60, height: 155, weight: 52, activity: 'sitting', goal: 'lose' })].map((e) => [e.kcal, e.held]), [[1200, 'floor']]);
  assert.deepEqual([P.energyFor({ ...man, age: 60, height: 165, weight: 62, activity: 'sitting', goal: 'lose' })].map((e) => [e.kcal, e.held]), [[1500, 'floor']]);
  assert.deepEqual([P.energyFor({ ...man, height: 200, weight: 150, activity: 'athlete', goal: 'build' })].map((e) => [e.kcal, e.held]), [[4500, 'cap']]);
  assert.equal(P.energyFor({ ...man, weight: 160, goal: 'lose' }).prot, 195); // 2 g for each kilo up to a BMI of 30 (97 kg here), not 320 g
});
test('answers that are missing or cannot be right are named', () => {
  assert.equal(P.bodyProblem({}), 'sex'); assert.equal(P.bodyProblem({ sex: 'm' }), 'age'); assert.equal(P.bodyProblem({ ...man, age: 15 }), 'age'); assert.equal(P.bodyProblem({ ...man, age: 81 }), 'age');
  assert.equal(P.bodyProblem({ ...man, height: 18 }), 'height'); assert.equal(P.bodyProblem({ ...man, weight: 201 }), 'weight'); assert.equal(P.bodyProblem({ ...man, weight: NaN }), 'weight');
  assert.equal(P.bodyProblem({ ...man, height: 120, weight: 180 }), 'both'); assert.equal(P.bodyProblem(man), ''); assert.equal(P.energyFor({ ...man, activity: 'toString' }), null);
});

const fresh = async () => { const a = await openApp({ at: '2026-12-30T12:00' }); return { ...a, step: () => a.run('INTRO.step'), words: () => words(a.page.intro.innerHTML), tell: (b) => a.run(`Object.assign(INTRO.body, ${JSON.stringify(b)})`) }; };
test('set-up: goal, about you, activity, your numbers, budget. Each is asked once', async () => {
  const a = await fresh(); a.press('intro-start'); a.press('intro-goal', { goal: 'lose' });
  assert.equal(a.step(), 2); assert.match(a.words(), /A bit about you/); assert.doesNotMatch(a.page.intro.innerHTML, /value="85"/, 'the starting weight is not shown as if they had typed it');
  a.press('intro-body'); assert.equal(a.step(), 2, 'Next waits for the answers'); assert.match(a.hint(), /male or female/);
  a.press('intro-sex', { v: 'm' }); a.tell({ age: 22, height: 180.34, weight: 80 }); a.press('intro-body'); assert.equal(a.step(), 3); assert.match(a.words(), /How active are you/);
  const before = a.S.settings.kcalTarget; a.press('intro-activity', { v: 'active' }); assert.equal(a.step(), 4);
  for (const t of ['Maintenance calories 2,800', 'Your daily target', '2,250', 'Protein 160 g', 'About 20% under maintenance']) assert.ok(a.words().includes(t), `${t}: ${a.words()}`);
  assert.equal(a.S.settings.kcalTarget, before, 'nothing is changed until they say so'); a.press('intro-targets'); assert.equal(a.step(), 5); assert.match(a.words(), /Cooking for how many/); a.press('intro-people', { n: 1 }); assert.match(a.words(), /Weekly food budget/);
  const st = a.saved().settings; assert.deepEqual([st.sex, st.age, st.height, st.weight, st.activity, st.goal, st.kcalTarget, st.proteinTarget], ['m', 22, 180, 80, 'active', 'lose', 2250, 160]);
  a.press('intro-budget', { budget: 40 }); while (a.step() < a.run('LAST_STEP')) a.press('intro-next'); assert.match(a.words(), /160g of protein and 2,250 kcal a day, on £40/);
  while (a.step() > 4) a.press('intro-back'); assert.match(a.words(), /2,800/, 'Back keeps the answers'); a.press('intro-done'); assert.equal(a.saved().settings.onboarded, true);
});
test('set-up again: what they said before is filled in, in the units they used, and a weight from before the calculator too', async () => {
  const a = await openApp({ at: '2026-12-30T12:00', state: { settings: { onboarded: true, goal: 'build', avoid: [], budget: 40, ...man, heightUnit: 'ft', weightUnit: 'st', kcalTarget: 3100, proteinTarget: 160 } } });
  a.press('intro'); a.press('intro-goal', { goal: 'build' }); const vals = [...a.page.intro.innerHTML.matchAll(/placeholder="–" value="(\d*)"/g)].map((m) => m[1]); assert.deepEqual(vals, ['22', '5', '11', '12', '8']);
  a.press('intro-body'); a.press('intro-activity', { v: 'active' }); a.press('intro-targets'); assert.deepEqual([a.S.settings.height, a.S.settings.weight, a.S.settings.kcalTarget], [180, 80, 3100], 'pressing through changes nothing');
  const old = await openApp({ at: '2026-12-30T12:00', state: { settings: { onboarded: true, goal: 'build', avoid: [], budget: 40, weight: 74.5 } } }); old.press('intro'); old.press('intro-goal', { goal: 'build' }); assert.match(old.page.intro.innerHTML, /value="74.5"/);
});
test('later on: a new weight, a new goal and "Reset" all use the calculator, and people set up before it keep the old rule', () => {
  const now = { ...man, goal: 'lose', kcalTarget: 2250, proteinTarget: 160 }, was = (o) => { const e = P.energyFor({ ...now, ...o }); return { kcal: e.kcal, prot: e.prot, byHand: false }; };
  assert.deepEqual(P.retargetFor({ ...now, weight: 90 }, 80, 'lose'), was({ weight: 90 })); assert.deepEqual(P.retargetFor({ ...now, goal: 'build' }, 80, 'lose'), was({ goal: 'build' })); assert.deepEqual(weighInOffer(now, 76), { weight: 76, ...was({ weight: 76 }) });
  assert.equal(P.retargetFor({ ...now, weight: 90, kcalTarget: 2500 }, 80, 'lose').byHand, true); assert.equal(P.retargetFor(now, 80, 'lose'), null);
  const { sex, ...older } = now; assert.deepEqual(P.targetsFor(older), { kcal: P.kcalTargetFor(80, 'lose'), prot: P.proteinTargetFor(80, 'lose') });
});
test('a broken save or account copy cannot put a wrong answer into the sums', async () => {
  const a = await openFns({ settings: { onboarded: true, sex: '<b>', age: 400, height: '180', activity: 'constructor', heightUnit: 'x', weightUnit: 'st', avoid: [] } }); for (const k of ['sex', 'age', 'height', 'activity', 'heightUnit']) assert.equal(a.S.settings[k], undefined, k); assert.equal(a.S.settings.weightUnit, 'st');
  const b = await openFns({ settings: { onboarded: true, ...man, avoid: [] } }); for (const k in man) assert.equal(b.S.settings[k], man[k], k);
});
test('meals are sized to the new targets, and the weekly nudge never offers to go under the floor', async () => {
  const size = async (goal) => { const e = P.energyFor({ ...man, goal }), a = await openFns({ settings: { onboarded: true, ...man, goal, avoid: [], kcalTarget: e.kcal, proteinTarget: e.prot } }); return P.kcalPerPortion(a.run('REC()').find((r) => r.id === 'chicken_curry'), a.run('ING()')); };
  assert.ok(await size('build') > await size('lose'));
  const grid = Array.from({ length: 7 }, () => ({ breakfast: null, lunch: 'chicken_curry', dinner: null })), weights = [['2026-12-01', 80], ['2026-12-10', 80], ['2026-12-18', 80], ['2026-12-28', 80]].map(([date, kg]) => ({ date, kg }));
  const home = async (kcalTarget) => { const a = await openApp({ at: '2026-12-28T12:00', state: { activeWeek: '2026-12-28', monFirst: true, tab: 'home', tubs: {}, weights, weeks: { '2026-12-28': { grid, portions: P.gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, ...man, goal: 'lose', avoid: [], budget: 50, kcalTarget, proteinTarget: 160 } } }); return a.run('renderHome()'); };
  assert.match(await home(2250), /take off 200 kcal/); assert.doesNotMatch(await home(1600), /take off 200 kcal/);
});
// Seen in Chrome on 1 January 2027: pressing Next took the rulers off the page, each sent one last scroll to 0, and the height just typed became 120 cm.
test('a ruler that has been taken off the page cannot change an answer', async () => {
  const a = await fresh(), on = {}, input = { value: '', addEventListener() {} }, ruler = { isConnected: true, scrollLeft: 0, setAttribute() {}, addEventListener: (type, fn) => { on[type] = fn; } };
  const box = { dataset: { dial: 'height' }, querySelector: (s) => (s === '.dl-ruler' ? ruler : null), querySelectorAll: () => [input], classList: { toggle() {}, remove() {} } }; a.tell({ height: 180 }); a.run('wireDial')(box); assert.equal(ruler.scrollLeft, 600, 'it opens on the answer');
  ruler.scrollLeft = 650; on.scroll(); assert.equal(a.run('INTRO.body.height'), 185, 'a finger moves it'); ruler.isConnected = false; ruler.scrollLeft = 0; on.scroll(); assert.equal(a.run('INTRO.body.height'), 185);
});
