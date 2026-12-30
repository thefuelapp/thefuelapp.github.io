// "Make this one fresh on the day" belongs to the meal. When the week is laid out again (Re-arrange, a new cook day, a meal added to next week) the tick stayed on the
// slot, so another meal was left out of the batch cook. The real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const THIS = '2026-12-28', NEXT = '2027-01-04', SLOTS = ['breakfast', 'lunch', 'dinner'];
const week = (fresh) => ({ grid: Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i < 4 ? 'tuna_pasta' : 'bolognese', dinner: i < 4 ? 'chilli' : 'egg_fried_rice' })), portions: { tuna_pasta: 4, bolognese: 3, chilli: 4, egg_fried_rice: 3 }, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh, snacks: {}, overflow: [] });
const open = (fresh, { at = `${THIS}T08:00`, on = THIS } = {}) => openApp({ at, state: { activeWeek: on, monFirst: true, tab: 'plan', tubs: {}, weeks: { [on]: week(fresh) }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } } });
const meals = (w) => Object.keys(w.fresh).map((k) => w.grid[+k[0]][k.slice(2)]).sort(), cells = (w, id) => w.grid.flatMap((d, i) => SLOTS.filter((s) => d[s] === id).map((s) => [i, s]));

test('Re-arrange and a new cook day: the same meals are made fresh, as many of each', async () => {
  for (const [name, data] of [['relayout', {}], ['cookday', { day: '1' }], ['cookday', { day: '2' }], ['cookday', { day: '4' }]]) {
    const app = await open({ '5-dinner': true, '0-lunch': true, '1-lunch': true }); app.press(name, data); assert.deepEqual(meals(app.week()), ['egg_fried_rice', 'tuna_pasta', 'tuna_pasta'], `${name} ${data.day || ''}`);
  }
});
test('it is the one kept longest after the cook that is made fresh', async () => {
  let moved = 0;
  for (const cook of [1, 2, 3]) for (const [slot, id] of [['0-lunch', 'tuna_pasta'], ['3-dinner', 'chilli'], ['4-lunch', 'bolognese'], ['5-dinner', 'egg_fried_rice']]) {
    const app = await open({ [slot]: true }); app.press('cookday', { day: String(cook) }); const w = app.week(), ticks = Object.keys(w.fresh); assert.equal(ticks.length, 1); if (ticks[0] === slot) continue; // still the same meal there
    const after = cells(w, id).map(([i]) => i).filter((i) => i >= cook); assert.equal(+ticks[0][0], after.length ? Math.max(...after) : Math.max(...cells(w, id).map(([i]) => i)), `${id}, cook day ${cook}`); moved += 1;
  }
  assert.ok(moved >= 4);
});
test('a meal added to next week moves the others, and the tick goes with its meal', async () => {
  const app = await open({ '5-dinner': true }, { on: NEXT }); app.press('inc', { id: 'eggs_toast' }); app.press('dec', { id: 'chilli' }); app.press('inc', { id: 'bolognese' }); assert.deepEqual(meals(app.week()), ['egg_fried_rice']);
});
test('midweek nothing moves: the tick stays, and goes when its own meal is taken out', async () => {
  const app = await open({ '6-dinner': true, '4-lunch': true }, { at: '2026-12-30T08:00' }); app.press('dec', { id: 'egg_fried_rice' }); assert.deepEqual(app.week().fresh, { '4-lunch': true });
});
test('a meal that leaves the week takes its tick along', async () => {
  const app = await open({ '5-dinner': true }); for (let i = 0; i < 3; i++) app.press('dec', { id: 'egg_fried_rice' }); assert.deepEqual(app.week().fresh, {});
});
