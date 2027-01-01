// The iPhone app with notifications turned off: the cooking timer cannot sound once the phone is locked, and used to say nothing about it.
// The real native.js with a stand-in for the iPhone's notification plugin; the app's own functions through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';
const settle = () => new Promise((r) => setImmediate(r));
async function timer(t, display) {
  const booked = []; if (display) globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { LocalNotifications: { cancel: async () => {}, checkPermissions: async () => ({ display }), requestPermissions: async () => ({ display }), schedule: async (x) => { booked.push(...x.notifications); } } } };
  t.after(() => { delete globalThis.Capacitor; }); t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: Date.UTC(2026, 11, 28, 18, 0) });
  const a = await openApp({ settings: { onboarded: true } }), tap = (action, more = {}) => a.run('onAction')({ target: { closest: () => ({ dataset: { action, ...more } }) }, preventDefault() {} });
  tap('cm-open', { id: 'soy_honey_chicken' }); tap('cm-timer', { mins: '10' }); await settle(); await settle(); return { tap, booked, screen: () => a.el('cookmode').innerHTML };
}
const WARNS = /only goes off while FU£L is open.*iPhone Settings/s;

test('notifications off: the timer still runs, and says it will not sound with the phone locked', async (t) => {
  const { tap, booked, screen } = await timer(t, 'denied'); assert.equal(booked.length, 0); assert.match(screen(), /10:00.*tap to stop/s); assert.match(screen(), WARNS);
  tap('cm-timer-stop'); assert.doesNotMatch(screen(), WARNS);
});
test('notifications on: it is booked with the phone and nothing extra is said', async (t) => { const { booked, screen } = await timer(t, 'granted'); assert.equal(booked.length, 1); assert.match(screen(), /tap to stop/); assert.doesNotMatch(screen(), WARNS); });
test('the website has no such switch, so it does not send anyone to iPhone Settings', async (t) => { const { screen } = await timer(t, null); assert.match(screen(), /tap to stop/); assert.doesNotMatch(screen(), WARNS); });
