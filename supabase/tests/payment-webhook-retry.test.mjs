// The payment webhook asks Stripe to retry (any answer that is not 2xx) when a lookup fails, and only then. Runs the real index.ts.
// Run:  node supabase/tests/payment-webhook-retry.test.mjs
import { db, reset, load, stripe } from './helpers/functions.mjs';
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const send = stripe(await load('payment-webhook')), id = '11111111-1111-4111-8111-111111111111', busy = { status: 503, message: 'busy' }, none = { status: 0, message: 'fetch failed' }, users = [{ id, email: 'a@example.com' }];
const once = { id: 'cs_1', mode: 'payment', payment_link: 'plink_old', payment_status: 'paid', payment_intent: 'pi_1', client_reference_id: id, customer_details: { email: 'a@example.com' } }, sub = { ...once, mode: 'subscription', subscription: 'sub_A1', payment_intent: null };
let r;
for (const [name, sale] of [['one-off', once], ['subscription', sub]]) for (const e of [busy, none]) {
  reset({ users, fail: (w) => (/getUserById|listUsers/.test(w) ? e : null) }); r = await send('checkout.session.completed', sale); expect(`${name}, lookups failing (${e.status}): try again`, r >= 500 && !db.rows.length, r);
  db.fail = () => null; r = await send('checkout.session.completed', sale); expect(`${name}: the retry lands`, r === 200 && db.rows[0]?.user_id === id, [r, db.rows]);
}
reset({ users, fail: (w) => (w === 'getUserById' ? busy : null) }); r = await send('checkout.session.completed', once); expect('one lookup failing is still made up for by the other', r === 200 && db.rows.length === 1, r);
reset({ users, fail: (w) => (w === 'listUsers' ? busy : null) }); r = await send('checkout.session.completed', { ...once, client_reference_id: null }); expect('only an email, and that search fails: try again', r >= 500, r);
reset({ users: [] }); r = await send('checkout.session.completed', once); expect('really nobody with that id or email: no retry', r === 202, r);
const refund = { payment_intent: 'pi_1', refunded: true }, paid = () => [{ user_id: id, plan: 'lifetime', expires_at: null, source: 'stripe:cs_1|pi_1' }];
reset({ users, rows: paid(), fail: (w) => (w === 'delete' ? busy : null) }); r = await send('charge.refunded', refund); expect('a refund that could not be finished: try again', r >= 500 && db.rows.length === 1, r);
db.fail = () => null; r = await send('charge.refunded', refund); expect('the retry finishes it', r === 200 && !db.rows.length, r);
reset({ users, rows: paid(), fail: (w) => (w === 'refund_payment' ? busy : null) }); r = await send('charge.refunded', refund); expect('the same when the other half fails', r >= 500 && !db.rows.length, r);
reset({ users, rows: paid(), fail: (w) => (w === 'refund_payment' ? { code: 'PGRST202', message: 'no such function' } : null) }); r = await send('charge.refunded', refund); expect('growth-3.sql not installed is not worth a retry', r === 200, r);
reset({ users, rows: paid() }); r = await send('charge.refunded', { payment_intent: 'pi_1', refunded: false }); expect('a part refund leaves access', r === 200 && db.rows.length === 1, r);
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
