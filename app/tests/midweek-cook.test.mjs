// Cook on a Wednesday and there are no tubs on Monday, Tuesday or at Wednesday lunchtime. Those meals used to be counted as "2 tubs for Mon, Tue" from a cook that had not happened.
// The app cannot know when the cooking gets done on the day, but it says "tonight", so only that day's dinner is from the batch.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts, DAYS } from '../planner.js';
const E = 'eggs_toast', T = 'tuna_pasta', B = 'bacon_chicken_ranch_pasta', H = 'soy_honey_chicken', MON = '2026-12-28';
const GRID = [[E, T, B], [E, H, T], [E, B, T], [E, H, B], [E, T, H], [E, T, B], [E, H, T]].map(([breakfast, lunch, dinner]) => ({ breakfast, lunch, dinner }));
const saved = (more = {}) => { const grid = JSON.parse(JSON.stringify(GRID)); return { activeWeek: MON, monFirst: true, tab: 'cook', tubs: {}, weeks: { [MON]: { grid, portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], ...more } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } }; };
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('no tub is ever for a meal eaten before the cook, whichever day that is', async () => {
  for (const cookDay of [2, 3, 4, 5, 1, 0, 6]) {
    const app = await openApp({ at: `${MON}T12:00`, state: saved({ cookDay }) }), order = ['breakfast', 'lunch', 'dinner']; let tubs = 0;
    for (const id of [T, B, H]) { const p = app.run(`P.tubPlan(recById('${id}'), W().grid, ${cookDay}, freshMap(W()))`), days = [...p.fridge, ...p.freezer, ...p.late]; tubs += p.total; assert.equal(p.total, days.length); if (cookDay !== 6) for (const d of days) assert.ok(d >= cookDay, `${DAYS[cookDay]} cook, a tub of ${id} for ${DAYS[d]}`); }
    const after = GRID.reduce((n, d, i) => n + order.filter((s) => d[s] !== E && (cookDay === 6 || i > cookDay || (i === cookDay && s === 'dinner'))).length, 0); assert.equal(tubs, after, DAYS[cookDay]);
  }
});
test('those meals stay in the week and on the shop list, and Cook lists them as made fresh', async () => {
  const app = await openApp({ at: `${MON}T12:00`, state: saved() }), was = { ...app.week().portions }, buys = { ...app.run('shopTotals(W()).needsAll') }; app.press('cookday', { day: '2' });
  assert.deepEqual({ ...app.week().portions }, was); assert.deepEqual({ ...app.run('shopTotals(W()).needsAll') }, buys);
  app.week().grid = JSON.parse(JSON.stringify(GRID)); const { rs, fresh } = app.run('cookData(W())'); // the layout before the shuffle, so the numbers below are known
  assert.deepEqual(Object.fromEntries(rs.list.map((x) => [x.recipe.id, x.portions])), { [T]: 4, [B]: 2, [H]: 3 }); const early = fresh.find((x) => x.recipe.id === T); assert.equal(early.portions, 2); assert.deepEqual(early.days, ['Mon', 'Tue']);
  app.press('cook-view', { id: T }); const page = plain(app.page.view.innerHTML); assert.match(page, /4 tubs/); assert.match(page, /Not in this batch: 2 made fresh on Mon, Tue\./); assert.doesNotMatch(page, /tubs? for [^.]*(Mon|Tue)/);
});
test('Plan says which days those are, and only when there are any', async () => {
  const app = await openApp({ at: `${MON}T12:00`, state: { ...saved(), tab: 'plan' } }), note = () => plain(app.run('planTop(W())')).match(/No tubs until[^.]*\./)?.[0]; assert.equal(note(), undefined);
  app.week().cookDay = 2; assert.equal(note(), 'No tubs until the Wednesday cook, so these are made fresh on the day: Mon, Tue, Wed lunch.'); app.clock('2026-12-29T12:00'); assert.match(note(), /day: Tue, Wed lunch\./, 'a day that has gone needs nothing');
});
