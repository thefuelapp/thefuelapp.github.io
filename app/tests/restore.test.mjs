// What happens after Restore, and after a purchase that ends once the paywall has been closed. The app's own functions, run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

const PLANS = { yearly: { id: 'y', price: '£19.99', per: 'year', perMonth: '£1.67', trialDays: 7 }, monthly: { id: 'm', price: '£3.99', per: 'month', trialDays: 0 } }, settle = () => new Promise((r) => setImmediate(r));
async function phone(stand = {}) {
  const a = await openApp({ settings: { onboarded: true } }, { iapWanted: () => true, iapReady: () => true, iapMock: () => false, storePremium: () => null, cloud: { enabled: true }, hasAccess: () => false, iapSync: async () => true, iapPlans: () => PLANS, iapTrialDays: () => 0, ...stand });
  return { open: () => !a.el('paywall').hidden, html: () => a.el('paywall').html(), says: () => a.el('hint').textContent, tap: async (action, more = {}) => { a.run('onAction')({ target: { closest: () => ({ dataset: { action, ...more }, closest: () => null }) }, preventDefault() {} }); await settle(); } };
}
test('Restore in Settings that finds nothing says so, and does not open the paywall', async () => {
  const p = await phone({ iapRestore: async () => ({ ok: false }) }); await p.tap('iap-restore'); assert.match(p.says(), /No subscription found/); assert.equal(p.open(), false);
});
test('nor when it fails', async () => {
  const p = await phone({ iapRestore: async () => ({ ok: false, error: 'The App Store did not answer.' }) }); await p.tap('iap-restore'); assert.match(p.says(), /did not answer/); assert.equal(p.open(), false);
});
test('after "Not now", a purchase that is then cancelled does not bring the paywall back', async () => {
  let end; const p = await phone({ iapBuy: () => new Promise((r) => { end = r; }) }); await p.tap('paywall', { why: 'pill' }); await p.tap('pw-buy'); await p.tap('pw-close'); end({ ok: false, cancelled: true }); await settle(); assert.equal(p.open(), false);
});
test('with the paywall still open, a cancelled purchase or an empty Restore leaves it open and ready to tap', async () => {
  const p = await phone({ iapBuy: async () => ({ ok: false, cancelled: true }), iapRestore: async () => ({ ok: false }) }); await p.tap('paywall', { why: 'pill' }); await p.tap('pw-buy'); assert.equal(p.open(), true); assert.match(p.html(), /data-action="pw-buy" ><span>Subscribe for/); assert.match(p.html(), /Cancelled. Nothing was charged/); await p.tap('iap-restore'); assert.equal(p.open(), true); assert.match(p.html(), /No subscription found/);
});
