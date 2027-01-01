// The paywall and someone whose account already has Premium. app.js needs a browser, so the real functions are lifted out of it and run here with
// stand-ins for the page, the account and the App Store. Run from app/: node --test tests/*.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const lift = (from, to) => { const i = src.indexOf(from); return i < 0 ? '' : src.slice(i, src.indexOf(to, i) + to.length); };
const CODE = [lift('function pwOver(', '\n}\n'), 'const paywallOpen = () => !document.getElementById("paywall").hidden;', lift('async function pwBuy(', '\n}\n'), lift('  onCloudChange(async () => {', '\n  });\n')].join('\n');

const nothing = new Proxy(() => new Promise(() => {}), { get: () => () => {} });
function app({ premium = false, status = 'signed-in', saved = true, busy = false } = {}) {
  const paywall = { hidden: false, innerHTML: 'Start my 7-day free trial' }, off = { hidden: true }, s = { premium, bought: 0, redrawn: 0, said: '', paywall, heard: null, PW: { plan: 'yearly', busy }, cloud: { status, user: null } };
  const known = { renderPaywall: () => { s.redrawn += 1; }, PW: s.PW, cloud: s.cloud, S: {}, tiered: () => true, premium: () => s.premium, paidUp: () => s.premium, hasAccess: () => s.premium, iapReady: () => true, iapMock: () => false, iapPlans: () => ({ yearly: { price: '£19.99', per: 'year' } }), iapTrialDays: () => 7,
    iapBuy: async () => { s.bought += 1; return { ok: true }; }, toast: (t) => { s.said = t; }, onCloudChange: (f) => { s.heard = f; }, document: { getElementById: (id) => (id === 'paywall' ? paywall : off), querySelector: () => null }, localStorage: saved ? { 'sb-x-auth-token': '{}' } : {}, syncedFor: null, lastPull: 0 };
  const env = new Proxy(known, { has: (t, k) => typeof k === 'string' && (k in t || !(k in globalThis)), get: (t, k) => (k in t ? t[k] : k === Symbol.unscopables ? undefined : nothing) }); // anything else the code calls does nothing
  s.buy = new Function('env', `with (env) { ${CODE}\n return pwBuy; }`)(env); return s;
}

test('a paywall opened while the account loads says so once the account turns out to have Premium, and stops selling', async () => {
  const s = app({ status: 'loading' }); s.heard(); assert.equal(s.paywall.hidden, false, 'not known yet: it stays');
  s.premium = true; s.cloud.status = 'signed-in'; s.heard(); assert.equal(s.redrawn, 1, 'drawn again: "You have Premium.", with nothing to buy (paywall.test.mjs)');
});
test('it stays for someone without Premium, and while the App Store is taking a payment', async () => {
  const free = app(); free.heard(); assert.equal(free.redrawn, 0);
  const paying = app({ premium: true, busy: true }); paying.heard(); assert.equal(paying.redrawn, 0);
});
test('Buy sells nothing to someone who has Premium, or whose account has not answered yet', async () => {
  const has = app({ premium: true }); await has.buy(); assert.equal(has.bought, 0); assert.equal(has.redrawn, 1);
  const loading = app({ status: 'loading' }); await loading.buy(); assert.equal(loading.bought, 0); assert.match(loading.said, /still loading/);
});
test('Buy works for everyone else, a signed-out person on a slow line included', async () => {
  const free = app(); await free.buy(); assert.equal(free.bought, 1);
  const out = app({ status: 'loading', saved: false }); await out.buy(); assert.equal(out.bought, 1);
  const offline = app({ status: 'error' }); await offline.buy(); assert.equal(offline.bought, 1);
});
