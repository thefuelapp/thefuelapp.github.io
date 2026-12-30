// supabase/schema.sql can be run again, on its own, on a project that already has everything: it only adds what is missing.
// Run:  PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/schema.test.mjs
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
import fs from 'fs';
const sql = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), db = new PGlite(), q = async (s) => (await db.query(s)).rows;
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;`);
const again = async (name) => { try { await db.exec(sql('schema.sql')); expect(name, true); } catch (e) { expect(name, false, e.message); } };
const now = async () => JSON.stringify([await q(`select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace order by 1`), await q(`select tablename, policyname, cmd, qual, with_check from pg_policies order by 1, 2`), await q('select * from promo_codes order by code'), await q('select * from entitlements')]);

await again('the first run'); expect('three rules on the saved plan and one on access', (await q('select 1 from pg_policies')).length === 4); expect('two example codes', (await q('select 1 from promo_codes')).length === 2);
let was = await now(); await again('a second run straight after'); expect('changes nothing', was === await now());
// a project in use: every later file is in, the examples are gone, there is a real code and somebody with access
for (const f of ['owner-dashboard.sql', 'growth.sql', 'growth-2.sql', 'hardening.sql']) await db.exec(sql(f));
await db.exec(`delete from promo_codes; insert into promo_codes (code, plan, uses) values ('A-REAL-ONE', 'founder', 1); insert into auth.users (email) values ('a@example.com'); insert into entitlements (user_id, plan) select id, 'founder' from auth.users`);
was = await now(); await again('a run on a project in use'); expect('changes nothing there either', was === await now(), await q('select code from promo_codes'));
await db.exec('delete from promo_codes'); await again('a run with no codes left'); expect('the example codes do not come back', (await q('select 1 from promo_codes')).length === 0);
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
