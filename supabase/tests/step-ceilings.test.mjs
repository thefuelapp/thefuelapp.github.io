// A day on which 100,000 people arrive: the step counter and the mate codes keep up, and a step refused at the ceiling is sent again by the real app code.
// Run:  PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/step-ceilings.test.mjs
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
import fs from 'fs';
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;`);
for (const f of ['schema.sql', 'owner-dashboard.sql', 'growth.sql', 'growth-2.sql', 'hardening.sql']) await db.exec(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
// the app's own growth.js, on a pretend phone, talking to this database
const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
globalThis.fetch = async (url, o) => { const a = JSON.parse(o.body), k = Object.keys(a); try { const r = (await q(`select ${url.split('/').pop()}(${k.map((x, i) => `${x} => $${i + 1}`)}) as r`, k.map((x) => a[x])))[0].r; return new Response(r ? JSON.stringify(r) : null, { status: r ? 200 : 204 }); } catch (e) { return new Response(e.message, { status: 400 }); } };
const G = await import('../../app/growth.js'), step = async (s) => { G.track(s); await new Promise((r) => setTimeout(r, 60)); }, counted = async (s) => (await q('select 1 from events where anon = $1 and step = $2', [G.anonId(), s])).length === 1;
const people = (n, at, name) => db.exec(`insert into events (at, anon, step) select now() - interval '${at}', '${name}-' || lpad(g::text, 8, '0'), 'visit' from generate_series(1, ${n}) g`);

await step('checkin'); expect('a check-in is counted', await counted('checkin'));
await people(3000, '20 seconds', 'busy-minute'); await people(60000, '3 hours', 'busy-day');
await step('planned'); expect('3,000 steps this minute and 60,000 today: the next one still counts', await counted('planned'));
await people(3000, '20 seconds', 'flood'); await step('open'); expect('there is still a ceiling', !await counted('open'));
await db.exec(`update events set at = at - interval '5 minutes'`); await step('open'); expect('a step refused then is sent again and counted', await counted('open'));
await db.exec(`select setval('events_id_seq', (select max(id) from events) + 600000)`); await people(1, '10 minutes', 'last-one'); await step('home'); expect('600,000 in a day is the most', !await counted('home'));
await db.exec(`update events set at = at - interval '25 hours'`); await step('home'); expect('and the next day starts again', await counted('home'));
await db.exec(`insert into ref_codes (code, kind, owner_anon, created_at) select 'M' || lpad(g::text, 6, '0'), 'mate', 'phone-' || g, now() - case when g <= 500 then interval '20 seconds' else interval '3 hours' end from generate_series(1, 20000) g`);
expect('500 mate codes this minute and 20,000 today: the next person still gets one', await G.mateCode().then((m) => !!m.code, () => false));
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
