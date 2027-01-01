// What a Stripe event means for a creator's commission. Pure (supabase/tests/commission.test.mjs). The sums are in supabase/growth-3.sql.
// A subscription earns from its paid invoices, never from the checkout: a checkout that starts a free trial has paid nothing, and the first
// invoice with money on it is the first payment whenever it comes. The old one-off earns from its checkout, as it always did.
const idOf = (x) => (typeof x === 'string' ? x : x?.id || null);
const when = (s) => (Number(s) > 0 ? new Date(Number(s) * 1000).toISOString() : null);
const sale = (ref, intent, amount, currency, at) => (Number(amount) > 0 ? { p_ref: ref, p_intent: idOf(intent), p_amount: Number(amount), p_currency: currency || 'gbp', p_at: when(at) } : null);
/** a paid invoice → the arguments for record_payment, or null if nothing was paid */
export const invoiceSale = (inv) => sale(inv?.id, inv?.payment_intent, inv?.amount_paid, inv?.currency, inv?.status_transitions?.paid_at || inv?.created);
/** a finished one-off checkout → the same */
export const checkoutSale = (s) => (s?.mode === 'subscription' ? null : sale(s?.id, s?.payment_intent, s?.amount_total, s?.currency, s?.created));
/** invoice_payment.paid → which payment settled which invoice. Since Stripe's 2025-03-31 version the invoice itself no longer says, and a refund names only the payment */
export function invoiceLink(evt) {
  const o = evt?.data?.object, ref = idOf(o?.invoice), intent = idOf(o?.payment?.payment_intent);
  return evt?.type === 'invoice_payment.paid' && ref && intent ? { p_ref: ref, p_intent: intent } : null;
}
/** charge.refunded → how much has gone back so far, and whether that is all of it */
export const refundOf = (ch) => ({ p_intent: idOf(ch?.payment_intent), p_refunded: Number(ch?.amount_refunded) || 0, p_full: ch?.refunded === true });
