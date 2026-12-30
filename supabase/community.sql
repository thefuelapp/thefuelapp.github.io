-- FU£L Lock-In community and the January Challenge (Dec 2026). Run in Supabase → SQL Editor after shared-plans.sql. Safe to run again.
-- Until this file has been run the app shows no sign of Lock-In at all.
--
-- App Store Guideline 1.2, and where each part lives:
--   filter objectionable content ....... fuel_text_ok() + blocked_terms, on every name, post and shared recipe
--   report ............................. community_report(): hidden from the reporter at once, from everyone at 3 different reporters
--   block .............................. community_block(): neither person sees the other, in the feed or on the leaderboard
--   act on reports ..................... owner_reports() and owner_moderate(), used by app/owner.html. Aim: within 24 hours
--   agree to the rules first ........... community_join() records which version of the guidelines, and when
--   delete my account .................. every table hangs off auth.users with "on delete cascade"

create table if not exists public.community_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(display_name) between 2 and 24),
  guidelines_version int,
  guidelines_at timestamptz,
  banned boolean not null default false,
  hidden boolean not null default false,       -- 3 different people reported this person: out of sight until the owner looks
  posts_day date, posts_count int not null default 0, -- today's posts, counted here so deleting one does not buy another
  created_at timestamptz not null default now()
);
create table if not exists public.community_posts (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('plan','streak','budget')),
  body text check (length(body) <= 200),
  plan_id text references public.shared_plans(id) on delete set null,
  streak_weeks int, week_spend numeric(6,2), budget numeric(6,2),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.community_posts add column if not exists deleted boolean not null default false; -- its author deleted it while a report was open: gone for everyone, kept for the owner until they have looked
create index if not exists community_posts_feed_idx on public.community_posts (created_at desc) where not hidden;
create table if not exists public.community_likes (
  post_id bigint references public.community_posts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  primary key (post_id, user_id)
);
create table if not exists public.community_blocks (
  blocker uuid references auth.users(id) on delete cascade,
  blocked uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create table if not exists public.community_reports (
  id bigserial primary key,
  reporter uuid references auth.users(id) on delete set null,
  post_id bigint references public.community_posts(id) on delete cascade,
  reported_user uuid references auth.users(id) on delete cascade,
  reason text not null check (reason in ('offensive','spam','harassment','other')),
  note text check (length(note) <= 300),
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at timestamptz not null default now(),
  unique (reporter, post_id)
);
create unique index if not exists community_reports_user_idx on public.community_reports (reporter, reported_user) where post_id is null; -- one report of a person per reporter
create table if not exists public.challenge_entries (
  user_id uuid references auth.users(id) on delete cascade,
  challenge text not null default 'jan-2027',
  checkin_weeks int not null default 0 check (checkin_weeks between 0 and 6),
  streak_weeks int not null default 0 check (streak_weeks between 0 and 60),
  budget_weeks int not null default 0 check (budget_weeks between 0 and 6),
  updated_at timestamptz not null default now(),
  primary key (user_id, challenge)
);
-- anywhere = also matched inside a longer word. Only for words that never sit inside an innocent one ("Scunthorpe", "cumin", "cocktail").
create table if not exists public.blocked_terms (term text primary key);
alter table public.blocked_terms add column if not exists anywhere boolean not null default false;

do $$ declare t text; begin
  foreach t in array array['community_profiles','community_posts','community_likes','community_blocks','community_reports','challenge_entries','blocked_terms'] loop
    execute format('alter table public.%I enable row level security', t);          -- no policies: everything goes through the functions below
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence public.community_posts_id_seq, public.community_reports_id_seq from public, anon, authenticated;

-- ===================================================================== 1. the word filter
-- To add a word later: insert into blocked_terms (term) values ('word');  lower case, letters only. Plurals and -ed, -er, -ing are covered.
insert into public.blocked_terms (term, anywhere) values
  ('fuck', true), ('motherfuck', true), ('bullshit', true), ('wanker', true), ('bellend', true), ('dickhead', true), ('arsehole', true), ('asshole', true), ('jizz', true), ('paedo', true), ('nigga', true), ('blowjob', true), ('handjob', true),
  ('fuk', false), ('fck', false), ('shit', false), ('shite', false), ('shitty', false), ('cunt', false), ('wank', false), ('twat', false), ('prick', false), ('bastard', false), ('bitch', false), ('bollock', false), ('arse', false), ('ass', false), ('piss', false), ('tosser', false), ('knobhead', false),
  ('cock', false), ('dick', false), ('cum', false), ('pussy', false), ('tit', false), ('titties', false), ('boob', false), ('penis', false), ('vagina', false), ('porn', false), ('porno', false), ('nude', false), ('dildo', false), ('milf', false), ('onlyfans', false), ('whore', false), ('slut', false), ('slag', false), ('hooker', false),
  ('rape', false), ('rapist', false), ('pedo', false), ('nonce', false), ('molest', false), ('incest', false), ('nazi', false), ('hitler', false), ('kkk', false), ('kys', false),
  ('nigger', false), ('faggot', false), ('fag', false), ('dyke', false), ('tranny', false), ('poof', false), ('paki', false), ('chink', false), ('gook', false), ('spic', false), ('kike', false), ('wog', false), ('coon', false), ('raghead', false), ('gypo', false), ('pikey', false), ('golliwog', false), ('retard', false), ('retarded', false), ('spastic', false), ('spaz', false), ('mong', false),
  ('kill yourself', false), ('yid', false), ('towelhead', false), ('darkie', false), ('shemale', false), ('batty boy', false)
on conflict (term) do update set anywhere = excluded.anywhere;

-- True when the text can be shown to other people. Nothing at all is fine (a post does not need words).
create or replace function public.fuel_text_ok(p_text text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare raw text; plain text; leet text; v text;
begin
  if p_text is null or btrim(p_text) = '' then return true; end if;
  raw := lower(regexp_replace(normalize(p_text, nfkd), '[\u0300-\u036f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe0f\ufeff]', '', 'g')); -- accents, full-width letters and invisible characters
  raw := translate(raw, 'аеорсухіѕ', 'aeopcyxis');                                                                                     -- Cyrillic letters that look like ours
  -- links, emails, phone numbers
  if raw ~ '(https?:|www\.|\mt\.me/|\mwa\.me/|\myoutu\.be|\mbit\.ly)' then return false; end if;
  if raw ~ '[a-z0-9-]\s?(\.|\(dot\)|\[dot\])\s?(com|co|uk|org|net|io|app|gg|tv|ly|xyz|shop|link|info|biz|ru|dev|online|site|store)\M' and raw ~ '[a-z0-9-](\.|\s?\(dot\)\s?|\s?\[dot\]\s?)(com|co|uk|org|net|io|app|gg|tv|ly|xyz|shop|link|info|biz|ru|dev|online|site|store)\M' then return false; end if;
  if raw ~ '\S\s+dot\s+(com|co|org|net|io|app)\M' then return false; end if;
  if raw ~ '[a-z0-9._%+-]+\s?(@|\(at\)|\[at\])\s?[a-z0-9-]+\s?(\.|\(dot\)|\[dot\])\s?[a-z]{2,}' then return false; end if;
  if raw ~ '\d{7,}' or raw ~ '(\+|\m0)(\d[ ().-]*){9,}' then return false; end if;
  if raw ~ '([^\s])\1{6,}' then return false; end if;                                                                                   -- "aaaaaaaa", "!!!!!!!!"
  -- food first: three dishes, and "prick the potatoes" as a cooking step. A whole number (455 kcal, £4.55) is only a number; one joined to a letter, or in a dotted row, still counts as letters, like a55
  raw := regexp_replace(raw, '\m(spotted dick|cock[ -]a[ -]leekie|faggots (and|in|with) (mash|peas|gravy))\M', ' ', 'g');
  raw := regexp_replace(raw, '(^|[.,:;!?"(]\s*|\m(then|and|to)\s+)prick(?= (the|each|your|them|it|all)\M[^.!?"]*\m(potato(es)?|sausages?|aubergines?|squash|pastry|skins?|with a (fork|skewer|knife))\M)', '\1', 'g');
  raw := regexp_replace(raw, '(?<![a-z@$!][*._-]*|\d[*._]+)\m(\d\d+|\d+(,\d{3})+|\d+(,\d{3})*\.\d+)\M(?![*._-]*[a-z@$]|[*._]+\d)', ' ', 'g');
  -- words, read several ways: as typed, with f.u.c.k and f u c k closed up, with numbers as letters, with stretched letters shortened
  plain := regexp_replace(raw, '[^a-z0-9@$!]+', ' ', 'g');
  leet := translate(raw, '013457@$!', 'oieastasi');
  foreach v in array array[plain, leet, regexp_replace(leet, '(\m[a-z])[^a-z0-9]+(?=[a-z]\M)', '\1', 'g'), regexp_replace(leet, '([a-z])\1{2,}', '\1', 'g'), regexp_replace(leet, '([a-z])\1+', '\1', 'g'), regexp_replace(leet, '([a-z])[*._-]+(?=[a-z])', '\1', 'g')]
    || array(select regexp_replace(raw, '([a-z])\*(?=[a-z])', '\1' || vowel, 'g') from unnest(array['a', 'e', 'i', 'o', 'u']) vowel where raw ~ '[a-z]\*[a-z]') loop -- and a star read as each vowel, like sh*t
    v := regexp_replace(v, '[^a-z]+', ' ', 'g');
    if exists (select 1 from blocked_terms b where case when b.anywhere then position(b.term in v) > 0 else v ~ ('\m' || b.term || case b.term when 'spic' then 's?' /* not spicy, spiced, spices */ else '(s|es|ed|er|ers|ing|y)?' end || '\M') end) then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function public.fuel_text_ok(text) from public, anon, authenticated;

-- ===================================================================== 2. dates and points
create or replace function public.fuel_today() returns date language sql stable set search_path = public as $$ select (now() at time zone 'Europe/London')::date $$;
revoke all on function public.fuel_today() from public, anon, authenticated;
create or replace function public.challenge_window(p_challenge text, out starts date, out ends date) language sql immutable set search_path = public as $$
  select case p_challenge when 'jan-2027' then date '2027-01-01' end, case p_challenge when 'jan-2027' then date '2027-01-31' end;
$$;
revoke all on function public.challenge_window(text) from public, anon, authenticated;

-- May this person see that one? Not banned, not hidden, no block either way, and not somebody they have reported.
create or replace function public.community_can_see(p_viewer uuid, p_author uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from community_profiles where user_id = p_author and not banned and (not hidden or user_id = p_viewer))
     and not exists (select 1 from community_blocks where (blocker = p_viewer and blocked = p_author) or (blocker = p_author and blocked = p_viewer))
     and not exists (select 1 from community_reports where reporter = p_viewer and reported_user = p_author and post_id is null);
$$;
revoke all on function public.community_can_see(uuid, uuid) from public, anon, authenticated;

-- '' when they may post or join, otherwise why not. The app turns the word into the right screen.
create or replace function public.community_gate(p_user uuid) returns text language sql stable security definer set search_path = public as $$
  select case when p_user is null then 'signin' else coalesce((select case when banned then 'banned' when guidelines_at is null then 'guidelines' else '' end from community_profiles where user_id = p_user), 'guidelines') end;
$$;
revoke all on function public.community_gate(uuid) from public, anon, authenticated;
create or replace function public.community_no(p_code text) returns json language sql immutable set search_path = public as $$
  select json_build_object('ok', false, 'code', p_code, 'error', case p_code when 'signin' then 'Sign in first.' when 'banned' then 'Your account cannot post in Lock-In. Message us if you think that is wrong.' when 'guidelines' then 'Agree to the community guidelines first.'
    when 'text' then 'That has a word, link, email or phone number we do not allow. Change it and try again.' when 'limit' then 'That is plenty for today. Try again tomorrow.' when 'over' then 'The challenge is not running right now.' else 'That did not work.' end);
$$;
revoke all on function public.community_no(text) from public, anon, authenticated;

-- ===================================================================== 3. joining
-- "Is this installed, and who am I?" Safe for anyone to call: signed out it only says yes.
create or replace function public.community_me() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('ok', true, 'v', 1, 'today', fuel_today(), 'profile', (select json_build_object('name', display_name, 'guidelines', guidelines_version, 'banned', banned) from community_profiles where user_id = auth.uid()),
    'joined', exists (select 1 from challenge_entries where user_id = auth.uid() and challenge = 'jan-2027'));
$$;
revoke all on function public.community_me() from public;
grant execute on function public.community_me() to anon, authenticated;

create or replace function public.community_join(p_display_name text, p_guidelines_version int) returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); nm text := btrim(regexp_replace(regexp_replace(coalesce(p_display_name, ''), '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]', '', 'g'), '\s+', ' ', 'g'));
begin
  if uid is null then return community_no('signin'); end if;
  if community_gate(uid) = 'banned' then return community_no('banned'); end if;
  if length(nm) not between 2 and 24 or nm !~ '[[:alpha:]]' then return json_build_object('ok', false, 'code', 'name', 'error', 'Pick a name of 2 to 24 characters.'); end if;
  if not fuel_text_ok(nm) then return json_build_object('ok', false, 'code', 'name', 'error', 'Pick a different name: no rude words, links or numbers people could call.'); end if;
  if lower(nm) ~ '(\mfu[e£]l|\madmin|\mmoderator|\mofficial|\mstaff)' then return json_build_object('ok', false, 'code', 'name', 'error', 'Pick a different name: that one could look like it is from us.'); end if;
  if coalesce(p_guidelines_version, 0) < 1 and community_gate(uid) = 'guidelines' then return community_no('guidelines'); end if;
  insert into community_profiles (user_id, display_name, guidelines_version, guidelines_at) values (uid, nm, p_guidelines_version, now())
  on conflict (user_id) do update set display_name = excluded.display_name,
    guidelines_version = case when coalesce(p_guidelines_version, 0) > coalesce(community_profiles.guidelines_version, 0) then p_guidelines_version else community_profiles.guidelines_version end,
    guidelines_at = case when coalesce(p_guidelines_version, 0) > coalesce(community_profiles.guidelines_version, 0) then now() else community_profiles.guidelines_at end;
  return json_build_object('ok', true, 'name', nm);
end $$;
revoke all on function public.community_join(text, int) from public, anon;
grant execute on function public.community_join(text, int) to authenticated;

-- ===================================================================== 4. posts
create or replace function public.community_post(p_kind text, p_body text default null, p_plan_id text default null, p_streak_weeks int default null, p_week_spend numeric default null, p_budget numeric default null)
returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); why text := community_gate(auth.uid()); txt text := nullif(btrim(regexp_replace(coalesce(p_body, ''), '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]+', ' ', 'g')), ''); pl shared_plans%rowtype; n int; new_id bigint;
begin
  if why <> '' then return community_no(why); end if;
  if p_kind is null or p_kind not in ('plan', 'streak', 'budget') then return community_no('kind'); end if;
  if length(txt) > 200 then return json_build_object('ok', false, 'code', 'text', 'error', 'Keep it to 200 characters.'); end if;
  if not fuel_text_ok(txt) then return community_no('text'); end if;
  if p_kind = 'plan' then
    select * into pl from shared_plans where id = p_plan_id and owner_user = uid and not hidden;
    if not found then return json_build_object('ok', false, 'code', 'plan', 'error', 'That week could not be found. Share it again.'); end if;
    if not (fuel_text_ok(pl.title) and fuel_text_ok(pl.display_name) and fuel_text_ok(concat_ws(' ', pl.payload ->> 'customRecipes', pl.payload ->> 'customIngredients'))) then return community_no('text'); end if; -- it may have been shared before this filter existed
  elsif p_kind = 'streak' then
    if coalesce(p_streak_weeks, 0) not between 1 and 520 then return json_build_object('ok', false, 'code', 'streak', 'error', 'Finish a week first: plan it, then do its Sunday check-in.'); end if;
  elsif p_week_spend is null or p_budget is null or p_week_spend not between 0 and 2000 or p_budget not between 1 and 2000 then
    return json_build_object('ok', false, 'code', 'budget', 'error', 'There is no shop logged for that week yet.');
  end if;
  perform 1 from community_profiles where user_id = uid for update;   -- one at a time, so a post sent twice at once is seen here too
  select id into new_id from community_posts where user_id = uid and not hidden and created_at > now() - interval '10 minutes' and kind = p_kind and body is not distinct from txt
     and case p_kind when 'plan' then plan_id = p_plan_id when 'streak' then streak_weeks = p_streak_weeks else week_spend = round(p_week_spend, 2) and budget = round(p_budget, 2) end limit 1;
  if new_id is not null then return json_build_object('ok', true, 'id', new_id); end if;   -- the answer to the first try got lost on a weak signal: it is up already
  update community_profiles set posts_count = case when posts_day = fuel_today() then posts_count + 1 else 1 end, posts_day = fuel_today()
   where user_id = uid and (posts_day is distinct from fuel_today() or posts_count < 5) returning posts_count into n;   -- the row lock makes two taps at once count as two
  if n is null then return json_build_object('ok', false, 'code', 'limit', 'error', 'Five posts a day is the limit. Try again tomorrow.'); end if;
  insert into community_posts (user_id, kind, body, plan_id, streak_weeks, week_spend, budget)
  values (uid, p_kind, txt, case when p_kind = 'plan' then p_plan_id end, case when p_kind = 'streak' then p_streak_weeks end, case when p_kind = 'budget' then round(p_week_spend, 2) end, case when p_kind = 'budget' then round(p_budget, 2) end) returning id into new_id;
  return json_build_object('ok', true, 'id', new_id);
end $$;
revoke all on function public.community_post(text, text, text, int, numeric, numeric) from public, anon;
grant execute on function public.community_post(text, text, text, int, numeric, numeric) to authenticated;

create or replace function public.community_feed(p_before timestamptz default null, p_limit int default 20) returns json language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lim int := least(greatest(coalesce(p_limit, 20), 1), 50); out json;
begin
  if uid is null then return community_no('signin'); end if;
  select coalesce(json_agg(r order by r.created_at desc, r.id desc), '[]'::json) into out from (
    select p.id, p.kind, p.body, p.created_at, p.streak_weeks, p.week_spend, p.budget, p.user_id as author, a.display_name as name, p.user_id = uid as mine,
      (select count(*) from community_likes l where l.post_id = p.id) as likes, exists (select 1 from community_likes l where l.post_id = p.id and l.user_id = uid) as liked,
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

create or replace function public.community_like(p_post_id bigint, p_on boolean) returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return community_no('signin'); end if;
  if coalesce(p_on, false) then
    if community_gate(uid) = 'banned' then return community_no('banned'); end if;
    insert into community_likes (post_id, user_id) select id, uid from community_posts where id = p_post_id and not hidden and community_can_see(uid, user_id) on conflict do nothing;
  else delete from community_likes where post_id = p_post_id and user_id = uid; end if;
  return json_build_object('ok', true, 'likes', (select count(*) from community_likes where post_id = p_post_id));
end $$;
revoke all on function public.community_like(bigint, boolean) from public, anon;
grant execute on function public.community_like(bigint, boolean) to authenticated;

create or replace function public.community_delete_post(p_post_id bigint) returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return community_no('signin'); end if;
  update community_posts set hidden = true, deleted = true where id = p_post_id and user_id = auth.uid() and exists (select 1 from community_reports where post_id = p_post_id and status = 'open');
  if not found then delete from community_posts where id = p_post_id and user_id = auth.uid(); end if;
  return json_build_object('ok', found);
end $$;
revoke all on function public.community_delete_post(bigint) from public, anon;
grant execute on function public.community_delete_post(bigint) to authenticated;

-- ===================================================================== 5. report and block
-- A post (p_post_id) or a person (p_reported_user on its own). Either is gone from the reporter's screen from now on; three different reporters hide it from everyone.
create or replace function public.community_report(p_post_id bigint, p_reported_user uuid, p_reason text, p_note text default null) returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); who uuid;
begin
  if uid is null then return community_no('signin'); end if;
  if p_reason is null or p_reason not in ('offensive', 'spam', 'harassment', 'other') then return community_no('reason'); end if;
  if p_post_id is not null then select user_id into who from community_posts where id = p_post_id; else select user_id into who from community_profiles where user_id = p_reported_user; end if;
  if who is null or who = uid then return community_no('reason'); end if;
  if (select count(*) from community_reports where reporter = uid and created_at > now() - interval '1 day') >= 40 then return community_no('limit'); end if;
  insert into community_reports (reporter, post_id, reported_user, reason, note) values (uid, p_post_id, who, p_reason, nullif(left(btrim(coalesce(p_note, '')), 300), '')) on conflict do nothing;
  if p_post_id is not null then
    if (select count(distinct reporter) from community_reports where post_id = p_post_id and status = 'open') >= 3 then update community_posts set hidden = true where id = p_post_id; end if;
  elsif (select count(distinct reporter) from community_reports where reported_user = who and post_id is null and status = 'open') >= 3 then update community_profiles set hidden = true where user_id = who; end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.community_report(bigint, uuid, text, text) from public, anon;
grant execute on function public.community_report(bigint, uuid, text, text) to authenticated;

create or replace function public.community_block(p_user uuid, p_on boolean) returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return community_no('signin'); end if;
  if p_user is null or p_user = uid then return community_no('user'); end if;
  if coalesce(p_on, false) then insert into community_blocks (blocker, blocked) select uid, user_id from community_profiles where user_id = p_user on conflict do nothing;
  else delete from community_blocks where blocker = uid and blocked = p_user; end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.community_block(uuid, boolean) from public, anon;
grant execute on function public.community_block(uuid, boolean) to authenticated;

create or replace function public.community_blocked_list() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return community_no('signin'); end if;
  return json_build_object('ok', true, 'users', (select coalesce(json_agg(json_build_object('user', b.blocked, 'name', p.display_name, 'since', b.created_at) order by b.created_at desc), '[]'::json) from community_blocks b join community_profiles p on p.user_id = b.blocked where b.blocker = auth.uid()));
end $$;
revoke all on function public.community_blocked_list() from public, anon;
grant execute on function public.community_blocked_list() to authenticated;

-- ===================================================================== 6. the January Challenge
-- Points: 10 a check-in week, 5 a week in a row, 5 a week on budget. The numbers come from the person's own app, so they are capped at what is possible by today and never called verified.
create or replace function public.challenge_join(p_challenge text default 'jan-2027') returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); why text := community_gate(auth.uid());
begin
  if why <> '' then return community_no(why); end if;
  if not coalesce(fuel_today() <= (select ends from challenge_window(p_challenge)), false) then return community_no('over'); end if;
  insert into challenge_entries (user_id, challenge) values (uid, p_challenge) on conflict do nothing;
  return json_build_object('ok', true);
end $$;
revoke all on function public.challenge_join(text) from public, anon;
grant execute on function public.challenge_join(text) to authenticated;

create or replace function public.challenge_leave(p_challenge text default 'jan-2027') returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return community_no('signin'); end if;
  delete from challenge_entries where user_id = auth.uid() and challenge = p_challenge;
  return json_build_object('ok', true);
end $$;
revoke all on function public.challenge_leave(text) from public, anon;
grant execute on function public.challenge_leave(text) to authenticated;

create or replace function public.challenge_update(p_challenge text, p_checkin_weeks int, p_streak_weeks int, p_budget_weeks int) returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); w record; so_far int; c int;
begin
  if community_gate(uid) <> '' then return community_no(community_gate(uid)); end if;
  select * into w from challenge_window(p_challenge);
  if not coalesce(fuel_today() between w.starts and w.ends, false) then return community_no('over'); end if;
  so_far := least((fuel_today() - (date_trunc('week', w.starts)::date)) / 7 + 1, 5);                                    -- weeks begun: the first one starts on Monday 28 December
  c := least(greatest(coalesce(p_checkin_weeks, 0), 0), so_far);
  update challenge_entries set checkin_weeks = c, budget_weeks = least(greatest(coalesce(p_budget_weeks, 0), 0), c),
    streak_weeks = least(greatest(coalesce(p_streak_weeks, 0), 0), (fuel_today() - date '2026-10-19') / 7 + 1, 60), updated_at = now()   -- the check-in arrived in the week of 19 October 2026, so no run can be longer than that
   where user_id = uid and challenge = p_challenge;
  return json_build_object('ok', found);
end $$;
revoke all on function public.challenge_update(text, int, int, int) from public, anon;
grant execute on function public.challenge_update(text, int, int, int) to authenticated;

create or replace function public.challenge_leaderboard(p_challenge text default 'jan-2027', p_limit int default 50) returns json language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); w record; rows json; mine json; total int;
begin
  if uid is null then return community_no('signin'); end if;
  select * into w from challenge_window(p_challenge);
  with seen as (select e.*, p.display_name as name, e.checkin_weeks * 10 + e.streak_weeks * 5 + e.budget_weeks * 5 as points from challenge_entries e join community_profiles p on p.user_id = e.user_id where e.challenge = p_challenge and community_can_see(uid, e.user_id)),
  ranked as (select rank() over (order by points desc) as rank, name, points, checkin_weeks as checkins, streak_weeks as streak, budget_weeks as budget, user_id as "user", user_id = uid as me from seen),
  listed as (select * from ranked order by rank, me desc, name limit least(greatest(coalesce(p_limit, 50), 1), 100))
  select (select coalesce(json_agg(l), '[]'::json) from listed l), (select row_to_json(r) from ranked r where r.me), (select count(*) from ranked) into rows, mine, total;
  return json_build_object('ok', true, 'today', fuel_today(), 'starts', w.starts, 'ends', w.ends, 'rows', rows, 'me', mine, 'total', total);
end $$;
revoke all on function public.challenge_leaderboard(text, int) from public, anon;
grant execute on function public.challenge_leaderboard(text, int) to authenticated;

-- ===================================================================== 7. the owner's queue (app/owner.html)
create or replace function public.owner_reports() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(fuel_is_owner(), false) then raise exception 'not allowed'; end if;
  return json_build_object('ok', true,
    'open', (select coalesce(json_agg(g order by g.oldest), '[]'::json) from (
      select r.post_id, r.reported_user as "user", min(r.created_at) as oldest, count(distinct r.reporter) as people, json_agg(json_build_object('reason', r.reason, 'note', r.note) order by r.created_at) as reasons,
        max(p.display_name) as name, bool_or(p.banned) as banned, bool_or(case when r.post_id is null then p.hidden else c.hidden end) as hidden, bool_or(c.deleted) as deleted, max(c.kind) as kind, max(c.body) as body, max(c.plan_id) as plan_id, max(c.created_at) as posted
      from community_reports r left join community_profiles p on p.user_id = r.reported_user left join community_posts c on c.id = r.post_id where r.status = 'open' group by r.post_id, r.reported_user limit 300) g),
    'hidden', (select coalesce(json_agg(h), '[]'::json) from (select c.id as post_id, c.user_id as "user", p.display_name as name, c.kind, c.body, c.plan_id, c.created_at as posted from community_posts c left join community_profiles p on p.user_id = c.user_id where c.hidden and not c.deleted order by c.created_at desc limit 100) h),
    'people', (select coalesce(json_agg(b), '[]'::json) from (select user_id as "user", display_name as name, banned, hidden from community_profiles where banned or hidden order by display_name limit 300) b));
end $$;
revoke all on function public.owner_reports() from public, anon;
grant execute on function public.owner_reports() to authenticated;

-- hide_post, unhide_post, ban_user, unban_user (which also shows a hidden person again). A post's shared week goes and comes back with it.
create or replace function public.owner_moderate(p_action text, p_post_id bigint default null, p_user uuid default null) returns json language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(fuel_is_owner(), false) then raise exception 'not allowed'; end if;
  if p_action in ('hide_post', 'unhide_post') then
    update community_posts set hidden = p_action = 'hide_post' where id = p_post_id; if not found then return json_build_object('ok', false, 'error', 'That post has gone.'); end if;
    update shared_plans set hidden = p_action = 'hide_post' where id = (select plan_id from community_posts where id = p_post_id);
    update community_reports set status = case when p_action = 'hide_post' then 'actioned' else 'dismissed' end where post_id = p_post_id and status = 'open';
  elsif p_action in ('ban_user', 'unban_user') then
    update community_profiles set banned = p_action = 'ban_user', hidden = false where user_id = p_user; if not found then return json_build_object('ok', false, 'error', 'That account has gone.'); end if;
    update community_reports set status = case when p_action = 'ban_user' then 'actioned' else 'dismissed' end where reported_user = p_user and status = 'open' and (p_action = 'ban_user' or post_id is null);
  else return json_build_object('ok', false, 'error', 'Unknown action'); end if;
  delete from community_posts c where c.deleted and not exists (select 1 from community_reports r where r.post_id = c.id and r.status = 'open');   -- looked at, so the author's delete is finished
  return json_build_object('ok', true);
end $$;
revoke all on function public.owner_moderate(text, bigint, uuid) from public, anon;
grant execute on function public.owner_moderate(text, bigint, uuid) to authenticated;

notify pgrst, 'reload schema';
