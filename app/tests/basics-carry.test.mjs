// Cupboard basics bought or ticked this week are already in the cupboard next week, whichever day the shop is done.
// The weeks live in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs), its own buttons are pressed and its own tick boxes ticked.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NEXT = '2027-01-04', THIRD = '2027-01-11', A = 'soy_honey_chicken', B = 'bacon_chicken_ranch_pasta';
const state = () => { const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? A : B, dinner: i % 2 ? B : A })), wk = (more) => ({ grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi', ...more });
  return { activeWeek: MON, thisMon: MON, nextMon: NEXT, monFirst: true, tab: 'shop', tubs: {}, weeks: { [MON]: wk(), [NEXT]: wk() }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } }; };
const T = (app, k = app.S.activeWeek) => { app.S.activeWeek = k; return app.run('shopTotals(W())').chosen; }, isStaple = (app, id) => app.run('ingById')(id)?.staple, basics = (app, k) => T(app, k).lines.filter((l) => isStaple(app, l.id)).map((l) => l.id).sort();
const change = (app, data, checked = true) => app.run('onChange')({ target: { dataset: data, checked, closest: () => null } }), shop = (app, k = app.S.activeWeek) => { for (const l of T(app, k).lines) change(app, { tick: `aldi:${l.id}`, what: l.id }); };
const again = (app, at) => openApp({ at, state: JSON.parse(JSON.stringify(app.S)) });

test('shop on Monday: next week does not ask for the same basics, that evening or a week later', async () => {
  const app = await openApp({ at: '2026-12-28T12:00', state: state() }), asked = basics(app, MON); assert.ok(asked.length > 5); assert.deepEqual(basics(app, NEXT), asked);
  T(app, MON); shop(app); assert.deepEqual(basics(app, NEXT), []); assert.ok(T(app, NEXT).lines.length > 3, 'fresh food is still on it'); app.S.activeWeek = MON;
  const later = await again(app, '2027-01-04T08:00'); assert.deepEqual(basics(later, NEXT), []);
});
test('the app closed since Monday’s shop and opened a week on: carried, and into the week after too', async () => {
  const app = await openApp({ at: '2026-12-28T12:00', state: state() }); shop(app, MON); const had = JSON.parse(JSON.stringify(app.S)); had.weeks[NEXT].pantry = {}; delete had.weeks[NEXT].carried; // as a version before this one left it
  const b = await openApp({ at: '2027-01-04T08:00', state: had }); assert.deepEqual(basics(b, NEXT), []); b.S.weeks[THIRD].grid = structuredClone(b.S.weeks[NEXT].grid); b.S.weeks[THIRD].portions = { ...b.S.weeks[NEXT].portions }; b.S.weeks[THIRD].shop = 'aldi'; assert.deepEqual(basics(b, THIRD), []);
});
test('"Need it" next week stays needed, and a tick taken off this week is asked for again', async () => {
  const app = await openApp({ at: '2026-12-28T12:00', state: state() }); shop(app, MON); const [one, two] = basicsOf(app); T(app, NEXT); app.press('need', { id: one }); assert.deepEqual(basics(app, NEXT), [one]);
  T(app, MON); assert.deepEqual(basics(app, NEXT), [one]); const b = await again(app, '2026-12-30T12:00'); assert.deepEqual(basics(b, NEXT), [one]); T(b, MON); change(b, { tick: `aldi:${two}`, what: two }, false); assert.deepEqual(basics(b, NEXT), [one, two].sort());
});
const basicsOf = (app) => Object.keys(app.S.weeks[MON].ticks).map((k) => k.split(':')[1]).filter((id) => isStaple(app, id));
test('a basic ticked in this week’s Pantry is there next week, and what is typed next week is left alone', async () => {
  const app = await openApp({ at: '2026-12-28T12:00', state: state() }), [one, two] = basics(app, MON); app.S.weeks[NEXT].pantry[two] = 250; T(app, MON); change(app, { pantry: one }); T(app, NEXT); assert.equal(app.S.weeks[NEXT].pantry[one], true); assert.equal(app.S.weeks[NEXT].pantry[two], 250);
  T(app, MON); change(app, { pantry: one }, false); T(app, NEXT); assert.equal(app.S.weeks[NEXT].pantry[one], undefined);
});
test('fresh food never carries', async () => {
  const app = await openApp({ at: '2026-12-28T12:00', state: state() }); shop(app, MON); T(app, NEXT); assert.ok(Object.keys(app.S.weeks[NEXT].pantry).every((id) => isStaple(app, id)));
});
test('a week already under way when the update arrives is not changed', async () => {
  const s = state(); s.weeks['2026-12-21'] = { ...structuredClone(s.weeks[MON]), ticks: { 'aldi:basmati': true } }; const quiet = structuredClone(s); s.weeks[MON].ticks['aldi:penne'] = true; const app = await openApp({ at: '2026-12-30T12:00', state: s }); T(app, MON); assert.deepEqual(app.S.weeks[MON].pantry, {});
  const b = await openApp({ at: '2026-12-30T12:00', state: quiet }); assert.deepEqual(b.S.weeks[MON].pantry, { basmati: true }, 'one not begun yet is');
});
