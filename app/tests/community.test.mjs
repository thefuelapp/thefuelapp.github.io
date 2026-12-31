import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { CHALLENGE, GUIDELINES, REASONS, phase, challengeStats, points, lastShop, ago, notInstalled, postHtml, rowHtml, wantsChallenge, lockIn } from '../community.js';
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), sql = read('../../supabase/community.sql'), app = read('../app.js');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const h = { esc, ic: () => '', now: Date.parse('2027-01-13T12:00:00Z'), recipe: (id) => (id === 'chilli' ? { id } : null), photo: () => '<pic>' };
const post = (o) => ({ id: 7, kind: 'streak', name: 'Sam', body: null, streak_weeks: 3, likes: 2, liked: false, mine: false, author: 'u1', created_at: '2027-01-13T10:00:00+00:00', ...o });
const EVIL = '<img src=x onerror=alert(1)>';

test('the challenge runs 1 to 31 January, the table stays 7 days, then nothing', () => { assert.deepEqual(['2026-12-31', '2027-01-01', '2027-01-31', '2027-02-01', '2027-02-07', '2027-02-08'].map((d) => phase(d)), ['before', 'on', 'on', 'final', 'final', 'over']); });
test('only ?challenge=january opens the sign-up, and the website passes it on with the creator and code', () => {
  for (const q of ['?challenge=january', '?r=tiktok&challenge=January']) assert.ok(wantsChallenge(q)); for (const q of ['', '?challenge=', '?challenge=february', '?plan=january']) assert.ok(!wantsChallenge(q));
  const js = read('../../index.html').match(/<script>(\/\* a shared week[\s\S]*?)<\/script>/)[1], go = (search) => { let to = null; new Function('location', js)({ search, replace: (u) => { to = u; } }); return to; };
  assert.equal(go('?challenge=january'), '/app/?challenge=january'); assert.equal(go('?r=tiktok&c=SAM&challenge=january&x=1'), '/app/?challenge=january&r=tiktok&c=SAM'); assert.equal(go('?plan=Ab3dEf7h&r=x'), '/app/?plan=Ab3dEf7h&r=x'); for (const q of ['', '?r=tiktok', '?challenge=other']) assert.equal(go(q), null); });
/** Lock-In with a pretend server: what is on Home, and every call made */
async function lock({ today = '2026-12-29', user = { id: 'u1' }, joined = false, guidelines = 1, me, kept = {}, wait = () => {}, button = null, first = (L) => L.refresh() } = {}) {
  const calls = [], cls = new Set(); let sheet = null; globalThis.document = { body: { classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c) } }, querySelector: () => button }; globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } };
  const board = () => ({ ok: true, today, total: 12, rows: [], me: joined ? { rank: 3, name: 'Sam', points: 25, checkins: 2, streak: 1, budget: 0, me: true } : null });
  const server = { community_me: () => (me === undefined ? { ok: true, today, joined, profile: user && { name: 'Sam', guidelines } } : me), community_feed: () => ({ ok: true, posts: [] }), challenge_leaderboard: board, challenge_update: () => ({ ok: true }), challenge_join: () => { joined = true; return { ok: true }; }, community_join: (a) => ({ ok: true, name: a.p_display_name }) };
  const x = { S: { tab: 'home', settings: {}, checkins: {} }, esc, ic: () => '', cloud: { user, status: 'ready', client: { rpc: async (fn, a) => { calls.push(fn); const data = server[fn](a); await wait(fn, calls, data); return data === null ? { data, error: { code: 'PGRST202' } } : { data }; } } }, openSheet: (t) => { sheet = t; }, closeSheet: () => { sheet = null; }, sheetOpen: () => sheet !== null, accountSheet: () => { sheet = 'ACCOUNT'; }, toast() {}, haptic() {}, render() {}, save() {}, leave() {}, locked: () => false, streak: () => 0, today: () => today, recipe: () => null, photo: () => '' };
  const L = lockIn(x); await first(L, x); return { L, calls, sheet: () => sheet, over: () => cls.has('joining'), S: x.S, day: (d) => { today = d; } }; }
const CTA = 'Sign up for our new January Challenge', settle = () => new Promise((r) => setTimeout(r, 5));
test('Home invites before and during January, shows the place once signed up, and goes quiet after', async () => {
  let k = await lock(); assert.ok(k.L.homeCard().includes(CTA)); assert.match(k.L.homeCard(), /starts in 3 days/); k = await lock({ user: null }); assert.ok(k.L.homeCard().includes(CTA), 'signed out too');
  k = await lock({ joined: true }); assert.match(k.L.homeCard(), /Signed up/); assert.ok(!k.L.homeCard().includes(CTA)); k = await lock({ joined: true, today: '2027-01-13' }); assert.match(k.L.homeCard(), /25 points, place 3 of 12/);
  assert.equal((await lock({ today: '2027-02-02' })).L.homeCard(), ''); assert.equal((await lock({ me: null })).L.homeCard(), '', 'not switched on'); });
test('left open over New Year, the challenge moves on when the app comes back', async () => {
  for (const user of [{ id: 'u1' }, null]) { const k = await lock({ today: '2026-12-31', user, joined: !!user }); assert.match(k.L.homeCard(), /starts tomorrow/i); k.day('2027-01-03'); k.L.back?.(); await settle(); assert.match(k.L.homeCard(), user ? /25 points, place 3/ : /day 3 of 31/); }
  const k = await lock({ today: '2027-01-03', joined: true }), n = k.calls.length; k.L.back(); await settle(); assert.equal(k.calls.length, n, 'nothing to ask on the same day'); });
test('the first check-in of January earns its points even if the app was opened in December', async () => {
  const k = await lock({ today: '2026-12-31', joined: true }); assert.ok(!k.calls.includes('challenge_update')); k.day('2027-01-03'); k.S.checkins['2026-12-28'] = {}; await k.L.checkedIn(); assert.ok(k.calls.includes('challenge_update')); assert.match(k.L.homeCard(), /25 points/); });
test('nobody joins the challenge without agreeing to the guidelines first', async () => {
  const k = await lock({ guidelines: 0 }); k.L.action('lk-signup', { dataset: {} }); assert.ok(k.sheet().includes(CTA)); assert.match(k.sheet(), /community-guidelines\.html/); assert.ok(k.over());
  k.L.action('lk-join', { dataset: {} }); await settle(); assert.match(k.sheet(), /zero tolerance/); assert.ok(!k.calls.includes('challenge_join'));
  k.L.submit({ id: 'lk-rules', querySelector: () => ({}) }, new Map([['name', 'Sam']])); await settle(); assert.deepEqual(k.calls.filter((c) => /join/.test(c)), ['community_join', 'challenge_join']); assert.match(k.sheet(), /You’re signed up/); });
const LINK = () => ({ 'fuel:challenge': String(Date.now()) }), count = (k, fn) => k.calls.filter((c) => c === fn).length; // came by the January link, and has just signed in
test('the January link: the name is asked for while the feed and the table are still on their way, and those still load', async () => {
  let go; const slow = new Promise((r) => { go = r; }), k = await lock({ guidelines: 0, kept: LINK(), wait: (fn) => (/feed|board/.test(fn) ? slow : null), first: async (L) => { L.refresh(); await settle(); } });
  assert.match(k.sheet() || 'nothing yet', /Before you join in/); assert.ok(k.over()); assert.ok(!k.calls.includes('challenge_join'), 'not signed up before they have agreed'); assert.equal(k.L.homeCard(), '');
  k.L.submit({ id: 'lk-rules', querySelector: () => ({}) }, new Map([['name', 'Sam']])); await settle(); assert.match(k.sheet(), /You’re signed up/); assert.match(k.L.homeCard(), /Signed up/); assert.match(k.L.page(), /lkload/, 'loading, not empty');
  go(); await settle(); assert.match(k.L.page(), /You’re signed up/); assert.match(k.L.page(), /Nobody has posted yet/); assert.equal(count(k, 'challenge_join'), 1);
});
test('the January link: closing the form still leaves a feed, a table and the invitation', async () => {
  const k = await lock({ guidelines: 0, kept: LINK() }); assert.match(k.sheet(), /Before you join in/); k.L.dismissed(); k.L.closed(); await settle(); assert.match(k.L.page(), /Nobody has posted yet/); assert.ok(k.L.homeCard().includes(CTA)); assert.equal(count(k, 'challenge_join'), 0); });
test('agreed before: signed up once, and a table from before that does not undo it, also when the next one never comes', async () => {
  for (const lost of [false, true]) { let go; const slow = new Promise((r) => { go = r; }), board = (calls) => calls.filter((c) => c === 'challenge_leaderboard').length;
    const k = await lock({ kept: LINK(), wait: (fn, calls, data) => { if (fn !== 'challenge_leaderboard') return null; if (board(calls) === 1) { data.me = null; return slow; } if (lost) throw new Error('lost'); }, first: async (L) => { L.refresh(); await settle(); } });
    assert.match(k.sheet() || 'nothing yet', /You’re signed up/); go(); await settle(); assert.match(k.L.homeCard(), /Signed up/); assert.equal(count(k, 'challenge_join'), 1); if (!lost) assert.match(k.L.page(), /You’re signed up/); }
});
test('the button was waiting for the same answer as the link: one form, one sign-up', async () => {
  const k = await lock({ kept: LINK(), button: { disabled: true }, first: async (L) => { L.action('lk-signup', { dataset: {} }); await L.refresh(); await settle(); } }); assert.equal(count(k, 'challenge_join'), 1); assert.match(k.sheet(), /You’re signed up/); });
test('who they are is asked for along with their plan, and used once: a quick no is asked again, somebody else’s is not used', async () => {
  const ways = async (o, first) => count(await lock({ ...o, first }), 'community_me');
  assert.equal(await ways({}, async (L) => { L.askAhead(); await L.refresh(); assert.ok(L.homeCard().includes(CTA)); L.askAhead(); }), 1);
  let n = 0; assert.equal(await ways({ wait: (fn) => { if (fn === 'community_me' && !n++) throw new Error('lost'); } }, async (L) => { L.askAhead(); await L.refresh(); assert.ok(L.homeCard().includes(CTA)); }), 2);
  assert.equal(await ways({}, async (L, x) => { L.askAhead(); x.cloud.user = { id: 'u2' }; await L.refresh(); }), 2); assert.equal(await ways({ user: null }, async (L) => { L.askAhead(); await L.refresh(); }), 1);
  assert.match(app, /LOCK\.askAhead\(\); await syncOnSignIn\(\);[^\n]*LOCK\.refresh\(\)/, 'the challenge is told their numbers only once their plan is here');
});
test('signed out, the sign-up asks for an account; before the database is ready it says so', async () => {
  let k = await lock({ user: null }); k.L.action('lk-join', { dataset: {} }); await settle(); assert.equal(k.sheet(), 'ACCOUNT'); assert.ok(!k.calls.includes('challenge_join'));
  k = await lock({ me: null }); k.L.action('lk-signup', { dataset: {} }); assert.match(k.sheet(), /Not open yet/); });
test('the app and the database agree on the challenge', () => { assert.ok(sql.includes(`'${CHALLENGE.id}' then date '${CHALLENGE.starts}'`)); assert.ok(sql.includes(`'${CHALLENGE.id}' then date '${CHALLENGE.ends}'`)); assert.ok(sql.includes('checkin_weeks * 10 + e.streak_weeks * 5 + e.budget_weeks * 5')); for (const w of CHALLENGE.weeks) assert.equal(new Date(w).getUTCDay(), 1); });
test('points count only January check-ins, and only weeks at or under budget', () => {
  const s = challengeStats({ checkins: { '2026-12-21': {}, '2026-12-28': {}, '2027-01-04': {}, '2027-01-11': {}, '2027-02-01': {} }, spendLog: { '2026-12-28': { total: 40, weekly: 40, budget: 40 }, '2027-01-04': { total: 41, weekly: 41, budget: 40 }, '2027-01-11': { total: 60, weekly: 30, budget: 40 }, '2027-01-18': { total: 1, budget: 40 } } }, 4);
  assert.deepEqual(s, { checkins: 3, streak: 4, budget: 2 }); assert.equal(points(s), 60); assert.deepEqual(challengeStats({}), { checkins: 0, streak: 0, budget: 0 }); });
test('a budget post uses the latest week with a real shop', () => { assert.deepEqual(lastShop({ '2027-01-04': { total: 31.4, budget: 45 }, '2027-01-11': { total: 0, budget: 45 }, x: { total: 9, budget: 9 } }), { week: '2027-01-04', spend: 31.4, budget: 45 }); assert.equal(lastShop(undefined), null); });
test('how long ago', () => { const t = (iso) => ago(iso, h.now); assert.equal(t('2027-01-13T11:59:40Z'), 'just now'); assert.equal(t('2027-01-13T11:15:00Z'), '45 min ago'); assert.equal(t('2027-01-13T07:00:00Z'), '5h ago'); assert.equal(t('2027-01-12T07:00:00Z'), 'yesterday'); assert.equal(t('2027-01-10T07:00:00Z'), '3 days ago'); assert.equal(t('2026-12-28T12:00:00Z'), '28 Dec'); assert.equal(t('2027-01-13T12:05:00Z'), 'just now'); });
test('"not installed" is told apart from no signal', () => { assert.ok(notInstalled({ code: 'PGRST202' })); assert.ok(notInstalled({ code: 'PGRST205' })); assert.ok(notInstalled({ status: 404 })); assert.ok(!notInstalled({ message: 'Failed to fetch' })); assert.ok(!notInstalled(null)); });
test('what people type is always text, never markup', () => {
  for (const kind of ['plan', 'streak', 'budget', EVIL]) { const out = postHtml(post({ kind, name: EVIL, body: EVIL, id: EVIL, likes: EVIL, streak_weeks: EVIL, week_spend: EVIL, budget: EVIL, created_at: EVIL, plan: { id: EVIL, week_cost: EVIL, meals: EVIL, protein_day: EVIL, top: [EVIL] } }), h); assert.ok(!out.includes('<img'), kind); assert.ok(out.includes('&lt;img')); }
  const row = rowHtml({ rank: EVIL, name: `"${EVIL}`, points: EVIL, checkins: EVIL, streak: EVIL, budget: EVIL, user: `"${EVIL}` }, h); assert.ok(!row.includes('<img')); assert.ok(!/data-name=""/.test(row)); });
test('every post and every name has the report and block button; your own has delete', () => { assert.match(postHtml(post(), h), /data-action="lk-more"[^>]*aria-label="Report or block Sam"/); assert.match(postHtml(post({ mine: true }), h), /aria-label="Delete this post"/); assert.match(rowHtml({ rank: 1, name: 'Jo', user: 'u2' }, h), /data-action="lk-person"/); assert.doesNotMatch(rowHtml({ rank: 1, name: 'Jo', user: 'u2', me: true }, h), /lk-person/); });
test('a plan post offers the import; one whose week has gone does not', () => { const plan = { id: 'Ab3dEf7h', week_cost: 31.4, meals: 14, protein_day: 160, top: ['chilli', 'gone'] }, out = postHtml(post({ kind: 'plan', plan }), h); assert.match(out, /Import into my Fuel/); assert.match(out, /£31\.40/); assert.match(out, /lkpics n1/); assert.doesNotMatch(postHtml(post({ kind: 'plan', plan: null }), h), /Import/); });
test('over budget says so', () => { assert.match(postHtml(post({ kind: 'budget', week_spend: 50, budget: 45 }), h), /£5\.00 over/); assert.match(postHtml(post({ kind: 'budget', week_spend: 31.4, budget: 45 }), h), /£13\.60 under/); });
test('report reasons are the ones the database takes', () => { for (const [v] of REASONS) assert.ok(sql.includes(`'${v}'`)); assert.equal(REASONS.length, 4); });
test('the guidelines page has the version, zero tolerance, 24 hours and a way to reach us', () => { const g = read('../community-guidelines.html'); assert.ok(g.includes(`Version ${GUIDELINES},`)); for (const w of [/zero tolerance/i, /24 hours/, /the\.fuelapp/, /Report/, /Block/]) assert.match(g, w); });
test('the new files are cached for offline and checked before a merge', () => { for (const f of ['community.js', 'community-guidelines.html']) { assert.ok(read('../sw.js').includes(f)); assert.ok(read('../../scripts/check.sh').includes(f)); } assert.equal(app.match(/APP_VERSION = '(v\d+)'/)[1], read('../sw.js').match(/fuel-(v\d+)/)[1]); });
test('the website’s numbers are the real ones', () => {
  const web = read('../../index.html'), items = (f) => JSON.parse(read(`../data/${f}.json`)).items, r = items('recipes'), priced = items('ingredients').filter((i) => !i.hidden && i.packs?.length).length;
  const shown = [...web.matchAll(/class="ticket"/g)].length, snacks = r.filter((x) => x.slots.includes('snack')).length;
  for (const t of [`<b>${r.length}</b><span>recipes, ${priced} ingredients priced`, `${r.length} recipes and counting`, `All ${r.length} recipes`, `Plus ${r.length - shown} more in the app`, `and ${snacks} snacks`]) assert.ok(web.includes(t), t); });
