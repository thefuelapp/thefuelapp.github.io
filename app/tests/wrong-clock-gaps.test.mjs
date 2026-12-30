// A week the app made while the phone's date was ahead has its first days off and its own cook day, as if you had started midweek. Once the date is right it must be an
// ordinary empty week again, or that week opens with days missing when it really comes. The real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const THIS = '2026-12-28', NEXT = '2027-01-04', FAR = '2027-01-25', NOW = '2026-12-30T12:00', ALL = Array(7).fill(true);
const week = (more) => ({ grid: Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: 'chilli' })), portions: { chilli: 7 }, cookDay: 6, days: [...ALL], ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], ...more });
const used = () => openApp({ at: NOW, state: { activeWeek: THIS, monFirst: true, tab: 'plan', tubs: {}, weeks: { [THIS]: week() }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 } } });
const again = (app, at) => openApp({ at, state: JSON.parse(JSON.stringify(app.S)) });

test('four weeks ahead on a Thursday, then put right: when that week comes it has all its days, and a plan fills it', async () => {
  const wrong = await again(await used(), '2027-01-28T12:00'); assert.deepEqual(wrong.S.weeks[FAR].days, [false, false, false, true, true, true, true]);
  const right = await again(wrong, NOW); assert.equal(right.S.activeWeek, THIS); const later = await again(right, `${FAR}T09:00`); assert.equal(later.S.activeWeek, FAR); assert.deepEqual(later.week().days, ALL);
  later.press('autoplan', { seed: '1' }); await new Promise((r) => setTimeout(r, 150)); assert.equal(Object.values(later.week().portions).reduce((a, b) => a + b, 0), 21);
});
test('the week after this one is put back too, with its Sunday cook', async () => {
  const wrong = await again(await used(), '2027-01-06T12:00'); Object.assign(wrong.S.weeks[NEXT], { cookDay: 2, days: [false, false, true, true, true, true, true] });
  const right = await again(wrong, NOW); assert.deepEqual(right.S.weeks[NEXT].days, ALL); assert.equal(right.S.weeks[NEXT].cookDay, 6);
});
test('a week with meals in it is left alone, and so are the days you skip in an empty next week', async () => {
  const wrong = await again(await used(), '2027-01-28T12:00'); const mine = week({ days: [false, false, false, true, true, true, true], cookDay: 3 }); wrong.S.weeks[FAR] = JSON.parse(JSON.stringify(mine)); const right = await again(wrong, NOW); assert.deepEqual(right.S.weeks[FAR].days, mine.days); assert.equal(right.S.weeks[FAR].cookDay, 3);
  const app = await used(); Object.assign(app.S.weeks[NEXT], { cookDay: 1, days: [true, true, true, false, true, true, true] }); const open = await again(app, NOW); assert.equal(open.S.weeks[NEXT].days[3], false); assert.equal(open.S.weeks[NEXT].cookDay, 1);
});
