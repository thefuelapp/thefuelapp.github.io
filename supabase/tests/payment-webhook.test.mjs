// What each Stripe event does to somebody's access (functions/payment-webhook/lib.mjs). No Stripe, no network.  Run: node supabase/tests/payment-webhook.test.mjs
import { decide, hasEnded, later, mayWrite, onTrial, subsOf, subSource, GRACE_DAYS } from '../functions/payment-webhook/lib.mjs';
let ok = 0, bad = 0; const expect = (what, yes, got) => { if (yes) ok++; else { bad++; console.log('FAIL', what, JSON.stringify(got)); } };
const now = Date.parse('2027-01-05T12:00:00Z'), DAY = 86400000, ev = (type, object) => ({ type, data: { object } }), end = Date.parse('2028-01-05T12:00:00Z') / 1000;
const oneOff = { id: 'cs_1', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_1', payment_link: 'plink_old' };
let d = decide(ev('checkout.session.completed', oneOff), now, ['plink_old']);
expect('the old one-off means lifetime, from the link that is allowed to give it', d.do === 'lifetime' && d.session.id === 'cs_1', d);
for (const [what, o, links] of [['no link is allowed', oneOff, []], ['another link', { ...oneOff, payment_link: 'plink_x' }, ['plink_old']], ['no link at all', { ...oneOff, payment_link: null }, ['plink_old']], ['no mode', { id: 'cs_1', payment_status: 'paid' }, []]]) { d = decide(ev('checkout.session.completed', o), now, links); expect(`any other one-off payment gives nothing (${what})`, d.do === 'ignore' && d.check === true, d); }
d = decide(ev('checkout.session.completed', { id: 'cs_2', mode: 'subscription', payment_status: 'paid', subscription: 'sub_A1' }), now);
expect('a subscription is never lifetime', d.do === 'start' && d.sub === 'sub_A1', d);
expect('it starts with a short pass', Date.parse(d.until) - now === GRACE_DAYS * DAY, d);
expect('unpaid does nothing', decide(ev('checkout.session.completed', { mode: 'subscription', payment_status: 'unpaid', subscription: 'sub_A1' }), now).do === 'ignore');
expect('a free one-off does nothing', decide(ev('checkout.session.completed', { mode: 'payment', payment_status: 'no_payment_required' }), now).do === 'ignore');
expect('no subscription id does nothing', decide(ev('checkout.session.completed', { mode: 'subscription', payment_status: 'paid' }), now).do === 'ignore');
const until = new Date(end * 1000 + GRACE_DAYS * DAY).toISOString(), lines = { data: [{ period: { end: end - 9e6 } }, { period: { end } }] };
d = decide(ev('invoice.paid', { subscription: 'sub_A1', lines, billing_reason: 'subscription_create' }), now); expect('a paid invoice runs to the end of its period', d.do === 'extend' && d.until === until && d.first === true, d);
d = decide(ev('invoice.paid', { parent: { subscription_details: { subscription: 'sub_A1' } }, lines, billing_reason: 'subscription_cycle' }), now); expect('the newer invoice shape works', d.do === 'extend' && d.sub === 'sub_A1' && d.first === false, d);
expect('an invoice for something else is left alone', decide(ev('invoice.paid', { lines }), now).do === 'ignore');
expect('the end of a subscription', decide(ev('customer.subscription.deleted', { id: 'sub_A1' }), now).do === 'end');
for (const e of [null, {}, ev('charge.updated', {}), ev('customer.subscription.deleted', {})]) expect('nonsense is ignored', decide(e, now).do === 'ignore', e);
// the states of a subscription
const at = (s) => Date.parse(s) / 1000, T = now / 1000, week = T + 7 * 86400, sub = (status, o = {}, type = 'updated') => decide(ev(`customer.subscription.${type}`, { id: 'sub_A1', status, current_period_start: T, current_period_end: T + 30 * 86400, ...o }), now), grace = GRACE_DAYS * 86400;
d = sub('trialing', { trial_end: week }, 'created'); expect('trialing: Premium to the end of the free week', d.do === 'extend' && d.trial === true && d.first === true && at(d.until) === week + grace, d);
d = sub('trialing', { trial_end: T - 60 }); expect('a late trialing event after the week ended no longer calls it a trial', d.trial === false, d);
d = sub('active'); expect('active: not the whole new period, which has not been paid for yet', d.do === 'extend' && d.trial === false && at(d.until) === T + grace, d);
d = sub('active', { current_period_start: undefined, items: { data: [{ current_period_start: T }] } }); expect('active, in the newer shape', at(d.until) === T + grace, d);
d = sub('past_due'); expect('past_due: only the grace', d.do === 'extend' && at(d.until) === T + grace, d);
for (const s of ['canceled', 'incomplete_expired']) expect(`${s}: over`, sub(s).do === 'end' && sub(s).sub === 'sub_A1', sub(s));
for (const s of ['unpaid', 'paused', 'incomplete', undefined]) expect(`${s}: nothing is given`, sub(s).do === 'ignore', sub(s));
expect('a free-week checkout starts Premium, and is known to be free', (({ do: a, free }) => a === 'start' && free === true)(decide(ev('checkout.session.completed', { id: 'cs_3', mode: 'subscription', payment_status: 'no_payment_required', subscription: 'sub_A1' }), now)));
expect('what a row says it is', onTrial('stripe:sub_A1|trial') && !onTrial('stripe:sub_A1') && !onTrial('stripe:sub_A1+sub_B2') && hasEnded('stripe:ended:sub_A1', 'sub_A1') && !hasEnded('stripe:ended:sub_A12', 'sub_A1') && !subsOf('stripe:ended:sub_A1').length && subsOf('stripe:sub_A1|trial').join() === 'sub_A1');
const ago = new Date(now - DAY).toISOString(), soon = new Date(now + DAY).toISOString();
for (const plan of ['lifetime', 'founder', 'mates']) expect(`${plan} is never overwritten`, !mayWrite({ plan, expires_at: null, source: 'x' }, 'sub_A1', now));
for (const plan of ['year', 'term']) { expect(`a running ${plan} pass is kept`, !mayWrite({ plan, expires_at: soon, source: 'code:X' }, 'sub_A1', now)); expect(`a finished ${plan} pass gives way`, mayWrite({ plan, expires_at: ago, source: 'code:X' }, 'sub_A1', now)); }
expect('its own row can be written', mayWrite({ expires_at: soon, source: subSource('sub_A1') }, 'sub_A1', now) && mayWrite(null, 'sub_A1', now));
expect('a late event never shortens access', later(soon, ago) === soon && later(ago, soon) === soon && later(null, soon) === soon);
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
