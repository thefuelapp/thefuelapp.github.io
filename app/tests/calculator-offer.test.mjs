// v111: people who set up before the calculator existed are offered it once, on Home. The real app.js, run in Node.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { energyFor } from '../planner.js';
const AT = '2027-01-04T12:00', old = (more = {}) => ({ tab: 'home', settings: { onboarded: true, weight: 80, goal: 'build', kcalTarget: 2850, proteinTarget: 160, avoid: [], budget: 50, ...more } });
const BODY = { sex: 'm', age: 22, height: 180, weight: 80, activity: 'active' }, shown = (a) => /id="calccard"/.test(a.run('renderHome()'));
const again = (a) => openApp({ at: AT, state: a.saved() }); // the app closed and opened

test('somebody already set up is offered it, and "No thanks" is for good', async () => {
  let a = await openApp({ at: AT, state: old() }); assert.ok(shown(a)); assert.match(a.run('renderHome()'), /2,850 kcal/); assert.equal(a.page.intro.hidden, true, 'nothing opens by itself');
  a.press('calc-no'); assert.ok(!shown(a)); a = await again(a); assert.ok(!shown(a)); assert.equal(a.S.settings.calcAsked, true); assert.equal(a.S.settings.kcalTarget, 2850, 'the targets were left alone');
});
test('starting it counts as asked too, and leaving halfway changes nothing', async () => {
  let a = await openApp({ at: AT, state: old() }); a.press('calc-start'); assert.equal(a.page.intro.hidden, false); assert.match(a.page.intro.innerHTML, /Step 1 of 4/);
  a.press('intro-goal', { goal: 'lose' }); assert.match(a.page.intro.innerHTML, /Step 2 of 4/); a.press('calc-close'); assert.equal(a.page.intro.hidden, true);
  a = await again(a); assert.ok(!shown(a)); assert.deepEqual([a.S.settings.goal, a.S.settings.kcalTarget, a.S.settings.proteinTarget, a.S.settings.sex], ['build', 2850, 160, undefined]);
});
test('going through with it saves the answers and the targets, and goes back to the app, not on to budget and foods', async () => {
  const a = await openApp({ at: AT, state: old() }); a.press('calc-start'); a.press('intro-goal', { goal: 'lose' }); Object.assign(a.run('INTRO').body, BODY);
  a.press('intro-body'); a.press('intro-activity', { v: 'active' }); assert.match(a.page.intro.innerHTML, /Until now: 2,850 kcal and 160g protein/);
  a.press('intro-targets'); const want = energyFor({ ...BODY, goal: 'lose' }); assert.equal(a.page.intro.hidden, true);
  assert.deepEqual([a.S.settings.goal, a.S.settings.kcalTarget, a.S.settings.proteinTarget, a.S.settings.height], ['lose', want.kcal, want.prot, 180]); assert.equal(a.S.settings.budget, 50); assert.ok(!shown(a));
});
test('nobody new sees it: not before set-up, not during, not after', async () => {
  const a = await openApp({ at: AT }); assert.ok(!shown(a), 'before');
  a.press('intro-start'); assert.match(a.page.intro.innerHTML, new RegExp(`Step 1 of ${a.run('LAST_STEP')}`)); a.press('intro-goal', { goal: 'lean' }); assert.ok(!shown(a), 'during'); Object.assign(a.run('INTRO').body, BODY);
  a.press('intro-body'); a.press('intro-activity', { v: 'light' }); a.press('intro-targets'); assert.match(a.page.intro.innerHTML, new RegExp(`Step 5 of ${a.run('LAST_STEP')}`)); a.press('intro-done'); assert.equal(a.S.settings.onboarded, true); assert.ok(!shown(a), 'after');
});
test('somebody who has used the calculator already is not offered it, and it stays in Settings for everybody', async () => {
  const done = await openApp({ at: AT, state: old(BODY) }); assert.ok(!shown(done)); assert.match(done.run('renderSettings()'), /data-action="calc-start"[^]*?Work them out again/);
  const no = await openApp({ at: AT, state: old({ calcAsked: true }) }); assert.match(no.run('renderSettings()'), /data-action="calc-start"[^]*?Work them out for me/);
});
test('"Show the intro again" is still the whole set-up after the short one', async () => {
  const a = await openApp({ at: AT, state: old() }); a.press('calc-start'); a.press('calc-close'); a.press('intro'); assert.match(a.page.intro.innerHTML, new RegExp(`Step 1 of ${a.run('LAST_STEP')}`));
});
test('an answer that is not an answer is dropped from a saved copy', async () => { assert.ok(shown(await openApp({ at: AT, state: old({ calcAsked: 'x' }) }))); });
