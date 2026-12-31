-- FU£L, faster owner and creator pages (Dec 2026). OPTIONAL. The pages show the same numbers, but each table is read a few times instead of up to ninety.
-- Run it in Supabase → SQL Editor → New query → paste → Run, after growth.sql and growth-3.sql. Safe to run again.
-- Running owner-dashboard.sql, growth.sql or growth-3.sql again puts their own versions back: nothing breaks, run this once more after them.
--
-- Why: the originals count every day of the 30-day charts with its own pass over the table, so the wait grows with every visitor. Supabase stops a
-- signed-in call after 8 seconds and an anonymous one after 3, so past a certain size the pages would show an error, not numbers.
-- What it changes: three functions. No table, index or saved row is touched or locked, and the app itself does not call these.
-- supabase/tests/owner-pages-faster.test.mjs runs the originals and these side by side and checks that every answer is the same.

-- ===================================================================== first: is this file still meant for this database?
-- It only replaces the functions it was written from (or itself). If one of them has changed since, it stops here and nothing at all is changed.
do $guard$ declare f text; known text; begin
  foreach f in array array['owner_stats()', 'owner_growth(integer)', 'partner_stats(text,text)', 'fuel_mates_planned(text)'] loop
    known := case f
      when 'owner_stats()' then 'ee8619bd113387b74c9375f731adca70'
      when 'owner_growth(integer)' then '92584383f5f7a1a71981f520050d07c3'
      when 'partner_stats(text,text)' then '998af6681c16dfc14fa3506ad496cd0b'
      else '9e9c3d65f23b85204d05e3b73c295ccd' end;
    if to_regprocedure('public.' || f) is null or not (select md5(prosrc) = known or prosrc like '%owner-pages-faster.sql%' from pg_proc where oid = to_regprocedure('public.' || f))
    then raise exception 'Nothing was changed: % in this database is not the one this file was written for. Run growth.sql and then growth-3.sql first. If you have, this file is too old: leave it.', f; end if;
  end loop;
end $guard$;

-- ===================================================================== owner_stats(): the account figures (owner.html)
create or replace function public.owner_stats()
returns json language plpgsql security definer set search_path = public, auth as $$
-- from owner-pages-faster.sql
declare tz text := 'Europe/London'; result json;
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;   -- the same owner check as owner_growth()

  with f as (   -- one row per account. The saved plan is unpacked once and left behind: carrying it along is what made every later count slow
    select au.email, au.created_at, au.last_sign_in_at, e.plan, e.source, e.updated_at as access_at,
      coalesce(e.source like 'stripe:%', false) as paid,
      coalesce(e.source like 'code:%', false) as by_code,
      (e.plan is not null and (e.expires_at is null or e.expires_at > now())) as has_access,
      case when jsonb_typeof(d.weeks) = 'object' then
        (select count(*) from jsonb_each(d.weeks) w where jsonb_typeof(w.value -> 'portions') = 'object' and w.value -> 'portions' <> '{}'::jsonb)
      else 0 end as weeks_planned,
      case when jsonb_typeof(d."spendLog") = 'object' then (select count(*) from jsonb_object_keys(d."spendLog")) else 0 end as shops_done,
      coalesce(d.meta ->> 'standalone', 'false') = 'true' as on_home_screen,
      d.meta ->> 'device' as device,
      greatest(s.updated_at, fuel_when(d.meta ->> 'lastOpen')) as last_active,
      d.settings ->> 'goal' as goal
    from auth.users au
    left join entitlements e on e.user_id = au.id
    left join user_state s on s.user_id = au.id
    left join lateral jsonb_to_record(coalesce(jsonb_path_query_first(s.data, 'strict $ ? (@.type() == "object")'), '{}'::jsonb)) as d(weeks jsonb, "spendLog" jsonb, meta jsonb, settings jsonb) on true
  ), t as (     -- every single figure, in one pass
    select count(*) as total,
      count(*) filter (where created_at > now() - interval '24 hours') as last_24h,
      count(*) filter (where created_at > now() - interval '7 days') as last_7d,
      count(*) filter (where created_at > now() - interval '30 days') as last_30d,
      count(*) filter (where created_at > now() - interval '14 days' and created_at <= now() - interval '7 days') as prev_7d,
      count(*) filter (where has_access) as with_access,
      count(*) filter (where paid) as paid,
      count(*) filter (where paid and access_at > now() - interval '7 days') as paid_7d,
      count(*) filter (where paid and access_at > now() - interval '14 days' and access_at <= now() - interval '7 days') as paid_prev_7d,
      count(*) filter (where by_code) as by_code,
      count(*) filter (where has_access and not paid and not by_code) as other,
      count(*) filter (where not has_access) as no_access,
      count(*) filter (where last_active > now() - interval '24 hours') as active_24h,
      count(*) filter (where last_active > now() - interval '7 days') as active_7d,
      count(*) filter (where last_active > now() - interval '30 days') as active_30d,
      count(*) filter (where weeks_planned > 0) as planned_a_week,
      count(*) filter (where weeks_planned > 1) as planned_2_plus,
      count(*) filter (where shops_done > 0) as finished_a_shop,
      count(*) filter (where on_home_screen) as on_home_screen,
      count(*) filter (where device = 'ios') as iphone,
      count(*) filter (where device = 'android') as android
    from f
  ), days as (
    select generate_series((now() at time zone tz)::date - 29, (now() at time zone tz)::date, interval '1 day')::date as day
  ), per_day as (   -- one pass per line of the chart, not one per day
    select (created_at at time zone tz)::date as day, 'signups' as what, count(*) as n from f group by 1
    union all select (access_at at time zone tz)::date, 'paid', count(*) from f where paid group by 1
    union all select (last_active at time zone tz)::date, 'active', count(*) from f group by 1
  )
  select json_build_object(
    'generated_at', now(),
    'users', json_build_object('total', t.total, 'last_24h', t.last_24h, 'last_7d', t.last_7d, 'last_30d', t.last_30d, 'prev_7d', t.prev_7d),
    'access', json_build_object('with_access', t.with_access, 'paid', t.paid, 'paid_7d', t.paid_7d, 'paid_prev_7d', t.paid_prev_7d, 'by_code', t.by_code, 'other', t.other, 'signed_up_no_access', t.no_access),
    'activity', json_build_object('active_24h', t.active_24h, 'active_7d', t.active_7d, 'active_30d', t.active_30d, 'planned_a_week', t.planned_a_week, 'planned_2_plus', t.planned_2_plus,
      'finished_a_shop', t.finished_a_shop, 'on_home_screen', t.on_home_screen, 'iphone', t.iphone, 'android', t.android),
    'goals', (select coalesce(json_object_agg(goal, n), '{}'::json) from (select goal, count(*) n from f where goal is not null group by goal) g),
    'by_day', (select json_agg(json_build_object('day', x.day, 'signups', x.signups, 'paid', x.paid, 'active', x.active) order by x.day) from (
        select d.day, coalesce(sum(p.n) filter (where p.what = 'signups'), 0)::bigint as signups, coalesce(sum(p.n) filter (where p.what = 'paid'), 0)::bigint as paid, coalesce(sum(p.n) filter (where p.what = 'active'), 0)::bigint as active
        from days d left join per_day p on p.day = d.day group by d.day) x),
    'recent', (select coalesce(json_agg(r), '[]'::json) from (
        select email, created_at, last_sign_in_at, last_active, plan, source, weeks_planned, shops_done, on_home_screen, device
        from f order by created_at desc limit 40) r),
    'codes', (select coalesce(json_agg(json_build_object('code', code, 'plan', plan, 'uses', uses, 'max_uses', max_uses, 'note', note) order by code), '[]'::json) from promo_codes)
  ) into result from t;
  return result;
end $$;
revoke all on function public.owner_stats() from public, anon;
grant execute on function public.owner_stats() to authenticated;

-- ===================================================================== owner_growth(): the free week, sources, creators and mates (owner.html)
create or replace function public.owner_growth(p_days int default 30) returns json language plpgsql stable security definer set search_path = public as $$
-- from owner-pages-faster.sql
declare since timestamptz := now() - make_interval(days => greatest(1, least(p_days, 365))); tz text := 'Europe/London'; hold interval := interval '14 days';
  day0 timestamptz := ((now() at time zone 'Europe/London')::date - 29)::timestamp at time zone 'Europe/London';   -- midnight in London, 29 days ago: where the chart starts
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;
  return json_build_object(
    'days', p_days,
    'steps', (select coalesce(json_object_agg(step, n), '{}'::json) from (select step, count(*) n from events where at > since group by step) s),
    'by_source', (select coalesce(json_agg(x order by x.visits + x.opened desc), '[]'::json) from (
        select coalesce(nullif(src, ''), case when code is not null then 'code' else 'direct' end) as source,
          count(*) filter (where step = 'visit') visits, count(*) filter (where step = 'open') opened, count(*) filter (where step = 'setup') setup,
          count(*) filter (where step = 'planned') planned, count(*) filter (where step = 'account') accounts, count(*) filter (where step = 'paid') paid,
          count(*) filter (where step = 'home') home, count(*) filter (where step = 'shared') shared
        from events where at > since group by 1) x),
    'by_day', (select json_agg(json_build_object('day', g::date, 'visits', coalesce(e.visits, 0), 'opened', coalesce(e.opened, 0), 'planned', coalesce(e.planned, 0)) order by g)
      from generate_series((now() at time zone tz)::date - 29, (now() at time zone tz)::date, interval '1 day') g
      left join (select (at at time zone tz)::date as day, count(*) filter (where step = 'visit') visits, count(*) filter (where step = 'open') opened, count(*) filter (where step = 'planned') planned
        from events where at >= day0 group by 1) e on e.day = g::date),
    'planned_ever', (select count(*) from events where step = 'planned'),
    'creators', (select coalesce(json_agg(c order by c.sales desc, c.created_at), '[]'::json) from (
        select r.code, r.name, r.handle, r.email, r.active, r.commission_pence, r.promo_code, r.note, r.created_at, r.secret,
          ev.visits, ev.planned, coalesce(a.accounts, 0) accounts,
          (select count(*) from commissions m where m.code = r.code and m.status <> 'void') sales,
          (select coalesce(sum(commission_pence), 0) from commissions m where m.code = r.code and m.status = 'pending' and m.at > now() - hold) on_hold_pence,
          (select coalesce(sum(commission_pence), 0) from commissions m where m.code = r.code and m.status = 'pending' and m.at <= now() - hold) payable_pence,
          (select coalesce(sum(commission_pence), 0) from commissions m where m.code = r.code and m.status = 'paid') paid_pence
        from ref_codes r
        cross join lateral (select count(distinct e.anon) filter (where e.step in ('visit', 'open')) visits, count(*) filter (where e.step = 'planned') planned from events e where e.code = r.code) ev
        left join (select code, count(*) accounts from referrals where code is not null group by code) a on a.code = r.code
        where r.kind = 'creator') c),
    'mates', (select json_build_object(
        'codes', (select count(*) from ref_codes where kind = 'mate'),
        'with_a_mate', count(*),                              -- a row here means at least one mate counts. The same rule as fuel_mates_planned()
        'unlocked', count(*) filter (where m.n >= 3),
        'claimed', (select count(*) from entitlements where source like 'mates:%'))
      from (select r.code, count(distinct e.anon) n from events e join ref_codes r on r.code = e.code
          left join (select distinct f.code, f.anon from referrals f join ref_codes k on k.code = f.code where k.kind = 'mate' and f.anon is not null and f.user_id is distinct from k.owner_user) made on made.code = e.code and made.anon = e.anon   -- mates who made an account
        where r.kind = 'mate' and e.step = 'planned' and e.anon is distinct from r.owner_anon and (e.early or made.code is not null) group by r.code) m)
  );
end $$;
revoke all on function public.owner_growth(int) from public, anon;
grant execute on function public.owner_growth(int) to authenticated;

-- ===================================================================== partner_stats(): one creator's own page (partner.html)
create or replace function public.partner_stats(p_code text, p_secret text) returns json language plpgsql stable security definer set search_path = public as $$
-- from owner-pages-faster.sql
declare r ref_codes%rowtype; terms commission_settings%rowtype; hold interval := interval '14 days'; res json;
begin
  select * into r from ref_codes where code = upper(p_code) and kind = 'creator' and secret = p_secret;
  if not found then return json_build_object('ok', false); end if;
  select * into terms from commission_settings;
  with ev as materialized (   -- this creator's events, read once
      select step, anon, (at at time zone 'Europe/London')::date as day from events where code = r.code),
    ed as (select day, count(distinct anon) filter (where step in ('visit', 'open')) v, count(*) filter (where step = 'planned') p from ev group by day),
    sd as (select (at at time zone 'Europe/London')::date as day, count(*) s from commissions where code = r.code and status <> 'void' and not renewal group by 1)
  select json_build_object('ok', true, 'code', r.code, 'name', r.name, 'handle', r.handle, 'active', r.active, 'commission_pence', r.commission_pence, 'commission_pct', r.commission_pct,
    'basis', terms.basis, 'renewal_months', terms.renewal_months, 'promo_code', r.promo_code,
    'steps', (select coalesce(json_object_agg(step, n), '{}'::json) from (select step, count(*) n from ev group by step) s),
    'reached', (select count(distinct anon) from ev where step in ('visit', 'open')),
    'by_day', (select coalesce(json_agg(json_build_object('day', g::date, 'visits', coalesce(ed.v, 0), 'planned', coalesce(ed.p, 0), 'sales', coalesce(sd.s, 0)) order by g), '[]'::json)
        from generate_series((now() at time zone 'Europe/London')::date - 29, (now() at time zone 'Europe/London')::date, interval '1 day') g
        left join ed on ed.day = g::date left join sd on sd.day = g::date),
    'sales', (select count(*) from commissions where code = r.code and status <> 'void' and not renewal),
    'renewals', (select count(*) from commissions where code = r.code and status <> 'void' and renewal),
    'refunded', (select count(*) from commissions where code = r.code and status = 'void'),
    'earned_pence', (select coalesce(sum(commission_pence), 0) from commissions where code = r.code and status <> 'void'),
    'on_hold_pence', (select coalesce(sum(commission_pence), 0) from commissions where code = r.code and status = 'pending' and at > now() - hold),
    'payable_pence', (select coalesce(sum(commission_pence), 0) from commissions where code = r.code and status = 'pending' and at <= now() - hold),
    'paid_pence', (select coalesce(sum(commission_pence), 0) from commissions where code = r.code and status = 'paid'),
    'recent', (select coalesce(json_agg(json_build_object('at', at, 'status', status, 'pence', commission_pence, 'pct', commission_pct, 'of', base_pence, 'renewal', renewal, 'needs_price', needs_price,
                 'payable', status = 'pending' and at <= now() - hold and not needs_price) order by at desc), '[]'::json)
               from (select * from commissions where code = r.code order by at desc limit 30) c)) into res;
  return res;
end $$;
revoke all on function public.partner_stats(text, text) from public;
grant execute on function public.partner_stats(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
