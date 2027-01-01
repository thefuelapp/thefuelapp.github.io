// A subscription's whole life, event by event, through the real index.ts: a free week with the card up front, paying straight away, a failed card, cancelling.
// Run:  node supabase/tests/payment-webhook-trial.test.mjs
import { db, reset, load, stripe } from './helpers/functions.mjs';
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const send = stripe(await load('payment-webhook')), id = '11111111-1111-4111-8111-111111111111', DAY = 86400000, sec = (d) => Math.floor(Date.now() / 1000 + d * 86400), users = [{ id, email: 'a@example.com' }];
const checkout = (sub, free) => send('checkout.session.completed', { id: 'cs_' + sub, mode: 'subscription', payment_status: free ? 'no_payment_required' : 'paid', subscription: sub, client_reference_id: id });
const state = (sub, status, o = {}, type = 'updated') => send(`customer.subscription.${type}`, { id: sub, status, current_period_start: sec(0), ...o }), trialing = (sub, days, type) => state(sub, 'trialing', { trial_end: sec(days) }, type);
const paid = (sub, days, pence = 399, first = false) => send('invoice.paid', { id: `in_${sub}_${days}`, amount_paid: pence, subscription: sub, lines: { data: [{ period: { end: sec(days) } }] }, billing_reason: first ? 'subscription_create' : 'subscription_cycle' });
const row = () => db.rows[0], days = () => Math.round((Date.parse(row()?.expires_at) - Date.now()) / DAY), open = () => !!row() && (row().expires_at === null || Date.parse(row().expires_at) > Date.now()), passed = (n) => { row().expires_at = new Date(Date.parse(row().expires_at) - n * DAY).toISOString(); };
let r;
// the free week
reset({ users }); await checkout('sub_A1', true); expect('the free week opens Premium at once', open() && row().plan === 'premium' && row().source === 'stripe:sub_A1|trial', row());
r = await trialing('sub_A1', 7, 'created'); expect('to the end of the week, and the grace', r === 200 && days() === 10 && row().source === 'stripe:sub_A1|trial', [r, row()]);
await paid('sub_A1', 7, 0, true); expect('the £0 invoice changes nothing', days() === 10 && row().source === 'stripe:sub_A1|trial', row());
passed(7); await state('sub_A1', 'active'); expect('the week ends: still on while the card is charged, and no longer a free week', open() && days() === 3 && row().source === 'stripe:sub_A1', row());
await paid('sub_A1', 30); expect('the card is charged: a month', days() === 33 && row().source === 'stripe:sub_A1', row());
await trialing('sub_A1', -1); expect('a late trial event does not make it a free week again, or shorter', days() === 33 && row().source === 'stripe:sub_A1', row());
// the same events the other way round
reset({ users }); r = await trialing('sub_A1', 7, 'created'); expect('Stripe says trialing before the checkout says whose it is: ask again', r === 503 && !db.rows.length, r); await checkout('sub_A1', true); r = await trialing('sub_A1', 7, 'created'); expect('and the second time it lands', r === 200 && days() === 10, [r, row()]);
await checkout('sub_A1', true); expect('the checkout again adds no days', days() === 10, row());
// cancelling in the free week: it stays trialing to the last day, then it is over and nothing was paid
reset({ users }); await checkout('sub_A1', true); await trialing('sub_A1', 7); await state('sub_A1', 'trialing', { trial_end: sec(7), cancel_at_period_end: true }); expect('cancelled in the free week: Premium to its end', days() === 10, row());
r = await send('customer.subscription.deleted', { id: 'sub_A1', status: 'canceled' }); expect('then it is over', r === 200 && !open() && row().source === 'stripe:ended:sub_A1', [r, row()]);
await state('sub_A1', 'active'); await paid('sub_A1', 30); await trialing('sub_A1', 7, 'created'); await checkout('sub_A1', true); expect('no late event opens it again', !open() && row().source === 'stripe:ended:sub_A1', row());
await checkout('sub_B2', false); await paid('sub_B2', 365, 1999, true); expect('coming back later works', open() && days() === 368 && row().source === 'stripe:sub_B2', row());
// paying straight away
reset({ users }); await checkout('sub_A1', false); expect('pay now: Premium at once, and not a free week', open() && row().source === 'stripe:sub_A1', row()); r = await paid('sub_A1', 365, 1999, true); expect('for the year paid for', r === 200 && days() === 368, row());
await state('sub_A1', 'active'); expect('active adds nothing that was not paid for', days() === 368, row()); expect('never lifetime', row().plan === 'premium' && row().expires_at, row());
// a card that fails
reset({ users }); await checkout('sub_A1', false); await paid('sub_A1', 30, 399, true); passed(30); await state('sub_A1', 'past_due'); expect('the card fails: on for the grace', open() && days() === 3, row());
passed(4); await state('sub_A1', 'past_due', { current_period_start: sec(-4) }); expect('then off, though Stripe is still trying', !open() && row().source === 'stripe:sub_A1', row());
await paid('sub_A1', 26); expect('the payment lands after all: on again', open() && days() === 29, row());
await state('sub_A1', 'unpaid'); expect('unpaid takes nothing away that was paid for', days() === 29, row()); await state('sub_A1', 'canceled'); expect('canceled ends it', !open(), row());
// a one-off payment
reset({ users }); r = await send('checkout.session.completed', { id: 'cs_9', mode: 'payment', payment_status: 'paid', amount_total: 499, payment_intent: 'pi_9', client_reference_id: id }); expect('a one-off payment gives no access, and is not asked for again', r === 200 && !db.rows.length && !db.calls.includes('record_payment'), [r, db.rows]);
r = await send('checkout.session.completed', { id: 'cs_9', mode: 'payment', payment_link: 'plink_old', payment_status: 'paid', amount_total: 499, payment_intent: 'pi_9', client_reference_id: id }); expect('the old £4.99 link still does, while it is listed', row()?.plan === 'lifetime', row());
await checkout('sub_A1', true); await state('sub_A1', 'canceled'); expect('and a subscription never touches lifetime', row().plan === 'lifetime' && row().expires_at === null, row());
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
