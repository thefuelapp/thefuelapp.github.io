// The date Premium renews or ends. The app's own functions, run through helpers/open-app.mjs, with a pretend clock.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

const settings = async (t, sub) => { t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-28T12:00:00Z') }); const a = await openApp({ settings: { onboarded: true } }, { iapWanted: () => true, storePremium: () => sub, cloud: { enabled: true }, hasAccess: () => false, iapPlans: () => ({}) }); return a.run('renderSettings()') + a.run("settingsSheet('premium')"); };
const yearly = { product: 'com.thefuelapp.fuel.yearly', trial: false, until: '2027-12-28T12:00:00Z', renews: true };
test('a yearly plan bought today renews on a date with its year, not on what looks like today', async (t) => {
  const html = await settings(t, yearly); assert.match(html, /Premium · renews Tue 28 Dec 2027/); assert.match(html, /Yearly, renews Tue 28 Dec 2027\./);
});
test('so does one that will end', async (t) => { const html = await settings(t, { ...yearly, renews: false }); assert.match(html, /ends Tue 28 Dec 2027 and will not renew/); });
test('a date coming up soon stays short, over the New Year too', async (t) => { const html = await settings(t, { ...yearly, trial: true, until: '2027-01-04T12:00:00Z' }); assert.match(html, /free trial until Mon 4 Jan</); });
