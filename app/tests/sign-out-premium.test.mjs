// Signing out of the iPhone app with Premium bought from Apple: the purchase stays with the account. The app's own functions, run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

const sheet = async (sub) => {
  const a = await openApp({ settings: { onboarded: true } }, { iapWanted: () => true, storePremium: () => sub, cloud: { enabled: true, user: { id: 'u' } }, hasAccess: () => false });
  a.run('onAction')({ target: { closest: () => ({ dataset: { action: 'signout' } }) }, preventDefault() {} }); return a.el('sheet-inner').innerHTML;
};
test('with Premium from Apple, the sign-out sheet says Premium goes with the account and how to get it back', async () => {
  const html = await sheet({ product: 'com.thefuelapp.fuel.yearly', trial: false, until: '2099-01-01T00:00:00Z', renews: true }); assert.match(html, /Your plan stays on this phone\. Premium goes with your account/); assert.match(html, /sign in again or tap Restore purchases in Settings/);
});
test('without it, the sheet is as it was', async () => { const html = await sheet(null); assert.match(html, /Your plan stays on this phone</); assert.doesNotMatch(html, /Premium/); });
