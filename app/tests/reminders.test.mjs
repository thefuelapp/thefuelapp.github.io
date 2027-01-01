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

// Notifications switched off for FU£L in iPhone Settings while the reminders are on. The real native.js with a stand-in for the phone's notification plugin.
async function phone(t, remind = true) {
  let display = 'granted'; const booked = new Map(), notes = { cancel: async (x) => x.notifications.forEach((n) => booked.delete(n.id)), checkPermissions: async () => ({ display }), requestPermissions: async () => ({ display }), schedule: async (x) => x.notifications.forEach((n) => booked.set(n.id, n)) };
  globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { LocalNotifications: notes } }; t.after(() => { delete globalThis.Capacitor; });
  const a = await openApp({ settings: { onboarded: true, remind } }); a.S.tab = 'settings'; a.S.updatedAt = 'before';
  const hint = a.el('hint'), said = () => { const s = hint.textContent; hint.textContent = ''; return typeof s === 'string' ? s : ''; };
  return { a, booked, said, iPhoneSettings: (v) => { display = v ? 'granted' : 'denied'; }, open: () => a.run('applyReminders')(false), flip: (on) => { a.S.settings.remind = on; return a.run('applyReminders')(true); }, row: () => a.run('renderSettings')().match(/Shop and cook reminders.*?<\/label>/s)[0] };
}
test('notifications turned off and on again in iPhone Settings: the reminders come back by themselves', async (t) => {
  const { a, booked, said, iPhoneSettings, open, row } = await phone(t); await open(); assert.equal(booked.size, 2); assert.equal(said(), '');
  iPhoneSettings(false); await open(); assert.match(said(), /reminders.*notifications are off.*iPhone Settings/i); assert.equal(a.S.settings.remind, true, 'their choice is kept'); assert.match(row(), /checked/); assert.match(row(), /cannot appear/);
  await open(); assert.equal(said(), '', 'said once, not every time');
  iPhoneSettings(true); await open(); assert.equal(booked.size, 2); assert.doesNotMatch(row(), /cannot appear/); assert.equal(a.S.updatedAt, 'before', 'nothing about this phone\'s settings is sent to the account');
  iPhoneSettings(false); await open(); assert.match(said(), /notifications are off/i, 'and said again if it happens again');
});
test('switching the reminders on while notifications are off still goes back off and says why', async (t) => {
  const { a, booked, said, iPhoneSettings, flip } = await phone(t, false); iPhoneSettings(false); await flip(true); assert.equal(a.S.settings.remind, false); assert.match(said(), /notifications are off/i); assert.equal(booked.size, 0);
  iPhoneSettings(true); await flip(true); assert.equal(booked.size, 2); await flip(false); assert.equal(booked.size, 0); assert.match(said(), /reminders off/i);
});
