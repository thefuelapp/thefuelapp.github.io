// An event about an older purchase, or one that arrives late, never takes away or shortens what has been paid for since. Runs the real index.ts.
// Run:  node supabase/tests/revenuecat-webhook.test.mjs
import { db, reset, load, revenuecat } from './helpers/functions.mjs';
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const send = revenuecat(await load('revenuecat-webhook')), id = '11111111-1111-4111-8111-111111111111', DAY = 86400000, now = Date.now(), users = [{ id, email: 'a@example.com' }];
const ev = (type, days, o = {}) => send({ type, app_user_id: id, entitlement_ids: ['premium'], original_transaction_id: 'OLD', expiration_at_ms: days == null ? null : now + days * DAY, ...o });
const days = () => (db.rows[0]?.expires_at ? Math.round((Date.parse(db.rows[0].expires_at) - now) / DAY) : db.rows[0] ? 'no end' : 'no access');
let r;
reset({ users }); await ev('INITIAL_PURCHASE', 30); expect('a purchase opens Premium', days() === 30, days()); await ev('RENEWAL', 61); expect('a renewal moves the date on', days() === 61, days());
await ev('EXPIRATION', 30, { expiration_reason: 'BILLING_ERROR' }); expect('an old expiry that arrives after paying again changes nothing', days() === 61, days());
await ev('PRODUCT_CHANGE', 30); expect('an older event does not shorten the paid period', days() === 61, days());
r = await ev('EXPIRATION', 61); expect('the real expiry ends it', r === 200 && days() === 'no access', [r, days()]);
reset({ users }); await ev('INITIAL_PURCHASE', 30); await ev('INITIAL_PURCHASE', 365, { original_transaction_id: 'NEW' }); await ev('EXPIRATION', 30); expect('two Apple IDs on one account: the old one ending leaves the new one', days() === 365, days());
await ev('CANCELLATION', 30, { cancel_reason: 'CUSTOMER_SUPPORT' }); expect('a refund of the old one leaves the new one', days() === 365, days());
await ev('RENEWAL', 61); expect('the shorter one renewing does not shorten the longer', days() === 365 && db.rows[0].source === 'iap:NEW', db.rows);
await ev('CANCELLATION', 365, { original_transaction_id: 'NEW', cancel_reason: 'UNSUBSCRIBE' }); expect('switching renewal off keeps the paid time', days() === 365, days());
await ev('CANCELLATION', 365, { original_transaction_id: 'NEW', cancel_reason: 'CUSTOMER_SUPPORT' }); expect('a refund of the one that counts closes it', days() === 'no access', days());
reset({ users, rows: [{ user_id: id, plan: 'premium', expires_at: null, source: 'iap:OLD' }] }); await ev('EXPIRATION', 0); expect('a row with no end date still ends', days() === 'no access', days());
reset({ users, rows: [{ user_id: id, plan: 'premium', expires_at: new Date(now + 30 * DAY).toISOString(), source: 'iap:OLD' }] }); await ev('EXPIRATION', null); expect('an expiry with no date in it still ends it', days() === 'no access', days());
const life = () => [{ user_id: id, plan: 'lifetime', expires_at: null, source: 'stripe:cs_1|pi_1' }];
reset({ users, rows: life() }); for (const t of ['INITIAL_PURCHASE', 'EXPIRATION']) await ev(t, 30); expect('lifetime is never touched', db.rows[0]?.plan === 'lifetime', db.rows);
reset({ users, rows: life(), fail: (w) => (w === 'select' ? { message: 'busy' } : null) }); r = await ev('INITIAL_PURCHASE', 30); expect('not even when the lookup fails: RevenueCat is asked to try again', r >= 500 && db.rows[0].plan === 'lifetime', [r, db.rows]);
reset({ users, fail: (w) => (w === 'getUserById' ? { status: 503, message: 'busy' } : null) }); r = await ev('INITIAL_PURCHASE', 30); expect('the account lookup fails: try again, and nothing is written', r >= 500 && !db.rows.length, [r, db.rows]);
db.fail = () => null; r = await ev('INITIAL_PURCHASE', 30); expect('and the retry lands', r === 200 && days() === 30, [r, days()]);
reset({ users: [] }); r = await ev('INITIAL_PURCHASE', 30); expect('really no such account: no retry', r === 202, r);
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
