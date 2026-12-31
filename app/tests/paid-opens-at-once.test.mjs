// Someone who has paid, whose free week is over: the app's own boot(), with an account that has not answered yet.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { openApp } from './helpers/open-app.mjs';
globalThis.location = { search: '', hash: '', pathname: '/app/', href: 'https://app.test/app/', protocol: 'https:', hostname: 'app.test' };
const file = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL('../' + String(url).split('?')[0].replace(/^.*\/app\//, ''), import.meta.url), 'utf8')) });
async function launch(saved) {
  const cloud = { enabled: true, status: 'off', user: null }, is = { plan: false }, asked = [];
  const a = await openApp({ tab: 'plan', owner: 'ann', seenVersion: 'x', settings: { onboarded: true }, trial: { start: '2020-01-01' } }, { cloud, tiered: () => false, canSell: () => true, trialActive: () => false, matesUnlocked: () => false, hasAccess: () => is.plan, openOnSavedPlan: (o) => { asked.push(o); return is.plan = saved; }, iapWanted: () => false, fetch: file, setInterval: () => 0, initCloud: () => {}, onCloudChange: (f) => { is.answer = f; }, growthReady: async () => false, fetchPrices: async () => [] });
  a.run(`canUse = () => hasAccess()`); a.el('gate').dataset = {}; await a.run('boot()'); return { a, asked, shut: () => !a.el('gate').hidden, says: async (plan) => { cloud.status = 'signed-out'; is.plan = plan; await is.answer(); } };
}
test('paid: no "One moment", and still open when the server agrees', async () => {
  const w = await launch(true); assert.deepEqual(w.asked, ['ann']); assert.equal(w.shut(), false); await w.says(true); assert.equal(w.shut(), false);
});
test('nothing remembered on this phone: it waits for the account, as before', async () => { const w = await launch(false); assert.equal(w.shut(), true); assert.match(w.a.el('gate').innerHTML, /One moment/); await w.says(true); assert.equal(w.shut(), false); });
test('the plan has ended: the door is there, and what was opened meanwhile is closed', async () => {
  const w = await launch(true); w.a.el('sheet').hidden = false; w.a.run(`CM.id = 'r1'`); await w.says(false); assert.equal(w.shut(), true); assert.equal(w.a.el('sheet').hidden, true); assert.equal(w.a.run('CM.id'), null);
});
