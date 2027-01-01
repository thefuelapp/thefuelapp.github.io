// Supabase Edge Function: Stripe webhook. This version (1 Jan 2027: the card up front, a free week or pay straight away) is NOT DEPLOYED YET. The one that
// is live gives lifetime access for any paid checkout, so deploy this BEFORE a subscription Payment Link exists (README, "Website subscriptions").
// What each event means is in lib.mjs. Events to send it: checkout.session.completed, checkout.session.async_payment_succeeded,
// customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice_payment.paid, charge.refunded.
// Premium is on through the free week and through each period that is paid for, and ends when the subscription does. Then (since 3 Oct 2026)
// record the payment for the creator whose code they came with (sales.mjs, supabase/growth-3.sql: record_payment). On charge.refunded, take
// that back off if it hasn't been paid out (refund_payment). Access is always written first. If only the commission step fails, Stripe is
// asked to send the event again: every step can be repeated safely. Run growth-3.sql BEFORE deploying this.
// Deploy:  npx supabase functions deploy payment-webhook --no-verify-jwt --project-ref htdmdthyrehhvzflajuk
// Secrets: npx supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_... --project-ref htdmdthyrehhvzflajuk
// Optional: STRIPE_LIFETIME_LINKS=plink_...,plink_...   the old £4.99 one-off link, only if it is still switched on. Without it no payment gives lifetime access.
//          (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to functions automatically.)
// The app sends the buyer to the Payment Link with ?client_reference_id=<supabase user id>&prefilled_email=<email>,
// so the session carries the user id. If it's missing, we fall back to matching the email.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { decide, endedSource, hasEnded, later, mayWrite, onTrial, subsOf, subSource } from './lib.mjs';
import { checkoutSale, invoiceLink, invoiceSale, refundOf } from './sales.mjs';

async function verifyStripe(req: Request, body: string): Promise<boolean> {
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET') || '';
  const sig = req.headers.get('stripe-signature') || '';
  // The header is "t=…,v1=…" and can carry more than one v1 (Stripe sends two while a signing secret is being rolled).
  const pairs = sig.split(',').map((p) => { const i = p.indexOf('='); return [p.slice(0, i).trim(), p.slice(i + 1).trim()]; });
  const t = pairs.find(([k]) => k === 't')?.[1]; const v1s = pairs.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!secret.startsWith('whsec_')) console.log(JSON.stringify({ problem: 'STRIPE_WEBHOOK_SECRET is missing or the wrong kind of value' }));
  if (!secret || !t || !v1s.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // 5-minute replay window
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${body}`));
  const hex = Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, '0')).join('');
  // Compared without stopping at the first wrong character, so the time it takes gives nothing away.
  const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
  return v1s.some((v) => same(hex, v));
}
// The commission step. Nothing to do counts as done; a failure is logged and Stripe sends the event again (PGRST202 = growth-3.sql is not in: trying again will not help).
// deno-lint-ignore no-explicit-any
async function commission(admin: any, fn: string, args: object | null): Promise<Response> {
  if (!args) return new Response('ok');
  const { data, error } = await admin.rpc(fn, args);
  console.log(JSON.stringify({ commission: fn, ...args, result: data, error: error?.message || null }));
  return error && error.code !== 'PGRST202' ? new Response('commission not recorded, try again', { status: 503 }) : new Response('ok');
}
// The row a subscription belongs to. The database narrows it down; subsOf makes sure it is that id and not a longer one.
// deno-lint-ignore no-explicit-any
async function rowOf(admin: any, sub: string) { const { data, error } = await admin.from('entitlements').select('user_id, expires_at, source').like('source', `stripe:%${sub}%`); return { row: (data || []).find((r: { source: string }) => subsOf(r.source).includes(sub)) || null, over: (data || []).some((r: { source: string }) => hasEnded(r.source, sub)), error }; }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  const body = await req.text();
  if (!(await verifyStripe(req, body))) return new Response('bad signature', { status: 401 });
  let evt; try { evt = JSON.parse(body); } catch { return new Response('bad body', { status: 400 }); }
  if (evt.type === 'charge.refunded') {
    const ch = evt.data?.object || {}; const intent = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
    if (!intent || !/^pi_[A-Za-z0-9]+$/.test(String(intent))) return new Response('ignored');
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    // v102: a FULL refund also takes the access back (a part refund leaves it). The unlock row remembers which payment bought it.
    let removed = 0, again = false; // again: ask Stripe to send it once more
    if (ch.refunded === true) {
      const { data: gone, error: e3 } = await admin.from('entitlements').delete().like('source', `stripe:%|${intent}`).select('user_id');
      removed = gone?.length || 0; if (e3) { again = true; console.log(JSON.stringify({ refund: true, removeError: e3.message })); }
    }
    console.log(JSON.stringify({ refund: true, accessRemoved: removed }));
    const kept = await commission(admin, 'refund_payment', refundOf(ch));
    return again ? new Response('try again', { status: 503 }) : kept;
  }
  const link = invoiceLink(evt);
  if (link) return commission(createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), 'link_payment', link);
  const act = decide(evt, Date.now(), (Deno.env.get('STRIPE_LIFETIME_LINKS') || '').split(',').map((x) => x.trim()).filter(Boolean));
  if (act.do === 'ignore') { if (act.check) console.log(JSON.stringify({ sale: evt.data?.object?.id, problem: `${act.why}: check whether to refund` })); return new Response(`ignored: ${act.why}`); }
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  if (act.do === 'end') {
    const { row, error } = await rowOf(admin, act.sub);
    if (error) return new Response(error.message, { status: 500 });
    const left = subsOf(row?.source).filter((x: string) => x !== act.sub), t = admin.from('entitlements'); // paid twice: the other one still counts
    const { data: gone, error: e2 } = !row ? { data: [], error: null } : await t.update(left.length ? { source: subSource(left.join('+')) } : { source: endedSource(act.sub), expires_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('user_id', row.user_id).eq('source', row.source).select('user_id');
    if (e2 || (row && !gone?.length)) return new Response(e2?.message || 'changed meanwhile, try again', { status: 503 });
    console.log(JSON.stringify({ sub: act.sub, ended: true, accessRemoved: left.length ? 0 : gone?.length || 0 })); return new Response('ok');
  }
  if (act.do === 'extend') {
    const { row, over, error } = await rowOf(admin, act.sub);
    if (error) return new Response(error.message, { status: 500 });
    if (over) return new Response('that subscription is over'); // a late event: it must not open the app again
    // The first invoice can arrive before the checkout that says whose it is. Ask Stripe to send it again; the checkout gives a short pass meanwhile.
    if (!row) { console.log(JSON.stringify({ sub: act.sub, problem: `${evt.type}, no account yet` })); return new Response('no account for this subscription yet', { status: act.first ? 503 : 202 }); }
    const ids = subsOf(row.source), trial = ids.length === 1 && (act.trial ?? onTrial(row.source)); // the free week is over once something is paid, or Stripe says so
    const { data: done, error: e2 } = await admin.from('entitlements').update({ plan: 'premium', expires_at: later(row.expires_at, act.until), source: subSource(ids.join('+'), trial), updated_at: new Date().toISOString() }).eq('user_id', row.user_id).eq('source', row.source).select('user_id');
    if (e2 || !done?.length) return new Response(e2?.message || 'changed meanwhile, try again', { status: 503 });
    if (evt.type !== 'invoice.paid') return new Response('ok');
    const paid = invoiceSale(evt.data.object); return commission(admin, 'record_payment', paid && { p_user: row.user_id, ...paid });
  }
  const s = act.session;
  // Who paid: the account id the app put on the link, but only if it is a real account. Anything else falls back to the email on the receipt.
  let userId: string | null = typeof s.client_reference_id === 'string' && UUID.test(s.client_reference_id) ? s.client_reference_id : null;
  let failed = false; // a lookup that failed is not the same as nobody being there: Stripe is asked to try again
  if (userId) { const { data, error } = await admin.auth.admin.getUserById(userId); if (error && error.status !== 404) failed = true; if (error || !data?.user) userId = null; }
  const email: string | null = s.customer_details?.email || s.customer_email || null;
  if (!userId && email) {
    for (let page = 1; page <= 50 && !userId; page++) { // every account, a thousand at a time
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 }); if (error) { failed = true; break; } const users = data?.users || [];
      userId = users.find((u) => (u.email || '').toLowerCase() === email.toLowerCase())?.id || null;
      if (users.length < 1000) break;
    }
  }
  if (!userId && failed) { console.log(JSON.stringify({ sale: s.id, problem: 'could not look the account up' })); return new Response('try again', { status: 503 }); }
  if (!userId) { console.log(JSON.stringify({ sale: s.id, problem: 'paid, but no account matches' })); return new Response('no matching user', { status: 202 }); }
  if (act.do === 'start') {
    const { data: row, error: e0 } = await admin.from('entitlements').select('plan, expires_at, source').eq('user_id', userId).maybeSingle();
    if (e0) return new Response(e0.message, { status: 500 });
    if (subsOf(row?.source).includes(act.sub) || hasEnded(row?.source, act.sub)) return new Response('already known'); // the same event again: it must not add days, or open one that is over
    if (act.free && hasEnded(row?.source)) console.log(JSON.stringify({ sale: s.id, sub: act.sub, problem: 'a second free week on this account' }));
    if (!mayWrite(row, act.sub)) { console.log(JSON.stringify({ sale: s.id, sub: act.sub, problem: 'this account already has access another way: check whether to refund' })); return new Response('already has access'); }
    const had = subsOf(row?.source), second = had.length > 0 && Date.parse(row!.expires_at) > Date.now(); // one whose card failed is carried along: it may still be paid
    const { error: e1 } = await admin.from('entitlements').upsert({ user_id: userId, plan: 'premium', expires_at: had.length ? later(row!.expires_at, act.until) : act.until, source: subSource([...had, act.sub].join('+'), act.free && !had.length), updated_at: new Date().toISOString() });
    if (e1) return new Response(e1.message, { status: 500 });
    if (second) { console.log(JSON.stringify({ sale: s.id, sub: act.sub, problem: 'this account now pays for two subscriptions: check whether to refund one' })); return new Response('ok'); } // no second commission
  } else {
  const intentId = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id || '';
  const { error } = await admin.from('entitlements').upsert({ user_id: userId, plan: 'lifetime', expires_at: null, source: `stripe:${s.id}|${intentId}`, updated_at: new Date().toISOString() });
  if (error) return new Response(error.message, { status: 500 });
  }
  // Creator commission + the "paid" step. A subscription's comes with its invoice.
  const paid = checkoutSale(s); return commission(admin, 'record_payment', paid && { p_user: userId, ...paid });
});
