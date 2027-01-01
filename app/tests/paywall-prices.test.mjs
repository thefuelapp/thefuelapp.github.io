// The paywall when the App Store has nothing to sell, or does not answer. The app's own functions, run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/open-app.mjs';

const PLANS = { yearly: { id: 'y', price: '£19.99', per: 'year', perMonth: '£1.67', trialDays: 7, save: 67 }, monthly: { id: 'm', price: '£3.99', per: 'month', trialDays: 0 } }, settle = () => new Promise((r) => setImmediate(r));
// shop.answers: what each ask comes back with. 'none' = answered, nothing on sale; 'down' = no answer; 'ok' = both plans.
async function paywall({ ready = true, answers = [] } = {}) {
  const shop = { plans: {}, asked: 0, bought: 0 }, a = await openApp({ settings: { onboarded: true } }, { iapWanted: () => true, iapReady: () => ready, iapMock: () => false, storePremium: () => null, cloud: { enabled: true }, hasAccess: () => false, iapPlans: () => shop.plans, iapTrialDays: (k) => shop.plans[k]?.trialDays || 0,
    iapSync: async () => { if (!ready) return false; await null; const how = answers[shop.asked++]; if (how === 'ok') shop.plans = PLANS; return how !== 'down'; }, iapBuy: async () => { shop.bought++; return { ok: false, cancelled: true }; } });
  a.run('paywall')('pill'); const html = () => a.el('paywall').html(), first = html(); await settle();
  return { shop, first, html, button: () => html().match(/<button class="pwcta"(?: data-action="[\w-]+")? ?(disabled)?>([^<]*)/)?.slice(1),
    tap: async () => { const action = html().match(/<button class="pwcta" data-action="([\w-]+)"/)[1]; a.run('onAction')({ target: { closest: () => ({ dataset: { action } }) }, preventDefault() {} }); await settle(); } };
}
test('while the App Store is being asked it says so, and then shows the price', async () => {
  const p = await paywall({ answers: ['ok'] }); assert.match(p.first, /disabled>Getting the price/); assert.deepEqual(p.button(), [undefined, 'Start my 7 days free']);
});
test('no answer: it says so, and Try again asks again', async () => {
  const p = await paywall({ answers: ['down', 'ok'] }); assert.deepEqual(p.button(), [undefined, 'Try again']); assert.match(p.html(), /is not answering/); assert.doesNotMatch(p.html(), /Getting the price/);
  await p.tap(); assert.equal(p.shop.asked, 2); assert.equal(p.shop.bought, 0); assert.deepEqual(p.button(), [undefined, 'Start my 7 days free']);
});
test('nothing on sale: it says that, not that prices are loading', async () => { const p = await paywall({ answers: ['none'] }); assert.deepEqual(p.button(), [undefined, 'Try again']); assert.match(p.html(), /not on sale right now/); assert.doesNotMatch(p.html(), /Getting the price|not answering/); });
test('a build that cannot sell yet does not say prices are loading', async () => { const p = await paywall({ ready: false }); assert.equal(p.button(), undefined, 'nothing to tap'); assert.match(p.html(), /Not on sale in this build yet/); assert.doesNotMatch(p.html(), /Getting the price/); });
