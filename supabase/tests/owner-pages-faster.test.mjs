// Tests supabase/owner-pages-faster.sql on a real Postgres (PGlite, in Node): the original functions (owner-dashboard.sql, growth.sql, growth-3.sql) and the new ones
// answer the same questions over the same made-up rows, and every answer must match.
// Run:  PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/owner-pages-faster.test.mjs   (README, "Tests")
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
import fs from 'fs';
const FASTER = 'owner-pages-faster.sql';
const R = new URL('../', import.meta.url).pathname; const read = (f) => fs.readFileSync(R + f, 'utf8');
const db = new PGlite();
const q = async (sql, params) => { try { return (await db.query(sql, params)).rows; } catch (e) { throw new Error(e.message + '\n  in: ' + sql.slice(0, 140)); } };
const one = async (sql, p) => (await q(sql, p))[0];
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
await db.exec(`
set enable_seqscan = on; -- PGlite switches it off; a hosted Postgres does not
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('t.jwt', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
`);
const CAM = '11111111-1111-1111-1111-111111111111', OTHER = '22222222-2222-2222-2222-222222222222';
const as = async (role, uid, email) => { await db.exec(`reset role; select set_config('t.uid', '${uid || ''}', false), set_config('t.jwt', '${email ? JSON.stringify({ email }) : ''}', false); set role ${role};`); };
const owner = () => as('authenticated', CAM, 'cam@example.com');
await db.exec(`insert into auth.users (id, email) values ('${CAM}', 'cam@example.com'), ('${OTHER}', 'other@example.com');`);

// ---------- it can be pasted more than once, before and after hardening.sql, and the right people get in every time
const NAMES = ['owner_stats', 'owner_growth', 'partner_stats'];
const isNew = async () => { await db.exec('reset role'); return (await q(`select prosrc from pg_proc where proname = any($1)`, [NAMES])).every((r) => read(FASTER).includes(r.prosrc)); };
const refused = async (sql, why = /not allowed/) => { try { await q(sql); return false; } catch (e) { return why.test(e.message); } };
const sources = async () => { await db.exec('reset role'); return JSON.stringify(await q(`select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace order by proname, prosrc`)); };
// The file refuses, and leaves everything as it was, unless the functions in the database are the ones it was written from.
const refuses = async (when) => { await db.exec('reset role'); const before = await sources(); let why = ''; try { await db.exec(read(FASTER)); } catch (e) { why = e.message; } await db.exec('rollback').catch(() => {}); expect(`${when}: it refuses`, /^Nothing was changed/.test(why), why); expect(`${when}: and changes nothing`, before === await sources()); };
for (const f of ['schema.sql', 'owner-dashboard.sql', 'growth.sql', 'growth-2.sql', 'hardening.sql']) { if (f === 'hardening.sql') await db.exec(`insert into app_owners (email) values ('cam@example.com') on conflict do nothing`); await db.exec(read(f)); await refuses('before growth-3.sql, after ' + f); }
await db.exec(read('growth-3.sql'));
expect('the originals are in first', !(await isNew()));
for (const f of [FASTER, FASTER, 'growth-2.sql', 'hardening.sql', FASTER, 'hardening.sql']) {
  await db.exec('reset role'); await db.exec(read(f)); expect('the new functions are in after ' + f, await isNew());
  await owner(); expect('the owner gets in after ' + f, (await one('select owner_stats() j')).j.users.total === 2 && !!(await one('select owner_growth(30) j')).j.steps);
  await as('authenticated', OTHER, 'other@example.com'); expect('another account is refused after ' + f, (await refused('select owner_stats()')) && (await refused('select owner_growth(30)')));
  await as('anon'); expect('signed out cannot even call them after ' + f, (await refused('select owner_stats()', /permission denied/)) && (await refused('select owner_growth(30)', /permission denied/)));
  expect('a wrong creator link sees nothing after ' + f, (await one(`select partner_stats('NOPE', 'x') j`)).j.ok === false);
}

// the launch order: growth.sql puts the old creators' page back until growth-3.sql has been run again, so in between this file must not go in
await db.exec('reset role'); await db.exec(read('growth.sql')); await refuses('growth.sql again, growth-3.sql not yet'); await db.exec(read('growth-3.sql')); expect('their own versions are back', !(await isNew())); await db.exec(read(FASTER)); expect('and these go in again', await isNew());
// a later version of any of the four is never replaced by an older one
for (const [n, args] of [['owner_stats', ''], ['owner_growth', 'integer'], ['partner_stats', 'text,text'], ['fuel_mates_planned', 'text']]) {
  await db.exec('reset role'); const { d } = await one(`select pg_get_functiondef('public.${n}(${args})'::regprocedure) d`); await db.exec(d.replace(/-- from owner-pages-faster\.sql/, '').replace(/ownership|\bcount\(/, (m) => ' ' + m)); await refuses('a newer ' + n); await db.exec(d); }
await db.exec(read(FASTER));

// ---------- old and new side by side, in their own schemas, with a clock the test can set (t_now() in place of now(), in both)
await db.exec(`reset role; create function public.t_now() returns timestamptz language sql stable as $$ select current_setting('t.now')::timestamptz $$; create schema was; create schema new; grant usage on schema was, new to anon, authenticated;`);
const body = (txt, n) => txt.match(new RegExp(`create or replace function public\\.${n}\\([\\s\\S]*?\\nend \\$\\$;`))[0];
for (const [schema, src] of [['was', read('owner-dashboard.sql') + read('growth.sql').replace(/function public\.partner_stats/g, 'function public.not_this_one') + read('growth-3.sql')], ['new', read(FASTER)]]) for (const n of NAMES) await db.exec(body(src, n).replace(`public.${n}(`, `${schema}.${n}(`).replace(/\bnow\(\)/g, 't_now()'));
const at = (t, tz = 'UTC') => db.exec(`reset role; set timezone = '${tz}'; select set_config('t.now', '${t}', false)`);
// Compared as jsonb text: 1, 1.0, "1" and null all count as different. Only what the originals never fixed is put in order: keys, and sources with equal totals.
const same = async (label, call, who) => {
  await who(); const [a, b] = [(await one(`select was.${call}::jsonb j, was.${call}::jsonb::text t`)), (await one(`select new.${call}::jsonb j, new.${call}::jsonb::text t`))];
  const tidy = (x) => { if (!x.j.by_source) return x.t; const rows = [...x.j.by_source].sort((m, n) => (n.visits + n.opened) - (m.visits + m.opened) || (m.source < n.source ? -1 : 1)); return JSON.stringify({ ...x.j, by_source: rows }); };
  expect(`${label}: ${call}`, tidy(a) === tidy(b), { was: tidy(a).slice(0, 1500), new: tidy(b).slice(0, 1500) }); return b.j;
};
const DAYS = ['null', '-5', '0', '1', '7', '30', '90', '365', '9999'];
const all = async (label) => {
  const out = { stats: await same(label, 'owner_stats()', owner) }; for (const d of DAYS) out['g' + d] = await same(label, `owner_growth(${d})`, owner);
  await db.exec('reset role'); for (const c of await q(`select code, secret from ref_codes where kind = 'creator' order by code`)) out[c.code] = await same(label, `partner_stats('${c.code.toLowerCase()}', '${c.secret}')`, () => as('anon'));
  await same(label, `partner_stats('JESS', 'wrong')`, () => as('anon')); await same(label, 'partner_stats(null, null)', () => as('anon')); return out;
};

// nothing in any table yet, then creators and mate codes that nobody has used
await at('2026-12-27T12:00:00Z'); const none = await all('empty'); expect('empty: thirty days of zeros', none.stats.by_day.length === 30 && none.g30.by_day.length === 30 && none.g30.by_day.every((d) => d.visits === 0) && none.g30.creators.length === 0, none.g30);
await db.exec(`reset role; insert into ref_codes (code, kind, name, handle, commission_pence, active, created_at) values ('JESS', 'creator', 'Jess S', '@jess', 200, true, '2026-01-01'), ('TOM', 'creator', 'Tom', null, 100, false, '2026-01-02'), ('NOBODY', 'creator', null, null, 0, true, '2026-01-03');
  insert into ref_codes (code, kind, owner_anon) select 'MATE' || i, 'mate', 'phone-own-' || i from generate_series(0, 6) i; insert into ref_codes (code, kind) values ('NOPHONE', 'mate');`);
const quiet = await all('codes nobody used'); expect('a creator with no events gets zeros', quiet.NOBODY.reached === 0 && quiet.NOBODY.by_day.length === 30 && quiet.NOBODY.earned_pence === 0 && quiet.g30.creators.length === 3, quiet.NOBODY);

// about 1,700 steps, 260 accounts, sales and refunds. The spread comes from md5, so every run is the same
await db.exec(`reset role; create function h(t text, m int) returns int language sql immutable as $$ select ('x' || substr(md5(t), 1, 7))::bit(28)::int % m $$;
  insert into events (anon, step, src, code) select 'phone-' || lpad(p::text, 5, '0'), s, (array['tt', 'ig', '', null, 'poster'])[1 + h('s' || p, 5)], (array['JESS', 'JESS', 'TOM', 'MATE' || h('m' || p, 6), null, null])[1 + h('c' || p, 6)]
    from generate_series(1, 500) p, unnest(array['visit', 'open', 'setup', 'planned', 'account', 'paid', 'home', 'shared']) with ordinality x(s, i) where h(p || s, 100) < (array[95, 70, 50, 40, 30, 10, 25, 12])[i];
  insert into events (anon, step, code) select owner_anon, 'planned', code from ref_codes where owner_anon is not null;            -- your own week never counts towards your three
  insert into events (anon, step, code, early) values ('phone-x-00001', 'planned', 'NOPHONE', true); update events set early = true where h('early' || anon || step, 3) = 0;
  insert into auth.users (id, email) select ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, 'u' || i || '@example.com' from generate_series(1, 260) i;
  insert into referrals (user_id, code) select id, (array['JESS', 'TOM', null])[1 + h(email, 3)] from auth.users where email like 'u%';
  update referrals f set anon = e.anon, code = e.code from (select row_number() over (order by e.anon) n, e.anon, e.code from events e where e.step = 'planned' and e.code like 'MATE%') e, (select row_number() over (order by id) n, id from auth.users where email like 'u%') u where u.n = e.n * 2 and f.user_id = u.id; -- some mates have an account, some do not
  update ref_codes set owner_user = (select f.user_id from referrals f where f.code = 'MATE2' order by f.user_id limit 1) where code = 'MATE2'; -- your own account never counts either
  update ref_codes set commission_pct = 20 where code = 'TOM';
  insert into entitlements (user_id, plan, source, expires_at) select id, 'lifetime', (array['stripe:cs_' || email, 'code:MATES', 'mates:MATE1', 'manual', null])[1 + h('e' || email, 5)], case h('x' || email, 4) when 0 then timestamptz '2020-01-01' when 1 then timestamptz '2030-01-01' end from auth.users where email like 'u%' and h('has' || email, 2) = 0;
  insert into commissions (code, user_id, stripe_session, amount_pence, commission_pence, status) select (array['JESS', 'JESS', 'TOM'])[1 + h('k' || i, 3)], null, 'cs_' || i, 499, 100 + 50 * h('p' || i, 3), (array['pending', 'pending', 'paid', 'void'])[1 + h('t' || i, 4)] from generate_series(1, 90) i;
  update commissions set renewal = h('r' || id, 4) = 0, needs_price = h('np' || id, 6) = 0, commission_pct = case when h('pc' || id, 2) = 0 then 20 end, base_pence = case when h('b' || id, 2) = 0 then 416 end;
  insert into user_state (user_id, data) select id, jsonb_build_object('weeks', (select coalesce(jsonb_object_agg('2026-12-0' || w, jsonb_build_object('portions', case when w % 2 = 0 then '{}'::jsonb else '{"chilli": 4}'::jsonb end)), '{}'::jsonb) from generate_series(1, h('w' || email, 5)) w), 'spendLog', case when h('l' || email, 2) = 0 then '{"2026-12-01": {"total": 30}}'::jsonb else '{}'::jsonb end,
    'settings', jsonb_build_object('goal', (array['build', 'lean', 'lose'])[1 + h('g' || email, 3)]), 'meta', jsonb_build_object('standalone', h('a' || email, 2) = 0, 'device', (array['ios', 'android', null])[1 + h('d' || email, 3)])) from auth.users where email like 'u%' and h('st' || email, 10) > 0;`);
// saved plans in shapes the app never writes, or wrote long ago
const ODD = ['[]', '[{"weeks": {"a": {"portions": {"x": 1}}}}]', '"text"', 'null', '5', '{}', '{"weeks": null, "spendLog": null, "meta": null, "settings": null}', '{"weeks": [1, 2], "spendLog": [1], "meta": "x", "settings": ["goal"]}',
  '{"weeks": {"a": 1, "b": null, "c": {"portions": []}, "d": {"portions": {}}, "e": {"portions": {"x": 1}}}, "spendLog": {"a": 1, "b": null}, "meta": {"standalone": "true", "device": "ios", "lastOpen": ""}, "settings": {"goal": null}}', '{"settings": {"goal": "b\\"ö ld"}, "meta": {"standalone": 1, "device": 7, "lastOpen": null}}'];
for (let i = 0; i < ODD.length; i++) await q(`insert into user_state (user_id, data) values ($1, $2::jsonb) on conflict (user_id) do update set data = excluded.data`, [`00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, ODD[i]]);

// the clock: an ordinary day, either side of midnight in London (winter and summer), and both clock changes inside the 30-day chart
const CLOCKS = [['2026-12-27T12:00:00Z'], ['2026-12-27T23:59:59Z'], ['2026-12-28T00:00:00Z'], ['2026-07-01T22:59:59Z'], ['2026-07-01T23:00:00Z'], ['2026-03-29T00:59:59Z'], ['2026-03-29T01:00:00Z'], ['2026-04-12T12:00:00Z'], ['2026-10-25T00:30:00Z'], ['2026-10-25T01:30:00Z'], ['2026-11-08T12:00:00Z'], ['2026-04-12T12:00:00Z', 'Europe/London'], ['2026-11-08T12:00:00Z', 'Europe/London']];
for (const [t, tz = 'UTC'] of CLOCKS) {
  await at(t, tz); const ago = (key, days) => `t_now() - h(${key}, ${days} * 86400) * interval '1 second'`, midnight = (col) => `(((${col} at time zone 'Europe/London')::date)::timestamp at time zone 'Europe/London')`;
  // everything is moved to end at this moment; every 7th step lands exactly on a London midnight, the next one a second before it, and one on the first moment of the chart
  await db.exec(`update events set at = ${ago("'e' || anon || step", 45)}; update events set at = ${midnight('at')} where id % 7 = 0; update events set at = ${midnight('at')} - interval '1 second' where id % 7 = 1;
    update events set at = (((t_now() at time zone 'Europe/London')::date - 29)::timestamp at time zone 'Europe/London') - (id % 2) * interval '1 second' where id % 50 = 2; update events set at = t_now() - interval '14 days' where id % 50 = 3;
    update commissions set at = ${ago("'c' || id", 40)}; update commissions set at = t_now() - interval '14 days' where id % 9 = 0; update entitlements set updated_at = ${ago("'n' || user_id", 40)};
    update auth.users set created_at = ${ago("'u' || id", 60)}, last_sign_in_at = ${ago("'i' || id", 30)}; update user_state set updated_at = ${ago("'y' || user_id", 45)};
    update user_state set data = jsonb_set(data, '{meta,lastOpen}', to_jsonb(to_char((${ago("'o' || user_id", 45)}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) where jsonb_typeof(data -> 'meta') = 'object' and h('lo' || user_id, 3) > 0 and user_id::text > '00000000-0000-4000-8000-000000000010';`);
  const r = await all(`${t} ${tz}`); const sum = (rows, k) => rows.reduce((n, d) => n + d[k], 0);
  // the rows really do exercise every figure (two sets of zeros would match too)
  expect(`${t} ${tz}: there is something to compare`, r.stats.users.total === 262 && ['signups', 'paid', 'active'].every((k) => sum(r.stats.by_day, k) > 5) && r.stats.activity.planned_2_plus > 0 && r.stats.recent.length === 40 && Object.keys(r.stats.goals).length === 4
    && ['visits', 'opened', 'planned'].every((k) => sum(r.g30.by_day, k) > 50) && r.g30.mates.codes === 8 && r.g30.mates.with_a_mate === 7 && r.g30.mates.unlocked === 5 && r.JESS.renewals > 0 && r.JESS.recent.some((c) => c.needs_price) && r.TOM.commission_pct === 20 && r.g30.creators.some((c) => c.on_hold_pence && c.payable_pence && c.paid_pence) && r.JESS.refunded > 0 && sum(r.JESS.by_day, 'sales') > 0 && r.JESS.reached > r.TOM.reached, { users: r.stats.users, goals: r.stats.goals, mates: r.g30.mates, jess: r.JESS });
}
await at('2026-12-27T12:00:00Z'); for (const s of ['was', 'new']) { await as('authenticated', OTHER, 'other@example.com'); expect(`${s}: another account is refused with the tables full`, (await refused(`select ${s}.owner_stats()`)) && (await refused(`select ${s}.owner_growth(30)`))); }

// ---------- one owner check for both of the owner's functions, and a last-open date that cannot be read is left out
await db.exec(`reset role; update auth.users set created_at = t_now() where id = '${OTHER}';`);
for (const when of ['a while ago', '2026-13-45T99:00:00Z', '12', '2026-12-27T11:30:00.000Z']) {
  await db.exec('reset role'); await q(`insert into user_state (user_id, data, updated_at) values ($1, $2::jsonb, '2026-12-20T10:00:00Z') on conflict (user_id) do update set data = excluded.data, updated_at = excluded.updated_at`, [OTHER, JSON.stringify({ meta: { lastOpen: when } })]);
  await owner(); const row = (await one('select new.owner_stats() j')).j.recent.find((r) => r.email === 'other@example.com');
  expect(`last open "${when}"`, new Date(row?.last_active).toISOString() === (when.endsWith('.000Z') ? when : '2026-12-20T10:00:00.000Z'), row);
}
for (const says of [false, true]) {
  await db.exec(`reset role; create or replace function public.fuel_is_owner() returns boolean language sql stable security definer set search_path = public as $$ select ${says} $$;`); await owner();
  expect(`owner_stats uses the same owner check as owner_growth (${says})`, (await refused('select new.owner_stats()')) === !says && (await refused('select new.owner_growth(30)')) === !says);
}
console.log(`\n${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
