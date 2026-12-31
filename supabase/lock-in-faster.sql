-- FU£L, Lock-In opens faster (Dec 2026). OPTIONAL: worth running once thousands of people have signed up. Below that nobody would notice.
-- The January table and the feed give the same answers, but far less is read for each one.
-- Run it in Supabase → SQL Editor → New query → paste → Run, after community.sql. Safe to run again.
-- Running community.sql again puts its own versions back: nothing breaks, run this once more after it.
--
-- Why: the app asks for both every time a signed-in person opens it in January, and what the database read for each grew with everybody in there.
--   challenge_leaderboard   asked community_can_see() about every person, one at a time. Now the same rules are read once for everybody.
--   community_feed          "have I liked this?" read the whole index of likes. Now it looks up only the posts on the page. One line is different.
-- What it changes: two functions. No table, index or saved row is touched or locked.
-- supabase/tests/lock-in-faster.test.mjs runs the originals and these side by side and checks that every answer is the same. It also fails when one
-- of the three functions named below changes in community.sql: this file then needs the same change, and the new number.

-- ===================================================================== first: is this file still meant for this database?
-- It only replaces the functions it was written from (or itself), and only while the rules for who sees whom are the ones written out below.
-- If anything has changed since, it stops here and nothing at all is changed.
do $guard$ declare f text; known text; begin
  foreach f in array array['challenge_leaderboard(text,integer)', 'community_feed(timestamp with time zone,integer)', 'community_can_see(uuid,uuid)'] loop
    known := case f
      when 'challenge_leaderboard(text,integer)' then '243de504fd80f8434a05a14e9ab88d2d'
      when 'community_feed(timestamp with time zone,integer)' then 'eabb13680c4157496839146326c8f342'
      else 'aa2e49ac478edb03afd1d0432f768c91' end;
    if to_regprocedure('public.' || f) is null or not (select md5(prosrc) = known or prosrc like '%from lock-in-faster.sql%' from pg_proc where oid = to_regprocedure('public.' || f))
    then raise exception 'Nothing was changed: % in this database is not the one this file was written for. Run community.sql first. If you have, this file is too old: leave it.', f; end if;
  end loop;
end $guard$;

-- ===================================================================== the January table
create or replace function public.challenge_leaderboard(p_challenge text default 'jan-2027', p_limit int default 50) returns json language plpgsql stable security definer set search_path = public as $$
-- from lock-in-faster.sql
declare uid uuid := auth.uid(); w record; rows json; mine json; total int; unseen uuid[];
begin
  if uid is null then return community_no('signin'); end if;
  select * into w from challenge_window(p_challenge);
  -- blocked either way, or reported by this person: looked up once, into a list. Written as joins, Postgres sometimes went back to one look-up per person
  unseen := array(select blocked from community_blocks where blocker = uid union select blocker from community_blocks where blocked = uid
    union select reported_user from community_reports where reporter = uid and post_id is null and reported_user is not null);
  with seen as (select e.*, p.display_name as name, e.checkin_weeks * 10 + e.streak_weeks * 5 + e.budget_weeks * 5 as points from challenge_entries e join community_profiles p on p.user_id = e.user_id
      where e.challenge = p_challenge and not p.banned and (not p.hidden or p.user_id = uid) and e.user_id <> all (unseen)),
  ranked as (select rank() over (order by points desc) as rank, name, points, checkin_weeks as checkins, streak_weeks as streak, budget_weeks as budget, user_id as "user", user_id = uid as me from seen),
  listed as (select * from ranked order by rank, me desc, name limit least(greatest(coalesce(p_limit, 50), 1), 100))
  select (select coalesce(json_agg(l), '[]'::json) from listed l), (select row_to_json(r) from ranked r where r.me), (select count(*) from ranked) into rows, mine, total;
  return json_build_object('ok', true, 'today', fuel_today(), 'starts', w.starts, 'ends', w.ends, 'rows', rows, 'me', mine, 'total', total);
end $$;
revoke all on function public.challenge_leaderboard(text, int) from public, anon;
grant execute on function public.challenge_leaderboard(text, int) to authenticated;

-- ===================================================================== the feed
create or replace function public.community_feed(p_before timestamptz default null, p_limit int default 20) returns json language plpgsql stable security definer set search_path = public as $$
-- from lock-in-faster.sql
declare uid uuid := auth.uid(); lim int := least(greatest(coalesce(p_limit, 20), 1), 50); out json;
begin
  if uid is null then return community_no('signin'); end if;
  select coalesce(json_agg(r order by r.created_at desc, r.id desc), '[]'::json) into out from (
    select p.id, p.kind, p.body, p.created_at, p.streak_weeks, p.week_spend, p.budget, p.user_id as author, a.display_name as name, p.user_id = uid as mine,
      (select count(*) from community_likes l where l.post_id = p.id) as likes, (select count(*) from community_likes l where l.post_id = p.id and l.user_id = uid) > 0 as liked,
      (select json_build_object('id', s.id, 'week_cost', s.week_cost, 'protein_day', s.protein_day, 'kcal_day', s.kcal_day, 'meals', s.meals,
          'top', (select json_agg(t.key) from (select e.key from jsonb_each(case when jsonb_typeof(s.payload -> 'portions') = 'object' then s.payload -> 'portions' else '{}' end) e order by e.value desc, e.key limit 5) t))
         from shared_plans s where s.id = p.plan_id and not s.hidden) as plan
    from community_posts p join community_profiles a on a.user_id = p.user_id
    where not p.hidden and (p_before is null or p.created_at < p_before) and community_can_see(uid, p.user_id)
      and not exists (select 1 from community_reports x where x.reporter = uid and x.post_id = p.id)
    order by p.created_at desc, p.id desc limit lim) r;
  return json_build_object('ok', true, 'posts', out, 'more', json_array_length(out) = lim);
end $$;
revoke all on function public.community_feed(timestamptz, int) from public, anon;
grant execute on function public.community_feed(timestamptz, int) to authenticated;

notify pgrst, 'reload schema';
