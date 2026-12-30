// The App Store says something new while the app is open: a purchase that was waiting is approved, a plan has renewed, a refund.
// The app's own functions and the real iap.js, with a stand-in for the RevenueCat plugin.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs'; import { CONFIG } from '../config.js';

const DAY = 864e5, NONE = { entitlements: { active: {} } }, plan = (days, trial = false) => ({ entitlements: { active: { premium: { isActive: true, productIdentifier: 'com.thefuelapp.fuel.yearly', periodType: trial ? 'TRIAL' : 'NORMAL', expirationDate: new Date(Date.now() + days * DAY).toISOString(), willRenew: true } } } });
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const yearly = { packageType: 'ANNUAL', product: { identifier: 'com.thefuelapp.fuel.yearly', price: 19.99, priceString: '£19.99', currencyCode: 'GBP' } };
async function phone(info = NONE) {
  const shop = { info, hear: [] }; // hear: what the plugin calls whenever Apple's answer changes, exactly as addCustomerInfoUpdateListener does
  shop.news = async (now) => { shop.info = now; shop.hear.forEach((f) => f(now)); await settle(); };
  globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { Purchases: { configure: async () => {}, logOut: async () => {}, getOfferings: async () => ({ current: { availablePackages: [yearly] } }), checkTrialOrIntroductoryPriceEligibility: async () => ({}), getCustomerInfo: async () => ({ customerInfo: shop.info }), purchasePackage: (o) => shop.buy(o), addCustomerInfoUpdateListener: async (f) => { shop.hear.push(f); } } } };
  (CONFIG.IAP ||= {}).REVENUECAT_IOS_KEY = 'appl_test';
  const a = shared ||= await openApp({ settings: { onboarded: true } }, { cloud: { enabled: true, user: null }, hasAccess: () => false }); // one app for the whole file: iap.js sets the shop up once per launch
  return { a, shop, locked: () => a.run('isLocked()'), paywallOpen: () => !a.el('paywall').hidden, says: () => a.el('hint').textContent, tap: async (action, more = {}) => { a.run('onAction')({ target: { closest: () => ({ dataset: { action, ...more }, closest: () => null }) }, preventDefault() {} }); await settle(); } };
}
let shared = null;
test('all of it, on one phone that is never closed', async (t) => {
  const { shop, locked, paywallOpen, says, tap, a } = await phone(); a.run('iapSyncSoon()'); await settle(); assert.equal(locked(), true);
  await t.test('a purchase waiting for a parent, then approved: Premium switches on, and the paywall closes and says so', async () => {
    shop.buy = async () => { throw Object.assign(new Error('The payment is pending.'), { code: '20' }); }; await tap('paywall', { why: 'pill' }); await tap('pw-buy'); assert.match(a.el('paywall').html(), /Waiting for approval/); assert.equal(paywallOpen(), true); assert.equal(locked(), true);
    await shop.news(plan(365)); assert.equal(locked(), false); assert.equal(paywallOpen(), false); assert.match(says(), /Premium is on/);
  });
  await t.test('it renews while the app stays open: Premium stays on', async () => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 370 * DAY }); assert.equal(locked(), true); await shop.news(plan(365)); assert.equal(locked(), false); t.mock.timers.reset();
  });
  await t.test('a refund switches it off', async () => { await shop.news(NONE); assert.equal(locked(), true); });
  await t.test('news in the middle of a purchase leaves the paywall to finish it', async () => {
    let paid; shop.buy = () => new Promise((r) => { paid = r; }); await tap('paywall', { why: 'pill' }); await tap('pw-buy'); await shop.news(plan(7, true)); assert.equal(paywallOpen(), true); paid({ customerInfo: shop.info }); await settle(); assert.equal(paywallOpen(), false); assert.match(says(), /Premium is on\. Free until/);
  });
});
