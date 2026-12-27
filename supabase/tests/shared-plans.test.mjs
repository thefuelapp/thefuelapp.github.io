// Tests supabase/shared-plans.sql on a real Postgres (PGlite, in Node). No live calls.
// Run:  mkdir -p /tmp/pg && (cd /tmp/pg && npm i @electric-sql/pglite@0.3) && PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/shared-plans.test.mjs
const ENTRY = process.env.PGLITE || '@electric-sql/pglite';
const { PGlite } = await import(ENTRY);
const { pgcrypto } = await import(process.env.PGLITE ? ENTRY.replace(/index\.js$/, 'contrib/pgcrypto.js') : '@electric-sql/pglite/contrib/pgcrypto');
import fs from 'fs';
const R = new URL('../', import.meta.url).pathname;
const db = new PGlite({ extensions: { pgcrypto } });
const q = async (sql, params) => { try { return (await db.query(sql, params)).rows; } catch (e) { throw new Error(e.message + '\n  in: ' + sql.slice(0, 140)); } };
// Like Supabase: pgcrypto lives in "extensions", and new tables and functions are open to the API roles unless a file says otherwise.
await db.exec(`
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
`);
for (const f of ['schema.sql', 'owner-dashboard.sql', 'growth.sql', 'growth-2.sql', 'hardening.sql', 'prices.sql', 'shared-plans.sql', 'shared-plans.sql']) await db.exec(fs.readFileSync(R + f, 'utf8')); // twice: it must be safe to run again
const SAM = '11111111-1111-1111-1111-111111111111', JO = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users (id, email) values ('${SAM}', 'sam@example.com'), ('${JO}', 'jo@example.com')`);
const as = async (role, uid) => { await db.exec(`reset role; select set_config('t.uid', '${uid || ''}', false); set role ${role};`); };
const j = async (sql, p) => (await q(sql, p))[0].j;
const refused = async (sql) => { try { await q(sql); return false; } catch (e) { return /not allowed|permission denied/.test(e.message); } };
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const day = { breakfast: 'skyr_bowl', lunch: 'chilli', dinner: null };
const PLAN = { v: 1, portions: { skyr_bowl: 7, chilli: 7 }, grid: Array(7).fill(day), days: Array(7).fill(true), cookDay: 6 };
const share = (o = {}) => j('select share_plan($1, $2, $3, $4, $5, $6, $7) as j', [o.payload === undefined ? PLAN : o.payload, o.title ?? null, o.name ?? null, o.cost ?? 31.4, o.protein ?? 160, o.kcal ?? 2400, o.meals ?? 14]);
const get = (id) => j('select get_shared_plan($1) as j', [id]);

await as('anon');
expect('signed out cannot create', await refused(`select share_plan('{}'::jsonb, null, null, 1, 1, 1, 1)`));
expect('anon cannot read the table', await refused('select * from shared_plans'));
expect('an unknown id says not ok, and nothing else', JSON.stringify(await get('nope1234')) === '{"ok":false}');
expect('a null id says not ok', (await get(null)).ok === false);

await as('authenticated', SAM);
const made = await share({ name: 'Sam', title: 'Bulk week' });
expect('sharing gives an id the link accepts', made.ok && /^[A-Za-z0-9]{7,10}$/.test(made.id), made);
expect('an account cannot read or write the table directly', await refused('select * from shared_plans') && await refused(`insert into shared_plans (id, payload) values ('abcdefgh', '{}')`) && await refused('delete from shared_plans'));
expect('the label helper is not callable', await refused(`select fuel_plan_label('x', 5)`));

await as('anon');
const seen = await get(made.id);
expect('anon reads it back through the function', seen.ok && seen.display_name === 'Sam' && seen.title === 'Bulk week' && +seen.week_cost === 31.4 && seen.meals === 14 && seen.payload.portions.chilli === 7 && seen.payload.grid.length === 7 && seen.payload.grid[6].lunch === 'chilli', seen);
expect('it never says whose account it is', !JSON.stringify(seen).includes(SAM) && !('owner_user' in seen) && !/example\.com/.test(JSON.stringify(seen)), Object.keys(seen));
await q('select note_plan_import($1)', [made.id]); await as('postgres');
expect('an import is counted', (await q('select imports from shared_plans where id = $1', [made.id]))[0].imports === 1);

await as('authenticated', SAM);
expect('a pantry in the payload is refused', !(await share({ payload: { ...PLAN, pantry: { rice: true } } })).ok);
for (const k of ['weights', 'spendLog', 'email', 'settings']) expect(`"${k}" in the payload is refused`, !(await share({ payload: { ...PLAN, [k]: 1 } })).ok);
expect('not a plan: a list', !(await share({ payload: [] })).ok); expect('not a plan: no grid', !(await share({ payload: { v: 1, portions: {} } })).ok);
expect('not a plan: portions is text', !(await share({ payload: { ...PLAN, portions: 'x' } })).ok); expect('no meals is refused', !(await share({ meals: 0 })).ok);
expect('over 20 KB is refused', (await share({ payload: { ...PLAN, customRecipes: ['x'.repeat(20000)] } })).error === 'Plan too big.');
expect('just under 20 KB is fine', (await share({ payload: { ...PLAN, customRecipes: ['x'.repeat(18000)] } })).ok);
const linky = await share({ title: 'Look at https://spam.example/x now', name: 'visit spam.com' }); const l = await get(linky.id);
expect('links are stripped from the title and name', l.title === 'Look at now' && l.display_name === 'visit', l);
const long = await get((await share({ title: 'T'.repeat(200), name: 'N'.repeat(80) })).id);
expect('long labels are cut, not refused', long.title.length === 60 && long.display_name.length === 24);
const tag = await get((await share({ name: '<img src=x onerror=1>' })).id); expect('markup is stored as plain text, for the app to escape', tag.display_name.startsWith('<img'), tag.display_name);

await as('postgres'); await q('update shared_plans set hidden = true where id = $1', [made.id]); await as('anon');
expect('a hidden plan reads as gone', JSON.stringify(await get(made.id)) === '{"ok":false}');

await as('postgres'); await q('delete from shared_plans'); await as('authenticated', SAM);
let n = 0; for (let i = 0; i < 20; i++) if ((await share()).ok) n++;
const over = await share(); expect('20 a day, then no more', n === 20 && !over.ok && /Too many/.test(over.error), { n, over });
await as('authenticated', JO); const jo = await share(); expect('the cap is per person', jo.ok);
await as('postgres'); await q(`update shared_plans set created_at = now() - interval '25 hours' where owner_user = $1`, [SAM]); await as('authenticated', SAM);
expect('and it lifts after a day', (await share()).ok);
expect('deleting the account answers ok', (await j('select delete_my_account() as j')).ok);
await as('postgres');
expect('deleting the owner deletes their plans, and only theirs', (await q('select count(*)::int n from shared_plans where owner_user = $1', [SAM]))[0].n === 0 && (await q('select id from shared_plans')).map((r) => r.id).join() === jo.id);

console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
