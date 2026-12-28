// A new Monday: the app opens on the new week, last week stays for its check-in, and nothing changes under someone who is cooking or answering a question.
// app.js needs a browser, so the real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs';
const LAST = '2026-12-28', THIS = '2027-01-04', NEXT = '2027-01-11', day = (dinner) => ({ breakfast: 'eggs_toast', lunch: null, dinner });
const week = (dinner) => ({ grid: Array.from({ length: 7 }, () => day(dinner)), portions: { eggs_toast: 7, [dinner]: 7 }, cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [] });
const saved = (activeWeek) => ({ activeWeek, monFirst: true, tab: 'cook', tubs: {}, weeks: { [LAST]: week('chilli'), [THIS]: week('bolognese') }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [] } });

test('on Monday the app opens on the new week, whichever week was open before', async () => {
  for (const was of [LAST, THIS]) { const app = await openApp({ at: '2027-01-04T08:00', state: saved(was) }); assert.equal(app.S.activeWeek, THIS); assert.match(app.page.view.innerHTML, /bolognese/i); assert.deepEqual(app.run('checkinWeeks()'), [LAST], 'last week can still be checked in'); assert.ok(app.S.weeks[LAST].grid[0].dinner); }
});
test('during the week the app stays on the week that was open', async () => {
  for (const was of [LAST, THIS]) assert.equal((await openApp({ at: '2027-01-02T12:00', state: saved(was) })).S.activeWeek, was);
});
test('left open over Sunday midnight, it moves to the new week when they come back, or by itself', async () => {
  for (const wake of [(a) => a.back(), (a) => a.run('newMonday()')]) { const app = await openApp({ at: '2027-01-03T23:50', state: saved(LAST) }); app.clock('2027-01-04T00:10'); wake(app); assert.equal(app.S.activeWeek, THIS); assert.deepEqual(Object.keys(app.S.weeks), [LAST, THIS, NEXT]); assert.match(app.hint(), /New week/); }
});
test('it waits for someone who is cooking or has a sheet open', async () => {
  for (const [busy, free] of [[(a) => a.press('cm-open', { id: 'chilli' }), (a) => a.press('cm-close')], [(a) => { a.press('cell', { day: '6', slot: 'dinner' }); }, (a) => a.press('close-sheet')]]) {
    const app = await openApp({ at: '2027-01-03T23:50', state: saved(LAST) }); busy(app); app.clock('2027-01-04T00:10'); app.back(); assert.equal(app.S.activeWeek, LAST); assert.equal(app.run('W().portions.chilli'), 7, 'the same meal, the same amounts');
    free(app); app.run('newMonday()'); assert.equal(app.S.activeWeek, THIS);
  }
});
