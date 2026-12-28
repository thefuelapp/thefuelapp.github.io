// Two phones, one plan (see two-phones.test.mjs), in the real app.js with a stand-in page: what the app does by itself, or only shows, is not a change to the
// plan, and ticks from the other phone finish the shop they belong to.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js'; import { marksOf } from '../cloud.js';
const MON = '2026-12-28', NEXT = '2027-01-04', EARLY = '2026-12-28T08:00:00.000Z', A = 'soy_honey_chicken', B = 'bacon_chicken_ranch_pasta';
const state = () => { const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? A : B, dinner: i % 2 ? B : A })), wk = () => ({ grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' });
  return { activeWeek: MON, thisMon: MON, nextMon: NEXT, monFirst: true, tab: 'home', tubs: {}, owner: 'me', updatedAt: EARLY, planEdit: EARLY, weeks: { [MON]: wk(), [NEXT]: wk() }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } }; };
const open = (swap) => openApp({ at: '2026-12-29T12:00', state: state(), swap }), unchanged = (app) => { app.press('go-tab', { to: 'home' }); assert.equal(app.S.updatedAt, EARLY); assert.equal(app.S.planEdit, EARLY); };

test('opening Pantry is not a change to the plan', async () => {
  const app = await open(); for (const to of ['plan', 'shop', 'cook', 'more', 'pantry', 'settings']) { app.press('go-tab', { to }); app.run('render()'); } unchanged(app);
});
test('getting the "bring 3 mates" code, for a link or a picture, is not a change to the plan', async () => {
  const app = await open({ cloud: { enabled: true, user: null, status: 'signed-out' }, mateCode: async () => ({ code: 'ABC123', secret: 's' }) }); assert.equal(await app.run('matesCode()'), 'ABC123'); assert.equal(app.S.mate.code, 'ABC123'); assert.equal(app.saved().mate.code, 'ABC123', 'kept on the phone'); unchanged(app);
});
for (const week of [MON, NEXT]) for (const last of ['this phone', 'the other phone']) test(`half the shop ticked on each phone: it is done and logged, with ${week === MON ? 'this' : 'next'} week on screen and the plan last changed on ${last}`, async () => {
  const app = await open(); app.run('agree')(EARLY, app.run('ticksOf')(app.S)); const theirs = JSON.parse(JSON.stringify(app.S)), later = '2026-12-29T11:00:00.000Z';
  const keys = app.run('shopTotals(W())').chosen.lines.map((l) => `aldi:${l.id}`), half = keys.length >> 1; assert.ok(half > 2);
  for (const k of keys.slice(half)) theirs.weeks[MON].ticks[k] = true; Object.assign(theirs, { updatedAt: later, activeWeek: week, ...(last === 'the other phone' ? { planEdit: later } : {}) });
  for (const k of keys.slice(0, half)) app.S.weeks[MON].ticks[k] = true; app.run('save')(true); if (last === 'this phone') { app.S.settings.budget = 60; app.run('save')(); }
  app.press('week', { week }); app.run('settle')(theirs, '');
  assert.ok(app.S.weeks[MON].done, 'the shop is done'); assert.equal(app.S.spendLog[MON].total, app.S.weeks[MON].done.total); assert.equal(app.S.weeks[NEXT].done, undefined); assert.equal(app.S.spendLog[NEXT], undefined); assert.equal(app.S.activeWeek, week, 'the week on screen stays');
  const was = [app.S.updatedAt, app.S.planEdit]; app.press('go-tab', { to: 'shop' }); assert.deepEqual([app.S.updatedAt, app.S.planEdit], was, 'and it was saved with the ticks, not found out at the next tap');
});

// A week both phones changed is one piece, and only one of the two stays. So nothing that is a mere tick, or that the app writes down by itself, may make a week look changed. A fix that adds such a field: name it in ownWeek (cloud.js).
const tick = (app, k, checked = true) => app.run('onChange')({ target: { dataset: { tick: k, what: k }, checked, closest: () => null } }), copy = (x) => JSON.parse(JSON.stringify(x));
const lines = (app) => { app.press('go-tab', { to: 'shop' }); return app.run('shopTotals(W())').chosen.lines.map((l) => `aldi:${l.id}`); };
test('ticking the list, finishing the shop, putting something back, looking round and ticking off a meal as cooked do not make a week look changed', async () => {
  const app = await open(), says = () => Object.fromEntries(Object.entries(marksOf(app.S)).filter(([p]) => /^weeks\/[\d-]+$/.test(p))), was = says(), same = (what) => assert.deepEqual(says(), was, what); assert.equal(Object.keys(was).length, 2);
  const all = lines(app); same('looking at the list'); for (const k of all) tick(app, k); assert.ok(app.S.weeks[MON].done, 'the shop is done'); same('ticks and a finished shop'); tick(app, all[0], false); same('one put back'); tick(app, all[0]);
  for (const to of ['plan', 'cook', 'pantry', 'more', 'home', 'shop']) { app.press('go-tab', { to }); app.run('render()'); } app.back(); same('looking round'); app.press('cook-done', { id: A, on: '1' }); assert.ok(app.S.weeks[MON].cooked[A]); same('a cooked meal');
  app.S.weeks[MON].cookDay = 3; assert.notDeepEqual(says(), was, 'a real change does show');
});
for (const last of ['this phone', 'the other phone']) test(`£31.40 typed from the receipt on one phone, the shop finished on the other, and the last change on ${last}: the £31.40 stays on both`, async () => {
  const typed = { shop: 'aldi', total: 31.4, weekly: 31.4, source: 'till', date: '2026-12-29', budget: 50, meals: 9 }, t = last === 'this phone' ? '2026-12-28T09:00:00.000Z' : '2027-01-20T09:00:00.000Z';
  const app = await open(); app.run('agree')(EARLY, copy(app.S)); const theirs = copy(app.S); for (const k of lines(app)) tick(app, k); const own = app.S.spendLog[MON].total; assert.ok(own > 0 && own !== 31.4); app.S.settings.budget = 60; app.run('save')(); const finished = copy(app.S);
  Object.assign(theirs, { spendLog: { [MON]: { ...typed } }, updatedAt: t, planEdit: t }); app.run('settle')(theirs, ''); assert.deepEqual(app.S.spendLog[MON], typed, 'finished here, typed there'); assert.ok(app.S.weeks[MON].done); assert.equal(app.S.settings.budget, 60); assert.deepEqual(app.S.replaced || [], []);
  const other = await open(); other.run('agree')(EARLY, copy(other.S)); other.S.spendLog = { [MON]: { ...typed } }; other.S.settings.weight = 79; other.run('save')(); Object.assign(finished, { updatedAt: t, planEdit: t }); other.run('settle')(finished, '');
  assert.deepEqual(other.S.spendLog[MON], typed, 'typed here, finished there'); assert.ok(other.S.weeks[MON].done, 'and the shop is done here too'); assert.equal(other.S.settings.budget, 60); assert.equal(other.S.settings.weight, 79); assert.deepEqual(other.S.replaced || [], []);
});
