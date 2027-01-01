-- FU£L growth 3 (30 Dec 2026): creators earn a percentage of what was actually paid, 20% unless you say otherwise, on Stripe AND Apple sales.
-- Run in Supabase → SQL Editor → New query → paste → Run (tools/growth-3-setup.sh puts it on the clipboard and checks it went in).
-- Needs growth.sql, growth-2.sql and hardening.sql first. Safe to run again. IF growth.sql IS EVER RUN AGAIN, RUN THIS AGAIN AFTER IT.
-- Run it BEFORE deploying the two webhooks and before merging the pages that go with it. The webhook and pages that are live keep working with it.
--
-- What does not change: creators already added keep their fixed amount per sale until you change them on the owner page; every commission
-- already recorded stays as it is; every creator still gets a free lifetime-access code.
--
--   20% of £19.99 (1999p) = £4.00 (400p).   20% of £3.99 (399p) = 80p.   Rounded to the nearest penny.
--
-- NOT DECIDED YET (Cameron). These are settings, one row in commission_settings, read each time a payment comes in:
--   basis           'gross' = the percentage is of what the customer paid. 'net' = of what is left after Stripe's or Apple's cut.
--   renewal_months  0 = only a person's first payment earns. 12 = so do renewals paid less than 12 months after it. null = every renewal, for good.
-- They start as today's terms: gross, first payment only. To change one, for payments from then on:
--   update commission_settings set renewal_months = 12;
--   update commission_settings set stripe_fee_pct = …, stripe_fee_pence = …, apple_fee_pct = …, basis = 'net';   (net is refused until the fees are filled in)
do $$ begin
  if to_regprocedure('public.fuel_hardening()') is null or to_regprocedure('public.record_purchase(uuid, text, text, int)') is null then
    raise exception 'Run growth.sql, growth-2.sql and hardening.sql first, then this file.';
  end if;
end $$;

-- ===================================================================== tables
create table if not exists public.commission_settings (
  one boolean primary key default true check (one),   -- a single row
  default_pct numeric(5,2) not null default 20 check (default_pct between 0 and 100),
  basis text not null default 'gross' check (basis in ('gross', 'net')),
  renewal_months int default 0 check (renewal_months >= 0),
  stripe_fee_pct numeric(5,2) check (stripe_fee_pct between 0 and 100),
  stripe_fee_pence int check (stripe_fee_pence >= 0),
  apple_fee_pct numeric(5,2) check (apple_fee_pct between 0 and 100),   -- used only when Apple's event does not say
  constraint net_needs_fees check (basis = 'gross' or (stripe_fee_pct is not null and stripe_fee_pence is not null and apple_fee_pct is not null))
);
insert into public.commission_settings (one) values (true) on conflict do nothing;

alter table public.ref_codes add column if not exists commission_pct numeric(5,2) check (commission_pct between 0 and 100);  -- null = the fixed commission_pence
alter table public.commissions add column if not exists commission_pct numeric(5,2);                  -- the percentage at the time of the sale; null = a fixed amount
alter table public.commissions add column if not exists base_pence int;                               -- what the percentage is of
alter table public.commissions add column if not exists renewal boolean not null default false;
alter table public.commissions add column if not exists needs_price boolean not null default false;   -- paid in another currency: earns nothing until the owner gives the £ amount

-- One row per real payment by anyone, with or without a creator. It is how a repeated event, a first payment and a renewal are told apart.
create table if not exists public.payments (
  ref text primary key,          -- Stripe checkout or invoice id, or 'apple:<transaction id>'
  user_id uuid references auth.users (id) on delete set null,
  buyer_ids text[],              -- bought in the iPhone app before signing in: RevenueCat's ids, until one of them turns out to be an account
  provider text not null check (provider in ('stripe', 'apple')),
  amount_pence int,              -- in pounds; null when it was paid in another currency
  charged int,                   -- the same in the currency it was paid in, in hundredths
  currency text not null default 'gbp',
  net_pence int,                 -- after the store's cut and tax, when the event says
  at timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments (user_id, at);
create index if not exists payments_buyers_idx on public.payments using gin (buyer_ids);
-- What a refund names, and the payment it belongs to. Either half can arrive first.
create table if not exists public.payment_refs (
  intent text primary key,       -- Stripe payment intent, or 'apple:<transaction id>'
  ref text,
  refunded_pence int not null default 0,
  refunded boolean not null default false   -- all of it
);
create index if not exists payment_refs_ref_idx on public.payment_refs (ref);
alter table public.commission_settings enable row level security;
alter table public.payments enable row level security;
alter table public.payment_refs enable row level security;
revoke all on public.commission_settings, public.payments, public.payment_refs from anon, authenticated;
-- (no policies on purpose: only the functions below touch these)

-- The sales already on record, so a repeat of an old event or a refund of an old sale is recognised. Nothing in commissions is changed.
insert into public.payments (ref, user_id, provider, amount_pence, charged, at)
  select stripe_session, user_id, 'stripe', amount_pence, amount_pence, at from public.commissions where stripe_session is not null on conflict do nothing;
insert into public.payment_refs (intent, ref, refunded)
  select distinct on (payment_intent) payment_intent, stripe_session, status = 'void' from public.commissions where payment_intent is not null and stripe_session is not null order by payment_intent, at on conflict do nothing;

-- ===================================================================== working it out
-- What a percentage is taken of, in pence.
create or replace function public.fuel_commission_base(p payments) returns int language sql stable security definer set search_path = public as $$
  select case when s.basis = 'gross' then p.amount_pence
    else greatest(0, coalesce(p.net_pence, round(case p.provider when 'apple' then p.amount_pence * (1 - s.apple_fee_pct / 100)
      else p.amount_pence * (1 - s.stripe_fee_pct / 100) - s.stripe_fee_pence end)))::int end
  from commission_settings s;
$$;
revoke all on function public.fuel_commission_base(payments) from public, anon, authenticated;

-- Bring a sale's commission in line with what has been refunded. All of it back: void. Part of it back: the percentage of what was kept (a fixed
-- amount is void, as before). A refund Apple reverses: back as it was. Money already sent to a creator is never touched. → rows changed
create or replace function public.fuel_settle(p_ref text) returns int language plpgsql security definer set search_path = public as $$
declare p payments%rowtype; back numeric; gone boolean; n int;
begin
  select * into p from payments where ref = p_ref;
  if not found then return 0; end if;
  select coalesce(sum(refunded_pence), 0), coalesce(bool_and(refunded), false) into back, gone from payment_refs where ref = p_ref;
  gone := gone or (p.charged > 0 and back >= p.charged) is true;
  with w as (
    select id, case when gone or (back > 0 and commission_pct is null) then 'void' else 'pending' end s,
      case when gone or commission_pct is null or needs_price then commission_pence
        else round(base_pence * commission_pct / 100 * (1 - coalesce(back / nullif(p.charged, 0), 0)))::int end c
    from commissions where stripe_session = p_ref and status <> 'paid')
  update commissions m set status = w.s, commission_pence = w.c from w where m.id = w.id and (m.status, m.commission_pence) is distinct from (w.s, w.c);
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.fuel_settle(text) from public, anon, authenticated;

-- Give the creator their part of a payment, if the buyer came through one. → was anything recorded
create or replace function public.fuel_credit(p_ref text) returns boolean language plpgsql security definer set search_path = public as $$
declare p payments%rowtype; f referrals%rowtype; r ref_codes%rowtype; s commission_settings%rowtype; first_at timestamptz; base int; unpriced boolean; n int;
begin
  select * into p from payments where ref = p_ref;
  if not found or p.user_id is null then return false; end if;
  select * into f from referrals where user_id = p.user_id;
  if not found then return false; end if;
  if f.anon is not null then insert into events (anon, step, src, code) values (f.anon, 'paid', f.src, f.code) on conflict (anon, step) do nothing; end if;
  if f.code is null then return false; end if;
  select * into r from ref_codes where code = f.code;
  if not found or r.kind <> 'creator' or not r.active or r.owner_user is not distinct from p.user_id then return false; end if;
  -- Had they paid before (and kept it)? Then this is a renewal, or somebody coming back. Events can arrive in any order, so both ways round.
  select min(x.at) into first_at from payments x where x.user_id = p.user_id and x.ref <> p.ref and x.at <= p.at and not exists (select 1 from payment_refs i where i.ref = x.ref and i.refunded);
  if first_at is null then select min(c.at) into first_at from commissions c where c.user_id = p.user_id and c.stripe_session is distinct from p.ref and not c.renewal and c.status <> 'void'; end if;
  select * into s from commission_settings;
  if first_at is not null and (r.commission_pct is null or s.renewal_months = 0 or p.at >= first_at + make_interval(months => s.renewal_months)) then return false; end if;
  unpriced := r.commission_pct is not null and p.amount_pence is null;
  base := case when r.commission_pct is null or unpriced then null else fuel_commission_base(p) end;
  insert into commissions (code, user_id, stripe_session, payment_intent, amount_pence, commission_pence, commission_pct, base_pence, renewal, needs_price, at)
    values (r.code, p.user_id, p.ref, (select intent from payment_refs where ref = p.ref order by intent limit 1), p.amount_pence,
      case when r.commission_pct is null then r.commission_pence when unpriced then 0 else round(base * r.commission_pct / 100)::int end,
      r.commission_pct, base, first_at is not null, unpriced, p.at) on conflict (stripe_session) do nothing;
  get diagnostics n = row_count;
  perform fuel_settle(p.ref); -- the refund can have arrived first
  return n > 0;
end $$;
revoke all on function public.fuel_credit(text) from public, anon, authenticated;

-- ===================================================================== called by the two webhooks only
-- Purchases made in the iPhone app before signing in: once RevenueCat says which account they belong to, count them. → sales credited
create or replace function public.claim_payments(p_user uuid, p_buyers text[]) returns int language plpgsql security definer set search_path = public as $$
declare x text; n int := 0;
begin
  if p_user is null or coalesce(cardinality(p_buyers), 0) = 0 then return 0; end if;
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  for x in with c as (update payments set user_id = p_user, buyer_ids = null where user_id is null and buyer_ids && p_buyers returning ref, at) select ref from c order by at loop
    if fuel_credit(x) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- A payment that really happened. Nothing paid (a free trial) is not a payment. The same p_ref twice is one payment.
create or replace function public.record_payment(p_user uuid, p_ref text, p_intent text, p_amount int, p_currency text default 'gbp', p_provider text default 'stripe', p_net int default null,
  p_at timestamptz default null, p_buyers text[] default null) returns json language plpgsql security definer set search_path = public as $$
declare cur text := lower(coalesce(nullif(trim(p_currency), ''), 'unknown')); n int; made boolean;
begin
  if coalesce(p_ref, '') = '' or p_amount <= 0 then return json_build_object('ok', true, 'commission', false, 'why', 'nothing paid'); end if;
  if p_user is null and coalesce(cardinality(p_buyers), 0) = 0 then return json_build_object('ok', false, 'commission', false, 'why', 'nobody to give it to'); end if;
  perform pg_advisory_xact_lock(hashtext(coalesce(p_user::text, p_ref)));
  perform claim_payments(p_user, p_buyers);   -- earlier ones first, so that they count as earlier
  insert into payments (ref, user_id, buyer_ids, provider, amount_pence, charged, currency, net_pence, at)
    values (p_ref, p_user, case when p_user is null then p_buyers end, p_provider, case when cur = 'gbp' then p_amount end, p_amount, cur, case when cur = 'gbp' then p_net end, least(coalesce(p_at, now()), now()))
    on conflict (ref) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return json_build_object('ok', true, 'commission', false, 'duplicate', true); end if;
  if p_intent is not null then insert into payment_refs (intent, ref) values (p_intent, p_ref) on conflict (intent) do update set ref = excluded.ref; end if;
  made := fuel_credit(p_ref);
  return json_build_object('ok', true, 'code', (select code from referrals where user_id = p_user), 'commission', made);
end $$;

-- Newer Stripe versions say which payment settled which invoice in an event of its own (invoice_payment.paid). A refund names only the payment.
create or replace function public.link_payment(p_ref text, p_intent text) returns int language plpgsql security definer set search_path = public as $$
begin
  insert into payment_refs (intent, ref) values (p_intent, p_ref) on conflict (intent) do update set ref = excluded.ref;
  update commissions set payment_intent = p_intent where stripe_session = p_ref and payment_intent is null;
  return fuel_settle(p_ref);
end $$;

-- Money went back. p_refunded: how much so far, in the currency it was paid in. p_full: all of it. → commissions changed
create or replace function public.refund_payment(p_intent text, p_refunded int default null, p_full boolean default true) returns int language plpgsql security definer set search_path = public as $$
declare x text;
begin
  insert into payment_refs as i (intent, refunded_pence, refunded) values (p_intent, greatest(0, coalesce(p_refunded, 0)), coalesce(p_full, true))
    on conflict (intent) do update set refunded_pence = greatest(i.refunded_pence, excluded.refunded_pence), refunded = i.refunded or excluded.refunded returning ref into x;
  return fuel_settle(x);
end $$;
-- Apple can take a refund back.
create or replace function public.unrefund_payment(p_intent text) returns int language plpgsql security definer set search_path = public as $$
declare x text;
begin
  update payment_refs set refunded_pence = 0, refunded = false where intent = p_intent returning ref into x;
  return fuel_settle(x);
end $$;

-- The names the live Stripe webhook calls, so it keeps working until the new one is deployed.
create or replace function public.record_purchase(p_user uuid, p_session text, p_intent text, p_amount int) returns json language sql security definer set search_path = public as $$
  select record_payment(p_user, p_session, p_intent, p_amount);
$$;
create or replace function public.void_purchase(p_intent text) returns int language sql security definer set search_path = public as $$ select refund_payment(p_intent); $$;

do $$ declare f text; begin
  foreach f in array array['claim_payments(uuid, text[])', 'record_payment(uuid, text, text, int, text, text, int, timestamptz, text[])', 'link_payment(text, text)', 'refund_payment(text, int, boolean)',
    'unrefund_payment(text)', 'record_purchase(uuid, text, text, int)', 'void_purchase(text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ===================================================================== the creator's own dashboard
-- As in growth.sql, plus the percentage, what it was of, and the terms. A sale is a person; renewals (if they ever earn) are counted apart.
create or replace function public.partner_stats(p_code text, p_secret text) returns json language plpgsql stable security definer set search_path = public as $$
declare r ref_codes%rowtype; terms commission_settings%rowtype; hold interval := interval '14 days';
begin
  select * into r from ref_codes where code = upper(p_code) and kind = 'creator' and secret = p_secret;
  if not found then return json_build_object('ok', false); end if;
  select * into terms from commission_settings;
  return json_build_object('ok', true, 'code', r.code, 'name', r.name, 'handle', r.handle, 'active', r.active, 'commission_pence', r.commission_pence, 'commission_pct', r.commission_pct,
    'basis', terms.basis, 'renewal_months', terms.renewal_months, 'promo_code', r.promo_code,
    'steps', (select coalesce(json_object_agg(step, n), '{}'::json) from (select step, count(*) n from events where code = r.code group by step) s),
    'reached', (select count(distinct anon) from events where code = r.code and step in ('visit', 'open')),
    'by_day', (select coalesce(json_agg(json_build_object('day', d, 'visits', v, 'planned', p, 'sales', s) order by d), '[]'::json) from (
        select g::date d,
          (select count(distinct e.anon) from events e where e.code = r.code and e.step in ('visit', 'open') and (e.at at time zone 'Europe/London')::date = g::date) v,
          (select count(*) from events e where e.code = r.code and e.step = 'planned' and (e.at at time zone 'Europe/London')::date = g::date) p,
          (select count(*) from commissions c where c.code = r.code and c.status <> 'void' and not c.renewal and (c.at at time zone 'Europe/London')::date = g::date) s
        from generate_series((now() at time zone 'Europe/London')::date - 29, (now() at time zone 'Europe/London')::date, interval '1 day') g) x),
    'sales', (select count(*) from commissions where code = r.code and status <> 'void' and not renewal),
    'renewals', (select count(*) from commissions where code = r.code and status <> 'void' and renewal),
    'refunded', (select count(*) from commissions where code = r.code and status = 'void'),
    'earned_pence', (select coalesce(sum(commission_pence), 0) from commissions where code = r.code and status <> 'void'),
    'on_hold_pence', (select coalesce(sum(commission_pence), 0) from commissions where code = r.code and status = 'pending' and at > now() - hold),
    'payable_pence', (select coalesce(sum(commission_pence), 0) from commissions where code = r.code and status = 'pending' and at <= now() - hold),
    'paid_pence', (select coalesce(sum(commission_pence), 0) from commissions where code = r.code and status = 'paid'),
    'recent', (select coalesce(json_agg(json_build_object('at', at, 'status', status, 'pence', commission_pence, 'pct', commission_pct, 'of', base_pence, 'renewal', renewal, 'needs_price', needs_price,
                 'payable', status = 'pending' and at <= now() - hold and not needs_price) order by at desc), '[]'::json)
               from (select * from commissions where code = r.code order by at desc limit 30) c));
end $$;
revoke all on function public.partner_stats(text, text) from public;
grant execute on function public.partner_stats(text, text) to anon, authenticated;

-- ===================================================================== the owner's side
-- Read next to owner_growth(): the terms, each creator's percentage and sales, and sales waiting for a £ amount.
create or replace function public.owner_commissions() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;
  return json_build_object(
    'settings', (select json_build_object('default_pct', default_pct, 'basis', basis, 'renewal_months', renewal_months) from commission_settings),
    'creators', (select coalesce(json_object_agg(r.code, json_build_object('pct', r.commission_pct,
        'sales', (select count(*) from commissions c where c.code = r.code and c.status <> 'void' and not c.renewal),
        'renewals', (select count(*) from commissions c where c.code = r.code and c.status <> 'void' and c.renewal))), '{}'::json) from ref_codes r where r.kind = 'creator'),
    'to_price', (select coalesce(json_agg(json_build_object('id', c.id, 'code', c.code, 'at', c.at, 'charged', p.charged, 'currency', p.currency) order by c.at), '[]'::json)
        from commissions c join payments p on p.ref = c.stripe_session where c.needs_price and c.status = 'pending'));
end $$;

-- Add a creator on a percentage (nothing given = the default, 20). Everything else, the free lifetime code included, is done by the function in hardening.sql.
create or replace function public.owner_add_creator(p_name text, p_handle text, p_email text, p_code text, p_commission_pct numeric, p_note text default null) returns json language plpgsql security definer set search_path = public as $$
declare pct numeric := coalesce(p_commission_pct, (select default_pct from commission_settings)); j json;
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;
  if pct not between 0 and 100 then return json_build_object('ok', false, 'error', 'Commission must be between 0% and 100%.'); end if;
  j := owner_add_creator(p_name, p_handle, p_email, p_code, 0::int, p_note);
  if (j ->> 'ok')::boolean then update ref_codes set commission_pct = pct where code = j ->> 'code'; end if;
  return j;
end $$;

-- Change a creator's percentage, or move one from a fixed amount to a percentage. Only sales from now on: the ones on record keep theirs.
create or replace function public.owner_set_commission(p_code text, p_pct numeric) returns json language plpgsql security definer set search_path = public as $$
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;
  if p_pct is null or p_pct not between 0 and 100 then return json_build_object('ok', false, 'error', 'Commission must be between 0% and 100%.'); end if;
  update ref_codes set commission_pct = p_pct where code = upper(p_code) and kind = 'creator';
  return json_build_object('ok', found);
end $$;

-- A sale paid in another currency: what it was worth in pounds (from Stripe's or Apple's payout).
create or replace function public.owner_price_sale(p_id bigint, p_amount_pence int) returns json language plpgsql security definer set search_path = public as $$
declare c commissions%rowtype; p payments%rowtype;
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;
  if coalesce(p_amount_pence, 0) <= 0 then return json_build_object('ok', false, 'error', 'Type what it was worth in pounds.'); end if;
  select * into c from commissions where id = p_id and needs_price and status = 'pending' for update;
  if not found then return json_build_object('ok', false, 'error', 'That sale already has a price.'); end if;
  update payments set amount_pence = p_amount_pence where ref = c.stripe_session returning * into p;
  update commissions set amount_pence = p_amount_pence, base_pence = fuel_commission_base(p), needs_price = false where id = c.id;
  perform fuel_settle(c.stripe_session);
  return json_build_object('ok', true, 'pence', (select commission_pence from commissions where id = c.id));
end $$;

-- As in growth.sql, but a sale still waiting for its price is not marked as paid.
create or replace function public.owner_mark_paid(p_code text) returns json language plpgsql security definer set search_path = public as $$
declare n int; total int;
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;
  with u as (update commissions set status = 'paid', paid_at = now() where code = upper(p_code) and status = 'pending' and not needs_price and at <= now() - interval '14 days' returning commission_pence)
  select count(*), coalesce(sum(commission_pence), 0) into n, total from u;
  return json_build_object('ok', true, 'sales', n, 'pence', total);
end $$;

do $$ declare f text; begin
  foreach f in array array['owner_commissions()', 'owner_add_creator(text, text, text, text, numeric, text)', 'owner_set_commission(text, numeric)', 'owner_price_sale(bigint, int)', 'owner_mark_paid(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
