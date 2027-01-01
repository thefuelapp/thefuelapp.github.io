-- FU£L live prices (27 Dec 2026). Safe to run again. Run after hardening.sql.
-- The app works without this file: it shows the prices bundled in app/data/ingredients.json until fuel_prices() answers.
create table if not exists public.ingredient_prices (
  ingredient_id text not null,
  shop text not null check (shop in ('aldi','asda','tesco','sainsburys','waitrose','mands')),
  pack_name text not null,
  size numeric not null check (size > 0),
  price numeric(6,2) not null check (price > 0 and price < 200),
  checked_at date not null,
  source text not null default 'auto' check (source in ('auto','manual','seed','report')),
  status text not null default 'live' check (status in ('live','pending','rejected')),
  prev_price numeric(6,2),
  approved_price numeric(6,2),         -- the price the owner said yes to. The weekly job never writes it, so it outlives later small changes
  updated_at timestamptz not null default now(),
  -- status is part of the key so that a doubtful new price waits beside the live one instead of replacing it
  primary key (ingredient_id, shop, pack_name, status)
);
alter table public.ingredient_prices add column if not exists approved_price numeric(6,2);
create index if not exists ingredient_prices_updated_idx on public.ingredient_prices (updated_at);

create table if not exists public.price_refresh_runs (
  id bigserial primary key,
  shop text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  seen int, changed int, pending int,
  note text,
  next_i int not null default 0,       -- a shop takes longer than one function call, so each call carries on from here
  work jsonb not null default '[]',    -- products read so far; emptied when the shop is finished
  claimed_at timestamptz
);
create index if not exists price_refresh_runs_started_idx on public.price_refresh_runs (started_at);

create table if not exists public.price_reports (
  id bigserial primary key,
  ingredient_id text not null,
  shop text not null check (shop in ('aldi','asda','tesco','sainsburys','waitrose','mands','lidl')),
  pack_name text,
  reported_price numeric(6,2) check (reported_price > 0 and reported_price < 200),
  user_id uuid references auth.users(id) on delete set null,
  anon text,
  status text not null default 'new' check (status in ('new','accepted','dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists price_reports_created_idx on public.price_reports (created_at);

alter table public.ingredient_prices enable row level security;
alter table public.price_refresh_runs enable row level security;
alter table public.price_reports enable row level security;
-- No table policies: clients only use the functions below. The refresh job writes with the service role.
revoke all on public.ingredient_prices, public.price_refresh_runs, public.price_reports from public, anon, authenticated;
grant select, insert, update, delete on public.ingredient_prices, public.price_refresh_runs to service_role;
grant usage on sequence public.price_refresh_runs_id_seq to service_role;

-- Public read of live overrides only. `approved` is what lets the app take a change of more than 25%: see allowed() in app/prices-live.js.
-- Small payload: only rows newer than the bundled snapshot matter.
create or replace function public.fuel_prices() returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'ok', true,
    'as_of', (select max(updated_at) from ingredient_prices where status = 'live'),
    'rows', coalesce((select json_agg(json_build_object('id', ingredient_id, 'shop', shop, 'pack', pack_name, 'size', size, 'price', price, 'checked', checked_at, 'approved', approved_price))
                      from ingredient_prices where status = 'live'), '[]'::json)
  );
$$;
revoke all on function public.fuel_prices() from public;
grant execute on function public.fuel_prices() to anon, authenticated;

-- "Price wrong?" on the Shop list. 20 reports a day per account, or per device when signed out. A device id is only what the
-- phone says it is, so signed-out reports also share one daily ceiling.
create or replace function public.report_price(p_ingredient text, p_shop text, p_pack text, p_price numeric, p_anon text default null)
returns json language plpgsql security definer set search_path = public as $$
declare n int; who uuid := auth.uid();
begin
  if coalesce(p_ingredient, '') !~ '^[a-z0-9_]{1,60}$' or coalesce(p_shop, '') not in ('aldi','asda','tesco','sainsburys','waitrose','mands','lidl')
     or p_price is null or p_price < 0.01 or p_price >= 200 then
    return json_build_object('ok', false, 'error', 'Bad report');
  end if;
  if who is null and coalesce(p_anon, '') !~ '^[a-z0-9-]{8,40}$' then return json_build_object('ok', false, 'error', 'Bad report'); end if;
  select count(*) into n from price_reports
   where created_at > now() - interval '1 day' and case when who is null then user_id is null and anon = p_anon else user_id = who end;
  if n >= 20 then return json_build_object('ok', false, 'error', 'Thanks, that is plenty of reports for today.'); end if;
  if who is null and (select count(*) from price_reports where user_id is null and created_at > now() - interval '1 day') >= 1000 then
    return json_build_object('ok', false, 'error', 'Thanks, we have plenty of reports for today.');
  end if;
  insert into price_reports (ingredient_id, shop, pack_name, reported_price, user_id, anon)
  values (p_ingredient, p_shop, left(p_pack, 120), round(p_price, 2), who, case when who is null then p_anon end);
  return json_build_object('ok', true);
end $$;
revoke all on function public.report_price(text, text, text, numeric, text) from public;
grant execute on function public.report_price(text, text, text, numeric, text) to anon, authenticated;

-- Owner review queue (uses fuel_is_owner() from growth.sql/hardening.sql).
create or replace function public.owner_price_queue() returns json language plpgsql security definer set search_path = public as $$
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;
  return json_build_object(
    'pending', (select coalesce(json_agg(p), '[]'::json) from (select * from ingredient_prices w where status = 'pending'
      and not exists (select 1 from ingredient_prices l where l.ingredient_id = w.ingredient_id and l.shop = w.shop and l.pack_name = w.pack_name and l.status = 'live' and l.checked_at > w.checked_at) -- a newer price has gone in since
      order by updated_at desc limit 500) p),
    'reports', (select coalesce(json_agg(r), '[]'::json) from (select id, ingredient_id, shop, pack_name, reported_price, created_at from price_reports where status = 'new' order by created_at desc limit 500) r),
    'runs', (select coalesce(json_agg(x), '[]'::json) from (select id, shop, started_at, finished_at, ok, seen, changed, pending, note from price_refresh_runs order by started_at desc limit 20) x));
end $$;
revoke all on function public.owner_price_queue() from public, anon;
grant execute on function public.owner_price_queue() to authenticated;

create or replace function public.owner_price_decide(p_kind text, p_id text, p_accept boolean,
  p_ingredient text default null, p_shop text default null, p_pack text default null)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not fuel_is_owner() then raise exception 'not allowed'; end if;
  if p_accept is null then return json_build_object('ok', false); end if;
  if p_kind = 'pending' then
    if not exists (select 1 from ingredient_prices where ingredient_id = p_ingredient and shop = p_shop and pack_name = p_pack and status = 'pending') then
      return json_build_object('ok', false, 'error', 'Already decided');
    end if;
    if p_accept and exists (select 1 from ingredient_prices l join ingredient_prices w using (ingredient_id, shop, pack_name)
        where l.ingredient_id = p_ingredient and l.shop = p_shop and l.pack_name = p_pack and l.status = 'live' and w.status = 'pending' and l.checked_at > w.checked_at) then
      return json_build_object('ok', false, 'error', 'A newer price has gone in since this one was read, so nothing was changed.');
    end if;
    -- the decision replaces the row it was compared with (or an older refusal)
    delete from ingredient_prices where ingredient_id = p_ingredient and shop = p_shop and pack_name = p_pack
      and status = case when p_accept then 'live' else 'rejected' end;
    update ingredient_prices set status = case when p_accept then 'live' else 'rejected' end, approved_price = case when p_accept then price end, updated_at = now()
     where ingredient_id = p_ingredient and shop = p_shop and pack_name = p_pack and status = 'pending';
  elsif p_kind = 'report' then
    update price_reports set status = case when p_accept then 'accepted' else 'dismissed' end where id = p_id::bigint;
  else
    return json_build_object('ok', false);
  end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.owner_price_decide(text, text, boolean, text, text, text) from public, anon;
grant execute on function public.owner_price_decide(text, text, boolean, text, text, text) to authenticated;

notify pgrst, 'reload schema';

-- ===================================================================== the weekly schedule (NOT run by this file)
-- 1. Deploy supabase/functions/price-refresh and set its PRICE_REFRESH_SECRET (steps in the README).
-- 2. Turn on the pg_cron and pg_net extensions in the dashboard (Database > Extensions).
-- 3. Put the same secret in the vault, then run the schedule. Do not save the real secret in this file: the repo is public.
-- One call reads for under two minutes, so it is called every 4 minutes on Tuesday from 03:00 UTC (03:00 UK in winter,
-- 04:00 in summer). Each call carries on where the last one stopped, and once every shop is done the rest do nothing.
--
-- select vault.create_secret('PASTE-THE-SECRET-HERE', 'price_refresh_secret');
-- select cron.schedule('fuel-price-refresh', '*/4 3-6 * * 2', $cron$
--   select net.http_post(
--     url := 'https://htdmdthyrehhvzflajuk.supabase.co/functions/v1/price-refresh',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-refresh-secret',
--       (select decrypted_secret from vault.decrypted_secrets where name = 'price_refresh_secret')),
--     body := '{}'::jsonb, timeout_milliseconds := 5000);
-- $cron$);
-- To stop it: select cron.unschedule('fuel-price-refresh');
