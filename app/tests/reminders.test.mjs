// Which cook day the two reminders follow. The app's own functions, run through helpers/open-app.mjs, with a pretend clock.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs'; import { reminderPlan } from '../native.js';

const FRI = 4, SUN = 6, WED = 2, TUE = 1;
// Opens the app at a local date and time with reminders on; returns the cook day the phone was given last. `days` sets this and next week's cook day.
async function at(t, when, ...days) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(when) }); const got = [];
  const a = await openApp({ settings: { onboarded: true, remind: true } }, { isNative: () => true, setReminders: async (on, day) => { got.push(day); return true; } });
  [a.S.thisMon, a.S.nextMon].forEach((k, i) => { if (days[i] !== undefined) a.S.weeks[k].cookDay = days[i]; }); return { a, got, day: async () => { await a.run('applyReminders')(false); return got.at(-1); } };
}
test('first opened on a Tuesday afternoon: today is this week\'s cook, so the reminders are for next week\'s, on Sunday', async (t) => {
  const { a, day } = await at(t, '2026-12-29T14:00'); assert.equal(a.S.weeks[a.S.thisMon].cookDay, TUE); assert.equal(await day(), SUN);
});
test('a cook still to come this week wins; once it has gone, next week\'s day does', async (t) => {
  const { day } = await at(t, '2026-12-30T09:00', FRI, WED); assert.equal(await day(), FRI); t.mock.timers.setTime(new Date('2027-01-01T09:59').getTime()); assert.equal(await day(), FRI); t.mock.timers.setTime(new Date('2027-01-01T10:01').getTime()); assert.equal(await day(), WED);
});
test('changing next week\'s cook day moves them', async (t) => {
  const { a, got } = await at(t, '2026-12-28T12:00'); a.S.activeWeek = a.S.nextMon;
  a.run('onAction')({ target: { closest: () => ({ dataset: { action: 'cookday', day: '2' } }) }, preventDefault() {} }); await new Promise((r) => setImmediate(r)); assert.equal(got.at(-1), WED);
});
test('the shop reminder does not promise a list: it repeats every week, planned or not', () => { assert.doesNotMatch(reminderPlan(SUN)[0].body, /ready/i); });
