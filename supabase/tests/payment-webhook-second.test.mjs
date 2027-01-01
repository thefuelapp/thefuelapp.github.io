// Somebody pays for a second subscription on the same account: both are remembered, and access lasts until neither is running. Runs the real index.ts.
// Run:  node supabase/tests/payment-webhook-second.test.mjs
import { db, reset, load, stripe } from './helpers/functions.mjs';
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const send = stripe(await load('payment-webhook')), id = '11111111-1111-4111-8111-111111111111', DAY = 86400000, sec = (d) => Math.floor(Date.now() / 1000 + d * 86400), users = [{ id, email: 'a@example.com' }];
const start = (sub) => send('checkout.session.completed', { id: 'cs_' + sub, mode: 'subscription', payment_status: 'paid', subscription: sub, client_reference_id: id }), paid = (sub, days, first = false) => send('invoice.paid', { id: `in_${sub}_${days}`, amount_paid: 399, subscription: sub, lines: { data: [{ period: { end: sec(days) } }] }, billing_reason: first ? 'subscription_create' : 'subscription_cycle' }), end = (sub) => send('customer.subscription.deleted', { id: sub });
const row = () => db.rows[0], days = () => Math.round((Date.parse(row()?.expires_at) - Date.now()) / DAY), sales = () => db.calls.filter((c) => c === 'record_payment').length;
let r;
reset({ users }); await start('sub_A1'); await paid('sub_A1', 30, true); expect('one subscription is stored as before', row().source === 'stripe:sub_A1' && days() === 33, row());
await start('sub_B2'); r = await paid('sub_B2', 365, true); expect('the second is taken in, and its year counts', r === 200 && days() === 368, [r, row()]); expect('each payment is passed on once; growth-3.sql decides that only the first earns (commission.test.mjs)', sales() === 2, sales());
await start('sub_B2'); expect('the same event twice changes nothing', row().source === 'stripe:sub_A1+sub_B2', row());
r = await end('sub_A1'); expect('the first ends: the second still opens the app', r === 200 && row()?.source === 'stripe:sub_B2' && days() === 368, [r, row()]);
r = await paid('sub_B2', 730); expect('and it still renews', r === 200 && days() === 733, [r, row()]); await end('sub_B2'); expect('when that ends too, access ends', row().source === 'stripe:ended:sub_B2' && Date.parse(row().expires_at) <= Date.now(), db.rows);
reset({ users }); await start('sub_A1'); await start('sub_B2'); await end('sub_B2'); await paid('sub_A1', 30); expect('the second ends first: the first carries on', row()?.source === 'stripe:sub_A1' && days() === 33, row());
reset({ users: [...users], rows: [{ user_id: 'x', plan: 'premium', expires_at: new Date(Date.now() + DAY).toISOString(), source: 'stripe:sub_A12' }] }); await end('sub_A1'); expect('a longer id that starts the same is somebody else', db.rows.length === 1, db.rows);
reset({ users, rows: [{ user_id: id, plan: 'lifetime', expires_at: null, source: 'stripe:cs_1|pi_1' }] }); await start('sub_A1'); await end('sub_A1'); expect('lifetime is never touched', row()?.plan === 'lifetime' && row().source === 'stripe:cs_1|pi_1', row());
reset({ users, rows: [{ user_id: id, plan: 'premium', expires_at: new Date(Date.now() - 90 * DAY).toISOString(), source: 'stripe:sub_A1' }] }); await start('sub_B2'); expect('coming back months later opens the app again; the sale is counted when its invoice is paid', sales() === 0 && days() === 3, [sales(), row()]);
reset({ users }); await start('sub_A1'); const real = globalThis.pretendSupabase.from; let n = 0; globalThis.pretendSupabase.from = (t) => { if (n++ === 1) row().source = 'stripe:sub_A1+sub_B2'; return real(t); }; r = await paid('sub_A1', 30); globalThis.pretendSupabase.from = real; expect('the row changed while a payment was being written: Stripe is asked to try again', r >= 500, r);
r = await paid('sub_A1', 30); expect('and the retry lands', r === 200 && days() === 33, [r, row()]);
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
