// "Delete my account" says first when payments would carry on, and how to stop them.
// Run:  node --test app/tests/delete-account.test.mjs
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as C from '../cloud.js';
const before = (cloud, store = null) => C.paymentsCarryOn(cloud, store);

test('a website subscription: the card payments carry on, cancel first', () => {
  const t = before({ plan: 'premium', planSource: 'stripe:sub_A1' }); assert.match(t, /carry on until you cancel/); assert.match(t, /Settings → Manage or cancel/); assert.doesNotMatch(t, /Apple/);
  assert.match(before({ plan: null, planSource: 'stripe:sub_A1' }), /cancel/, 'a card that failed is still being tried');
});
test('an Apple subscription, on the phone it was bought on or anywhere else', () => {
  for (const t of [before({ plan: 'premium', planSource: 'iap:2000' }), before({ plan: null, planSource: '' }, { product: 'y', renews: true })]) { assert.match(t, /Apple/); assert.match(t, /Subscriptions/); assert.doesNotMatch(t, /website/); }
});
test('both at once names both', () => { const t = before({ plan: 'premium', planSource: 'stripe:sub_A1' }, { renews: true }); assert.match(t, /website/); assert.match(t, /Apple/); });
test('nothing is said when nothing carries on', () => {
  for (const s of ['stripe:cs_1|pi_1', 'code:SPRING', 'mates:ABC234', 'manual', '', null]) assert.equal(before({ plan: 'lifetime', planSource: s }), '', String(s));
  assert.equal(before({ plan: null, planSource: '' }, { product: 'y', renews: false }), '', 'already cancelled with Apple');
});
test('Help says it too', () => { const p = fs.readFileSync(new URL('../support.html', import.meta.url), 'utf8').match(/How do I delete my account\?[\s\S]*?<\/p>/)[0]; assert.match(p, /does not stop a subscription/i); assert.match(p, /Manage or cancel/); assert.match(p, /Apple/); });
