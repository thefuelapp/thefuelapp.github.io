// Saving a plan to an account (cloud.js, "state sync"): opening the app is not an edit, and an older copy never replaces a newer one. A pretend server
// keeps one row and can be told to fail. Run from app/: node --test tests/*.mjs
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const store = new Map(); let full = false;
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); store.set(k, String(v)); }, removeItem: (k) => store.delete(k) };
const at = (min) => new Date(Date.UTC(2026, 11, 28, 9, min)).toISOString(), MON = '2026-12-28';
const plan = (min, ...on) => ({ updatedAt: at(min), weeks: { [MON]: { ticks: Object.fromEntries(on.map((k) => [k, true])) } } });
let C, n = 0, row, sent, fail, looks, never, hold;
const answer = (ok) => { const e = fail.shift(); return e ? { data: null, error: { message: e.message || 'no' }, status: e.status } : ok(); };
const client = { from: () => ({
  select: () => { const q = { eq: () => q, abortSignal: () => q, maybeSingle: async () => answer(() => ({ data: structuredClone(row), error: null, status: 200 })) }; return q; },
  upsert: async (x) => answer(() => { row = structuredClone(x); sent.push(x.data.updatedAt); return { error: null, status: 201 }; }),
  update: (x) => { const is = {}, q = { eq: (k, v) => { is[k] = v; return q; }, select: async () => { await hold; return answer(() => { const hit = !never && row?.data.updatedAt === is['data->>updatedAt']; if (hit) { Object.assign(row, structuredClone(x)); sent.push(x.data.updatedAt); } return { data: hit ? [{ user_id: 'me' }] : [], error: null, status: 200 }; }); } }; return q; },
}) };
const settled = async () => { const r = await C.pullState(); C.agree(r.data.updatedAt, C.ticksOf(r.data)); C.startSending('me'); };
beforeEach(async () => { store.clear(); full = never = false; hold = null; sent = []; fail = []; looks = 0; row = { user_id: 'me', data: plan(1, 'milk'), updated_at: at(1) }; C = await import(`../cloud.js?open${++n}`); Object.assign(C.cloud, { client, user: { id: 'me' } }); C.onUnsent(() => { looks++; }); });
afterEach(() => { C.cloud.user = null; });

test('nothing goes up before the account has been read and settled, nor when nothing has changed', async () => {
  await C.pushState(plan(5)); assert.deepEqual(sent, []);
  await settled(); await C.pushState(plan(1, 'milk')); assert.deepEqual(sent, [], 'just opened');
  await C.pushState(plan(5)); await C.pushState(plan(5)); assert.deepEqual(sent, [at(5)], 'an edit goes up once');
});
test('a read that failed is false, never "nothing saved"', async () => {
  fail = [{ message: 'Failed to fetch', status: 0 }]; assert.equal(await C.pullState(), false);
  row = { ...row, user_id: 'someone else' }; assert.equal(await C.pullState(), false); row = null; assert.equal(await C.pullState(), null);
});
test('an answer that was overtaken by an upload is not used', async () => {
  await settled(); const late = C.pullState(); C.agree(at(5), {}); assert.equal(await late, false);
});
test('the other phone was first: nothing is written over it, and the app looks again', async () => {
  await settled(); row.data = plan(3, 'milk', 'eggs'); await C.pushState(plan(5, 'milk', 'rice'));
  assert.equal(row.data.updatedAt, at(3)); assert.equal(looks, 1); assert.equal(C.maySend(), false, 'nothing more goes up until it has');
  await settled(); await C.pushState(plan(6)); assert.deepEqual(sent, [at(6)]);
});
test('one upload at a time: a change made meanwhile waits its turn, and is not turned down', async () => {
  await settled(); let go; hold = new Promise((ok) => { go = ok; }); const first = C.pushState(plan(5)), second = C.pushState(plan(6)); await new Promise(setImmediate); assert.deepEqual(sent, []);
  go(); await Promise.all([first, second]); assert.deepEqual(sent, [at(5), at(6)]); assert.equal(looks, 0);
});
test('changes made while an upload is on its way go up together after it; one that hangs is waited for 30 seconds', async (t) => {
  await settled(); t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const later = async (ms) => { for (let i = 0; i < ms; i += 500) { t.mock.timers.tick(500); await new Promise(setImmediate); } };
  let go, min = 5; const change = () => { min++; C.pushStateSoon(() => plan(min)); }; hold = new Promise((ok) => { go = ok; }); change(); await later(1500); change(); await later(2000); change(); await later(4000); assert.deepEqual(sent, []);
  go(); await later(2000); assert.deepEqual(sent, [at(6), at(8)]); assert.equal(looks, 0);
  hold = new Promise(() => {}); change(); await later(1500); hold = null; change(); await later(20000); assert.deepEqual(sent, [at(6), at(8)]); await later(12000); assert.deepEqual(sent, [at(6), at(8), at(10)]);
});
test('an upload that failed is not sent again blind', async () => {
  await settled(); fail = [{ message: 'Failed to fetch', status: 0 }]; await C.pushState(plan(5)); assert.equal(looks, 1); await C.pushState(plan(6)); assert.deepEqual(sent, []);
  assert.deepEqual(C.agreed().sent, [at(5)], 'if that one arrived after all, it is known to be this phone\'s own');
});
test('broken on purpose: a server that refuses the condition gets the plan the old way', async () => {
  await settled(); fail = [{ message: 'bad filter', status: 400 }]; await C.pushState(plan(5)); await C.pushState(plan(6)); assert.deepEqual(sent, [at(5), at(6)]); assert.equal(looks, 0);
});
test('broken on purpose: a server on which the condition never matches is not asked for ever', async () => {
  await settled(); never = true; await C.pushState(plan(5)); assert.deepEqual(sent, []); await settled(); await C.pushState(plan(5)); assert.deepEqual(sent, [at(5)]); assert.equal(looks, 1);
});
test('broken on purpose: a full phone still saves to the account', async () => {
  full = true; await settled(); await C.pushState(plan(5)); await C.pushState(plan(6)); assert.deepEqual(sent, [at(5), at(6)]);
});
test('ticks count from both phones, unticking too, and only what changed since they last agreed', () => {
  const had = { ticks: { [MON]: { milk: true, eggs: true } } }, mine = plan(5, 'milk', 'eggs', 'rice').weeks, theirs = { [MON]: { milk: true, eggs: false, oats: true }, '2027-01-04': { tea: true } };
  assert.equal(C.addTicks(mine, theirs, had), true); assert.deepEqual(mine[MON].ticks, { milk: true, eggs: false, rice: true, oats: true });
  assert.equal(C.addTicks(mine, theirs, had), false, 'nothing left to add');
});
// The real settle(), applyRemote() and cleanState() out of app.js, with the screens left out.
const SRC = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8'), cut = (from, to) => { const i = SRC.indexOf(from), j = SRC.indexOf(to, i); assert.ok(i > 0 && j > i, from); return SRC.slice(i, j); };
const phone = (S) => { const no = () => {}, ctx = vm.createContext({ S, iso: (d) => d.toISOString().slice(0, 10), cloud: C.cloud, agreed: C.agreed, agree: C.agree, ticksOf: C.ticksOf, addTicks: C.addTicks, opened: { at: S.updatedAt, ticks: C.ticksOf(S), sent: [] }, syncable: () => { const { tab, ...rest } = S; return rest; }, W: () => S.weeks[MON], save: () => { const now = JSON.stringify(S.weeks); if (now !== ctx.last) S.updatedAt = ctx.stampAfter(S.updatedAt); ctx.last = now; }, introOpen: () => false, bustCaches: no, setupWeeks: () => { ctx.last = JSON.stringify(S.weeks); }, hideUndo: no, applyTheme: no, shopDone: no, render: no, toast: no, closeIntro: no, planAdd: null });
  vm.runInContext(cut('function baseState(', '\n') + '\n' + cut('function addDays(', '\n') + '\n' + cut('function cleanState(', 'function syncable(') + cut('const editsIn', 'let lastEdits') + cut('const stampAfter', 'function save(').replace('const stampAfter', 'var stampAfter') + cut('const tidy', '// Asked again after about'), ctx); return ctx; };
const onPhone = (min, ...on) => ({ ...plan(min, ...on), settings: { onboarded: true }, owner: 'me' });
test('ticks made with no signal stay this phone\'s own until they have gone up, however often the other phone saves first', async () => {
  const S = onPhone(1, 'milk'), app = phone(S); await settled(); S.weeks[MON].ticks.rice = true; S.updatedAt = at(2); S.planEdit = at(1);
  for (const [min, ...on] of [[3, 'milk', 'eggs'], [4, 'milk', 'eggs', 'oats'], [5, 'milk', 'eggs', 'oats', 'tea']]) {
    row.data = plan(min, ...on); const read = await C.pullState(); app.settle(read.data); assert.deepEqual(read.data, plan(min, ...on), 'the account\'s copy is left as it was read');
    assert.deepEqual(C.agreed().ticks[MON], Object.fromEntries(on.map((k) => [k, true])), 'only what the account really has is agreed'); assert.deepEqual({ ...S.weeks[MON].ticks }, { ...Object.fromEntries(on.map((k) => [k, true])), rice: true }); assert.ok(S.updatedAt > at(min), 'and it still has to go up');
  }
  C.startSending('me'); await C.pushState(S); assert.deepEqual(row.data.weeks[MON].ticks, { milk: true, eggs: true, oats: true, tea: true, rice: true });
});
test('just updated and no signal: ticks made before the first good read are still this phone\'s own after a restart', async () => {
  const S = onPhone(1, 'milk'); C.firstNote({ uid: 'me', at: S.updatedAt, ticks: C.ticksOf(S), sent: [], first: true }); S.weeks[MON].ticks.rice = true; S.updatedAt = at(2); S.planEdit = at(1);
  C = await import(`../cloud.js?open${++n}`); Object.assign(C.cloud, { client, user: { id: 'me' } }); C.firstNote({ uid: 'me', at: S.updatedAt, ticks: C.ticksOf(S), sent: [], first: true }); const app = phone(S); // closed and opened again
  row.data = plan(3, 'milk', 'eggs'); app.settle((await C.pullState()).data); assert.deepEqual({ ...S.weeks[MON].ticks }, { milk: true, eggs: true, rice: true }); C.startSending('me'); await C.pushState(S); assert.equal(row.data.weeks[MON].ticks.rice, true);
});
test('a phone that could not store its last plan takes the account\'s, and does not put the older one back', async () => {
  const S = onPhone(1, 'milk'), app = phone(S); C.agree(at(3), { [MON]: { milk: true, eggs: true } }); row.data = { ...plan(3, 'milk', 'eggs'), settings: {} };
  app.settle((await C.pullState()).data); assert.deepEqual({ ...S.weeks[MON].ticks }, { milk: true, eggs: true }); C.startSending('me'); await C.pushState(S); assert.deepEqual(sent, []);
});
test('the first open after the update: only another plan is worth a question, and ticks from both phones stay', async () => {
  const week = (more = {}) => ({ portions: { chilli: 4 }, grid: [1], ...more }), acc = (min, w, more = {}) => ({ updatedAt: at(min), owner: 'me', ...more, settings: { onboarded: true, budget: 50 }, weeks: { [MON]: w } });
  const S = { tab: 'shop', activeWeek: MON, tubs: {}, customRecipes: [], customIngredients: [], inbox: [], settings: { portion: 1, weight: 85, goal: 'build', proteinTarget: 180, snackProtein: 24, budget: 50, avoid: [], onboarded: true }, weeks: { '2027-01-04': { portions: {}, ticks: {} }, [MON]: { done: true, ...week({ ticks: { rice: true } }) } }, owner: 'me', updatedAt: at(9), meta: { opens: 4 }, mate: { code: 'A' } }, app = phone(S); app.opened.first = true;
  assert.equal(app.unsure(acc(5, week({ ticks: { milk: true } }), { mate: { code: 'B' } })), false, 'the same plan, in another order, with other ticks');
  S.spendLog = {}; S.weeks[MON].fresh = null; assert.equal(app.unsure(acc(5, week({ checked: {} }))), false, 'ticking leaves empty fields behind: not another plan'); S.spendLog = { [MON]: 31 }; assert.equal(app.unsure(acc(5, week())), true); delete S.spendLog;
  assert.equal(app.unsure(acc(5, { portions: { chilli: 5 }, grid: [1] })), true, 'another plan, and it cannot be told which is newer'); assert.equal(app.unsure(acc(5, week(), { customRecipes: [{ id: 'x1', name: 'Mine', slots: ['dinner'], ingredients: [] }] })), true, 'an own recipe counts');
  assert.equal(app.unsure(acc(12, { portions: { chilli: 5 }, grid: [1] })), true, 'the account saved later: the plan on this phone may still be one that never went up'); assert.equal(app.unsure(acc(9, { portions: { chilli: 5 } })), false, 'the very version this phone has'); assert.equal(app.unsure(undefined), false);
  S.thisMon = MON; S.useBy = {}; { const a = acc(5, week(), { useBy: { milk: '2026-12-01' } }); a.weeks['2026-12-07'] = week(); assert.equal(app.unsure(a), false, 'a new week has started: the app itself dropped the old one'); a.weeks['2026-12-21'] = week(); assert.equal(app.unsure(a), true, 'last week is still kept'); } delete S.useBy;
  app.settle(acc(5, week({ ticks: { milk: true } }))); assert.deepEqual({ ...S.weeks[MON].ticks }, { rice: true, milk: true }); assert.ok(S.updatedAt >= at(9)); assert.equal(app.unsure(acc(5, { portions: { chilli: 5 } })), false, 'settled once, never asked again');
});
test('asked on the first open: what was ticked here since is kept, whichever plan is chosen, and it is asked once', async () => {
  for (const pick of ['account', 'phone']) {
    const S = { ...onPhone(1, 'milk'), thisMon: MON }, app = phone(S); let asked = 0; S.weeks[MON].portions = { chilli: 4 }; app.opened.first = true;
    Object.assign(app, { startSending: C.startSending, pullState: C.pullState, syncLater: () => {}, agreed: () => null, clearTimeout: () => {}, fmtDate: (d) => d, syncAgain: null, syncAt: 0, settled: () => {}, askChoice: async () => { asked++; S.weeks[MON].ticks.eggs = true; return pick; } });
    row.data = { ...plan(20, 'milk', 'rice'), settings: {} }; row.data.weeks[MON].portions = { chilli: 7 }; vm.runInContext(cut('async function syncOnSignIn(', '\nfunction settled('), app); await app.syncOnSignIn();
    assert.equal(asked, 1); assert.equal(S.weeks[MON].ticks.eggs, true, pick); assert.equal(S.signedOutEdits, false); assert.equal(S.weeks[MON].portions.chilli === 7, pick === 'account'); assert.equal(!!S.weeks[MON].ticks.rice, pick === 'account');
  }
});
test('something the account has never had goes up after the other phone\'s plan has come in', async () => {
  const S = onPhone(1, 'milk'), app = phone(S); await settled(); S.weighIns = [{ kg: 80 }]; S.updatedAt = at(2); S.planEdit = at(1); row.data = { ...plan(3, 'milk'), settings: { onboarded: true } }; app.settle((await C.pullState()).data);
  assert.ok(S.updatedAt > at(3)); C.startSending('me'); await C.pushState(S); assert.deepEqual(row.data.weighIns, [{ kg: 80 }]);
  const sentSoFar = sent.length; app.settle((await C.pullState()).data); await C.pushState(S); assert.equal(sent.length, sentSoFar, 'once');
  S.spendLog = {}; row.data = { ...plan(20, 'milk'), settings: { onboarded: true }, weighIns: [{ kg: 80 }] }; app.settle((await C.pullState()).data); assert.equal(S.updatedAt, at(20), 'an empty field is nothing to send');
});
test('a server in trouble is asked again; a refusal is not, and neither is a reason to write over the other phone', async () => {
  let min = 10; for (const [status, again] of [[0, 1], [500, 1], [503, 1], [429, 1], [408, 1], [403, 0], [413, 0]]) { row.data = plan(min += 10, 'milk'); C.cloud.status = ''; await settled(); looks = 0; fail = [{ message: 'no', status }]; await C.pushState(plan(min + 1)); assert.equal(looks, again, `${status}`); assert.equal(C.maySend(), !again); assert.equal(C.cloud.status, status ? 'error' : '');
    if (!again) { row.data = plan(min + 2, 'eggs'); await C.pushState(plan(min + 3)); assert.equal(row.data.updatedAt, at(min + 2), `${status}: the other phone's change stays`); } }
});
test('it is asked less and less often, sooner after a change, and from the start again once something got through', () => {
  const waits = [], ctx = vm.createContext({ Math: Object.assign(Object.create(Math), { random: () => 0.5, min: Math.min }), Date: { now: () => 0 }, cloud: { lastSync: null }, setTimeout: (f, ms) => { waits.push(ms); return 1; }, clearTimeout: () => {}, syncAgain: null, syncAt: 0, syncTries: 0, syncGood: null });
  vm.runInContext(cut('function syncLater(', 'onUnsent(syncLater)'), ctx); for (let i = 0; i < 11; i++) ctx.syncLater(); assert.deepEqual(waits.splice(0), [1, 2, 4, 8, 16, 32, 64, 128, 256, 300, 300].map((x) => x * 1000));
  ctx.syncLater('edit'); ctx.syncLater('edit'); assert.deepEqual(waits.splice(0), [22500], 'a change brings it forward, once'); ctx.cloud.lastSync = 'now'; ctx.syncLater(); ctx.syncLater(0); assert.deepEqual(waits, [1000, 0]);
});
test('an upload that waited its turn is dropped if the account has changed meanwhile', async () => {
  await settled(); let go; hold = new Promise((ok) => { go = ok; }); const first = C.pushState(plan(5)), second = C.pushState(plan(6)); C.cloud.user = { id: 'you' }; C.startSending('you'); go(); await Promise.all([first, second]); assert.deepEqual(sent, [at(5)]);
});
test('signing out forgets what was agreed; another person never gets it', async () => {
  await settled(); C.cloud.user = { id: 'you' }; assert.equal(C.agreed(), null); C.cloud.user = { id: 'me' }; assert.ok(C.agreed());
  C.cloud.client = { ...client, auth: { signOut: async () => {} } }; await C.signOut(); C.cloud.user = { id: 'me' }; assert.equal(C.agreed(), null); assert.equal(store.get('fuel:common'), undefined);
});
test('the service worker never answers an account request from its store', async () => {
  const on = {}, kept = [], old = new Response('{"plan":"old"}'), self = { addEventListener: (k, fn) => { on[k] = fn; } }; let net;
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: { open: async () => ({ put: (q) => kept.push(q.url) }), match: async () => old }, fetch: () => net(), Response, URL });
  const ask = (method = 'GET') => { let p = null; on.fetch({ request: { method, url: 'https://project.supabase.co/rest/v1/user_state?select=data' }, respondWith: (x) => { p = x; } }); return p; };
  net = async () => new Response('{"plan":"new"}'); assert.equal(await (await ask()).text(), '{"plan":"new"}');
  net = async () => { throw new TypeError('Failed to fetch'); }; assert.equal((await ask()).status, 504); assert.equal(ask('POST'), null, 'uploads are left alone'); assert.deepEqual(kept, []);
});
