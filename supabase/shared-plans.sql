-- FU£L shared weekly plans (Dec 2026). Run in Supabase → SQL Editor after prices.sql. Safe to run again.
-- "Share a link to this week": the app saves a snapshot of the week and gets back a short id; thefuelapp.github.io/?plan=<id> opens it.
-- Until this file has been run the app hides the link button and shares the picture, as before.
-- Run community.sql straight after this one: the word filter is in there, and without it names, titles and people's own recipes are not checked.
--
-- Supabase keeps pgcrypto in the "extensions" schema, so the function that uses gen_random_bytes looks there as well as in public.
create extension if not exists pgcrypto;

create table if not exists public.shared_plans (
  id text primary key check (id ~ '^[A-Za-z0-9]{7,10}$'),
  owner_user uuid references auth.users(id) on delete cascade,
  title text check (length(title) <= 60),
  display_name text check (length(display_name) <= 24),
  payload jsonb not null,            -- snapshot: portions, grid, days. Never the pantry, weights, spending or email (app/share-plan.js builds it)
  week_cost numeric(6,2),
  protein_day int,
  kcal_day int,
  meals int,
  imports int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists shared_plans_owner_idx on public.shared_plans (owner_user, created_at);
alter table public.shared_plans enable row level security;   -- no policies: functions only
revoke all on public.shared_plans from public, anon, authenticated;

-- A name or title as strangers will see it: no links, no control characters, a length limit. Once community.sql is in, its word filter applies too.
create or replace function public.fuel_plan_label(p_text text, p_max int) returns text
language plpgsql stable security definer set search_path = public as $$
declare t text := coalesce(p_text, ''); fine boolean := true;
begin
  t := regexp_replace(t, '(https?://|www\.)\S*', '', 'gi');
  t := regexp_replace(t, '\S+\.(com|co|uk|org|net|io|app|gg|tv|ly|xyz|shop|link|info|biz|ru)(/\S*)?(\s|$)', ' ', 'gi');
  t := regexp_replace(t, '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]', '', 'g');
  t := nullif(btrim(left(btrim(regexp_replace(t, '\s+', ' ', 'g')), p_max)), '');
  if t is not null and to_regprocedure('public.fuel_text_ok(text)') is not null then
    execute 'select public.fuel_text_ok($1)' into fine using t;
    if not fine then return null; end if;
  end if;
  return t;
end $$;
revoke all on function public.fuel_plan_label(text, int) from public, anon, authenticated;

create or replace function public.share_plan(p_payload jsonb, p_title text, p_display_name text,
  p_week_cost numeric, p_protein_day int, p_kcal_day int, p_meals int)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); new_id text; tries int := 0; n int; own_words text; fine boolean := true;
begin
  if uid is null then return json_build_object('ok', false, 'error', 'Sign in to share a link.'); end if;
  if p_payload is null or octet_length(p_payload::text) > 20000 then return json_build_object('ok', false, 'error', 'Plan too big.'); end if;
  -- Only the parts a plan is made of. A payload with anything else in it (a pantry, a weight) is refused, not trimmed.
  if jsonb_typeof(p_payload) <> 'object' or jsonb_typeof(p_payload -> 'portions') is distinct from 'object' or jsonb_typeof(p_payload -> 'grid') is distinct from 'array'
     or exists (select 1 from jsonb_object_keys(p_payload) k where k not in ('v', 'portions', 'grid', 'days', 'cookDay', 'snacks', 'shop', 'customRecipes', 'customIngredients')) then
    return json_build_object('ok', false, 'error', 'That does not look like a plan.');
  end if;
  if coalesce(p_week_cost, 0) not between 0 and 9999 or coalesce(p_protein_day, 0) not between 0 and 2000 or coalesce(p_kcal_day, 0) not between 0 and 20000 or coalesce(p_meals, 0) not between 1 and 21 then
    return json_build_object('ok', false, 'error', 'That does not look like a plan.');
  end if;
  -- The words of the person's own recipes go through the community word filter once it exists.
  own_words := concat_ws(' ', p_payload ->> 'customRecipes', p_payload ->> 'customIngredients');
  if own_words <> '' and to_regprocedure('public.fuel_text_ok(text)') is not null then
    execute 'select public.fuel_text_ok($1)' into fine using own_words;
    if not fine then return json_build_object('ok', false, 'error', 'One of your own recipes has a word or a link we do not allow in shared plans.'); end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('share_plan' || uid::text));   -- two taps at once cannot both slip under the daily cap
  select count(*) into n from shared_plans where owner_user = uid and created_at > now() - interval '1 day';
  if n >= 20 then return json_build_object('ok', false, 'error', 'Too many shares today.'); end if;
  loop
    new_id := substr(translate(encode(gen_random_bytes(8), 'base64'), '+/=lIO01', 'abcdefgh'), 1, 8);
    exit when not exists (select 1 from shared_plans where id = new_id);
    tries := tries + 1; if tries > 10 then return json_build_object('ok', false, 'error', 'Try again.'); end if;
  end loop;
  insert into shared_plans (id, owner_user, title, display_name, payload, week_cost, protein_day, kcal_day, meals)
  values (new_id, uid, fuel_plan_label(p_title, 60), fuel_plan_label(p_display_name, 24), p_payload, round(p_week_cost, 2), p_protein_day, p_kcal_day, p_meals);
  return json_build_object('ok', true, 'id', new_id);
end $$;
revoke all on function public.share_plan(jsonb, text, text, numeric, int, int, int) from public, anon;
grant execute on function public.share_plan(jsonb, text, text, numeric, int, int, int) to authenticated;

-- Anyone with the link can read the snapshot, signed in or not. Nothing says whose account it came from.
create or replace function public.get_shared_plan(p_id text) returns json language sql stable security definer set search_path = public as $$
  select case when p.id is null then json_build_object('ok', false)
    else json_build_object('ok', true, 'id', p.id, 'title', p.title, 'display_name', p.display_name, 'payload', p.payload,
      'week_cost', p.week_cost, 'protein_day', p.protein_day, 'kcal_day', p.kcal_day, 'meals', p.meals, 'created_at', p.created_at) end
  from (select 1) one left join shared_plans p on p.id = p_id and not p.hidden;
$$;
revoke all on function public.get_shared_plan(text) from public;
grant execute on function public.get_shared_plan(text) to anon, authenticated;

create or replace function public.note_plan_import(p_id text) returns void language sql security definer set search_path = public as $$
  update shared_plans set imports = imports + 1 where id = p_id and not hidden;
$$;
revoke all on function public.note_plan_import(text) from public;
grant execute on function public.note_plan_import(text) to anon, authenticated;

notify pgrst, 'reload schema';
