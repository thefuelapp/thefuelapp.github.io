// Tests supabase/getting-started.sql on a real Postgres (PGlite), run the way growth.test.mjs is. Expect: '0 failed'.
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
import fs from 'fs';
const db = new PGlite(), sql = fs.readFileSync(new URL('../getting-started.sql', import.meta.url), 'utf8');
// Supabase hands every new table and function in public to the app's roles. The file has to take that back.
await db.exec(`create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;`);
await db.exec(sql); await db.exec(sql);
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const rows = async (q, p) => (await db.query(q, p)).rows, fails = async (q) => { try { await db.query(q); return false; } catch { return true; } };

await db.exec('set role anon');
for (const q of ['select * from start_events', `insert into start_events values ('phone-0001', 'start', 'on')`, 'delete from start_events', 'select * from getting_started_report()', 'select getting_started_verdict()']) expect('closed to the app: ' + q, await fails(q));
await db.query(`select track_start('phone-0001', 'on', 'start')`); await db.query(`select track_start('phone-0001', 'off', 'start')`);
for (const [a, r, s] of [['x', 'on', 'start'], ['phone-0002', 'maybe', 'start'], ['phone-0002', 'on', 'visit'], [null, null, null]]) await db.query('select track_start($1, $2, $3)', [a, r, s]);
await db.exec('reset role');
expect('one row per phone per step, first half kept, nonsense dropped', JSON.stringify(await rows('select anon, step, arm from start_events')) === '[{"anon":"phone-0001","step":"start","arm":"on"}]', await rows('select * from start_events'));
expect('nobody yet: both lines, no division by zero', (await rows('select * from getting_started_report()')).every((r) => Number(r.people) === 0 && r.day_2_percent === null), await rows('select * from getting_started_report()'));
expect('too early', /^Too early to say: 0 people with the list and 0 without/.test((await rows('select getting_started_verdict() v'))[0].v));

const fill = async (arm, n, back, when = '5 days') => db.exec(`
  insert into start_events select '${arm}-${when.replace(' ', '')}-' || lpad(i::text, 6, '0'), 'start', '${arm}', now() - interval '${when}' from generate_series(1, ${n}) i;
  insert into start_events select '${arm}-${when.replace(' ', '')}-' || lpad(i::text, 6, '0'), 'day2', '${arm}', now() - interval '${when}' + interval '20 hours' from generate_series(1, ${back}) i;`);
const verdict = async () => (await rows('select getting_started_verdict() v'))[0].v, line = async (l) => (await rows(`select * from getting_started_report() where list = $1`, [l]))[0];
await fill('on', 600, 210); await fill('off', 600, 120); await fill('on', 50, 50, '1 day'); // the 50 are still inside their day 2
await db.exec(`insert into start_events values ('on-5days-000600', 'day2', 'on', now()), ('on-5days-000001', 'plan', 'on', now()), ('stranger-01', 'day2', 'on', now())`); // a wiped phone, a step, a phone with no start
let r = await line('With the list'); expect('report, with', [r.people, r.came_back_day_2, r.day_2_percent, r.planned].map(Number).join() === '600,210,35,1', r);
r = await line('Without it'); expect('report, without', [r.people, r.came_back_day_2, r.day_2_percent].map(Number).join() === '600,120,20', r);
let v = await verdict(); expect('better', /^35\.0% .*600 people.* 20\.0% .*: \+15\.0 points, somewhere between \+10\.0 and \+20\.0\. The list brings more people back\.$/.test(v), v);
await db.exec(`delete from start_events`); await fill('on', 400, 100); await fill('off', 400, 92); v = await verdict(); expect('chance', /\+2\.0 points, somewhere between -3\.\d and \+7\.\d\. That could still be chance/.test(v), v);
await db.exec(`delete from start_events`); await fill('on', 600, 60); await fill('off', 600, 120); v = await verdict(); expect('worse', /-10\.0 points.*fewer people back/.test(v), v);
expect('from a date', Number((await rows(`select people from getting_started_report(now() - interval '3 days') where list = 'Without it'`))[0].people) === 0);
await db.exec(`delete from start_events; insert into start_events select 'flood-' || lpad(i::text, 6, '0'), 'start', 'on' from generate_series(1, 6000) i`);
expect('past the ceiling it refuses out loud, so a phone tries again', await fails(`select track_start('phone-0009', 'on', 'start')`)); expect('a step already counted is still fine', !(await fails(`select track_start('flood-000001', 'on', 'start')`)));
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
