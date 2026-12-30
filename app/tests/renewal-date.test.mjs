// The date shown for a website subscription is the day it renews, not the later day access would close if the card failed.
// Run:  node --test app/tests/renewal-date.test.mjs
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { GRACE_DAYS } from '../../supabase/functions/payment-webhook/lib.mjs';
const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
const { CONFIG } = await import('../config.js'), C = await import('../cloud.js'), DAY = 86400000, now = Date.parse('2027-01-10T12:00:00Z'), renews = '2027-01-28T10:00:00.000Z';
const row = (source, iso = renews, grace = 0) => ({ planSource: source, planExpires: iso && new Date(Date.parse(iso) + grace * DAY).toISOString() }), shown = (r, at = now) => C.paidUntil(r, at)?.toISOString() ?? null;

test('a website subscription shows the day the webhook was told the period ends', () => { assert.equal(shown(row('stripe:sub_A1', renews, GRACE_DAYS)), renews); assert.equal(shown(row('stripe:sub_A1+sub_B2', renews, GRACE_DAYS)), renews); });
test('Apple, codes and passes have no days added, so none are taken off', () => { for (const s of ['iap:2000', 'code:SPRING', '']) assert.equal(shown(row(s)), renews, s); });
test('no end date stays no end date', () => assert.equal(shown(row('stripe:cs_1|pi_1', null)), null));
test('renewal due, payment not in yet: no date, rather than one that has passed', () => assert.equal(shown(row('stripe:sub_A1', renews, GRACE_DAYS), Date.parse(renews) + DAY), null));
test('with no signal the phone still knows it is a website subscription', () => {
  kept.set(`sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`, JSON.stringify({ user: { id: 'u' } }));
  kept.set('fuel:plan', JSON.stringify({ uid: 'u', plan: 'premium', expires: new Date(Date.now() + 23 * DAY).toISOString(), source: 'stripe:sub_A1' })); const at = Date.now();
  assert.equal(C.paidUntil({ planSource: '', planExpires: new Date(at + 23 * DAY).toISOString() }, at).toISOString(), new Date(at + 20 * DAY).toISOString()); kept.clear();
});
