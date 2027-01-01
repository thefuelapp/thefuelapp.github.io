// Tests supabase/prices.sql on a real Postgres (PGlite, in Node), and the refresh job's writes against it. No live calls.
// Run:  mkdir -p /tmp/pg && (cd /tmp/pg && npm i @electric-sql/pglite@0.3) && PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/prices.test.mjs
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
import fs from 'fs';
const R = new URL('../', import.meta.url).pathname;
const db = new PGlite();
const q = async (sql, params) => { try { return (await db.query(sql, params)).rows; } catch (e) { throw new Error(e.message + '\n  in: ' + sql.slice(0, 140)); } };
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('t.jwt', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
`);
for (const f of ['schema.sql', 'owner-dashboard.sql', 'growth.sql', 'growth-2.sql']) await db.exec(fs.readFileSync(R + f, 'utf8'));
const CAM = '11111111-1111-1111-1111-111111111111', USER = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users (id, email) values ('${CAM}', 'cam@example.com'), ('${USER}', 'user@example.com');
  insert into app_owners (email) values ('cam@example.com') on conflict do nothing;`);
await db.exec(fs.readFileSync(R + 'hardening.sql', 'utf8'));
for (let i = 0; i < 2; i++) await db.exec(fs.readFileSync(R + 'prices.sql', 'utf8')); // twice: it must be safe to run again
const as = async (role, uid, email) => { await db.exec(`reset role; select set_config('t.uid', '${uid || ''}', false), set_config('t.jwt', '${email ? JSON.stringify({ email }) : ''}', false); set role ${role};`); };
const j = async (sql, p) => (await q(sql, p))[0].j;
const refused = async (sql) => { try { await q(sql); return false; } catch (e) { return /not allowed|permission denied/.test(e.message); } };
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const DEV = 'device-aaaa-1', report = (id = 'penne', shop = 'aldi', price = 0.5, anon = DEV) => j(`select report_price($1, $2, 'Penne 500g', $3, $4) as j`, [id, shop, price, anon]);

await as('service_role');
await q(`insert into ingredient_prices (ingredient_id, shop, pack_name, size, price, checked_at, status, prev_price) values
  ('penne', 'aldi', 'Penne 500g', 500, 0.45, '2026-12-22', 'live', 0.41), ('penne', 'aldi', 'Penne 500g', 500, 0.89, '2026-12-29', 'pending', 0.45),
  ('penne', 'mands', 'M&S Penne 500g', 500, 1.1, '2026-12-29', 'pending', null), ('rice', 'aldi', 'Rice 1kg', 1000, 9, '2026-12-22', 'rejected', 1)`);

await as('anon');
const live = await j(`select fuel_prices() as j`);
expect('anon reads live prices only', live.ok && live.rows.length === 1 && live.rows[0].price === 0.45, live);
expect('a row has the shape the app reads', JSON.stringify(Object.keys(live.rows[0]).sort()) === '["approved","checked","id","pack","price","shop","size"]' && live.rows[0].checked === '2026-12-22', live.rows[0]);
for (const t of ['ingredient_prices', 'price_reports', 'price_refresh_runs']) expect('anon cannot read ' + t, await refused(`select * from ${t}`));
expect('anon cannot write prices', await refused(`insert into ingredient_prices (ingredient_id, shop, pack_name, size, price, checked_at) values ('x','aldi','x',1,1,now())`));
expect('anon can report', (await report()).ok === true);
expect('a bad shop is refused', (await report('penne', 'spar')).ok === false);
expect('a bad id is refused', (await report('<b>x</b>')).ok === false);
expect('no price is refused', (await report('penne', 'aldi', null)).ok === false);
expect('a silly price is refused', (await report('penne', 'aldi', 5000)).ok === false);
expect('a report with no device id is refused', (await report('penne', 'aldi', 1, null)).ok === false);
for (let i = 1; i < 20; i++) await report();
expect('21st report in a day is refused', /plenty/.test((await report()).error || ''));
expect('another device can still report', (await report('penne', 'lidl', 1, 'device-bbbb-2')).ok === true);
for (const f of [`select owner_price_queue()`, `select owner_price_decide('report','1',true)`]) expect('anon: ' + f, await refused(f));

await as('authenticated', USER, 'user@example.com');
expect('a signed-in account has its own limit', (await report()).ok === true);
for (let i = 1; i < 20; i++) await report('penne', 'aldi', 1, 'new-device-' + i);
expect('changing device id does not get an account more', (await report('penne', 'aldi', 1, 'new-device-99')).ok === false);
for (const t of ['ingredient_prices', 'price_reports']) expect('users cannot read ' + t, await refused(`select * from ${t}`));
for (const f of [`select owner_price_queue()`, `select owner_price_decide('report','1',true)`]) expect('not the owner: ' + f, await refused(f));

await as('authenticated', CAM, 'cam@example.com');
const queue = await j(`select owner_price_queue() as j`);
expect('the owner sees what is waiting', queue.pending.length === 2 && queue.reports.length === 41, [queue.pending.length, queue.reports.length]);
expect('reports do not show who sent them', !('anon' in queue.reports[0]) && !('user_id' in queue.reports[0]), queue.reports[0]);
const decide = (accept, id, shop, pack) => j(`select owner_price_decide('pending', null, $1, $2, $3, $4) as j`, [accept, id, shop, pack]);
expect('approve replaces the live price', (await decide(true, 'penne', 'aldi', 'Penne 500g')).ok === true);
expect('reject', (await decide(false, 'penne', 'mands', 'M&S Penne 500g')).ok === true);
expect('deciding twice says so', (await decide(true, 'penne', 'aldi', 'Penne 500g')).ok === false);
expect('dismiss a report', (await j(`select owner_price_decide('report', $1, false) as j`, [String(queue.reports[0].id)])).ok === true);
const after = (await j(`select fuel_prices() as j`)).rows;
expect('one live row, at the approved price', after.length === 1 && after[0].price === 0.89, after);
expect('and marked as approved', after[0]?.approved === 0.89, after);
await db.exec(`reset role`);
await db.exec(`insert into ingredient_prices (ingredient_id, shop, pack_name, size, price, checked_at, source, status, prev_price) values ('penne', 'aldi', 'Penne 500g', 500, 0.92, '2027-01-05', 'auto', 'live', 0.89), ('rice', 'aldi', 'Rice 2kg', 2000, 3, '2027-01-05', 'auto', 'live', 2.9)
  on conflict (ingredient_id, shop, pack_name, status) do update set size = excluded.size, price = excluded.price, checked_at = excluded.checked_at, source = excluded.source, prev_price = excluded.prev_price`);
await as('authenticated', CAM, 'cam@example.com');
const next = (await j(`select fuel_prices() as j`)).rows, by = (id) => next.find((r) => r.id === id);
expect('the weekly job keeps the approval beside its new price', by('penne')?.price === 0.92 && by('penne')?.approved === 0.89, next);
expect('a price nobody looked at is not marked approved', by('rice')?.price === 3 && by('rice')?.approved === null, next);
expect('the dismissed report has gone', (await j(`select owner_price_queue() as j`)).reports.length === 40);

// half price for a week: the odd price waited, the ordinary one has come back since
await db.exec(`reset role; insert into ingredient_prices (ingredient_id, shop, pack_name, size, price, checked_at, status, prev_price) values ('oats', 'asda', 'Oats 1kg', 1000, 1.5, '2027-01-05', 'pending', 3), ('oats', 'asda', 'Oats 1kg', 1000, 3, '2026-12-29', 'live', 3)`);
await as('authenticated', CAM, 'cam@example.com'); const waiting = async () => (await j(`select owner_price_queue() as j`)).pending.filter((p) => p.ingredient_id === 'oats').length, oats = async () => (await j(`select fuel_prices() as j`)).rows.find((r) => r.id === 'oats').price;
expect('a waiting price newer than the live one is shown', await waiting() === 1);
await db.exec(`reset role; update ingredient_prices set checked_at = '2027-01-12' where ingredient_id = 'oats' and status = 'live'`); await as('authenticated', CAM, 'cam@example.com');
expect('once a newer price has gone in, it is not', await waiting() === 0, await waiting());
const late = await decide(true, 'oats', 'asda', 'Oats 1kg'); expect('approving it from a page left open says why not', late.ok === false && /newer price/.test(late.error || ''), late); expect('and the newer price stays', await oats() === 3, await oats());
await db.exec(`reset role; update ingredient_prices set price = 4, checked_at = '2027-01-19' where ingredient_id = 'oats' and status = 'pending'`); await as('authenticated', CAM, 'cam@example.com');
expect('the next odd price waits as usual', await waiting() === 1 && (await decide(true, 'oats', 'asda', 'Oats 1kg')).ok === true && await oats() === 4, await oats());

console.log(`${ok} passed, ${bad} failed`); if (bad) process.exit(1);
