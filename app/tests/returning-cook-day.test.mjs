// Back on a Monday with nothing planned: the cook day is today. The week was made the week before, cooking on the Sunday, so it was planned for a day that had gone.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const LAST = '2026-12-21', MON = '2026-12-28', week = (more) => ({ grid: Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: 'chilli' })), portions: { chilli: 7 }, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], ...more });
const used = () => openApp({ at: '2026-12-23T12:00', state: { activeWeek: LAST, monFirst: true, tab: 'home', tubs: {}, weeks: { [LAST]: week() }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } } }); // last week, planned; the app makes the week after, empty
const again = (app, at) => openApp({ at, state: JSON.parse(JSON.stringify(app.S)) }), cooks = (app) => app.run('cookDate(S.weeks[S.thisMon], S.thisMon)');

test('back on any day from Monday to Saturday, an empty week cooks that day, and so does the plan made for it', async () => {
  for (const day of [MON, '2026-12-30', '2027-01-02']) {
    const app = await again(await used(), `${day}T09:00`); assert.equal(app.S.activeWeek, MON); assert.equal(cooks(app), day);
    if (day === MON) { app.press('autoplan', { seed: '1' }); await new Promise((r) => setTimeout(r, 150)); assert.equal(Object.values(app.week().portions).reduce((a, b) => a + b, 0), 21); assert.equal(cooks(app), day); app.press('go-tab', { to: 'cook' }); assert.match(app.page.view.innerHTML, /Monday 28 Dec/); assert.doesNotMatch(app.page.view.innerHTML, /· gone/); }
  }
});
test('still empty the day after: it moves on again, and the week after still cooks on its Sunday', async () => {
  const app = await again(await again(await used(), `${MON}T09:00`), '2026-12-29T09:00'); assert.equal(cooks(app), '2026-12-29'); assert.equal(app.run('S.weeks[S.nextMon].cookDay'), 6);
});
test('a cook day still to come stays, and so does the cook day of a week with meals in it', async () => {
  const picked = await used(); picked.S.weeks[MON].cookDay = 3; assert.equal(cooks(await again(picked, `${MON}T09:00`)), '2026-12-31');
  const planned = await used(); planned.S.weeks[MON] = week(); assert.equal(cooks(await again(planned, '2026-12-30T09:00')), '2026-12-27');
});
