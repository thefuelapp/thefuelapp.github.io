// Tests supabase/community.sql on a real Postgres (PGlite, in Node): the word filter, posting, blocking, reporting, moderation, the January Challenge. No live calls.
// Run:  mkdir -p /tmp/pg && (cd /tmp/pg && npm i @electric-sql/pglite@0.3) && PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/community.test.mjs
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
for (const f of ['schema.sql', 'owner-dashboard.sql', 'growth.sql', 'growth-2.sql', 'hardening.sql', 'prices.sql', 'shared-plans.sql', 'community.sql', 'community.sql']) await db.exec(fs.readFileSync(R + f, 'utf8')); // twice: it must be safe to run again
const [CAM, SAM, JO, ALI, BEA, KIT] = ['1', '2', '3', '4', '5', '6'].map((n) => `${n.repeat(8)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(12)}`);
const PEOPLE = { cam: CAM, sam: SAM, jo: JO, ali: ALI, bea: BEA, kit: KIT };
await db.exec(Object.entries(PEOPLE).map(([n, id]) => `insert into auth.users (id, email) values ('${id}', '${n}@example.com');`).join('') + `insert into app_owners (email, user_id) values ('cam@example.com', '${CAM}') on conflict (email) do update set user_id = excluded.user_id;
  create or replace function public.fuel_today() returns date language sql stable as $$ select coalesce(nullif(current_setting('t.today', true), ''), '2027-01-13')::date $$;`); // the calendar, so January can be tested in any month
const as = async (n) => { await db.exec(`reset role; select set_config('t.uid', '${PEOPLE[n] || ''}', false), set_config('t.jwt', '${PEOPLE[n] ? JSON.stringify({ email: n + '@example.com' }) : ''}', false); set role ${n === 'postgres' ? 'postgres' : n === 'anon' ? 'anon' : 'authenticated'};`); };
const day = (d) => db.exec(`select set_config('t.today', '${d}', false)`);
const j = async (sql, p) => (await q(sql, p))[0].j, sudo = async (sql, p) => { await as('postgres'); return q(sql, p); };
const refused = async (sql) => { try { await q(sql); return false; } catch (e) { return /not allowed|permission denied/.test(e.message); } };
let ok = 0, bad = 0; const expect = (name, cond, got) => { if (cond) ok++; else { bad++; console.log('FAIL', name, JSON.stringify(got)); } };
const join = async (n, name = n[0].toUpperCase() + n.slice(1), v = 1) => { await as(n); return j('select community_join($1, $2) as j', [name, v]); };
const post = async (n, body = null, weeks = 3) => { await as(n); return j(`select community_post('streak', $1, null, $2) as j`, [body, weeks]); };
const feed = async (n, before = null, limit = 20) => { await as(n); return j('select community_feed($1, $2) as j', [before, limit]); };
const ids = async (n) => (await feed(n)).posts.map((p) => +p.id), board = async (n) => { await as(n); return j('select challenge_leaderboard() as j'); };
const report = async (n, id, user = null, reason = 'offensive') => { await as(n); return j('select community_report($1, $2, $3, $4) as j', [id, user, reason, 'a note']); };
const mod = async (n, a, id = null, user = null) => { await as(n); return j('select owner_moderate($1, $2, $3) as j', [a, id, user]); };

// ---------- the door ----------
const TABLES = ['community_profiles', 'community_posts', 'community_likes', 'community_blocks', 'community_reports', 'challenge_entries', 'blocked_terms'];
for (const who of ['anon', 'sam']) { await as(who); for (const t of TABLES) expect(`${who} cannot read ${t}`, await refused(`select * from ${t}`)); }
expect('row security is on everywhere', (await sudo(`select count(*)::int n from pg_class where relrowsecurity and relname = any($1)`, [TABLES]))[0].n === TABLES.length);
expect('and there are no policies', (await sudo(`select count(*)::int n from pg_policies where tablename = any($1)`, [TABLES]))[0].n === 0);
await as('anon'); expect('signed out: only "is it installed?"', JSON.stringify(await j('select community_me() as j')).includes('"profile":null'));
for (const f of ['community_feed()', `community_post('streak', null, null, 1)`, `community_join('Bob', 1)`, 'community_like(1, true)', `community_report(1, null, 'spam')`, `community_block('${SAM}', true)`, 'community_blocked_list()', 'community_delete_post(1)', 'challenge_join()', `challenge_update('jan-2027', 1, 1, 1)`, 'challenge_leaderboard()', 'owner_reports()', `owner_moderate('ban_user', null, '${SAM}')`]) expect('signed out cannot call ' + f, await refused(`select ${f}`));
await as('sam'); for (const f of [`fuel_text_ok('x')`, `community_can_see('${SAM}', '${JO}')`, `community_gate('${SAM}')`]) expect('the helpers are private: ' + f, await refused(`select ${f}`));

// ---------- words ----------
await as('postgres'); const fine = async (t) => (await q('select fuel_text_ok($1) as ok', [t]))[0].ok;
for (const t of ['fuck this', 'FUCK', 'f.u.c.k', 'f u c k', 'fuuuuck', 'f\u00fcck', 'sh1t', '5h1t', '$hit', 'you are a tw@t', 'b1tch', 'what a c*unt', 'absolute wankers', 'n1gger', 'paki', 'f\u200buck', '\uff46\uff55\uff43\uff4b', 'motherfucker',
  'go to https://x.y', 'www.spam', 'buy at spam.com', 'spam.co.uk/deal', 'cheap.io now', 'spam dot com', 'spam (dot) com', 'me@example.com', 'me at (at) example.org', 'call 07123456789', '+44 7123 456 789', '07123 456 789', 'aaaaaaaaaah', '!!!!!!!!!!']) expect('refused: ' + t, !(await fine(t)));
for (const t of [null, '', 'Cumin, cocktail sausages and shiitake', 'Off to Scunthorpe, then Essex', 'Grape, peacock, class, assess, pass the butter', '21 meals, 2,574 kcal, 175g protein, £37.96', 'Week 5 of 5. No takeaways!!!', 'Cooked it all on Sunday.Done', 'My 3rd week in a row, 100% locked in', 'Snigger at my 30 day streak', 'Dr. Pepper pulled pork', 'Batch cook 1000g rice', 'Cook. App opened. Co-op run', 'caf\u00e9 au lait', 'Meals at 12.30 and 18.45', 'From 28.12.2026 to 03.01.2027', 'Shopping: 100 120 150 200', 'Moroccan couscous, coq au vin', 'I ate a 6 egg omelette']) expect('allowed: ' + t, await fine(t));
for (const t of ['Spicy chicken all week, loved it', 'Spiced rice, mixed spices', 'spicyyy', 'extra-spicy!', 'Chicken was \u00a34.55 at Aldi', '\u00a37.17', '\u00a345.52 this week', 'About 455 kcal each', '2,455 kcal', '717', '71.7kg on Friday', '[{"id": "beef", "qty": 455}]', 'Prick the sweet potatoes all over', 'Then prick each sausage', 'Prick the skins with a fork', 'Spotted dick and custard', 'Cock-a-leekie soup', 'Faggots and mash']) expect('food words and plain numbers are allowed: ' + t, await fine(t));
for (const t of ['spic', 'spics', 'SP1C', 's.p.i.c', 'spic y', 'prick', 'you prick', 'pricks', 'you prick, eat your potatoes', 'Prick the lot of them', 'a55', '4ss', '@55', 'a 5 5', '4 5 5', '455hole', 'you a$$', '5h1t', 't1t', '7its', 'f4g', 'n1gg3r 455', 'dick', 'you faggots', 'cock', '5.h.1.7.3.5', '7.0.5.5.3.r', 'b.4.5.7.4.r.d.5', '4.5.5']) expect('still refused: ' + t, !(await fine(t)));
for (const t of ['kill yourself', 'Go and KILL  yourself', 'k1ll yourself', 'c*nt', 'you C*NTS', 'sh*t', 'b*tch', 'towelhead', 'darkies', 'yids', 'shemale', 'batty boy']) expect('now refused: ' + t, !(await fine(t)));
for (const t of ['Killed it this week', 'Do it yourself curry', 'cnt wait for Sunday', 'Nipping to Aldi', 'Cooked in Lesbos', 'Yiddish bagels', 'Dark chocolate', 'Mac*n cheese', '4*5 minutes', '*really* good', 'Fresh towels']) expect('and the words around them are not: ' + t, await fine(t));
await q(`insert into blocked_terms (term) values ('pineapple')`); expect('the list can be added to', !(await fine('Pineapples on pizza'))); await q(`delete from blocked_terms where term = 'pineapple'`);

// ---------- joining ----------
expect('no posting before the guidelines', (await post('sam')).code === 'guidelines'); await as('sam'); expect('no challenge either', (await j('select challenge_join() as j')).code === 'guidelines');
expect('joining without agreeing is refused', (await join('sam', 'Sam', null)).code === 'guidelines');
for (const n of ['x', 'n'.repeat(25), '1234', 'Shithead shit', 'FU£L team', 'Fuel Support', 'admin', 'sam.com']) expect('name refused: ' + n, (await join('sam', n)).code === 'name');
expect('joining', (await join('sam', '  Sam \u202e  B ')).name === 'Sam B'); const [prof] = await sudo('select * from community_profiles where user_id = $1', [SAM]); expect('which guidelines, and when', prof.guidelines_version === 1 && prof.guidelines_at instanceof Date);
expect('a new name keeps the agreement', (await join('sam', 'Sam', null)).ok && +(await sudo('select guidelines_at g from community_profiles where user_id = $1', [SAM]))[0].g === +prof.guidelines_at);
for (const n of ['jo', 'ali', 'bea', 'kit', 'cam']) await join(n);
await as('sam'); expect('community_me knows them', (await j('select community_me() as j')).profile.name === 'Sam');

// ---------- posting and the feed ----------
const s1 = (await post('sam', 'Three weeks done')).id; expect('a bad word is refused', (await post('sam', 'fuck off')).code === 'text'); expect('a link is refused', (await post('sam', 'see spam.com')).code === 'text');
expect('over 200 characters is refused', (await post('sam', 'ab '.repeat(70))).code === 'text'); expect('a made-up streak is refused', (await post('sam', null, 0)).code === 'streak'); await as('sam');
expect('a budget post needs a shop', (await j(`select community_post('budget') as j`)).code === 'budget'); expect('an unknown kind is refused', !(await j(`select community_post('photo') as j`)).ok);
const xss = '<img src=x onerror=alert(1)>', j1 = (await post('jo', xss)).id; expect('markup is stored as plain text', (await feed('sam')).posts.find((p) => p.id === j1).body === xss);
await as('sam'); const PLAN = { v: 1, portions: { chilli: 7, skyr: 3 }, grid: Array(7).fill({ lunch: 'chilli' }), days: [] }; const share = async (p = PLAN) => (await j(`select share_plan($1, null, 'Sam', 31.4, 160, 2400, 10) as j`, [p])); const pl = await share();
const own = await j(`select community_post('plan', 'My week', $1) as j`, [pl.id]); expect('a plan post', own.ok, own); const seen = (await feed('jo')).posts.find((p) => p.id === own.id);
expect('with the plan\'s numbers and its meals', +seen.plan.week_cost === 31.4 && seen.plan.top.join() === 'chilli,skyr' && seen.name === 'Sam' && seen.mine === false, seen); await as('jo');
expect('but not somebody else\'s plan', (await j(`select community_post('plan', null, $1) as j`, [pl.id])).code === 'plan'); expect('no email or account detail in the feed', !/example\.com|guidelines/.test(JSON.stringify(await feed('jo'))));
await as('sam'); expect('rude words in a shared recipe are refused', !(await share({ ...PLAN, customRecipes: [{ id: 'c_x', name: 'Shit stew' }] })).ok); const hostile = await share({ ...PLAN, portions: { a: 'x', b: { c: 1 }, d: null } }); expect('odd portions do not break the feed', (await j(`select community_post('plan', null, $1) as j`, [hostile.id])).ok && (await feed('ali')).ok);
const rudeName = await sudo(`select get_shared_plan((select id from shared_plans limit 1)) as j`); await as('sam'); const nm = await j(`select share_plan($1, null, 'Shit', 1, 1, 1, 1) as j`, [PLAN]); expect('a rude name on a plan is dropped', rudeName.length === 1 && (await j('select get_shared_plan($1) as j', [nm.id])).display_name === null);
for (let i = 0; i < 2; i++) expect('post ' + (i + 4), (await post('sam', 'number ' + (i + 4))).ok); expect('five a day', (await post('sam', 'number 6')).code === 'limit'); await as('sam'); expect('deleting your own post', (await j('select community_delete_post($1) as j', [s1])).ok); expect('does not buy another', (await post('sam', 'number 6')).code === 'limit');
await as('sam'); expect('nobody deletes someone else\'s', !(await j('select community_delete_post($1) as j', [j1])).ok && (await ids('ali')).includes(+j1)); await as('postgres'); await day('2027-01-14'); expect('a new day, five more', (await post('sam')).ok); 
await as('ali'); const like = (id, on) => j('select community_like($1, $2) as j', [id, on]); expect('locked in', (await like(j1, true)).likes === 1 && (await like(j1, true)).likes === 1); expect('shown as mine', (await feed('ali')).posts.find((p) => p.id === j1).liked === true); await as('ali'); expect('and off again', (await like(j1, false)).likes === 0);
await sudo(`insert into community_posts (user_id, kind, streak_weeks, created_at) select $1, 'streak', 1, now() - (n || ' minutes')::interval from generate_series(100, 144) n`, [BEA]);
const one = await feed('kit'), two = await feed('kit', one.posts.at(-1).created_at), all = new Set([...one.posts, ...two.posts].map((p) => p.id)); expect('20 at a time, newest first, none twice', one.posts.length === 20 && one.more && all.size === 40 && one.posts[0].created_at > one.posts[19].created_at && two.posts[0].created_at < one.posts[19].created_at); expect('the page size is capped', (await feed('kit', null, 9999)).posts.length === 50);
await sudo('delete from community_posts where user_id = $1', [BEA]);

// ---------- block ----------
const a1 = (await post('ali', 'Ali here')).id; await as('sam'); expect('block', (await j('select community_block($1, true) as j', [ALI])).ok); expect('their posts are gone for the blocker', !(await ids('sam')).includes(+a1)); const sams = (await ids('jo')).filter((i) => i !== +a1 && i !== +j1);
expect('and the blocker\'s for them', sams.length > 0 && !(await ids('ali')).some((i) => sams.includes(i))); expect('others still see both', (await ids('jo')).includes(+a1)); await as('ali'); expect('no liking across a block', (await like(sams[0], true)).likes === 0);
await as('sam'); expect('the blocked list', (await j('select community_blocked_list() as j')).users.map((u) => u.name).join() === 'Ali'); await as('ali'); expect('the blocked person is not told', (await j('select community_blocked_list() as j')).users.length === 0); await j('select community_block($1, false) as j', [SAM]); expect('and cannot lift it', !(await ids('ali')).some((i) => sams.includes(i)));
await as('sam'); await j('select community_block($1, false) as j', [ALI]); expect('unblock brings them back', (await ids('sam')).includes(+a1)); await as('sam'); expect('you cannot block yourself', !(await j('select community_block($1, true) as j', [SAM])).ok);

// ---------- report ----------
expect('report', (await report('sam', a1)).ok); expect('gone for the reporter at once', !(await ids('sam')).includes(+a1)); expect('still there for others', (await ids('jo')).includes(+a1)); await report('sam', a1); await report('sam', a1); expect('one person reporting three times is one report', (await ids('jo')).includes(+a1));
expect('a made-up reason is refused', !(await report('jo', a1, null, 'boring')).ok); expect('you cannot report your own post', !(await report('ali', a1)).ok); await report('jo', a1); expect('two reporters: still up', (await ids('kit')).includes(+a1)); await report('bea', a1); expect('three reporters: hidden from everyone', !(await ids('kit')).includes(+a1) && !(await ids('ali')).includes(+a1));
const b1 = (await post('bea', 'Bea here')).id; await report('sam', null, BEA, 'harassment'); expect('reporting a person hides all of them from you', !(await ids('sam')).includes(+b1) && (await ids('jo')).includes(+b1)); await report('jo', null, BEA); await report('ali', null, BEA); expect('three reporters hide the person', !(await ids('kit')).includes(+b1));

// ---------- a reported post whose author deletes it before the owner has looked ----------
const del = async (n, id) => { await as(n); return (await j('select community_delete_post($1) as j', [id])).ok; }, queue = async () => { await as('cam'); return j('select owner_reports() as j'); }, rows = async (id) => +(await sudo('select count(*) n from community_posts where id = $1', [id]))[0].n;
await sudo('update community_profiles set posts_count = 0'); const bad1 = (await post('ali', 'Something nasty')).id, quiet = (await post('ali', 'Nothing wrong')).id; await report('kit', bad1, null, 'harassment'); expect('its author deletes it', await del('ali', bad1)); expect('gone for everyone', !(await ids('ali')).includes(+bad1) && !(await ids('jo')).includes(+bad1));
let kept = (await queue()).open.find((r) => r.post_id === bad1); expect('the report, the words and the person are still in the queue', kept?.people === 1 && kept.body === 'Something nasty' && kept.name === 'Ali' && kept.reasons[0].reason === 'harassment' && kept.deleted === true, kept); expect('it is not listed as one to show again', !(await queue()).hidden.some((h) => h.post_id === bad1));
await del('ali', quiet); expect('a post nobody reported really goes', (await rows(quiet)) === 0); await mod('cam', 'unhide_post', bad1); expect('once the owner has looked it really goes too, and never comes back', (await rows(bad1)) === 0 && !(await ids('jo')).includes(+bad1) && !(await queue()).open.some((r) => r.post_id === bad1));
await sudo('update community_profiles set posts_count = 0'); const bad2 = (await post('kit', 'Nasty again')).id; await report('jo', bad2); await del('kit', bad2); await mod('cam', 'ban_user', null, KIT); expect('banning the person clears it as well', (await rows(bad2)) === 0); await mod('cam', 'unban_user', null, KIT);

// ---------- the owner ----------
for (const who of ['sam', 'anon']) { await as(who); expect(`${who} cannot read the queue`, await refused('select owner_reports()')); expect(`${who} cannot moderate`, await refused(`select owner_moderate('ban_user', null, '${JO}')`)); }
await as('cam'); let Q = await j('select owner_reports() as j'); const row = Q.open.find((r) => r.post_id === a1); expect('the queue has the post, the words and the count', row.people === 3 && row.body === 'Ali here' && row.name === 'Ali' && row.hidden === true && row.reasons[0].note === 'a note', row); expect('and the person', Q.open.some((r) => r.post_id === null && r.user === BEA && r.people === 3), Q.open); expect('hidden posts are listed', Q.hidden.some((h) => h.post_id === a1));
expect('unhide', (await mod('cam', 'unhide_post', a1)).ok && (await ids('kit')).includes(+a1)); await as('cam'); expect('which closes its reports', !(await j('select owner_reports() as j')).open.some((r) => r.post_id === a1)); await mod('cam', 'unban_user', null, BEA); expect('a hidden person can be shown again', (await ids('kit')).includes(+b1));
await mod('cam', 'hide_post', own.id); expect('hiding a plan post hides its link too', !(await ids('jo')).includes(+own.id) && !(await j('select get_shared_plan($1) as j', [pl.id])).ok); await mod('cam', 'unhide_post', own.id); expect('and unhiding brings both back', (await j('select get_shared_plan($1) as j', [pl.id])).ok);
await mod('cam', 'ban_user', null, JO); expect('a banned person cannot post', (await post('jo', 'hi')).code === 'banned'); expect('or rename', (await join('jo', 'Joe')).code === 'banned'); await as('jo'); expect('or join the challenge', (await j('select challenge_join() as j')).code === 'banned'); expect('their posts are gone', !(await ids('kit')).includes(+j1)); await mod('cam', 'unban_user', null, JO); expect('until unbanned', (await ids('kit')).includes(+j1)); expect('an unknown action does nothing', !(await mod('cam', 'delete_everything')).ok);

// ---------- the answer to a post is lost, so it is sent again ----------
const mine = async (n, words) => +(await sudo('select count(*) n from community_posts where user_id = $1 and body = $2', [n, words]))[0].n, used = async (id) => (await sudo('select posts_count c from community_profiles where user_id = $1', [id]))[0].c;
await sudo('update community_profiles set posts_count = 0'); const once = await post('kit', 'Weak signal'), again = await post('kit', 'Weak signal'); expect('sent again, it is the same post', again.ok && again.id === once.id && (await mine(KIT, 'Weak signal')) === 1, again); expect('and one of the five, not two', (await used(KIT)) === 1);
expect('other words are another post', (await post('kit', 'Better signal')).id !== once.id); expect('another number is another post', (await post('kit', 'Weak signal', 4)).id !== once.id); expect('the same words from somebody else are theirs', (await post('jo', 'Weak signal')).id !== once.id);
await sudo("update community_posts set created_at = created_at - interval '11 minutes' where id = $1", [once.id]); expect('the same words later on are a new post', (await post('kit', 'Weak signal')).id !== once.id);
await as('kit'); const cheap = async (spend) => j(`select community_post('budget', 'Cheap week', null, null, $1, 45) as j`, [spend]), w1 = await cheap(31.4); expect('a budget post too', (await cheap(31.4)).id === w1.id);
await sudo('update community_profiles set posts_count = 5 where user_id = $1', [KIT]); await as('kit'); expect('the fifth of the day, sent again, is not refused', (await cheap(31.4)).ok); expect('a sixth still is', (await post('kit', 'One more')).code === 'limit'); await as('kit'); await j('select community_delete_post($1) as j', [w1.id]); await sudo('update community_profiles set posts_count = 0'); await as('kit'); const w2 = await cheap(31.4); expect('deleted and posted again, it is back', w2.ok && w2.id !== w1.id); await sudo('delete from community_posts where user_id = $1', [KIT]); await sudo('update community_profiles set posts_count = 0');

// ---------- the challenge ----------
const enter = async (n, c, s, b) => { await as(n); await j('select challenge_join() as j'); return j(`select challenge_update('jan-2027', $1, $2, $3) as j`, [c, s, b]); };
await enter('jo', 2, 3, 1); await enter('ali', 3, 5, 3); await enter('kit', 2, 3, 1); let B = await board('jo'); expect('ranked by points, level points share a place', B.rows.map((r) => `${r.rank} ${r.name} ${r.points}`).join() === '1 Ali 70,2 Jo 40,2 Kit 40', B.rows); expect('your own place', B.me.rank === 2 && B.me.points === 40 && B.total === 3); expect('names only', !/example/.test(JSON.stringify(B)));
expect('looking without joining', (await board('sam')).me === null); await enter('kit', 99, 999, 99); B = await board('kit'); expect('impossible numbers are cut to what is possible by 14 January', B.me.checkins === 3 && B.me.budget === 3 && B.me.streak === 13, B.me); await enter('kit', -5, -5, 5); expect('and never below nothing', (await board('kit')).me.points === 0);
await as('jo'); await j('select community_block($1, true) as j', [ALI]); expect('blocked people leave each other\'s table', !(await board('jo')).rows.some((r) => r.name === 'Ali') && !(await board('ali')).rows.some((r) => r.name === 'Jo') && (await board('kit')).total === 3); await mod('cam', 'ban_user', null, ALI); expect('banned people leave everyone\'s', (await board('kit')).total === 2);
await as('postgres'); await day('2026-12-30'); expect('early: joining is open', (await (await as('bea'), j('select challenge_join() as j'))).ok); expect('but no points yet', (await j(`select challenge_update('jan-2027', 1, 1, 1) as j`)).code === 'over'); await as('postgres'); await day('2027-02-01');
await as('sam'); expect('after: no joining, no points', (await j('select challenge_join() as j')).code === 'over' && (await enter('kit', 5, 5, 5)).code === 'over'); expect('the final table stays', (await board('kit')).rows.length === 3); await as('bea'); await j('select challenge_leave() as j'); expect('leaving takes you off it', (await board('kit')).rows.length === 2); await as('kit'); expect('a challenge that does not exist', (await j(`select challenge_join('nope') as j`)).code === 'over');

// ---------- deleting an account ----------
await as('jo'); await like(own.id, true); const left = async () => (await sudo(`select (select count(*) from community_profiles where user_id = $1) + (select count(*) from community_posts where user_id = $1) + (select count(*) from community_likes where user_id = $1) + (select count(*) from community_blocks where blocker = $1 or blocked = $1) + (select count(*) from community_reports where reporter = $1 or reported_user = $1) + (select count(*) from challenge_entries where user_id = $1) + (select count(*) from shared_plans where owner_user = $1) as n`, [JO]))[0].n;
expect('there is something to delete', +(await left()) > 4); await as('jo'); expect('delete my account', (await j('select delete_my_account() as j')).ok); expect('nothing of theirs is left', +(await left()) === 0); expect('the feed still works', (await feed('kit')).ok);

console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
