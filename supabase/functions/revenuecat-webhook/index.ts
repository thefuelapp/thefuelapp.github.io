// DRAFT, NOT DEPLOYED, NOT TESTED AGAINST A REAL REVENUECAT EVENT (written 27 Nov 2026, changed for subscriptions 28 Nov 2026,
// before any RevenueCat account existed).
// Supabase Edge Function: RevenueCat webhook. When someone subscribes to FU£L Premium in the iPhone app (yearly, which starts
// with a 7-day free trial, or monthly), RevenueCat calls this and it writes a row in `entitlements`
// (plan 'premium', expires_at = the end of the paid-for period), so the same account opens Premium on the website and on another phone. Each renewal moves expires_at on; an expiry or
// a refund removes the row. It never touches access that came from Stripe, a code or the mates unlock (their rows have other sources).
//
// The iPhone app itself does not wait for this: it asks RevenueCat directly (app/iap.js storePremium). This row is for everywhere else.
// The app sets RevenueCat's app_user_id to the Supabase user id once someone signs in (app/iap.js: configure / logIn). A purchase made
// before signing in sits under an anonymous id ($RCAnonymousID:…) and is skipped here until a later event carries the account id.
//
// Creators (30 Dec 2026): a payment by somebody who came with a creator's code is recorded for that creator, and taken back off on a refund
// (sales.mjs, supabase/growth-3.sql: run it BEFORE deploying this). A free trial earns nothing; the payment that ends it does. A sandbox
// purchase never earns. Bought before signing in: kept, and credited on the first event that names the account.
//
// Deploy:  npx supabase functions deploy revenuecat-webhook --no-verify-jwt --project-ref htdmdthyrehhvzflajuk
// Secrets: npx supabase secrets set REVENUECAT_WEBHOOK_AUTH=<a long random string> --project-ref htdmdthyrehhvzflajuk
//          Put the SAME string in RevenueCat → Project → Integrations → Webhooks → "Authorization header value".
//          It is a secret: it lives only in Supabase's secrets and in RevenueCat. Never in this repo, never in config.js.
//          (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to functions automatically; the service key is never written down.)
// Optional: REVENUECAT_ENTITLEMENT (default 'premium'), REVENUECAT_ALLOW_SANDBOX=1 while testing with a sandbox Apple ID.
// Check the event fields below against RevenueCat's current webhook docs before going live: https://www.revenuecat.com/docs/integrations/webhooks
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { appleRefund, appleSale, buyerIds } from './sales.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const GRANT = new Set(['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE', 'SUBSCRIPTION_EXTENDED']);
const REFUND_REASONS = new Set(['CUSTOMER_SUPPORT']); // a CANCELLATION with this reason is a refund

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  const secret = Deno.env.get('REVENUECAT_WEBHOOK_AUTH') || '';
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!secret || secret.length < 20 || !same(got, secret)) return new Response('unauthorized', { status: 401 });
  let evt; try { evt = (await req.json())?.event; } catch { return new Response('bad body', { status: 400 }); }
  if (!evt?.type) return new Response('ignored');
  if (evt.type === 'TEST') return new Response('ok');
  if (evt.environment === 'SANDBOX' && Deno.env.get('REVENUECAT_ALLOW_SANDBOX') !== '1') return new Response('sandbox ignored');
  const want = Deno.env.get('REVENUECAT_ENTITLEMENT') || 'premium';
  const ents: string[] = evt.entitlement_ids || (evt.entitlement_id ? [evt.entitlement_id] : []);
  if (ents.length && !ents.includes(want)) return new Response('other entitlement');

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // Whose it is: the account id the app gave RevenueCat. An anonymous RevenueCat id ($RCAnonymousID:…) is not an account.
  const ids: string[] = [evt.app_user_id, evt.original_app_user_id, ...(evt.aliases || [])].filter((x) => typeof x === 'string' && UUID.test(x));
  let userId: string | null = null, failed = false; // a lookup that failed is not the same as nobody being there: RevenueCat is asked to try again
  for (const id of ids) { const { data, error } = await admin.auth.admin.getUserById(id); if (!error && data?.user) { userId = id; break; } if (error && error.status !== 404) failed = true; }
  if (!userId && failed) { console.log(JSON.stringify({ event: evt.id, type: evt.type, problem: 'could not look the account up' })); return new Response('try again', { status: 503 }); }
  // Money first noted, then access: each can be repeated safely, and one failing never stops the other (RevenueCat sends a 5xx again).
  const sale = appleSale(evt), refund = appleRefund(evt); let missed = false;
  const note = async (fn: string, args: object) => { const { data, error } = await admin.rpc(fn, args); if (error) missed ||= error.code !== 'PGRST202'; console.log(JSON.stringify({ event: evt.id, commission: fn, result: data, error: error?.message || null })); };
  if (sale) await note('record_payment', { p_user: userId, ...sale });
  else if (userId) await note('claim_payments', { p_user: userId, p_buyers: buyerIds(evt) });
  if (refund) await note(refund.fn, refund.args);
  const res = await access(admin, evt, userId);
  return missed && res.status < 500 ? new Response('commission not recorded, try again', { status: 503 }) : res;
});

// What the event means for access to Premium.
// deno-lint-ignore no-explicit-any
async function access(admin: any, evt: any, userId: string | null): Promise<Response> {
  if (!userId) { console.log(JSON.stringify({ event: evt.id, type: evt.type, problem: 'no account matches' })); return new Response('no matching user', { status: 202 }); }
  const txn = String(evt.original_transaction_id || evt.transaction_id || evt.id || '');
  const { data: have, error: e0 } = await admin.from('entitlements').select('plan, source, expires_at').eq('user_id', userId).maybeSingle();
  if (e0) return new Response(e0.message, { status: 500 }); // not knowing what they have is not the same as them having nothing

  if (GRANT.has(evt.type)) {
    const lapsed = !!have?.expires_at && new Date(have.expires_at) <= new Date(); // an old pass that has run out does not stand in the way
    if (have && !lapsed && !String(have.source || '').startsWith('iap:')) return new Response('already unlocked another way'); // keep the Stripe / code / mates row as it is
    const until = Number(evt.expiration_at_ms) > 0 ? new Date(Number(evt.expiration_at_ms)).toISOString() : null; // the end of this period (or the trial)
    // Events can arrive late or out of order, and one account can have two Apple subscriptions: the one paid for longest is the one that is kept.
    if (until && have?.expires_at && Date.parse(have.expires_at) > Date.parse(until) && String(have.source || '').startsWith('iap:')) return new Response('already paid for longer');
    const { error } = await admin.from('entitlements').upsert({ user_id: userId, plan: 'premium', expires_at: until, source: `iap:${txn}`, updated_at: new Date().toISOString() });
    if (error) return new Response(error.message, { status: 500 }); // RevenueCat retries on a 5xx
    console.log(JSON.stringify({ event: evt.id, type: evt.type, granted: userId }));
    return new Response('ok');
  }
  if ((evt.type === 'CANCELLATION' && REFUND_REASONS.has(evt.cancel_reason)) || evt.type === 'EXPIRATION') {
    // Only what this event is about: a refund closes the subscription that was refunded, an expiry closes what had been paid for up to then.
    const mine = admin.from('entitlements').delete().eq('user_id', userId), ended = Number(evt.expiration_at_ms) > 0 ? new Date(Number(evt.expiration_at_ms)).toISOString() : null;
    const { data: gone, error } = await (evt.type === 'CANCELLATION' ? mine.eq('source', `iap:${txn}`) : ended ? mine.like('source', 'iap:%').or(`expires_at.is.null,expires_at.lte.${ended}`) : mine.like('source', 'iap:%')).select('user_id');
    if (error) return new Response(error.message, { status: 500 });
    console.log(JSON.stringify({ event: evt.id, type: evt.type, accessRemoved: gone?.length || 0 }));
    return new Response('ok');
  }
  // A CANCELLATION that is not a refund means auto-renew was switched off: Premium runs to expires_at, then EXPIRATION removes it.
  // TRANSFER (a purchase moved to another account by Restore purchases) is left for a human for now: it is logged, nothing is changed.
  console.log(JSON.stringify({ event: evt.id, type: evt.type, note: 'not handled' }));
  return new Response('ignored');
}
