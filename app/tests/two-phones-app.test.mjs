// Two phones, one plan (see two-phones.test.mjs), in the real app.js with a stand-in page: what the app does by itself, or only shows, is not a change to the
// plan, and ticks from the other phone finish the shop they belong to.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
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
