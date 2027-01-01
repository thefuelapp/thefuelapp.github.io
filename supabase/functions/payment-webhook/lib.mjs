// What a Stripe event means for somebody's access. Pure, so it can be tested without Stripe or Supabase (supabase/tests/payment-webhook.test.mjs).
// Premium is a subscription: a row in `entitlements` with plan 'premium' and an end date. What each state of the subscription does to it:
//   trialing   Premium to the end of the free week + grace. Nothing has been paid; the card is charged when the week ends.
//   active     Premium to the end of the period that was PAID for + grace. The money is what extends it (invoice.paid), because Stripe says "active" at the
//              start of a new period, before the card has been charged for it.
//   past_due   a payment failed and Stripe is trying again: Premium stays on for the grace, then lapses by itself. A payment that lands opens it again.
//   unpaid, paused, incomplete    nothing more is given: what was paid for runs out by its own date.
//   canceled, incomplete_expired  over now. Somebody who cancels ahead stays trialing or active until their last day, so they keep what they have until then.
// The `source` column says where the row came from:
//   'stripe:sub_A'          a subscription          'stripe:sub_A|trial'   the same, still in its free week
//   'stripe:sub_A+sub_B'    somebody who paid twice 'stripe:ended:sub_A'   over. Kept, so a late event cannot open it again and a second free week is not offered
//   'stripe:cs_…|pi_…'      the old £4.99 one-off, lifetime. Only from a Payment Link named in STRIPE_LIFETIME_LINKS; any other one-off payment gives nothing.
export const GRACE_DAYS = 3; // Stripe retries a failed card for a while, and a renewal's event can be late: nobody is cut off the minute a period ends
const DAY = 86400000, idOf = (x) => (typeof x === 'string' ? x : x?.id || '');
const SUB = /^sub_[A-Za-z0-9]+$/;
const plus = (seconds) => new Date(seconds * 1000 + GRACE_DAYS * DAY).toISOString();
export const subSource = (id, trial = false) => `stripe:${id}${trial ? '|trial' : ''}`;
export const endedSource = (id) => `stripe:ended:${id}`;
/** the subscriptions a row stands for. Usually one; somebody who paid twice has both, 'stripe:sub_A+sub_B', so ending one leaves the other. None once it is over */
export const subsOf = (source) => (/^stripe:sub_/.test(source || '') ? source.slice(7).split('|')[0].split('+') : []);
export const onTrial = (source) => /^stripe:sub_[^+]*\|trial$/.test(source || '');
/** had a subscription that is over; with an id, that one */
export const hasEnded = (source, id = '') => (id ? source === endedSource(id) : (source || '').startsWith('stripe:ended:'));

/** the subscription an invoice belongs to (the field moved in Stripe's 2025 API versions) */
export const invoiceSub = (inv) => idOf(inv?.subscription) || idOf(inv?.parent?.subscription_details?.subscription);
/** the end of the period a paid invoice covers: the latest line, since an upgrade invoice also carries a credit for the old plan */
export const invoiceEnd = (inv) => Math.max(0, ...(inv?.lines?.data || []).map((l) => Number(l?.period?.end) || 0));
/** when the period a subscription is in now began, old and new API shapes */
export const subStart = (s) => Number(s?.current_period_start) || Math.max(0, ...(s?.items?.data || []).map((i) => Number(i?.current_period_start) || 0));

/**
 * → { do: 'ignore', why }
 *   { do: 'lifetime', session }                          the old one-off, from a link that is allowed to give it
 *   { do: 'start', session, sub, until, free }           checkout finished: a short pass until Stripe says how long for. free = nothing was paid (a trial)
 *   { do: 'extend', sub, until, first, trial }           Premium to this date, never shortened. first = ask for it again if the account is not known yet
 *   { do: 'end', sub }                                   the subscription is over
 * lifetimeLinks: ids (plink_…) of old one-off Payment Links.
 */
export function decide(evt, now = Date.now(), lifetimeLinks = []) {
  const o = evt?.data?.object || {};
  switch (evt?.type) {
    case 'checkout.session.completed': case 'checkout.session.async_payment_succeeded': {
      if (o.payment_status && !['paid', 'no_payment_required'].includes(o.payment_status)) return { do: 'ignore', why: 'not paid' };
      if (o.mode === 'subscription') { const sub = idOf(o.subscription); return SUB.test(sub) ? { do: 'start', session: o, sub, until: new Date(now + GRACE_DAYS * DAY).toISOString(), free: o.payment_status === 'no_payment_required' } : { do: 'ignore', why: 'no subscription id' }; }
      if (o.payment_status === 'no_payment_required') return { do: 'ignore', why: 'nothing was paid' };
      const link = idOf(o.payment_link); return link && lifetimeLinks.includes(link) ? { do: 'lifetime', session: o } : { do: 'ignore', why: 'a one-off payment gives no access', check: true };
    }
    case 'invoice.paid': {
      const sub = invoiceSub(o), end = invoiceEnd(o); if (!SUB.test(sub) || !end) return { do: 'ignore', why: 'not a subscription invoice' };
      return { do: 'extend', sub, until: plus(end), first: o.billing_reason === 'subscription_create', ...(Number(o.amount_paid) > 0 ? { trial: false } : {}) }; // a £0 invoice (the free week's) says nothing new about the trial
    }
    case 'customer.subscription.created': case 'customer.subscription.updated': {
      const sub = idOf(o), first = evt.type === 'customer.subscription.created'; if (!SUB.test(sub)) return { do: 'ignore', why: 'no subscription id' };
      if (o.status === 'trialing') { const end = Number(o.trial_end) || 0; return end ? { do: 'extend', sub, until: plus(end), first, trial: end * 1000 > now } : { do: 'ignore', why: 'no trial end' }; }
      if (o.status === 'active' || o.status === 'past_due') { const at = subStart(o); return at ? { do: 'extend', sub, until: plus(at), first: false, trial: false } : { do: 'ignore', why: 'no period' }; }
      if (o.status === 'canceled' || o.status === 'incomplete_expired') return { do: 'end', sub };
      return { do: 'ignore', why: `${o.status || 'no status'}: nothing to give` };
    }
    case 'customer.subscription.deleted': return SUB.test(idOf(o)) ? { do: 'end', sub: idOf(o) } : { do: 'ignore', why: 'no subscription id' };
    default: return { do: 'ignore', why: 'not handled' };
  }
}

/** May a subscription write this account's row? Never over access that is better or came another way (lifetime, founder, a year or term pass, mates, Apple). */
export function mayWrite(row, sub, now = Date.now()) {
  if (!row) return true;
  if (subsOf(row.source).length) return true; // its own row, or a second subscription beside the first
  return !!row.expires_at && Date.parse(row.expires_at) <= now;
}
/** A late or repeated event must never shorten what has been paid for. */
export const later = (a, b) => (a && Date.parse(a) > Date.parse(b) ? a : b);
