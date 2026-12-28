// Skip a meal after the cook day and the app asks if it is cooked already. Cancel changes nothing; it used to skip the meal.
// The buttons live in app.js, run here with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', C = 'chilli';
const saved = () => ({ activeWeek: MON, monFirst: true, tab: 'plan', tubs: {}, weeks: { [MON]: { grid: Array.from({ length: 7 }, () => ({ breakfast: 'eggs_toast', lunch: null, dinner: C })), portions: { eggs_toast: 7, [C]: 7 }, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } });
const skipTuesday = async (answer) => { const app = await openApp({ at: `${MON}T12:00`, state: saved() }); app.press('cell', { day: '1', slot: 'dinner' }); app.fill('cell-pick', 'out'); app.press('cell-set', { day: '1', slot: 'dinner' }); const asked = app.page['sheet-inner'].innerHTML; await app.answer(answer); return { app, w: app.week(), asked }; };

test('Cancel leaves the meal where it is', async () => {
  const { app, w } = await skipTuesday(''); assert.equal(w.grid[1].dinner, C); assert.equal(w.portions[C], 7); assert.deepEqual(app.S.tubs, {});
});
test('Yes puts the portion in the freezer, No just skips it, and both can be tapped', async () => {
  const yes = await skipTuesday('yes'); assert.equal(yes.w.grid[1].dinner, 'out'); assert.equal(yes.w.portions[C], 6); assert.deepEqual(yes.app.S.tubs, { [C]: 1 });
  const no = await skipTuesday('no'); assert.equal(no.w.grid[1].dinner, 'out'); assert.equal(no.w.portions[C], 6); assert.deepEqual(no.app.S.tubs, {});
  for (const v of ['yes', 'no', '']) assert.ok(no.asked.includes(`data-dlg="${v}"`));
});
