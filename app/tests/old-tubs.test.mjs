// A tub that nobody ate only goes in the freezer while it is still inside its fridge days. After its "Eat by" day it is for the bin, unless it never left the freezer.
// The check-in and the Plan sheet live in app.js, so the real app is run with a stand-in page (helpers/app-in-node.mjs) and its own buttons are pressed.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const RICE = 'soy_honey_chicken', H = 'bolognese', S = 'bang_bang_salad', E = 'eggs_toast', MON = '2026-12-28', NEXT = '2027-01-04', SUN = '2027-01-03T12:00'; // RICE keeps one day after the cook, so Tuesday's was boxed for the freezer. H keeps 3 days and freezes: cooked on Sunday 27, "Eat by Tue". S keeps 3 days and does not freeze
function saved(meals, more = {}) { const grid = Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: null })); for (const [k, v] of Object.entries(meals)) { const [d, s] = k.split('-'); grid[d][s] = v; }
  return { activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], ...more } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } }; }
const TUE_THU_FRI = { '1-dinner': H, '3-lunch': H, '4-dinner': H }, sheet = (app) => app.page['sheet-inner'].innerHTML, words = (app) => sheet(app).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const inNextWeek = (app) => app.S.weeks[NEXT].grid.flatMap((d) => Object.values(d)).filter((v) => v === `tub:${H}`).length;
const checkin = (app, notEaten, id = H) => { app.press('checkin-start', { week: MON }); for (let i = 0; i < notEaten; i++) app.press('checkin-eaten', { id, d: '-1' }); };
const finish = (app) => { app.press('checkin-next'); app.press('checkin-next'); app.press('checkin-plan'); };

test('Sunday check-in: a tub past its eat-by day is for the bin and never becomes a freezer tub', async () => {
  const app = await openApp({ at: SUN, state: saved(TUE_THU_FRI) }); checkin(app, 1);
  assert.doesNotMatch(words(app), /into the freezer as tubs/); assert.match(words(app), /eat by Tue/i); assert.match(words(app), /bin/i);
  finish(app); assert.equal(app.S.tubs[H] || 0, 0);
});
test('a tub that never left the freezer is kept, and no more of them than were put there', async () => {
  const app = await openApp({ at: SUN, state: saved(TUE_THU_FRI) }); checkin(app, 3); assert.match(words(app), /still in the freezer/i);
  app.press('checkin-frozen', { id: H, n: '3' }); app.press('checkin-next'); app.press('checkin-next'); assert.match(words(app), /Use 2 freezer tubs first/); app.press('checkin-plan'); assert.equal(app.S.tubs[H], 2, 'Tuesday’s was in the fridge');
});
test('with nothing boxed for the freezer there is nothing to ask', async () => {
  const app = await openApp({ at: SUN, state: saved({ '1-dinner': H }) }); checkin(app, 1); assert.doesNotMatch(sheet(app), /checkin-frozen/); assert.match(words(app), /bin/i); finish(app); assert.equal(app.S.tubs[H] || 0, 0);
});
test('inside its fridge days it still goes in the freezer, as before', async () => {
  const app = await openApp({ at: SUN, state: saved({ '5-dinner': H, '6-lunch': H }, { cookDay: 5 }) }); checkin(app, 1); assert.match(words(app), /into the freezer as tubs/); finish(app); assert.equal(app.S.tubs[H], 1);
});
test('a check-in done a week late does not freeze anything from the fridge', async () => {
  const app = await openApp({ at: '2027-01-06T12:00', state: saved({ '5-dinner': H, '6-lunch': H }, { cookDay: 5 }) }); checkin(app, 2); finish(app); assert.equal(app.S.tubs[H] || 0, 0);
});
test('Plan, a day that has gone: past its eat-by day, freezing is not on offer', async () => {
  const app = await openApp({ at: SUN, state: saved(TUE_THU_FRI) }); app.press('cell', { day: '1', slot: 'dinner' });
  assert.doesNotMatch(sheet(app), /data-dlg="freeze"/); assert.match(words(app), /eat by Tue/i); await app.answer('skip'); assert.equal(app.week().grid[1].dinner, 'out'); assert.equal(app.S.tubs[H] || 0, 0); assert.equal(inNextWeek(app), 0);
});
test('Plan, a day that has gone: a tub still in the freezer goes into next week', async () => {
  const app = await openApp({ at: SUN, state: saved(TUE_THU_FRI) }); app.press('cell', { day: '3', slot: 'lunch' }); assert.match(words(app), /still in the freezer/i); await app.answer('freeze'); assert.equal(inNextWeek(app), 1);
});
test('Plan, the day after, still inside its fridge days: freeze it, as before', async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: saved({ '0-dinner': H }) }); app.press('cell', { day: '0', slot: 'dinner' }); assert.match(words(app), /freeze it/); await app.answer('freeze'); assert.equal(inNextWeek(app), 1);
});
test('Plan: food that does not freeze is never offered to the freezer', async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: saved({ '0-lunch': S, '0-breakfast': E, '4-lunch': S }) });
  for (const slot of ['lunch', 'breakfast']) { app.press('cell', { day: '0', slot }); assert.doesNotMatch(sheet(app), /data-dlg="freeze"/); await app.answer(''); }
  app.fill('cell-pick', 'out'); app.press('cell-set', { day: '4', slot: 'lunch' }); assert.doesNotMatch(sheet(app), /in your freezer/); assert.equal(app.week().grid[4].lunch, 'out'); assert.equal(app.S.tubs[S] || 0, 0);
});
test('rice keeps one day: Monday’s uneaten box is for the bin, Tuesday’s was in the freezer', async () => {
  const app = await openApp({ at: SUN, state: saved({ '0-dinner': RICE, '1-dinner': RICE }) });
  app.press('cell', { day: '0', slot: 'dinner' }); assert.match(words(app), /eat by Mon/i); assert.doesNotMatch(sheet(app), /data-dlg="freeze"/); await app.answer('');
  app.press('cell', { day: '1', slot: 'dinner' }); assert.match(words(app), /still in the freezer/i);
});
