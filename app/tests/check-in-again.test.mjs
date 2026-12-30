// "Check in on this week again" opens with the answers already given, and finishing it replaces them: nothing is counted twice.
// The check-in lives in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs) and its own buttons are pressed.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', SUN = '2027-01-03T18:00', A = 'soy_honey_chicken', E = 'eggs_toast';
const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: E, lunch: null, dinner: i > 4 ? A : null }));
const state = () => ({ activeWeek: MON, monFirst: true, tab: 'more', tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 5, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50, kcalTarget: 2500, proteinTarget: 160 } });
const words = (app) => app.page['sheet-inner'].innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), html = (app) => app.page['sheet-inner'].innerHTML;
const box = (app, id, v) => app.fill(id, v), shut = (app) => { delete app.page['ci-till']; delete app.page['ci-weight']; };
function checkin(app, { less = 0, more = 0, till, portions, weight, out } = {}) { shut(app); app.press('checkin-start', { week: MON }); for (let i = 0; i < less; i++) app.press('checkin-eaten', { id: A, d: '-1' }); for (let i = 0; i < more; i++) app.press('checkin-eaten', { id: A, d: '1' }); if (out) app.press('checkin-out', { n: String(out) });
  app.press('checkin-next'); if (till !== undefined) box(app, 'ci-till', till); app.press('checkin-next'); shut(app); if (weight) box(app, 'ci-weight', weight); if (portions) app.press('checkin-portions', { p: portions }); app.press('checkin-plan'); shut(app); app.S.activeWeek = MON; }
const kept = (app) => JSON.parse(JSON.stringify({ tubs: app.S.tubs, meals: app.S.meals, log: { ...app.S.spendLog[MON] }, kcal: app.S.settings.kcalTarget, weights: app.S.weights, saved: { ...app.S.checkins[MON], at: 0 } }));
const first = { less: 1, till: 38.2, portions: 'more', weight: 80.5, out: 2 };

test('it opens with the answers given before', async () => {
  const app = await openApp({ at: SUN, state: state() }); checkin(app, first); app.press('checkin-start', { week: MON });
  assert.match(words(app), /planned ×2 · 1 not eaten/); assert.match(html(app), /class="chip on" data-action="checkin-out" data-n="2"/); assert.match(words(app), /last time/i);
  app.press('checkin-next'); assert.match(html(app), /id="ci-till"[^>]*value="38.2"/); app.press('checkin-next'); assert.match(html(app), /class="chip on" data-action="checkin-portions" data-p="more"/); assert.match(html(app), /id="ci-weight"[^>]*value="80.5"/);
});
test('finishing it with nothing changed changes nothing', async () => {
  const app = await openApp({ at: SUN, state: state() }); checkin(app, first); const was = kept(app); assert.deepEqual(was.tubs, { [A]: 1 }); assert.equal(was.meals[E].eaten, 7); assert.equal(was.kcal, 2750); checkin(app); checkin(app); assert.deepEqual(kept(app), was);
  app.S.tubs[A] = 0; checkin(app); assert.equal(app.S.tubs[A], 0, 'that tub is in next week already');
});
test('a changed answer replaces the old one, as if it had been given the first time', async () => {
  const a = await openApp({ at: SUN, state: state() }), b = await openApp({ at: SUN, state: state() }); checkin(a, first); checkin(a, { more: 1, till: 41, portions: 'less', weight: 79.9 }); checkin(b, { till: 41, portions: 'less', weight: 79.9, out: 2 });
  assert.deepEqual({ ...kept(a), tubs: Object.values(a.S.tubs).filter(Boolean) }, { ...kept(b), tubs: [] });
});
test('back to "just right" puts the calorie target back, unless it was changed since', async () => {
  const app = await openApp({ at: SUN, state: state() }); checkin(app, { portions: 'more' }); checkin(app, { portions: 'same' }); assert.equal(app.S.settings.kcalTarget, 2500);
  checkin(app, { portions: 'more' }); app.S.settings.kcalTarget = 3000; checkin(app); assert.equal(app.S.settings.kcalTarget, 3000);
});
test('a check-in saved before this update is replaced too', async () => {
  const app = await openApp({ at: SUN, state: state() }); checkin(app, first); const was = kept(app); delete app.S.checkins[MON].tubs; delete app.S.checkins[MON].kcal; checkin(app); const now = kept(app); assert.deepEqual([now.tubs, now.meals, now.log, now.kcal, now.weights], [was.tubs, was.meals, was.log, was.kcal, was.weights]);
});
test('done again days later, the same weight is not a new weigh-in', async () => {
  const app = await openApp({ at: '2027-01-01T18:00', state: state() }); checkin(app, { weight: 80.5 }); app.clock(SUN); checkin(app); assert.equal(app.S.weights.length, 1); checkin(app, { weight: 81 }); assert.deepEqual(app.S.weights.map((x) => x.kg), [81]);
});
test('only opening it changes nothing that is saved, also for a check-in from before this update', async () => {
  const app = await openApp({ at: SUN, state: state() }); checkin(app, first); delete app.S.checkins[MON].tubs; const was = JSON.stringify(app.S.checkins); app.press('checkin-start', { week: MON }); app.press('close-sheet'); assert.equal(JSON.stringify(app.S.checkins), was);
});
