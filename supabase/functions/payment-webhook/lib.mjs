// What a Stripe event means for somebody's access. Pure, so it can be tested without Stripe or Supabase (supabase/tests/payment-webhook.test.mjs).
// Two kinds of purchase end up here:
//   the old £4.99 one-off (session mode "payment")  → plan 'lifetime', never expires, source 'stripe:<session>|<payment intent>'
//   a subscription (mode "subscription")            → plan 'premium', expires_at = end of the paid period + grace, source 'stripe:<subscription id>'
export const GRACE_DAYS = 3; // Stripe retries a failed card for a while, and a renewal's event can be late: nobody is cut off the minute a period ends
const DAY = 86400000, idOf = (x) => (typeof x === 'string' ? x : x?.id || '');
const SUB = /^sub_[A-Za-z0-9]+$/;
const plus = (seconds) => new Date(seconds * 1000 + GRACE_DAYS * DAY).toISOString();
export const subSource = (id) => `stripe:${id}`;
/** the subscriptions a row stands for. Usually one; somebody who paid twice has both, 'stripe:sub_A+sub_B', so ending one leaves the other */
export const subsOf = (source) => (/^stripe:sub_/.test(source || '') ? source.slice(7).split('+') : []);

/** the subscription an invoice belongs to (the field moved in Stripe's 2025 API versions) */
export const invoiceSub = (inv) => idOf(inv?.subscription) || idOf(inv?.parent?.subscription_details?.subscription);
/** the end of the period a paid invoice covers: the latest line, since an upgrade invoice also carries a credit for the old plan */
export const invoiceEnd = (inv) => Math.max(0, ...(inv?.lines?.data || []).map((l) => Number(l?.period?.end) || 0));
/** the same from a subscription, old and new API shapes */
export const subEnd = (s) => Number(s?.current_period_end) || Math.max(0, ...(s?.items?.data || []).map((i) => Number(i?.current_period_end) || 0));

/**
 * → { do: 'ignore', why }
 *   { do: 'lifetime', session }                          one-off paid
 *   { do: 'start', session, sub, until }                 checkout finished: a short pass until the invoice says how long was paid for
 *   { do: 'extend', sub, until, first }                  a period was paid for
 *   { do: 'end', sub }                                   the subscription is over
 */
export function decide(evt, now = Date.now()) {
  const o = evt?.data?.object || {};
  switch (evt?.type) {
    case 'checkout.session.completed': case 'checkout.session.async_payment_succeeded': {
      if (o.payment_status && !['paid', 'no_payment_required'].includes(o.payment_status)) return { do: 'ignore', why: 'not paid' };
      if (o.mode === 'subscription') { const sub = idOf(o.subscription); return SUB.test(sub) ? { do: 'start', session: o, sub, until: new Date(now + GRACE_DAYS * DAY).toISOString() } : { do: 'ignore', why: 'no subscription id' }; }
      return o.payment_status === 'no_payment_required' ? { do: 'ignore', why: 'nothing was paid' } : { do: 'lifetime', session: o };
    }
    case 'invoice.paid': {
      const sub = invoiceSub(o), end = invoiceEnd(o); if (!SUB.test(sub) || !end) return { do: 'ignore', why: 'not a subscription invoice' };
      return { do: 'extend', sub, until: plus(end), first: o.billing_reason === 'subscription_create' };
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
