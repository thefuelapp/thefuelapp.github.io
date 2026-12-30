-- The getting started list (30 Dec 2026): did it bring more people back the next day?
-- Run this ONCE in Supabase → SQL Editor → New query → paste → Run, BEFORE changing FLAGS.GETTING_STARTED in app/config.js. Safe to run again.
-- It stands alone: it needs no other file here and changes nothing the others made.
--
-- Why a table of its own: public.events keeps the first time a phone did each step and drops step names it does not know, so it cannot say
-- whether anybody came back.
--
--   start_events   one row per phone per step. The phone is the same random number the step count uses, never a name, an email or a plan.
--                  arm = which half of the test the phone is in: 'on' sees the list, 'off' does not. Both halves are counted the same way.
--                  start = finished set-up · plan · cook · own · next = the five steps (app/getting-started.js) · day2 = opened the app on the
--                  calendar day after set-up, by the phone's own clock.
--
-- HOW TO READ IT, in the SQL editor, from three days after switching it on:
--   select * from getting_started_report();     -- one line per half: how many people, how many came back on day 2, how many did each step
--   select getting_started_verdict();           -- the answer in a sentence, or how many more people it needs
create table if not exists public.start_events (
  anon text not null,
  step text not null,
  arm text not null check (arm in ('on', 'off')),
  at timestamptz not null default now(),
  primary key (anon, step)
);
create index if not exists start_events_at_idx on public.start_events (at);
alter table public.start_events enable row level security;
revoke all on public.start_events from public, anon, authenticated; -- only the functions below touch it

-- One step by one phone. Asking again changes nothing. Past the ceiling it is a script, not people: it says so, and a real phone tries again later.
create or replace function public.track_start(p_anon text, p_arm text, p_step text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_anon, '') !~ '^[a-z0-9-]{8,40}$' or coalesce(p_arm, '') not in ('on', 'off')
    or coalesce(p_step, '') not in ('start', 'plan', 'cook', 'own', 'next', 'day2') then return; end if;
  if exists (select 1 from start_events where anon = p_anon and step = p_step) then return; end if;
  if (select count(*) from (select 1 from start_events where at > now() - interval '1 minute' limit 6000) m) >= 6000 then
    raise exception 'too many steps just now';
  end if;
  insert into start_events (anon, step, arm) values (p_anon, p_step, p_arm) on conflict (anon, step) do nothing;
end $$;
revoke all on function public.track_start(text, text, text) from public;
grant execute on function public.track_start(text, text, text) to anon, authenticated;

-- Everyone who finished set-up at least two days ago, so that their day 2 is over wherever they are. p_from = only people from that moment on
-- (after a change to the list, say). A day 2 more than three days after set-up is a phone that was wiped and set up again: not counted.
drop function if exists public.getting_started_report(timestamptz);
create function public.getting_started_report(p_from timestamptz default '-infinity')
returns table (list text, people bigint, came_back_day_2 bigint, day_2_percent numeric, planned bigint, picked_cook_day bigint, crossed_off bigint, did_next_day_step bigint)
language sql stable security definer set search_path = public as $$
  with p as (select anon, arm, at from start_events where step = 'start' and at >= p_from and at < now() - interval '2 days'),
  s as (select p.arm, p.anon,
    bool_or(e.step = 'day2' and e.at < p.at + interval '3 days') d2, bool_or(e.step = 'plan') pl, bool_or(e.step = 'cook') ck, bool_or(e.step = 'own') ow, bool_or(e.step = 'next') nx
    from p join start_events e on e.anon = p.anon group by p.arm, p.anon)
  select case a.arm when 'on' then 'With the list' else 'Without it' end, count(s.anon), count(*) filter (where d2),
    round(100.0 * count(*) filter (where d2) / nullif(count(s.anon), 0), 1),
    count(*) filter (where pl), count(*) filter (where ck), count(*) filter (where ow), count(*) filter (where nx)
  from (values ('on'), ('off')) a(arm) left join s on s.arm = a.arm group by a.arm order by a.arm desc;
$$;
revoke all on function public.getting_started_report(timestamptz) from public, anon, authenticated;

-- The difference with its 95% range. "Better" only when the whole range is above zero, and only with 300 or more people on each side.
create or replace function public.getting_started_verdict(p_from timestamptz default '-infinity')
returns text language plpgsql stable security definer set search_path = public as $$
declare n1 bigint; x1 bigint; n0 bigint; x0 bigint; a numeric; b numeric; d numeric; m numeric; t text;
begin
  select people, came_back_day_2 into n1, x1 from getting_started_report(p_from) where list = 'With the list';
  select people, came_back_day_2 into n0, x0 from getting_started_report(p_from) where list = 'Without it';
  if least(n1, n0) < 300 then
    return format('Too early to say: %s people with the list and %s without. It needs at least 300 on each side.', n1, n0);
  end if;
  a := x1::numeric / n1; b := x0::numeric / n0; d := a - b; m := 1.96 * sqrt(a * (1 - a) / n1 + b * (1 - b) / n0);
  t := format('%s%% came back on day 2 with the list (%s people), %s%% without it (%s people): %s points, somewhere between %s and %s. ',
    round(100 * a, 1), n1, round(100 * b, 1), n0, to_char(100 * d, 'FMSG990.0'), to_char(100 * (d - m), 'FMSG990.0'), to_char(100 * (d + m), 'FMSG990.0'));
  return t || case when d - m > 0 then 'The list brings more people back.' when d + m < 0 then 'The list brings fewer people back: switch it off.' else 'That could still be chance: leave it running.' end;
end $$;
revoke all on function public.getting_started_verdict(timestamptz) from public, anon, authenticated;
