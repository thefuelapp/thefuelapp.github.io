// Clear week starts the week again: no meals, no snacks, nothing cooked, the shop not done. It used to leave the snacks on the shopping list and the cooked ticks
// on, so the next plan said "all cooked". The button lives in app.js, run here with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', C = 'chilli', E = 'eggs_toast', spent = { shop: 'aldi', total: 31.2, weekly: 31.2, date: '2026-12-27' };
const saved = () => ({ activeWeek: MON, monFirst: true, tab: 'plan', tubs: { [C]: 1 }, spendLog: { [MON]: { ...spent } }, weeks: { [MON]: { grid: Array.from({ length: 7 }, (_, i) => ({ breakfast: E, lunch: i === 2 ? 'out' : null, dinner: C })), portions: { [E]: 7, [C]: 7 }, snacks: { snack_shake: 7 }, cooked: { [C]: true }, done: { ...spent }, ticks: { 'aldi:eggs': true }, cookDay: 6, days: Array(7).fill(true), choices: {}, pantry: { rice: true }, fresh: {}, overflow: [] } }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } });

test('after Clear week nothing is left to buy, and the same meals planned again are not cooked or bought yet', async () => {
  const app = await openApp({ at: `${MON}T08:00`, state: saved() }), w = app.week(); assert.equal(app.run('cookedAll(W())'), true);
  app.press('clear-week'); const asked = app.page['sheet-inner'].innerHTML; await app.answer(1);
  assert.deepEqual(w.portions, {}); assert.deepEqual({ ...app.run('shopTotals(W()).counts') }, {}, 'Shop is empty');
  app.press('pick-add', { id: C }); assert.ok(w.portions[C] > 0); assert.equal(app.run('cookedAll(W())'), false); assert.equal(!!w.done, false); assert.match(asked, /every meal and snack/, 'and the question says what goes');
});
test('what was really spent, the freezer, the pantry and a skipped meal are kept', async () => {
  const app = await openApp({ at: `${MON}T08:00`, state: saved() }), w = app.week(); app.press('clear-week'); await app.answer(1);
  assert.deepEqual(app.S.spendLog[MON], spent); assert.deepEqual(app.S.tubs, { [C]: 1 }); assert.deepEqual(w.pantry, { rice: true }); assert.equal(w.grid[2].lunch, 'out');
});
test('Cancel clears nothing', async () => {
  const app = await openApp({ at: `${MON}T08:00`, state: saved() }), was = JSON.stringify(app.week()); app.press('clear-week'); await app.answer(''); assert.equal(JSON.stringify(app.week()), was);
});
