// The first screen is drawn before the account has loaded. When it turns out to have Premium, the padlocks must go without changing tab.
// The app's own boot(), run through helpers/open-app.mjs.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { openApp } from './helpers/open-app.mjs';

globalThis.location = { search: '', hash: '', pathname: '/app/', href: 'https://app.test/app/', protocol: 'https:', hostname: 'app.test' }; // share-plan.js and community.js read it straight
const file = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL('../' + String(url).split('?')[0].replace(/^.*\/app\//, ''), import.meta.url), 'utf8')) });
async function launch(tab) {
  const cloud = { enabled: true, status: 'loading', user: null }, account = { plan: false, loaded: null };
  const a = await openApp({ tab, seenVersion: 'x', settings: { onboarded: true } }, { cloud, hasAccess: () => account.plan, iapWanted: () => true, iapReady: () => false, iapSync: async () => false, storePremium: () => null, fetch: file, setInterval: () => 0, initCloud: () => {}, onCloudChange: (f) => { account.loaded = f; }, growthReady: async () => false, fetchPrices: async () => [] });
  await a.run('boot()'); return { a, page: () => a.el('view').innerHTML, comesBack: async (plan) => { cloud.status = 'signed-in'; account.plan = plan; await account.loaded(); } };
}
test('padlocks drawn while the account was loading go as soon as it says Premium', async () => {
  const p = await launch('plan'); assert.match(p.page(), /class="lockic"/); await p.comesBack(true); assert.equal(p.a.run('isLocked()'), false); assert.doesNotMatch(p.page(), /class="lockic"/);
});
test('and come back if the account says there is no Premium any more', async () => {
  const p = await launch('plan'); await p.comesBack(true); await p.comesBack(false); assert.match(p.page(), /class="lockic"/);
});
test('an account that changes nothing does not redraw the page under your thumb', async () => {
  const p = await launch('plan'); p.a.el('view').innerHTML = 'as you left it'; await p.comesBack(false); assert.equal(p.page(), 'as you left it');
});
