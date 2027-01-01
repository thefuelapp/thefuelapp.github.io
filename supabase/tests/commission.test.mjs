// Creators' percentage (supabase/growth-3.sql) from end to end: signed Stripe events and RevenueCat events go through the real index.ts of both
// webhooks into a real Postgres (PGlite). No network, no Deno.  Run:  PGLITE=… node supabase/tests/commission.test.mjs   (README, "Tests")
import fs from 'node:fs'; import crypto from 'node:crypto'; import { registerHooks } from 'node:module';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
const R = new URL('../', import.meta.url).pathname, pg = new PGlite();
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; say('FAIL', name, JSON.stringify(got)); } };
const say = console.log.bind(console); console.log = (...a) => (/^\{"/.test(a[0]) ? null : say(...a)); // the functions' own log lines
const q = async (sql, p) => (await pg.query(sql, p)).rows, one = async (sql, p) => (await q(sql, p))[0], sql = (f) => pg.exec(fs.readFileSync(R + f, 'utf8'));
await pg.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('t.jwt', true), ''), '{}')::jsonb $$;
grant usage on schema auth, public to anon, authenticated, service_role; grant execute on all functions in schema auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`); // as Supabase sets it up
const as = (role, uid, email) => pg.exec(`reset role; select set_config('t.uid', '${uid || ''}', false), set_config('t.jwt', '${email ? JSON.stringify({ email }) : ''}', false); ${role ? `set role ${role};` : ''}`);
const rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await one(`select ${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) j`, k.map((x) => args[x]))).j; };
const CAM = '11111111-1111-4111-8111-111111111111', owner = async (fn, args) => { await as('authenticated', CAM, 'cam@example.com'); try { return await rpc(fn, args); } finally { await as(); } };

for (const f of ['schema.sql', 'owner-dashboard.sql', 'growth.sql', 'growth-2.sql']) await sql(f);
await pg.exec(`insert into auth.users (id, email) values ('${CAM}', 'cam@example.com'); insert into app_owners (email) values ('cam@example.com')`);
let early = ''; try { await sql('growth-3.sql'); } catch (e) { early = e.message; } expect('refuses to go in before hardening.sql', /hardening\.sql first/.test(early), early);
await pg.exec('rollback').catch(() => {}); await sql('hardening.sql');

// people: buyer(n) has an account that came with a code
let made = 0; const buyer = async (code) => { const id = `22222222-2222-4222-8222-${String(++made).padStart(12, '0')}`; await pg.exec(`insert into auth.users (id, email) values ('${id}', 'b${made}@example.com')`); if (code !== undefined) { await as('authenticated', id, `b${made}@example.com`); await rpc('set_referral', { p_code: code, p_src: 'tt', p_anon: `device-${String(made).padStart(6, '0')}` }); await as(); } return id; };

// ---------- before the change: a creator on £1, one sale on hold, one paid out, one refunded ----------
const old = await owner('owner_add_creator', { p_name: 'Olive Old', p_handle: '@o', p_email: 'o@example.com', p_code: 'OLIVE', p_commission_pence: 100, p_note: null });
for (const [i, st] of ['pending', 'paid', 'void'].entries()) { const u = await buyer('OLIVE'); await rpc('record_purchase', { p_user: u, p_session: `cs_old${i}`, p_intent: `pi_old${i}`, p_amount: 499 }); await q(`update commissions set status = $1 where stripe_session = $2`, [st, `cs_old${i}`]); }
const snap = () => q(`select id, code, user_id, stripe_session, payment_intent, amount_pence, commission_pence, status, at, paid_at from commissions where stripe_session like 'cs_old%' order by id`), before = JSON.stringify(await snap()), creator0 = JSON.stringify(await one(`select commission_pence, promo_code, secret, active from ref_codes where code = 'OLIVE'`));
await sql('growth-3.sql'); await sql('growth-3.sql'); // twice: safe to run again
await sql('hardening.sql'); // and hardening.sql can be run again after it
expect('commissions already recorded are untouched', JSON.stringify(await snap()) === before);
expect('an existing creator keeps £1 a sale and the same free code', JSON.stringify(await one(`select commission_pence, promo_code, secret, active from ref_codes where code = 'OLIVE'`)) === creator0 && (await one(`select commission_pct from ref_codes where code = 'OLIVE'`)).commission_pct === null);
const first = (await one(`select user_id from payments where ref = 'cs_old0'`)).user_id; await as('service_role'); let r = await rpc('record_purchase', { p_user: first, p_session: 'cs_old0', p_intent: 'pi_old0', p_amount: 499 }); expect('the webhook that is live today can still call its functions', r.commission === false, r);
await as(); { const u = await buyer('OLIVE'); r = await rpc('record_purchase', { p_user: u, p_session: 'cs_old9', p_intent: 'pi_old9', p_amount: 499 }); expect('and a fixed creator still earns £1 through it', r.commission === true && (await one(`select commission_pence p from commissions where stripe_session = 'cs_old9'`)).p === 100, r); }
expect('its refund still voids', (await rpc('void_purchase', { p_intent: 'pi_old9' })) === 1);
expect('a repeated old event adds nothing', (await rpc('record_purchase', { p_user: await buyer('OLIVE'), p_session: 'cs_old1', p_intent: 'pi_old1', p_amount: 499 })).duplicate === true);
expect('money already sent to a creator is not touched by a refund', (await rpc('void_purchase', { p_intent: 'pi_old1' })) === 0 && (await one(`select status from commissions where stripe_session = 'cs_old1'`)).status === 'paid');

// ---------- a new creator ----------
const jess = await owner('owner_add_creator', { p_name: 'Jess Smith', p_handle: '@j', p_email: 'j@example.com', p_code: 'JESS', p_commission_pct: null });
expect('a new creator is on 20% by default', Number((await one(`select commission_pct from ref_codes where code = 'JESS'`)).commission_pct) === 20, jess);
const promo = await one(`select plan, months, max_uses from promo_codes where code = $1`, [jess.promo]); expect('and gets a free code that never runs out', promo.plan === 'founder' && promo.months === null && promo.max_uses === 1, promo);
expect('101% is refused', (await owner('owner_add_creator', { p_name: 'X', p_handle: '', p_email: '', p_code: 'XXX', p_commission_pct: 101 })).ok === false);

// ---------- both webhooks, as they are ----------
const from = () => { let verb = 'select', patch, back = false, single = false; const w = [], v = []; const add = (c, op, x) => { v.push(x); w.push(`${c} ${op} $${v.length}`); return o; };
  const run = async () => { try { const where = w.length ? ` where ${w.join(' and ')}` : ''; let rows;
    if (verb === 'select') rows = await q(`select * from entitlements${where}`, v); if (verb === 'delete') rows = await q(`delete from entitlements${where} returning *`, v);
    if (verb === 'update') { const k = Object.keys(patch); rows = await q(`update entitlements set ${k.map((c, i) => `${c} = $${v.length + i + 1}`).join(', ')}${where} returning *`, [...v, ...k.map((c) => patch[c])]); }
    if (verb === 'upsert') { const k = Object.keys(patch); rows = await q(`insert into entitlements (${k}) values (${k.map((_, i) => `$${i + 1}`)}) on conflict (user_id) do update set ${k.map((c) => `${c} = excluded.${c}`)} returning *`, k.map((c) => patch[c])); }
    rows = rows.map((x) => ({ ...x, expires_at: x.expires_at?.toISOString?.() ?? x.expires_at })); return { data: single ? rows[0] || null : back || verb === 'select' ? rows : null, error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } };
  const o = { select: () => ((back = true), o), delete: () => ((verb = 'delete'), o), update: (p) => ((verb = 'update'), (patch = p), o), upsert: (p) => ((verb = 'upsert'), (patch = p), o), maybeSingle: () => ((single = true), o), eq: (c, x) => add(c, '=', x), like: (c, x) => add(c, 'like', x), then: (a, b) => run().then(a, b) }; return o; };
let down = false;
globalThis.pretend = { from, rpc: async (fn, args) => { if (down) return { data: null, error: { message: 'busy' } }; await as('service_role'); try { return { data: await rpc(fn, args), error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } finally { await as(); } },
  auth: { admin: { getUserById: async (id) => ({ data: { user: await one('select id, email from auth.users where id = $1', [id]) || null }, error: null }), listUsers: async () => ({ data: { users: await q('select id, email from auth.users') } }) } } };
registerHooks({ resolve: (s, c, next) => (s.startsWith('https://esm.sh/') ? { url: 'data:text/javascript,export const createClient = () => globalThis.pretend;', format: 'module', shortCircuit: true } : next(s, c)) });
const env = { SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'whsec_pretend', STRIPE_LIFETIME_LINKS: 'plink_old', REVENUECAT_WEBHOOK_AUTH: 'a-pretend-secret-long-enough', REVENUECAT_ALLOW_SANDBOX: '1' };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const load = async (n) => { await import(`../functions/${n}/index.ts`); return handler; }, H = { stripe: await load('payment-webhook'), apple: await load('revenuecat-webhook') };
const stripe = async (type, object) => { const body = JSON.stringify({ type, data: { object } }), t = Math.floor(Date.now() / 1000), v1 = crypto.createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(`${t}.${body}`).digest('hex'); return (await H.stripe(new Request('http://x/', { method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${v1}` } }))).status; };
const NOW = Date.now(), DAY = 864e5, sec = (d) => Math.floor((NOW + d * DAY) / 1000);
const apple = async (type, user, o = {}) => (await H.apple(new Request('http://x/', { method: 'POST', body: JSON.stringify({ event: { type, id: crypto.randomUUID(), app_user_id: user, original_app_user_id: user, aliases: [user], entitlement_ids: ['premium'], store: 'APP_STORE', environment: 'PRODUCTION', period_type: 'NORMAL', currency: 'GBP', price: 1, transaction_id: 't1', original_transaction_id: 't1', purchased_at_ms: NOW, expiration_at_ms: NOW + 30 * DAY, ...o } }), headers: { authorization: `Bearer ${env.REVENUECAT_WEBHOOK_AUTH}` } }))).status;
const subscribe = async (u, sub, total) => stripe('checkout.session.completed', { id: `cs_${sub}`, mode: 'subscription', payment_status: total ? 'paid' : 'no_payment_required', amount_total: total, currency: 'gbp', subscription: `sub_${sub}`, client_reference_id: u });
const invoice = (id, sub, paid, o = {}) => stripe('invoice.paid', { id: `in_${id}`, subscription: `sub_${sub}`, amount_paid: paid, currency: 'gbp', payment_intent: `pi_${id}`, billing_reason: 'subscription_create', created: sec(0), lines: { data: [{ period: { end: sec(30) } }] }, ...o });
const of = (u) => q(`select commission_pence p, commission_pct::float pct, base_pence base, status, renewal, needs_price np from commissions where user_id = $1 order by at, id`, [u]), sum = async (u) => (await of(u)).map((c) => `${c.p}${c.status === 'pending' ? '' : ` ${c.status}`}`).join(', ') || 'nothing';
let u, s;

// ---------- Stripe ----------
u = await buyer('JESS'); expect('invoice before checkout: Stripe is asked to try again', (await invoice('y1', 'Y1', 1999)) === 503); await subscribe(u, 'Y1', 1999); expect('the checkout alone earns nothing yet', (await sum(u)) === 'nothing');
expect('a paid invoice is accepted', (await invoice('y1', 'Y1', 1999)) === 200); expect('20% of 1999p is 400p', (await sum(u)) === '400', await of(u));
const yearly = u; await invoice('y1', 'Y1', 1999); await subscribe(u, 'Y1', 1999); expect('repeated Stripe events are ignored', (await sum(u)) === '400', await of(u));
u = await buyer('JESS'); await subscribe(u, 'M1', 399); await invoice('m1', 'M1', 399); expect('20% of 399p is 80p', (await sum(u)) === '80', await of(u)); const monthly = u;
await invoice('m2', 'M1', 399, { billing_reason: 'subscription_cycle', created: sec(0) }); expect('a renewal does not earn (today\'s terms)', (await sum(u)) === '80', await of(u));
u = await buyer('JESS'); await subscribe(u, 'T1', 0); await invoice('t1', 'T1', 0, { payment_intent: null }); expect('an unpaid Stripe trial earns nothing', (await sum(u)) === 'nothing');
expect('and is not counted as paid', (await q(`select 1 from events e join referrals f on f.anon = e.anon where f.user_id = $1 and e.step = 'paid'`, [u])).length === 0);
await invoice('t2', 'T1', 1999, { billing_reason: 'subscription_cycle' }); expect('the payment that ends the trial earns', (await sum(u)) === '400', await of(u));
u = await buyer('JESS'); await subscribe(u, 'D1', 1599); await invoice('d1', 'D1', 1599); expect('a discount: 20% of what was actually paid', (await sum(u)) === '320');
const discount = u, refund = (id, back, full, amount) => stripe('charge.refunded', { id: `ch_${id}`, payment_intent: `pi_${id}`, amount, amount_refunded: back, refunded: full });
await refund('d1', 1599, true, 1599); expect('a refund voids the commission', (await sum(discount)) === '320 void', await of(discount)); await refund('d1', 1599, true, 1599); await invoice('d1', 'D1', 1599); expect('and it stays void when events repeat', (await sum(discount)) === '320 void');
await stripe('customer.subscription.deleted', { id: 'sub_D1' }); await subscribe(discount, 'D2', 1999); await invoice('d2', 'D2', 1999); expect('buying again after a full refund counts as a first payment', (await sum(discount)) === '320 void, 400', await of(discount));
u = await buyer('JESS'); await subscribe(u, 'P1', 1999); await invoice('p1', 'P1', 1999); await refund('p1', 1000, false, 1999); expect('half refunded: 20% of what was kept', (await sum(u)) === '200', await of(u)); await refund('p1', 1000, false, 1999); expect('once', (await sum(u)) === '200'); await refund('p1', 1999, true, 1999); expect('then the rest', (await of(u))[0].status === 'void');
// Stripe since 2025-03-31: no payment on the invoice, a separate event links the two, in any order
u = await buyer('JESS'); await subscribe(u, 'N1', 1999); await invoice('n1', 'N1', 1999, { payment_intent: undefined, subscription: undefined, parent: { subscription_details: { subscription: 'sub_N1' } } }); expect('the newer invoice shape earns', (await sum(u)) === '400');
await stripe('invoice_payment.paid', { id: 'inpay_1', invoice: 'in_n1', payment: { type: 'payment_intent', payment_intent: 'pi_n1' } }); await refund('n1', 1999, true, 1999); expect('and its refund finds it', (await sum(u)) === '400 void', await of(u));
u = await buyer('JESS'); await subscribe(u, 'N2', 1999); await refund('n2', 1999, true, 1999); await stripe('invoice_payment.paid', { id: 'inpay_2', invoice: 'in_n2', payment: { payment_intent: 'pi_n2' } }); await invoice('n2', 'N2', 1999, { payment_intent: undefined }); expect('a refund that arrives first still counts', (await sum(u)) === '400 void', await of(u));
u = await buyer('JESS'); await stripe('checkout.session.completed', { id: 'cs_once', mode: 'payment', payment_link: 'plink_old', payment_status: 'paid', amount_total: 499, currency: 'gbp', payment_intent: 'pi_once', client_reference_id: u }); expect('a one-off earns from its checkout', (await sum(u)) === '100');
u = await buyer('OLIVE'); await subscribe(u, 'O1', 1999); await invoice('o1', 'O1', 1999); await invoice('o2', 'O1', 1999, { created: sec(0) }); expect('an existing creator earns the fixed £1, once', (await sum(u)) === '100');
u = await buyer(null); await subscribe(u, 'X1', 1999); expect('no code: accepted, nobody earns', (await invoice('x1', 'X1', 1999)) === 200 && (await sum(u)) === 'nothing');
u = await buyer('JESS'); await subscribe(u, 'F1', 1999); down = true; expect('the database failing: Stripe is asked to try again', (await invoice('f1', 'F1', 1999)) === 503); down = false; await invoice('f1', 'F1', 1999); expect('and nothing is lost', (await sum(u)) === '400');
expect('access was written all the same', !!(await one(`select 1 from entitlements where user_id = $1`, [u])));

// ---------- Apple ----------
const trial = { period_type: 'TRIAL', price: 0, price_in_purchased_currency: 0 }, year = { price_in_purchased_currency: 19.99, tax_percentage: 0.1667, commission_percentage: 0.125 }, month = { price_in_purchased_currency: 3.99 };
u = await buyer('JESS'); await apple('INITIAL_PURCHASE', u, { ...month, transaction_id: 'am1' }); expect('an Apple purchase credits the stored creator: 80p', (await sum(u)) === '80', await of(u));
await apple('INITIAL_PURCHASE', u, { ...month, transaction_id: 'am1' }); expect('repeated Apple events are ignored', (await sum(u)) === '80');
await apple('RENEWAL', u, { ...month, transaction_id: 'am2' }); expect('an Apple renewal does not earn (today\'s terms)', (await sum(u)) === '80');
await apple('CANCELLATION', u, { cancel_reason: 'CUSTOMER_SUPPORT', price_in_purchased_currency: -3.99, transaction_id: 'am2' }); expect('refunding the renewal leaves the first payment', (await sum(u)) === '80');
u = await buyer('JESS'); await apple('INITIAL_PURCHASE', u, { ...trial, transaction_id: 'ay1' }); expect('an unpaid Apple trial earns nothing', (await sum(u)) === 'nothing'); expect('but opens Premium', !!(await one(`select 1 from entitlements where user_id = $1`, [u])));
await apple('CANCELLATION', u, { ...trial, cancel_reason: 'UNSUBSCRIBE', transaction_id: 'ay1' }); await apple('UNCANCELLATION', u, { ...year, transaction_id: 'ay1' }); await apple('PRODUCT_CHANGE', u, { ...year, transaction_id: 'ay1' }); expect('switching renewal off and on takes no money', (await sum(u)) === 'nothing');
await apple('RENEWAL', u, { ...year, is_trial_conversion: true, transaction_id: 'ay2', original_transaction_id: 'ay1' }); expect('the trial turning into a paid year earns 400p', (await sum(u)) === '400', await of(u));
await apple('CANCELLATION', u, { cancel_reason: 'UNSUBSCRIBE', transaction_id: 'ay2' }); expect('cancelling is not a refund', (await sum(u)) === '400');
await apple('CANCELLATION', u, { cancel_reason: 'CUSTOMER_SUPPORT', price_in_purchased_currency: -19.99, transaction_id: 'ay2' }); expect('an Apple refund voids it', (await sum(u)) === '400 void', await of(u)); await apple('REFUND_REVERSED', u, { ...year, transaction_id: 'ay2' }); expect('a reversed refund puts it back', (await sum(u)) === '400');
u = await buyer('JESS'); await apple('INITIAL_PURCHASE', u, { ...month, environment: 'SANDBOX', transaction_id: 'sb1' }); await apple('INITIAL_PURCHASE', u, { ...month, is_family_share: true, transaction_id: 'fs1' }); await apple('INITIAL_PURCHASE', u, { ...month, store: 'STRIPE', transaction_id: 'st1' }); expect('sandbox, family sharing and other shops never earn', (await sum(u)) === 'nothing', await of(u));
u = await buyer('JESS'); const anon = '$RCAnonymousID:abc'; expect('bought before signing in: accepted', (await apple('INITIAL_PURCHASE', anon, { ...month, transaction_id: 'an1' })) === 202); expect('nobody to credit yet', (await sum(u)) === 'nothing');
await apple('RENEWAL', u, { ...month, aliases: [anon, u], original_app_user_id: anon, transaction_id: 'an2' }); expect('credited, once, when RevenueCat names the account', (await sum(u)) === '80', await of(u));
u = await buyer('JESS'); await pg.exec(`insert into entitlements (user_id, plan, source) values ('${u}', 'lifetime', 'stripe:cs_life|pi_life')`); await apple('INITIAL_PURCHASE', u, { ...month, transaction_id: 'li1' }); expect('a payment by somebody who had access already still counts, and their access is left alone', (await sum(u)) === '80' && (await one(`select plan from entitlements where user_id = $1`, [u])).plan === 'lifetime');
u = await buyer('JESS'); down = true; expect('the database failing: RevenueCat is asked to try again', (await apple('INITIAL_PURCHASE', u, { ...month, transaction_id: 'dn1' })) === 503); down = false;
await apple('INITIAL_PURCHASE', u, { ...month, transaction_id: 'dn1' }); await subscribe(u, 'Z1', 1999); await invoice('z1', 'Z1', 1999); expect('each person counts once, across Apple and Stripe', (await sum(u)) === '80', await of(u));
// a late first payment after a renewal is still only one sale
u = await buyer('JESS'); await apple('RENEWAL', u, { ...month, transaction_id: 'oo2', purchased_at_ms: NOW - DAY }); await apple('INITIAL_PURCHASE', u, { ...month, transaction_id: 'oo1', purchased_at_ms: NOW - 31 * DAY }); expect('events out of order: one sale', (await sum(u)) === '80', await of(u));
// another currency
u = await buyer('JESS'); await apple('INITIAL_PURCHASE', u, { price_in_purchased_currency: 24.99, currency: 'USD', transaction_id: 'us1' }); let c = (await of(u))[0]; expect('dollars are never treated as pounds', c.p === 0 && c.np === true, c);
let K = await owner('owner_commissions'); expect('the owner is asked for the amount', K.to_price.length === 1 && K.to_price[0].charged === 2499 && K.to_price[0].currency === 'usd', K.to_price);
await owner('owner_price_sale', { p_id: K.to_price[0].id, p_amount_pence: 1999 }); expect('then it earns 20% of that', (await sum(u)) === '400', await of(u)); expect('once', (await owner('owner_price_sale', { p_id: K.to_price[0].id, p_amount_pence: 9999 })).ok === false);

// ---------- dashboards ----------
await as('anon'); s = await rpc('partner_stats', { p_code: 'JESS', p_secret: jess.secret }); await as();
const all = await one(`select count(*) filter (where status <> 'void')::int n, sum(commission_pence) filter (where status <> 'void')::int p, count(*) filter (where status = 'void')::int v from commissions where code = 'JESS'`);
expect('creator dashboard: rate, sales and money', s.commission_pct === 20 && s.sales === all.n && s.earned_pence === all.p && s.refunded === all.v && s.basis === 'gross' && s.renewal_months === 0, [s, all]);
expect('it shows what the percentage was of, and nobody\'s id', s.recent.some((x) => x.pence === 400 && x.of === 1999 && x.pct === 20) && !/user|apple:|in_|cs_/.test(JSON.stringify(s.recent)), s.recent[0]);
K = await owner('owner_commissions'); expect('owner page: percentages and sales', K.creators.JESS.pct === 20 && K.creators.JESS.sales === all.n && K.creators.OLIVE.pct === null && K.settings.default_pct === 20, K);
expect('owner_growth still agrees on the money', (await owner('owner_growth', { p_days: 30 })).creators.find((x) => x.code === 'JESS').on_hold_pence === all.p);
expect('moving a fixed creator to 20%', (await owner('owner_set_commission', { p_code: 'olive', p_pct: 20 })).ok === true); u = await buyer('OLIVE'); await subscribe(u, 'O9', 399); await invoice('o9', 'O9', 399); expect('counts from the next sale', (await sum(u)) === '80'); expect('and changes no old one', JSON.stringify((await snap()).map((x) => x.commission_pence)) === JSON.stringify([100, 100, 100, 100]), await snap());
await owner('owner_update_creator', { p_code: 'JESS', p_active: false, p_commission_pence: 0, p_note: null }); u = await buyer(null); await q(`update referrals set code = 'JESS' where user_id = $1`, [u]); await subscribe(u, 'Q1', 1999); await invoice('q1', 'Q1', 1999); expect('a paused creator earns nothing new', (await sum(u)) === 'nothing');
await owner('owner_update_creator', { p_code: 'JESS', p_active: true, p_commission_pence: 0, p_note: null }); expect('pausing and resuming keeps the 20%', Number((await one(`select commission_pct from ref_codes where code = 'JESS'`)).commission_pct) === 20);
await owner('owner_set_commission', { p_code: 'JESS', p_pct: 0 }); u = await buyer('JESS'); await subscribe(u, 'Q2', 1999); await invoice('q2', 'Q2', 1999); expect('0%: the sale is still on the dashboard', (await sum(u)) === '0'); await owner('owner_set_commission', { p_code: 'JESS', p_pct: 20 });
await q(`update commissions set at = now() - interval '15 days' where user_id = any($1)`, [[yearly, monthly]]); r = await owner('owner_mark_paid', { p_code: 'JESS' }); expect('paying a creator covers what is past 14 days', r.sales === 2 && r.pence === 480, r);

// ---------- the choices Cameron has not made ----------
let refused = false; try { await q(`update commission_settings set basis = 'net'`); } catch { refused = true; } expect('net is refused until the fees are filled in', refused);
await q(`update commission_settings set stripe_fee_pct = 2, stripe_fee_pence = 20, apple_fee_pct = 15, basis = 'net'`);
u = await buyer('JESS'); await subscribe(u, 'G1', 1999); await invoice('g1', 'G1', 1999); expect('net, Stripe: 20% of 1939p', (await sum(u)) === '388', await of(u));
u = await buyer('JESS'); await apple('INITIAL_PURCHASE', u, { ...year, transaction_id: 'ne1' }); expect('net, Apple: after the tax and cut Apple took', (await of(u))[0].base === Math.round(1999 * (1 - 0.1667 - 0.125)), await of(u));
u = await buyer('JESS'); await apple('INITIAL_PURCHASE', u, { ...month, transaction_id: 'ne2' }); expect('net, Apple, no fees in the event: the setting', (await of(u))[0].base === 339, await of(u));
await q(`update commission_settings set basis = 'gross', renewal_months = 3`); u = await buyer('JESS'); for (const d of [-120, -90, -60, -29, 0]) await apple(d === -120 ? 'INITIAL_PURCHASE' : 'RENEWAL', u, { ...month, transaction_id: `rn${-d}`, purchased_at_ms: NOW + d * DAY }); expect('renewals for 3 months: the first and those less than 3 months after it', (await of(u)).map((x) => x.renewal).join() === 'false,true,true', await of(u));
await q(`update commission_settings set renewal_months = null`); await apple('RENEWAL', u, { ...month, transaction_id: 'rn-late' }); expect('renewals for good', (await of(u)).length === 4); K = await owner('owner_commissions'); expect('renewals are counted apart from sales', K.creators.JESS.renewals === 3, K.creators.JESS);
await q(`update commission_settings set renewal_months = 0`);

// ---------- who may call what ----------
const denied = async (role, fn, args, uid, email) => { await as(role, uid, email); try { await rpc(fn, args); return false; } catch { return true; } finally { await as(); } };
for (const role of ['anon', 'authenticated']) for (const [fn, a] of [['record_payment', { p_user: u, p_ref: 'x', p_intent: 'x', p_amount: 1999 }], ['refund_payment', { p_intent: 'pi_y1' }], ['unrefund_payment', { p_intent: 'pi_d1' }], ['claim_payments', { p_user: u, p_buyers: [anon] }], ['link_payment', { p_ref: 'a', p_intent: 'b' }], ['fuel_credit', { p_ref: 'in_y1' }], ['fuel_settle', { p_ref: 'in_y1' }]]) expect(`${role} cannot call ${fn}`, await denied(role, fn, a, u, 'b@example.com'));
for (const [fn, a] of [['owner_commissions', {}], ['owner_set_commission', { p_code: 'JESS', p_pct: 90 }], ['owner_price_sale', { p_id: 1, p_amount_pence: 1 }], ['owner_mark_paid', { p_code: 'JESS' }], ['owner_add_creator', { p_name: 'x', p_handle: 'x', p_email: 'x', p_code: 'ABC', p_commission_pct: 90 }]]) expect(`a customer cannot call ${fn}`, await denied('authenticated', fn, a, u, 'b@example.com'));
for (const t of ['payments', 'payment_refs', 'commission_settings']) { await as('anon'); let shut = false; try { shut = (await q(`select * from ${t}`)).length === 0; } catch { shut = true; } await as(); expect(`anon cannot read ${t}`, shut); }
say(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
