// Tests supabase/lock-in-faster.sql on a real Postgres (PGlite, in Node): the January table and the feed from community.sql and the new ones answer the same
// questions over the same made-up people, and every answer must match. Then it counts what each of them reads, so the new ones cannot quietly get slow again.
// Run:  PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/lock-in-faster.test.mjs   (README, "Tests")
const ENTRY = process.env.PGLITE || '@electric-sql/pglite';
const { PGlite } = await import(ENTRY);
const { pgcrypto } = await import(process.env.PGLITE ? ENTRY.replace(/index\.js$/, 'contrib/pgcrypto.js') : '@electric-sql/pglite/contrib/pgcrypto');
import fs from 'fs';
const FASTER = 'lock-in-faster.sql';
const R = new URL('../', import.meta.url).pathname, read = (f) => fs.readFileSync(R + f, 'utf8');
const db = new PGlite({ extensions: { pgcrypto } });
const q = async (sql, params) => { try { return (await db.query(sql, params)).rows; } catch (e) { throw new Error(e.message + '\n  in: ' + sql.slice(0, 140)); } };
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
await db.exec(`
set enable_seqscan = on; -- PGlite switches it off; a hosted Postgres does not
create role anon; create role authenticated; create role service_role bypassrls;
create schema extensions; create extension pgcrypto with schema extensions;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('t.jwt', true), ''), '{}')::jsonb $$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create function u(i int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid $$;
create function h(t text, m int) returns int language sql immutable as $$ select ('x' || substr(md5(t), 1, 7))::bit(28)::int % m $$;   -- spread out, and the same on every run
`);
const id = (i) => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');
/** person i, or 0 for signed out */
const as = (i) => db.exec(`reset role; select set_config('t.uid', '${i ? id(i) : ''}', false); set role ${i ? 'authenticated' : 'anon'};`);

// ---------- the file goes in only after community.sql, as often as you like, and never over functions it was not written for
const NAMES = ['challenge_leaderboard', 'community_feed'];
const state = async () => { await db.exec('reset role'); return JSON.stringify(await q(`select proname, pg_get_function_identity_arguments(oid) args, prosrc, provolatile, prosecdef, proconfig, proacl::text from pg_proc where pronamespace = 'public'::regnamespace order by 1, 2`)); };
const isNew = async () => { await db.exec('reset role'); return (await q('select prosrc from pg_proc where proname = any($1)', [NAMES])).every((r) => read(FASTER).includes(r.prosrc)); };
const refuses = async (when) => { const before = await state(); let why = ''; try { await db.exec(read(FASTER)); } catch (e) { why = e.message; } await db.exec('rollback').catch(() => {}); expect(`${when}: it refuses`, /^Nothing was changed/.test(why), why); expect(`${when}: and changes nothing`, before === await state()); };
const goesIn = async (when) => { let why = ''; try { await db.exec('reset role'); await db.exec(read(FASTER)); } catch (e) { why = e.message; await db.exec('rollback').catch(() => {}); } expect(`${when}: it goes in`, !why && await isNew(), why); };
for (const f of ['schema.sql', 'owner-dashboard.sql', 'growth.sql', 'growth-2.sql', 'hardening.sql', 'growth-3.sql', 'prices.sql', 'shared-plans.sql']) await db.exec(read(f));
await refuses('before community.sql'); await db.exec(read('community.sql'));
const first = await state(); await goesIn('after community.sql'); const after = await state();
{ const a = JSON.parse(first), b = JSON.parse(after), rest = (l) => JSON.stringify(l.map(({ prosrc, ...x }) => x));
  expect('it changes these two functions and no other', JSON.stringify(b.filter((x, i) => x.prosrc !== a[i].prosrc).map((x) => x.proname)) === JSON.stringify(NAMES), b.filter((x, i) => x.prosrc !== a[i].prosrc).map((x) => x.proname));
  expect('who may call them, and how, is as it was', rest(a) === rest(b)); }
await goesIn('a second time'); expect('a second time changes nothing', after === await state());
await db.exec(read('community.sql')); expect('community.sql again puts its own back', first === await state()); await goesIn('after community.sql was run again'); expect('and it is as before', after === await state());
await db.exec(read('community.sql'));
for (const [n, args, from, to] of [['challenge_leaderboard', 'text,int', 'e.streak_weeks * 5', 'e.streak_weeks * 6'], ['community_feed', 'timestamptz,int', 'order by e.value desc', 'order by e.value'], ['community_can_see', 'uuid,uuid', 'not banned and', 'not banned and true and']]) {
  await db.exec('reset role'); const { d } = (await q(`select pg_get_functiondef('public.${n}(${args})'::regprocedure) d`))[0]; if (!d.includes(from)) throw new Error('this test has to follow ' + n); await db.exec(d.replace(from, to)); await refuses('a newer ' + n); await db.exec(d); }
await goesIn('with all three back as they were');
for (const f of ['challenge_leaderboard()', 'community_feed()']) { await as(0); let why = ''; try { await q('select ' + f); } catch (e) { why = e.message; } expect('signed out cannot call ' + f, /permission denied/.test(why), why); }

// ---------- old and new side by side, in their own schemas, with a clock the test can set
await db.exec(`reset role; create function public.t_now() returns timestamptz language sql stable as $$ select current_setting('t.now')::timestamptz $$; create schema was; create schema new; grant usage on schema was, new to anon, authenticated;`);
const body = (txt, n) => txt.match(new RegExp(`create or replace function public\\.${n}\\([\\s\\S]*?\\$\\$;`))[0];
for (const [schema, src] of [['was', read('community.sql')], ['new', read(FASTER)]]) for (const n of NAMES) await db.exec(body(src, n).replace(`public.${n}(`, `${schema}.${n}(`).replace(/\bnow\(\)/g, 't_now()'));
await db.exec(body(read('community.sql'), 'fuel_today').replace('now()', 't_now()'));   // the one place that knows what day it is
const at = (t, tz = 'UTC') => db.exec(`reset role; set timezone = '${tz}'; select set_config('t.now', '${t}', false)`);
// Compared letter by letter. One thing has no fixed order today either: people with the same name on the same points. Those are put in order first, and where the list
// ends in the middle of them, it does not matter which of them is on it.
const tidy = (t) => { const j = JSON.parse(t), l = j.rows, key = (r) => `${r.rank} ${r.me} ${r.name}`; if (!l?.length) return t; const n = {}; for (const r of l) n[key(r)] = (n[key(r)] || 0) + 1;
  const end = key(l.at(-1)); j.rows = l.map((r) => (key(r) === end && j.total > l.length ? { rank: r.rank, name: r.name, points: r.points, me: r.me } : r)).map((r, i) => [r, i]).sort(([a, i], [b, k]) => (key(a) === key(b) ? (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1) : i - k)).map(([r]) => r); return JSON.stringify(j); };
let exact = 0, asked = 0;
const same = async (label, who, call) => { await as(who); const ask = async (s) => { try { return (await q(`select ${s}.${call}::text t`))[0].t; } catch (e) { return JSON.stringify({ error: e.message.split('\n')[0] }); } }, a = await ask('was'), b = await ask('new'); asked++; if (a === b) exact++;
  expect(`${label}, person ${who}: ${call}`, a === b || tidy(a) === tidy(b), { was: a.slice(0, 900), new: b.slice(0, 900) }); return JSON.parse(b); };
await db.exec('reset role; alter default privileges in schema was grant execute on functions to anon, authenticated; grant execute on all functions in schema was, new to anon, authenticated');
const TABLES = ['challenge_leaderboard()', ...['5', '1', '100', '1000', '0', '-3', 'null'].map((n) => `challenge_leaderboard('jan-2027', ${n})`), `challenge_leaderboard('feb-2027', 50)`, `challenge_leaderboard('nonsense', 50)`, 'challenge_leaderboard(null, 50)'];
const FEEDS = ['community_feed()', 'community_feed(null, 3)', 'community_feed(null, 50)', 'community_feed(null, 0)', 'community_feed(null, null)', `community_feed('2027-01-04T00:00:00Z', 20)`, `community_feed('2027-01-03T23:59:59.999Z', 20)`, `community_feed('2020-01-01', 20)`];

// nobody at all, then accounts that never joined
await at('2027-01-13T12:00:00Z'); for (const c of [...TABLES, ...FEEDS]) for (const who of [0, 1]) { const r = await same('nobody at all', who, c); expect('nobody at all: ' + c, who ? r.ok && !(r.rows || r.posts).length : r.code === 'signin', r); }

// 90 people, then the ones the rules are about, seen from both sides
const ME = 1, HIDDEN = 2, BANNED = 3, I_BLOCKED = 4, BLOCKED_ME = 5, I_REPORTED = 6, REPORTED_ME = 7, REPORTED_A_POST = 8, LEFT = 9, NO_ENTRY = 10, NO_PROFILE = 91, NOBODY = 99, TWIN_A = 11, TWIN_B = 12, PEOPLE = 90;
await db.exec(`reset role; insert into auth.users (id, email) select u(i), 'u' || i || '@example.com' from generate_series(1, ${PEOPLE + 1}) i;
  insert into community_profiles (user_id, display_name, guidelines_version, guidelines_at, hidden, banned) select u(i), case when i in (${TWIN_A}, ${TWIN_B}) then 'Sam' else (array['Zoë', 'zoe', 'Ömer', 'O’Neil', 'Al', 'al', 'x-1', 'X 1'])[1 + h('n' || i, 8)] || ' ' || i end, 1, now(), i = ${HIDDEN}, i = ${BANNED} from generate_series(1, ${PEOPLE}) i;
  insert into challenge_entries (user_id, checkin_weeks, streak_weeks, budget_weeks) select u(i), h('c' || i, 4), h('s' || i, 6), h('b' || i, 3) from generate_series(1, ${PEOPLE}) i where i <> ${NO_ENTRY};
  insert into challenge_entries (user_id, challenge, streak_weeks) select u(i), 'feb-2027', h('f' || i, 60) from generate_series(1, ${PEOPLE}, 3) i;
  update challenge_entries set checkin_weeks = 3, streak_weeks = 9, budget_weeks = 3 where user_id in (u(${HIDDEN}), u(${BANNED}), u(${I_BLOCKED}), u(${BLOCKED_ME}), u(${I_REPORTED}), u(${REPORTED_ME}), u(${REPORTED_A_POST}), u(${TWIN_A}), u(${TWIN_B}));   -- all on top together, so whoever is missing or out of place shows
  insert into community_blocks (blocker, blocked) values (u(${ME}), u(${I_BLOCKED})), (u(${BLOCKED_ME}), u(${ME})), (u(20), u(21)), (u(21), u(20));
  insert into community_blocks (blocker, blocked) select u(30 + i % 5), u(40 + i) from generate_series(1, 25) i;
  insert into shared_plans (id, owner_user, payload, week_cost, protein_day, kcal_day, meals) select 'plan' || lpad(i::text, 4, '0'), u(1 + h('p' || i, ${PEOPLE})), jsonb_build_object('portions', jsonb_build_object('chilli', i % 4, 'curry', 2, 'oats', 7, 'pasta', i % 3, 'stew', 2, 'rice', 1)), 39.5, 180, 2900, 21 from generate_series(1, 30) i;
  insert into community_posts (user_id, kind, body, plan_id, streak_weeks, hidden, created_at) select u(1 + h('a' || i, ${PEOPLE})), case when i % 2 = 0 then 'plan' else 'streak' end, 'Week ' || i, case when i % 2 = 0 then 'plan' || lpad((i / 2)::text, 4, '0') end, case when i % 2 = 1 then 3 end, i % 13 = 0,
    timestamptz '2027-01-04T00:00:00Z' + ((i / 3) - 10) * interval '1 hour' from generate_series(1, 60) i;   -- three at a time, some of them on the stroke of Monday
  insert into community_posts (user_id, kind, body, streak_weeks, created_at) select u(i), 'streak', 'From ' || i, 2, '2027-01-09T10:00:00Z' from generate_series(1, 12) i;
  insert into community_likes (post_id, user_id) select p.id, u(i) from community_posts p, generate_series(1, ${PEOPLE}) i where h('l' || p.id || '-' || i, 5) = 0;
  insert into community_reports (reporter, post_id, reported_user, reason) values (u(${ME}), null, u(${I_REPORTED}), 'spam'), (u(${REPORTED_ME}), null, u(${ME}), 'spam'), (u(${ME}), (select id from community_posts where body = 'From ${REPORTED_A_POST}'), u(${REPORTED_A_POST}), 'spam'), (u(${ME}), null, null, 'other');
  delete from auth.users where id = u(${LEFT});`);
const VIEWERS = [0, ME, HIDDEN, BANNED, I_BLOCKED, BLOCKED_ME, I_REPORTED, REPORTED_ME, LEFT, NO_ENTRY, TWIN_A, 20, 30, 55, NO_PROFILE, NOBODY];
const all = async (label) => { for (const who of VIEWERS) for (const c of [...TABLES, ...FEEDS]) await same(label, who, c); };
await all('everybody'); expect('most answers are the same letter by letter', exact > asked * 0.7, { exact, asked });
// the made-up people really do try every rule (two empty lists would match too)
{ const seen = async (who) => { const r = await same('who sees whom', who, `challenge_leaderboard('jan-2027', 100)`); return { r, has: (i) => r.rows.some((x) => x.user === id(i)) }; }, a = await seen(ME), b = await seen(HIDDEN), c = await seen(BANNED), d = await seen(NO_ENTRY), e = await seen(20);
  expect('hidden, banned, blocked either way, reported and deleted people are not on my table', [HIDDEN, BANNED, I_BLOCKED, BLOCKED_ME, I_REPORTED, LEFT, NO_ENTRY].every((i) => !a.has(i)), a.r.rows.length);
  expect('somebody who reported me, and somebody whose post I reported, still are', a.has(REPORTED_ME) && a.has(REPORTED_A_POST)); expect('the ones missing are not counted either', a.r.total === 83 && a.r.rows.length === 83, a.r.total);
  expect('a hidden person still sees themself, a banned one does not', b.r.me?.user === id(HIDDEN) && b.r.rows[0].me && c.r.me === null && !c.has(BANNED), [b.r.me, c.r.me]); expect('somebody who has not joined sees the table without a place of their own', d.r.me === null && d.r.total === 86, d.r.total);
  expect('two people who blocked each other', !e.has(21)); expect('equal points share a place, and the next one is further down', a.r.rows.filter((x) => x.rank === 1).length === 4 && a.r.rows[4].rank === 5, a.r.rows.slice(0, 6).map((x) => x.rank));
  const f = await same('who sees whom', ME, 'community_feed(null, 50)'), from = (i) => f.posts.some((p) => p.author === id(i));
  expect('the same people are missing from my feed', [HIDDEN, BANNED, I_BLOCKED, BLOCKED_ME, I_REPORTED, LEFT].every((i) => !from(i)) && from(REPORTED_ME) && !f.posts.some((p) => p.body === 'From ' + REPORTED_A_POST), f.posts.length);
  await db.exec('reset role'); const mine = (await q(`select post_id::int p from community_likes where user_id = u(${ME})`)).map((x) => x.p); expect('what I liked is marked, and nothing else', f.posts.some((p) => p.liked) && f.posts.some((p) => !p.liked && p.likes) && f.posts.every((p) => p.liked === mine.includes(p.id)), f.posts.map((p) => [p.id, p.liked])); }

// ---------- the clock: midnight in London and the first second of a week, before, during and after January. "Weeks" is how many can have been checked in by then
for (const [t, today, weeks, tz = 'UTC'] of [['2026-12-27T23:59:59.999Z', '2026-12-27'], ['2026-12-28T00:00:00Z', '2026-12-28'], ['2026-12-31T23:59:59.999Z', '2026-12-31'], ['2027-01-01T00:00:00Z', '2027-01-01', 1], ['2027-01-01T00:00:00Z', '2027-01-01', 1, 'America/New_York'],
  ['2027-01-03T23:59:59.999Z', '2027-01-03', 1], ['2027-01-04T00:00:00Z', '2027-01-04', 2], ['2027-01-04T00:00:00Z', '2027-01-04', 2, 'Pacific/Auckland'], ['2027-01-10T23:59:59.999Z', '2027-01-10', 2], ['2027-01-11T00:00:00Z', '2027-01-11', 3], ['2027-01-31T23:59:59.999Z', '2027-01-31', 5], ['2027-02-01T00:00:00Z', '2027-02-01'], ['2027-02-08T00:00:00Z', '2027-02-08'],
  ['2026-10-24T22:59:59.999Z', '2026-10-24'], ['2026-10-24T23:00:00Z', '2026-10-25'], ['2026-10-25T23:59:59.999Z', '2026-10-25'], ['2027-06-30T22:59:59.999Z', '2027-06-30'], ['2027-06-30T23:00:00Z', '2027-07-01']]) {   // the last five are in or around summer time
  await at(t, tz); await db.exec(`reset role; update challenge_entries set checkin_weeks = 0, streak_weeks = 0, budget_weeks = 0 where user_id in (u(${ME}), u(55), u(56))`);
  let took = 0; for (const [who, n] of [[ME, 6], [55, 6], [56, 1]]) { await as(who); if ((await q(`select challenge_update('jan-2027', ${n}, 60, ${n}) j`))[0].j.ok) took++; }   // three people's phones send their numbers at that very moment
  for (const who of [ME, 55, HIDDEN]) { for (const c of [TABLES[0], `challenge_leaderboard('jan-2027', 5)`, ...FEEDS.slice(0, 1), ...FEEDS.slice(5, 7)]) await same(`${t} ${tz}`, who, c); }
  const r = await same(`${t} ${tz}`, ME, TABLES[0]); expect(`${t} ${tz}: the table says ${today}, and ${weeks || 'no'} week(s) count`, r.today === today && r.starts === '2027-01-01' && r.ends === '2027-01-31' && took === (weeks ? 3 : 0) && r.me.checkins === (weeks || 0), [r.today, took, r.me]);
}

// ---------- what it reads: pages, not milliseconds, so a busy machine cannot fail this. The originals are counted too, to show that the counting works
await at('2027-01-13T12:00:00Z');
const pages = async (s, call) => { await as(ME); for (let i = 0; i < 6; i++) await q(`select ${s}.${call}`); const p = (await q(`explain (analyze, buffers, timing off, format json) select ${s}.${call}`))[0]['QUERY PLAN'][0].Plan; return p['Shared Hit Blocks'] + p['Shared Read Blocks']; };
const grow = async (from, to) => { await db.exec(`reset role; insert into auth.users (id, email) select u(i), 'u' || i || '@example.com' from generate_series(${from}, ${to}) i; insert into community_profiles (user_id, display_name, guidelines_version, guidelines_at) select u(i), 'Person ' || i, 1, now() from generate_series(${from}, ${to}) i;
  insert into challenge_entries (user_id, checkin_weeks, streak_weeks) select u(i), i % 3, i % 7 from generate_series(${from}, ${to}) i; insert into community_posts (user_id, kind, streak_weeks, created_at) select u(i), 'streak', 2, timestamptz '2026-12-01' - i * interval '1 minute' from generate_series(${from}, ${to}) i;
  insert into community_likes (post_id, user_id) select p.id, u(${from} + (p.id::int * k * 7) % ${to - from}) from community_posts p, generate_series(1, 10) k where p.created_at < '2026-12-01' on conflict do nothing`); await db.exec('vacuum analyze'); };
await grow(1001, 1400); const small = { table: await pages('new', 'challenge_leaderboard()'), feed: await pages('new', 'community_feed()'), feedWas: await pages('was', 'community_feed()') };
await grow(2001, 4000); const big = { table: await pages('new', 'challenge_leaderboard()'), tableWas: await pages('was', 'challenge_leaderboard()'), feed: await pages('new', 'community_feed()'), feedWas: await pages('was', 'community_feed()') };
expect('the table: under 150 pages for 2,500 people (over 10,000 the old way)', big.table < 150 && big.tableWas > 10000, { small, big });
expect('the feed: 2,000 more people and their likes add under 30 pages (over 60 the old way)', big.feed - small.feed < 30 && big.feedWas - small.feedWas > 60, { small, big });
for (const who of [ME, HIDDEN, 1500, 2500]) for (const c of ['challenge_leaderboard()', `challenge_leaderboard('jan-2027', 1000)`, 'community_feed()', 'community_feed(null, 1000)']) await same('with 2,500 people', who, c);
console.log(`\n${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
