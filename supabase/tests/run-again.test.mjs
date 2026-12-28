// What must stay true whatever order the SQL files are run in, and however often: who the owner is, the newer functions, and what counts as a mate.
// Run:  PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/run-again.test.mjs
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
import fs from 'fs';
const R = new URL('../', import.meta.url).pathname, sql = (f) => fs.readFileSync(R + f, 'utf8');
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const FILES = ['schema.sql', 'owner-dashboard.sql', 'growth.sql', 'growth-2.sql', 'hardening.sql'];
const CAM = '11111111-1111-1111-1111-111111111111';
async function live() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(), last_sign_in_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('t.jwt', true), ''), '{}')::jsonb $$;
    grant usage on schema auth, public to anon, authenticated, service_role; grant execute on all functions in schema auth to anon, authenticated, service_role;`);
  for (const f of FILES.slice(0, 4)) await db.exec(sql(f));
  await db.exec(`insert into auth.users (id, email) values ('${CAM}', 'cam@fuel.test'); insert into app_owners (email) values ('cam@fuel.test');`);
  await db.exec(sql('hardening.sql'));
  const q = async (s, p) => (await db.query(s, p)).rows, user = async (email) => (await q('insert into auth.users (email) values ($1) returning id, email', [email]))[0];
  /** one call as a signed-in person, or signed out: its answer, or 'refused: why' */
  const as = async (u, call, p) => { await db.exec(`select set_config('t.uid', '${u?.id || ''}', false), set_config('t.jwt', '${u ? JSON.stringify({ email: u.email }) : ''}', false); set role ${u ? 'authenticated' : 'anon'}`); try { return (await q(`select ${call} as j`, p))[0].j; } catch (e) { return 'refused: ' + e.message; } finally { await db.exec('reset role'); } };
  return { db, q, user, as, cam: { id: CAM, email: 'cam@fuel.test' } };
}
const no = (x) => /^refused: not allowed/.test(x);

// ---- 1. only the owner's own account is the owner
{ const w = await live(); expect('the owner gets in', !!(await w.as(w.cam, 'owner_stats()'))?.users);
  await w.db.exec(`update auth.users set email = 'new@fuel.test' where id = '${CAM}'`); const other = await w.user('cam@fuel.test');
  expect('the old email on another account does not open owner_stats', no(await w.as(other, 'owner_stats()')), await w.as(other, 'owner_stats()'));
  expect('nor owner_growth', no(await w.as(other, 'owner_growth(30)')));
  expect('an ordinary person is refused', no(await w.as(await w.user('someone@fuel.test'), 'owner_stats()')));
  expect('signed out is refused', /^refused/.test(await w.as(null, 'owner_stats()'))); }
{ const w = await live(), sq = await w.user('you@example.com'); await w.db.exec(sql('owner-dashboard.sql')); await w.db.exec(sql('hardening.sql'));
  expect('running owner-dashboard.sql again, as it is in the repo, adds no owner', (await w.q('select email from app_owners')).length === 1, await w.q('select * from app_owners'));
  expect('so whoever signs up with the example email gets nothing', no(await w.as(sq, 'owner_stats()')) && no(await w.as(sq, 'owner_growth(30)')));
  expect('and the owner is still in', !!(await w.as(w.cam, 'owner_stats()'))?.users); }

// ---- 2. any file, run again on its own, leaves the newer functions alone
for (const f of FILES.slice(1)) { const w = await live(), defs = () => w.q(`select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace order by 1`); const before = await defs(); await w.db.exec(sql(f)); const after = await defs();
  expect(f + ' again changes no function', JSON.stringify(before) === JSON.stringify(after), after.filter((a, i) => a.prosrc !== before[i]?.prosrc).map((a) => a.proname)); }
{ const w = await live(); await w.db.exec(sql('growth.sql'));
  await w.db.exec(`insert into events (anon, step) select 'flood-' || lpad(g::text, 8, '0'), 'visit' from generate_series(1, 6000) g`); await w.as(null, `track('device-bbbb-0002', 'open')`);
  expect('the step counter still has its ceiling', (await w.q(`select 1 from events where anon = 'device-bbbb-0002'`)).length === 0);
  await w.db.exec(`insert into ref_codes (code, kind, owner_anon) select 'AAA' || lpad(g::text, 5, '0'), 'mate', 'phone-' || g from generate_series(1, 1000) g`); expect('and so do mate codes', (await w.as(null, `make_mate_code('device-cccc-0003')`)).ok === false);
  expect('a creator\'s free code still cannot be guessed', /^FREE-JO10-[A-Z0-9]{6}$/.test((await w.as(w.cam, `owner_add_creator('Jo', '@jo', 'jo@fuel.test', 'JO10')`)).promo)); }

// ---- 3. what one phone saves cannot break the owner page
{ const w = await live(); let n = 0;
  for (const x of ['"not a date"', '"soon"', '"+300000-01-01T00:00:00.000Z"', '"2026-02-31T10:00:00.000Z"', '"infinity"', '20261228', '{"a":1}', '""', 'null', '"2026-12-20T10:00:00.000Z"']) { const u = await w.user(`p${n++}@fuel.test`); await w.db.query(`insert into user_state (user_id, data, updated_at) values ($1, $2, '2026-01-01')`, [u.id, `{"meta":{"lastOpen":${x}}}`]); }
  const s = await w.as(w.cam, 'owner_stats()'); expect('odd dates are left out, not fatal', s?.users?.total === 11, s);
  expect('a real one still counts', !!s?.recent && s.recent.filter((r) => /^2026-12-20/.test(r.last_active)).length === 1, s?.recent?.map((r) => r.last_active)); }

// ---- 4. bring 3 mates: a mate is somebody with an account, not a phone id that anybody can make up
{ const w = await live(), me = await w.user('me@fuel.test'), m = await w.as(null, `make_mate_code('my-own-phone')`), claim = (u) => w.as(u, 'claim_mates($1, $2)', [m.code, m.secret]), seen = async () => (await w.as(null, 'mate_status($1, $2)', [m.code, m.secret])).planned;
  for (let i = 0; i < 5; i++) await w.as(null, `track('made-up-id-${i}', 'planned', null, $1)`, [m.code]);
  expect('made-up phone ids do not count', await seen() === 0 && (await claim(me)).ok === false, await seen());
  const mate = async (i, first) => { const u = await w.user(`mate${i}@fuel.test`), plan = () => w.as(null, `track('mate-phone-${i}', 'planned', null, $1)`, [m.code]); if (first) await plan(); await w.as(u, `set_referral($1, null, 'mate-phone-${i}')`, [m.code]); if (!first) await plan(); };
  await mate(1, true); expect('a mate who planned first and made an account later counts', await seen() === 1, await seen());
  await mate(2, false); expect('and one who made the account first', await seen() === 2, await seen());
  const same = await w.user('again@fuel.test'); await w.as(same, `set_referral($1, null, 'mate-phone-2')`, [m.code]); expect('two accounts on one phone are one mate', await seen() === 2, await seen());
  await mate(3, true); expect('three open it', await seen() === 3 && (await claim(me)).plan === 'mates');
  expect('asking twice is fine', (await claim(me)).ok === true); const pal = await w.user('pal@fuel.test'); expect('one code opens one account', (await claim(pal)).ok === false && !(await w.q('select 1 from entitlements where user_id = $1', [pal.id])).length); }
{ const w = await live(), me = await w.user('me@fuel.test'); // somebody part-way there on the day the rule comes in
  await w.db.exec(`alter table events drop column if exists early`); const m = await w.as(null, `make_mate_code('my-own-phone')`); await w.db.exec(`insert into events (anon, step, code) values ('old-mate-1', 'planned', '${m.code}'), ('old-mate-2', 'planned', '${m.code}')`);
  for (let i = 0; i < 2; i++) await w.db.exec(sql('growth.sql')); await w.db.exec(`insert into events (anon, step, code) values ('new-id-1', 'planned', '${m.code}')`); await w.db.exec(sql('growth.sql'));
  const st = await w.as(null, 'mate_status($1, $2)', [m.code, m.secret]); expect('mates counted before the rule still count, later ids do not', st.planned === 2, st); }
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
