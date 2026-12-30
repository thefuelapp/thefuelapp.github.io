// What a RevenueCat event means for a creator's commission. Pure (supabase/tests/commission.test.mjs). The sums are in supabase/growth-3.sql.
// Fields: https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
const PAID = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'NON_RENEWING_PURCHASE']); // the ones that can take money; the first payment after a trial is a RENEWAL
const APPLE = new Set(['APP_STORE', 'MAC_APP_STORE']);
const real = (e) => APPLE.has(e?.store) && e.environment !== 'SANDBOX' && !!e.transaction_id;
const num = (x) => (x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
/** every id RevenueCat knows the buyer by, accounts and anonymous ones */
export const buyerIds = (e) => [...new Set([e?.app_user_id, e?.original_app_user_id, ...(e?.aliases || [])].filter((x) => typeof x === 'string' && x))];
/** a payment → the arguments for record_payment, or null: a free trial, a pretend (sandbox) purchase, family sharing, or an event that takes no money */
export function appleSale(e) {
  if (!PAID.has(e?.type) || !real(e) || e.is_family_share === true || ['TRIAL', 'PROMOTIONAL'].includes(e.period_type)) return null;
  const price = num(e.price_in_purchased_currency), id = `apple:${e.transaction_id}`;
  if (price !== null && price <= 0) return null;
  const amount = price === null ? null : Math.round(price * 100), tax = num(e.tax_percentage), cut = num(e.commission_percentage);
  return { p_ref: id, p_intent: id, p_amount: amount, p_currency: e.currency || 'unknown', p_provider: 'apple', p_buyers: buyerIds(e),
    p_net: amount !== null && tax !== null && cut !== null ? Math.round(amount * (1 - tax - cut)) : null, p_at: Number(e.purchased_at_ms) > 0 ? new Date(Number(e.purchased_at_ms)).toISOString() : null };
}
/** money given back, or a refund Apple reversed → { fn, args }, or null */
export function appleRefund(e) {
  if (!real(e)) return null;
  const p_intent = `apple:${e.transaction_id}`;
  if (e.type === 'CANCELLATION' && e.cancel_reason === 'CUSTOMER_SUPPORT') return { fn: 'refund_payment', args: { p_intent } };
  return e.type === 'REFUND_REVERSED' ? { fn: 'unrefund_payment', args: { p_intent } } : null;
}
