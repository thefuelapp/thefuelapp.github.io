// Saving a plan to an account (cloud.js, "state sync"): opening the app is not an edit, and an older copy never replaces a newer one. A pretend server
// keeps one row and can be told to fail. Run from app/: node --test tests/*.mjs
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const store = new Map(); let full = false;
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); store.set(k, String(v)); }, removeItem: (k) => store.delete(k) };
const at = (min) => new Date(Date.UTC(2026, 11, 28, 9, min)).toISOString(), MON = '2026-12-28', put = (data) => { row.data = { ...data, stamp: data.updatedAt }; }; // put: saved to the account by a phone with this version; v103 leaves the stamp as it was
const plan = (min, ...on) => ({ updatedAt: at(min), stamp: at(min), weeks: { [MON]: { ticks: Object.fromEntries(on.map((k) => [k, true])) } } });
let C, n = 0, row, sent, fail, looks, never, hold, out; // out: the sign-in ran out and could not be renewed, so the library asks as nobody
const answer = (ok) => { const e = fail.shift(); return e ? { data: null, error: { message: e.message || 'no' }, status: e.status } : ok(); };
const client = { auth: { getSession: async () => ({ data: { session: out ? null : { user: { id: C.cloud.user?.id } } }, error: null }) }, from: () => ({
  select: () => { const q = { eq: () => q, abortSignal: () => q, maybeSingle: async () => answer(() => ({ data: out ? null : structuredClone(row), error: null, status: 200 })) }; return q; },
  insert: async (x) => answer(() => { if (row) return { error: { code: '23505', message: 'duplicate key' }, status: 409 }; row = structuredClone(x); sent.push(x.data.updatedAt); return { error: null, status: 201 }; }),
  upsert: async (x) => answer(() => { row = structuredClone(x); sent.push(x.data.updatedAt); return { error: null, status: 201 }; }),
  update: (x) => { const is = {}, q = { eq: (k, v) => { is[k] = v; return q; }, select: async () => { await hold; return answer(() => { const hit = !never && !out && row?.data.updatedAt === is['data->>updatedAt']; if (hit) { Object.assign(row, structuredClone(x)); sent.push(x.data.updatedAt); } return { data: hit ? [{ user_id: 'me' }] : [], error: null, status: 200 }; }); } }; return q; },
}) };
const settled = async () => { const r = await C.pullState(); C.agree(r.data.updatedAt, C.ticksOf(r.data), r.data); C.startSending('me'); };
beforeEach(async () => { store.clear(); full = never = out = false; hold = null; sent = []; fail = []; looks = 0; row = { user_id: 'me', data: plan(1, 'milk'), updated_at: at(1) }; C = await import(`../cloud.js?open${++n}`); Object.assign(C.cloud, { client, user: { id: 'me' } }); C.onUnsent(() => { looks++; }); });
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
test('broken on purpose: a server that refuses the condition, or on which it never matches, gets the plan the old way once the account was read three times and had not changed', async () => {
  for (const kind of ['refuses', 'never matches']) { row.data = plan(1, 'milk'); sent = []; looks = 0; for (let i = 1; i <= 3; i++) { await settled(); if (kind === 'refuses') fail = [{ message: 'bad filter', status: 400 }]; else never = true; await C.pushState(plan(5)); assert.deepEqual(sent, [], `${kind} ${i}`); assert.equal(looks, i); } await settled(); await C.pushState(plan(5)); assert.deepEqual(sent, [at(5)], kind); never = false; }
});
test('one refusal that means nothing does not switch the condition off', async () => {
  await settled(); fail = [{ message: 'no', status: 400 }]; await C.pushState(plan(5)); row.data = plan(6, 'eggs'); await settled(); row.data = plan(7, 'eggs', 'oats'); await C.pushState(plan(8)); assert.equal(row.data.updatedAt, at(7), 'the other phone saved in between: its change stays');
});
test('a sign-in that ran out and could not be renewed: an empty answer is not an empty account, and nothing is written', async () => {
  await settled(); const had = C.agreed(); out = true; assert.equal(await C.pullState(), false); await C.pushState(plan(5)); assert.deepEqual(sent, []); assert.equal(looks, 1, 'it is asked again'); assert.equal(C.maySend(), false); assert.equal(C.agreed().at, had.at, 'what was agreed is not forgotten');
  await C.noteActive(); assert.equal(store.get('fuel:active'), undefined, '"used today" is not ticked off either'); out = false; row.data = plan(3, 'milk', 'eggs'); assert.equal((await C.pullState()).data.updatedAt, at(3));
});
test('an empty answer that is wrong: the account is not written over, and the phone reads it again', async () => {
  { const real = row; row = null; assert.equal(await C.pullState(), null); C.agree(undefined, {}); C.startSending('me'); row = real; await C.pushState(plan(9)); assert.equal(row.data.updatedAt, at(1), 'nor by a phone that knows of no version'); assert.equal(looks, 1); looks = 0; }
  await settled(); const real = row; row = null; assert.equal(await C.pullState(), null); row = real; row.data = plan(3, 'milk', 'eggs'); C.startSending('me'); await C.pushState(plan(5)); assert.equal(row.data.updatedAt, at(3)); assert.equal(looks, 1); assert.equal(C.maySend(), false);
  await settled(); await C.pushState(plan(6)); assert.deepEqual(sent, [at(6)], 'and then it goes on as always');
});
test('an account whose saved plan was removed gets it from the phone again', async () => {
  await settled(); row = null; assert.equal(await C.pullState(), null); C.startSending('me'); await C.pushState(plan(1, 'milk')); assert.deepEqual(sent, [at(1)], 'also when nothing has changed'); await C.pushState(plan(5)); assert.deepEqual(sent, [at(1), at(5)]); assert.equal(looks, 0);
});
test('broken on purpose: a full phone still saves to the account', async () => {
  full = true; await settled(); await C.pushState(plan(5)); await C.pushState(plan(6)); assert.deepEqual(sent, [at(5), at(6)]);
});
test('ticks count from both phones, unticking too, and only what changed since they last agreed', () => {
  const had = { ticks: { [MON]: { milk: true, eggs: true } } }, mine = plan(5, 'milk', 'eggs', 'rice').weeks, theirs = { [MON]: { milk: true, eggs: false, oats: true }, '2027-01-04': { tea: true } };
  assert.deepEqual(C.addTicks(mine, theirs, had), [MON], 'the weeks that changed'); assert.deepEqual(mine[MON].ticks, { milk: true, eggs: false, rice: true, oats: true });
  assert.deepEqual(C.addTicks(mine, theirs, had), [], 'nothing left to add');
});
// The real settle(), applyRemote() and cleanState() out of app.js, with the screens left out.
const SRC = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8'), cut = (from, to) => { const i = SRC.indexOf(from), j = SRC.indexOf(to, i); assert.ok(i > 0 && j > i, from); return SRC.slice(i, j); };
const phone = (S) => { const no = () => {}, ctx = vm.createContext({ S, iso: (d) => d.toISOString().slice(0, 10), cloud: C.cloud, agreed: C.agreed, agree: C.agree, onPrint: C.onPrint, fromOf: C.fromOf, ticksOf: C.ticksOf, addTicks: C.addTicks, opened: { at: S.updatedAt, ticks: C.ticksOf(S), sent: [] }, W: () => S.weeks[MON], save: () => { const now = JSON.stringify([S.weeks, S.weights]); if (now !== ctx.last) S.updatedAt = ctx.stampAfter(S.updatedAt); ctx.last = now; }, introOpen: () => false, bustCaches: no, setupWeeks: () => { ctx.last = JSON.stringify([S.weeks, S.weights]); }, hideUndo: no, applyTheme: no, shopDone: no, render: no, toast: no, closeIntro: no, planAdd: null });
  vm.runInContext(cut('function baseState(', '\n') + '\n' + cut('function addDays(', '\n') + '\n' + cut('function cleanState(', 'function syncable(') + cut('function syncable(', '\n') + '\n' + cut('const editsIn', 'let lastEdits') + cut('const stampAfter', 'function save(').replace('const stampAfter', 'var stampAfter') + cut('const tidy', '// Asked again after about'), ctx); return ctx; };
const onPhone = (min, ...on) => ({ ...plan(min, ...on), settings: { onboarded: true }, owner: 'me' });
test('ticks made with no signal stay this phone\'s own until they have gone up, however often the other phone saves first', async () => {
  const S = onPhone(1, 'milk'), app = phone(S); await settled(); S.weeks[MON].ticks.rice = true; S.updatedAt = at(2); S.planEdit = at(1);
  for (const [min, ...on] of [[3, 'milk', 'eggs'], [4, 'milk', 'eggs', 'oats'], [5, 'milk', 'eggs', 'oats', 'tea']]) {
    row.data = plan(min, ...on); const read = await C.pullState(); app.settle(read.data); assert.deepEqual(read.data, plan(min, ...on), 'the account\'s copy is left as it was read');
    assert.deepEqual(C.agreed().ticks[MON], Object.fromEntries(on.map((k) => [k, true])), 'only what the account really has is agreed'); assert.deepEqual({ ...S.weeks[MON].ticks }, { ...Object.fromEntries(on.map((k) => [k, true])), rice: true }); assert.ok(S.updatedAt > at(min), 'and it still has to go up');
  }
  C.startSending('me'); await C.pushState(app.syncable()); assert.deepEqual(row.data.weeks[MON].ticks, { milk: true, eggs: true, oats: true, tea: true, rice: true });
});
test('just updated and no signal: ticks made before the first good read are still this phone\'s own after a restart', async () => {
  const S = onPhone(1, 'milk'); C.firstNote({ uid: 'me', at: S.updatedAt, ticks: C.ticksOf(S), sent: [], first: true }); S.weeks[MON].ticks.rice = true; S.updatedAt = at(2); S.planEdit = at(1);
  C = await import(`../cloud.js?open${++n}`); Object.assign(C.cloud, { client, user: { id: 'me' } }); C.firstNote({ uid: 'me', at: S.updatedAt, ticks: C.ticksOf(S), sent: [], first: true }); const app = phone(S); // closed and opened again
  row.data = plan(3, 'milk', 'eggs'); app.settle((await C.pullState()).data); assert.deepEqual({ ...S.weeks[MON].ticks }, { milk: true, eggs: true, rice: true }); C.startSending('me'); await C.pushState(app.syncable()); assert.equal(row.data.weeks[MON].ticks.rice, true);
});
test('a phone that could not store its last plan takes the account\'s, and does not put the older one back', async () => {
  const S = onPhone(1, 'milk'), app = phone(S); C.agree(at(3), { [MON]: { milk: true, eggs: true } }); row.data = { ...plan(3, 'milk', 'eggs'), settings: {} };
  app.settle((await C.pullState()).data); assert.deepEqual({ ...S.weeks[MON].ticks }, { milk: true, eggs: true }); C.startSending('me'); await C.pushState(app.syncable()); assert.deepEqual(sent, []);
});
test('the first open after the update: only another plan is worth a question, and ticks from both phones stay', async () => {
  const week = (more = {}) => ({ portions: { chilli: 4 }, grid: [1], ...more }), acc = (min, w, more = {}) => ({ updatedAt: at(min), owner: 'me', ...more, settings: { onboarded: true, budget: 50 }, weeks: { [MON]: w } });
  const S = { tab: 'shop', activeWeek: MON, tubs: {}, customRecipes: [], customIngredients: [], inbox: [], settings: { portion: 1, weight: 85, goal: 'build', proteinTarget: 180, snackProtein: 24, budget: 50, avoid: [], onboarded: true }, weeks: { '2027-01-04': { portions: {}, ticks: {} }, [MON]: { done: true, ...week({ ticks: { rice: true } }) } }, owner: 'me', updatedAt: at(9), meta: { opens: 4 }, mate: { code: 'A' } }, app = phone(S); app.opened.first = true;
  assert.equal(app.unsure(acc(5, week({ ticks: { milk: true } }), { mate: { code: 'B' } })), false, 'the same plan, in another order, with other ticks');
  S.spendLog = {}; S.weeks[MON].fresh = null; assert.equal(app.unsure(acc(5, week({ checked: {} }))), false, 'ticking leaves empty fields behind: not another plan'); S.spendLog = { [MON]: { total: 31 } }; assert.equal(app.unsure(acc(5, week())), false, 'the list price comes with the ticks'); S.spendLog = { [MON]: { total: 31, source: 'till' } }; assert.equal(app.unsure(acc(5, week())), true); delete S.spendLog;
  assert.equal(app.unsure(acc(5, { portions: { chilli: 5 }, grid: [1] })), true, 'another plan, and it cannot be told which is newer'); assert.equal(app.unsure(acc(5, week(), { customRecipes: [{ id: 'x1', name: 'Mine', slots: ['dinner'], ingredients: [] }] })), true, 'an own recipe counts');
  assert.equal(app.unsure(acc(12, { portions: { chilli: 5 }, grid: [1] })), true, 'the account saved later: the plan on this phone may still be one that never went up'); assert.equal(app.unsure(acc(9, { portions: { chilli: 5 } })), false, 'the very version this phone has'); assert.equal(app.unsure(undefined), false);
  S.thisMon = MON; S.useBy = {}; { const a = acc(5, week(), { useBy: { milk: '2026-12-01' } }); a.weeks['2026-12-07'] = week(); assert.equal(app.unsure(a), false, 'a new week has started: the app itself dropped the old one'); a.weeks['2026-12-21'] = week(); assert.equal(app.unsure(a), true, 'last week is still kept'); } delete S.useBy;
  app.settle(acc(5, week({ ticks: { milk: true } }))); assert.deepEqual({ ...S.weeks[MON].ticks }, { rice: true, milk: true }); assert.ok(S.updatedAt >= at(9)); assert.equal(app.unsure(acc(5, { portions: { chilli: 5 } })), false, 'settled once, never asked again');
});
test('asked on the first open: what was ticked here since is kept, whichever plan is chosen, and it is asked once', async () => {
  for (const pick of ['account', 'phone']) {
    const S = { ...onPhone(1, 'milk'), thisMon: MON }, app = phone(S); let asked = 0; S.weeks[MON].portions = { chilli: 4 }; app.opened.first = true;
    Object.assign(app, { startSending: C.startSending, pullState: C.pullState, syncLater: () => {}, agreed: () => null, clearTimeout: () => {}, fmtDate: (d) => d, syncAgain: null, syncAt: 0, inUse: () => false, settled: () => {}, askChoice: async () => { asked++; S.weeks[MON].ticks.eggs = true; return pick; } });
    row.data = { ...plan(20, 'milk', 'rice'), settings: {} }; row.data.weeks[MON].portions = { chilli: 7 }; vm.runInContext(cut('let unanswered', '\nasync function') + '\n' + cut('async function syncOnSignIn(', '\nfunction settled('), app); await app.syncOnSignIn();
    assert.equal(asked, 1); assert.equal(S.weeks[MON].ticks.eggs, true, pick); assert.equal(S.signedOutEdits, false); assert.equal(S.weeks[MON].portions.chilli === 7, pick === 'account'); assert.equal(S.weeks[MON].ticks.rice, true, 'ticked on the other phone');
  }
});
const signIn = (S, pick) => { const app = phone(S); app.asked = 0; app.later = []; app.sheet = false; app.opened.first = false; Object.assign(app, { startSending: C.startSending, pullState: C.pullState, pushStateSoon: () => {}, syncLater: (ms) => { app.later.push(ms); }, inUse: () => app.sheet, clearTimeout: () => {}, fmtDate: (d) => d, syncAgain: null, syncAt: 0, askChoice: async () => { app.asked++; return app.pick; }, pick }); vm.runInContext(cut('let unanswered', '\nasync function') + '\n' + cut('async function syncOnSignIn(', '\n// Two phones on one account'), app); return app; };
test('the account looked empty and was not: what was agreed is kept, and a plan the two never agreed on is asked about', async () => {
  const S = { ...onPhone(5, 'milk'), planEdit: at(1), thisMon: MON }, app = signIn(S, 'account'); S.weeks[MON].portions = { chilli: 4 }; await settled(); const real = row; row = null; await app.syncOnSignIn(); assert.equal(C.agreed().at, at(1), 'still known'); assert.equal(C.maySend(), true);
  row = { ...real, data: { ...plan(7, 'milk'), settings: {}, planEdit: at(6) } }; row.data.weeks[MON].portions = { chilli: 9 }; await C.pushState(app.syncable()); await app.syncOnSignIn(); assert.equal(app.asked, 0); assert.equal(S.weeks[MON].portions.chilli, 9);
  C.agree(undefined, {}); S.weeks[MON].portions = { chilli: 4 }; S.updatedAt = S.planEdit = at(50); row.data.updatedAt = row.data.stamp = at(40); await app.syncOnSignIn(); assert.equal(app.asked, 1, 'nothing was ever agreed: neither plan is replaced without asking'); assert.equal(S.weeks[MON].portions.chilli, 9);
});
test('signing out straight after a change: it is saved first, also when the other phone was just before', async () => {
  const S = { ...onPhone(1, 'milk'), planEdit: at(1), thisMon: MON }, app = signIn(S); S.weeks[MON].portions = { chilli: 4 }; await settled(); row.data = { ...plan(3, 'milk', 'eggs'), settings: {}, planEdit: at(1) }; row.data.weeks[MON].portions = { chilli: 4 }; S.weeks[MON].ticks.rice = true; S.updatedAt = at(5);
  Object.assign(app, { pushState: C.pushState, maySend: C.maySend }); vm.runInContext(cut('async function saveNow(', '\n'), app); await app.saveNow(); assert.deepEqual(row.data.weeks[MON].ticks, { milk: true, eggs: true, rice: true });
  S.weeks[MON].ticks.tea = true; S.updatedAt = at(59); out = true; const tries = looks; await app.saveNow(); assert.ok(looks - tries <= 3, 'it does not keep trying'); assert.equal(row.data.weeks[MON].ticks.tea, undefined);
});
const withPlan = (min, portions, more = {}) => ({ updatedAt: at(min), stamp: at(min), planEdit: at(min), settings: { onboarded: true }, weeks: { [MON]: { portions, ticks: {} } }, ...more }), stew = [{ id: 'x1', name: 'Our stew', slots: ['dinner'], ingredients: [] }];
test('signing in to an account without a plan: the plan or own recipe on this phone stays, also when the account was changed later', async () => {
  for (const mine of [{ portions: { chilli: 4 } }, { portions: {}, customRecipes: stew }]) {
    const S = { ...withPlan(5, mine.portions), customRecipes: mine.customRecipes || [], thisMon: MON }, app = signIn(S); row.data = withPlan(50, {}, { settings: { onboarded: true, budget: 30 } }); await app.syncOnSignIn();
    assert.equal(app.asked, 0); assert.deepEqual({ ...S.weeks[MON].portions }, mine.portions); assert.equal(S.customRecipes.length, mine.customRecipes ? 1 : 0); assert.ok(S.updatedAt > at(50), 'and it is the newest, for the other phone too'); await C.pushState(app.syncable()); assert.deepEqual({ ...row.data.weeks[MON].portions }, mine.portions); C.cloud.user = null; await 0; C.cloud.user = { id: 'me' }; C.startSending(null);
  }
  const blank = { ...withPlan(55, {}), customRecipes: [], thisMon: MON }, app = signIn(blank); row.data = withPlan(50, {}, { customRecipes: stew }); await app.syncOnSignIn(); assert.equal(blank.customRecipes.length, 1, 'a phone with nothing on it takes what the account has');
  const both = { ...withPlan(55, { chilli: 4 }), customRecipes: [], thisMon: MON }, app2 = signIn(both, 'account'); await app2.syncOnSignIn(); assert.equal(app2.asked, 1, 'an own recipe in the account is not dropped without asking');
});
test('clearing the only planned week is a change like any other, also when it could not go up at once', async () => {
  const S = { ...withPlan(1, { chilli: 4 }), owner: 'me', thisMon: MON }, app = signIn(S); row.data = withPlan(1, { chilli: 4 }); await settled(); S.weeks[MON].portions = {}; S.settings.budget = 44; S.updatedAt = S.planEdit = at(5);
  fail = [{ message: 'no', status: 503 }]; await C.pushState(app.syncable()); await app.syncOnSignIn(); assert.equal(app.asked, 0); assert.deepEqual({ ...S.weeks[MON].portions }, {}); assert.equal(S.settings.budget, 44); await C.pushState(app.syncable()); assert.deepEqual({ ...row.data.weeks[MON].portions }, {});
  const on = (sec) => new Date(Date.now() + sec * 1000).toISOString(), later = (sec, ...x) => ({ ...withPlan(1, ...x), updatedAt: on(sec), stamp: on(sec), planEdit: on(sec) });
  S.updatedAt = S.planEdit = on(60); row.data = later(30, { chilli: 4 }, { look: 'pine' }); app.pick = 'phone'; await C.pushState(app.syncable()); await app.syncOnSignIn(); assert.equal(app.asked, 1, 'both changed something'); assert.deepEqual({ ...S.weeks[MON].portions }, {}, 'the other phone saved something in between, before it was cleared'); await C.pushState(app.syncable()); assert.deepEqual({ ...row.data.weeks[MON].portions }, {});
  row.data = later(120, { chilli: 2 }); await app.syncOnSignIn(); assert.equal(S.weeks[MON].portions.chilli, 2, 'planned again on the other phone after that: it comes in');
});
test('the week on screen stays when the other phone\'s plan comes in, and a finished shop is noted for the week it was ticked in', async () => {
  const NEXT = '2027-01-04', two = (min, on = [], next = {}) => ({ ...plan(min, ...on), planEdit: at(min), settings: { onboarded: true }, weeks: { ...plan(min, ...on).weeks, [NEXT]: { portions: next, ticks: {} } } });
  { const S = { ...two(1, ['milk']), owner: 'me', activeWeek: MON }, app = phone(S), done = []; app.shopDone = (w, m) => { assert.equal(w, S.weeks[m]); done.push(m); }; await settled(); S.weeks[MON].ticks.eggs = true; S.updatedAt = at(4); row.data = { ...two(3, ['milk'], { chilli: 2 }), activeWeek: NEXT };
    app.settle((await C.pullState()).data); assert.equal(S.activeWeek, MON, 'the phone in the shop'); assert.equal(S.weeks[NEXT].portions.chilli, 2); assert.deepEqual(done, [MON]); }
  { row.data = two(1, ['milk']); const S = { ...two(1, ['milk']), owner: 'me', activeWeek: NEXT }, app = phone(S), done = []; let seen; app.shopDone = (w, m) => { done.push(m); w.done = { total: 31 }; }; const save = app.save; app.save = (t) => { seen = S.weeks[MON].done; save(t); }; await settled(); S.weeks[NEXT].portions = { chilli: 2 }; S.updatedAt = S.planEdit = at(4); row.data = { ...two(3, ['milk', 'eggs']), planEdit: at(1), activeWeek: MON };
    app.settle((await C.pullState()).data); assert.equal(S.activeWeek, NEXT, 'the phone that plans'); assert.deepEqual(done, [MON]); assert.deepEqual(seen, { total: 31 }, 'and saved with it'); }
  { const S = { ...two(1), activeWeek: NEXT }, app = phone(S); app.applyRemote({ ...two(3), activeWeek: MON }); assert.equal(S.activeWeek, MON, 'a phone that signs in starts on the week the account was on'); }
});
test('the question which plan to keep: closed without an answer, it is asked again, and nothing goes up until then', async () => {
  const S = { ...withPlan(5, { chilli: 4 }), thisMon: MON }, app = signIn(S, null); row.data = withPlan(9, { chilli: 9 }); await app.syncOnSignIn(); assert.equal(app.asked, 1); assert.equal(app.later.at(-1), 3000); assert.equal(S.weeks[MON].portions.chilli, 4, 'nothing is replaced'); assert.equal(C.maySend(), false);
  S.settings.budget = 44; S.updatedAt = S.planEdit = at(12); app.pick = 'phone'; await app.syncOnSignIn(); assert.equal(app.asked, 2); await C.pushState(app.syncable()); assert.equal(row.data.settings.budget, 44, 'what was changed meanwhile is kept');
  { const S = { ...withPlan(5, { chilli: 4 }), thisMon: MON }, app = signIn(S), stopped = []; let tap; Object.assign(app, { syncAgain: 'timer', clearTimeout: (t) => stopped.push(t), askChoice: () => new Promise((ok) => { tap = ok; }) }); C.agree(undefined, {}); row.data = withPlan(9, { chilli: 9 }); const done = app.syncOnSignIn(); await new Promise(setImmediate);
    assert.deepEqual(app.later, [3000], 'another sheet may open over it: then it is asked again too'); stopped.length = 0; app.syncAt = 99; tap('phone'); await done; assert.deepEqual(stopped, ['timer'], 'but not once it is answered'); assert.equal(app.syncAt, 0); assert.equal(S.weeks[MON].portions.chilli, 4); }
  const els = { sheet: { hidden: true }, 'sheet-inner': { style: {} } }, page = vm.createContext({ document: { getElementById: (id) => els[id] }, esc: String, setSheet: null, sheetAfter: null, Promise }); vm.runInContext(cut('function askChoice(', '\nfunction ') + '\n' + cut('function openSheet(', '\nfunction dismissSheet('), page); const tap = (v) => els['sheet-inner'].onclick({ target: { closest: () => ({ dataset: { dlg: v } }) } });
  for (const must of [true, false]) { const p = page.askChoice('Which?', [{ value: 'a', label: 'A' }], must); assert.equal(els['sheet-inner'].innerHTML.includes('Cancel'), !must); tap('a'); assert.equal(await p, 'a'); assert.equal(els.sheet.hidden, true); }
  const p = page.askChoice('Which?', [{ value: 'a', label: 'A' }], true); page.closeSheet(); assert.equal(await p, null, 'closed by a tap beside it, or by something else');
});
test('an upload arrived and only the answer was lost: taking a tick off after it still counts, and the other phone\'s ticks too', async () => {
  for (const newer of ['theirs', 'mine']) {
    row.data = { ...plan(1, 'milk'), planEdit: at(1), settings: {} }; const S = { ...onPhone(1, 'milk'), planEdit: at(1) }, app = phone(S); await settled(); S.weeks[MON].ticks.rice = true; S.updatedAt = at(3); fail = [{ message: 'Failed to fetch', status: 0 }]; await C.pushState(app.syncable());
    S.weeks[MON].ticks.rice = false; S.updatedAt = at(5); if (newer === 'mine') S.planEdit = at(5); row.data = { ...plan(4, 'milk', 'rice', 'oats'), planEdit: at(newer === 'mine' ? 1 : 4), settings: {} }; // it had arrived, and the other phone went on from it
    app.settle((await C.pullState()).data); assert.equal(!!S.weeks[MON].ticks.rice, false, newer); assert.equal(S.weeks[MON].ticks.oats, true, newer); C.startSending('me'); await C.pushState(app.syncable()); assert.equal(!!row.data.weeks[MON].ticks.rice, false, newer);
  }
});
test('a sheet or the cooking steps opened while the account was being read: nothing is replaced under it', async () => {
  const S = { ...withPlan(1, { chilli: 4 }), owner: 'me', thisMon: MON }, app = signIn(S), week = S.weeks[MON]; row.data = withPlan(1, { chilli: 4 }); await settled(); row.data = withPlan(9, { chilli: 9 }); app.sheet = true; await app.syncOnSignIn();
  assert.equal(S.weeks[MON], week); assert.deepEqual(app.later, [3000]); assert.equal(C.maySend(), false); app.sheet = false; await app.syncOnSignIn(); assert.equal(S.weeks[MON].portions.chilli, 9, 'and then it comes in');
  row.data = withPlan(59, { chilli: 2 }); row.data.updatedAt = row.data.stamp = row.data.planEdit = new Date(Date.now() + 60000).toISOString(); app.later.length = 0; Object.assign(app, { lastPull: 0, noteActive: () => {}, maySend: C.maySend, CM: { id: null }, document: { getElementById: () => ({ hidden: !app.sheet }) }, pullState: async () => { const r = await C.pullState(); app.sheet = true; return r; } }); vm.runInContext(cut('async function syncOnFocus(', '\n// The 1 and 2 on the tab bar'), app);
  await app.syncOnFocus(); assert.equal(S.weeks[MON].portions.chilli, 9, 'the same when the app comes to the front'); assert.deepEqual(app.later, [3000], 'and it is looked at again once the sheet is closed');
});
test('the first open after the update: an item taken off with no signal stays off, unless the account was saved later', async () => {
  for (const later of [false, true]) { store.delete('fuel:common'); C = await import(`../cloud.js?open${++n}`); Object.assign(C.cloud, { client, user: { id: 'me' } }); const S = onPhone(9, 'milk', 'eggs'); S.weeks[MON].ticks.milk = false; const app = phone(S); app.opened.first = true; app.agreed = () => null; row.data = { ...plan(later ? 12 : 5, 'milk', 'eggs', 'oats'), settings: { onboarded: true } }; app.settle((await C.pullState()).data); assert.equal(!!S.weeks[MON].ticks.milk, later); assert.equal(S.weeks[MON].ticks.oats, true); }
});
test('broken on purpose: a damaged saved plan does not stop the app from saving', async () => {
  const ctx = vm.createContext({}); vm.runInContext(cut('const stampAfter', 'function save(').replace('const stampAfter', 'var stampAfter'), ctx); assert.ok(Date.parse(ctx.stampAfter('not a date'))); assert.deepEqual(C.ticksOf({ weeks: { [MON]: null } }), { [MON]: {} });
  const S = { ...withPlan(1, { chilli: 4 }), owner: 'me', thisMon: MON }, app = signIn(S); row.data = { ...withPlan(1, {}), weeks: { [MON]: null } }; await app.syncOnSignIn(); assert.equal(S.weeks[MON].portions.chilli, 4); assert.equal(C.maySend(), true);
});
test('reminders the iPhone does not allow are switched off here, and that does not make this phone\'s plan the newest', async () => {
  const did = [], ctx = vm.createContext({ isNative: () => true, setReminders: async () => false, S: { settings: { remind: true }, weeks: {} }, save: () => did.push('edit'), saveHere: () => did.push('here'), render: () => {}, toast: () => {} }); vm.runInContext(cut('async function applyReminders(', '\nlet recheckBusy'), ctx); await ctx.applyReminders(); assert.equal(ctx.S.settings.remind, false); assert.deepEqual(did, ['here']);
});
test('looking at a page does not make this phone\'s plan the newest', () => {
  const week = cut("for (const w of Object.values(S.weeks)) { w.days ||= [", '\n'); for (const f of new Set([...SRC.matchAll(/function render\w+\([^]*?\n}/g)].flatMap(([x]) => [...x.matchAll(/\bw\.(\w+) \|\|= /g)].map((m) => m[1])))) assert.ok(week.includes(`w.${f} ||= `), `drawing a page fills in w.${f}, so a week must have it from the start`);
});
test('a page of v103 that was still open puts an old plan back: it is asked, and nothing is asked when v103 went on from what both had', async () => {
  const S = { ...withPlan(1, { chilli: 4 }), owner: 'me', thisMon: MON }, app = signIn(S, 'phone'); put(withPlan(1, { chilli: 4 })); await settled(); S.customRecipes = stew; S.updatedAt = S.planEdit = at(5); await C.pushState(app.syncable()); assert.equal(row.data.stamp, at(5));
  row.data = { ...withPlan(9, { chilli: 4 }), planEdit: at(1), stamp: at(1) }; await app.syncOnSignIn(); assert.equal(app.asked, 1, 'made from an older version than the two last agreed on'); assert.equal(S.customRecipes.length, 1); await C.pushState(app.syncable()); assert.equal(row.data.customRecipes.length, 1);
  const had = S.updatedAt; row.data = { ...row.data, updatedAt: new Date(Date.now() + 60000).toISOString(), settings: { ...row.data.settings, budget: 31 } }; assert.equal(row.data.stamp, had); await app.syncOnSignIn(); assert.equal(app.asked, 1); assert.equal(S.settings.budget, 31, 'made from the version both had: it just comes in');
});
test('an old page of v103 with fewer ticks does not take ticks off here; one that took something off does', async () => {
  const S = { ...withPlan(1, { chilli: 4 }), owner: 'me', thisMon: MON }, app = signIn(S); put(withPlan(1, { chilli: 4 })); S.settings = { ...app.baseState().settings, ...S.settings }; await settled(); Object.assign(S.weeks[MON].ticks, { milk: true, eggs: true }); S.updatedAt = at(5); await C.pushState(app.syncable()); assert.equal(C.agreed().ticks[MON].milk, true);
  row.data = { ...withPlan(9, { chilli: 4 }), planEdit: at(1), stamp: at(1) }; row.data.weeks[MON].ticks = { eggs: false, oats: true }; await app.syncOnSignIn(); assert.equal(app.asked, 0); assert.deepEqual(Object.keys(S.weeks[MON].ticks).filter((k) => S.weeks[MON].ticks[k]).sort(), ['milk', 'oats']);
});
test('both phones changed the plan before either saw the other\'s: it is asked, and ticks from both count whichever stays', async () => {
  for (const pick of ['phone', 'account']) for (const cleared of [false, true]) {
    row = { user_id: 'me', data: {}, updated_at: at(1) }; put({ ...withPlan(1, { chilli: 4 }) }); const S = { ...withPlan(1, { chilli: 4 }), owner: 'me', thisMon: MON }, app = signIn(S, pick); C.startSending(null); await settled(); if (cleared) S.weeks[MON].portions = {}; else S.settings.budget = 44; S.weeks[MON].ticks.eggs = true; S.updatedAt = S.planEdit = at(5);
    const theirs = withPlan(7, { chilli: 4 }, { customRecipes: stew }); theirs.weeks[MON].ticks.milk = true; put(theirs); await app.syncOnSignIn(); assert.equal(app.asked, 1, `cleared ${cleared}`); assert.equal(S.weeks[MON].portions.chilli === 4, !(cleared && pick === 'phone')); assert.equal(!!S.customRecipes?.length, pick === 'account'); assert.deepEqual({ ...S.weeks[MON].ticks }, { milk: true, eggs: true }, pick);
    await C.pushState(app.syncable()); await app.syncOnSignIn(); assert.equal(app.asked, 1, 'once');
  }
});
test('only one phone changed the plan, or the change was this phone\'s own that had arrived: nothing is asked', async () => {
  put(withPlan(1, { chilli: 4 })); const S = { ...withPlan(1, { chilli: 4 }), owner: 'me', thisMon: MON }, app = signIn(S); await settled(); S.weeks[MON].ticks.eggs = true; S.updatedAt = at(5); put(withPlan(7, { chilli: 9 })); await app.syncOnSignIn(); assert.equal(app.asked, 0); assert.equal(S.weeks[MON].portions.chilli, 9);
  await C.pushState(app.syncable()); const now = (sec) => new Date(Date.now() + sec * 1000).toISOString(); S.settings.budget = 41; S.updatedAt = S.planEdit = now(10); fail = [{ message: 'Failed to fetch', status: 0 }]; await C.pushState(app.syncable()); const arrived = structuredClone(app.syncable()); S.settings.budget = 44; S.updatedAt = S.planEdit = now(20); arrived.weeks[MON].ticks.milk = true; put({ ...arrived, updatedAt: now(15) });
  await app.syncOnSignIn(); assert.equal(app.asked, 0, 'the other phone only ticked on top of it'); assert.equal(S.settings.budget, 44); assert.equal(S.weeks[MON].ticks.milk, true);
});
test('the first open after the update: ticks made on v103 with no signal stay, also when the other phone saved later', async () => {
  const S = onPhone(9, 'milk', 'eggs', 'rice'), app = phone(S); app.opened.first = true; app.agreed = () => null; row.data = { ...plan(12, 'milk', 'oats'), settings: { onboarded: true } }; row.data.weeks[MON].ticks.rice = false; app.settle((await C.pullState()).data);
  assert.deepEqual({ ...S.weeks[MON].ticks }, { milk: true, oats: true, rice: false, eggs: true }); assert.ok(S.updatedAt > at(12), 'and go up');
});
test('the first open after the update, and the person keeps this phone\'s plan: the other phone\'s ticks stay, on both', async () => {
  for (const later of [3, 12]) { C.startSending(null); store.delete('fuel:common'); C = await import(`../cloud.js?open${++n}`); Object.assign(C.cloud, { client, user: { id: 'me' } }); const S = { ...withPlan(9, { chilli: 4 }), owner: 'me', thisMon: MON }, app = signIn(S, 'phone'); S.weeks[MON].ticks = { eggs: true, rice: false }; Object.assign(app.opened, { uid: 'me', at: at(9), ticks: C.ticksOf(S), first: true }); app.agreed = () => null;
    const theirs = withPlan(later, { chilli: 9 }); theirs.weeks[MON].ticks = { milk: true, oats: true }; put(theirs); await app.syncOnSignIn(); assert.equal(app.asked, 1); assert.equal(S.weeks[MON].portions.chilli, 4); assert.deepEqual(Object.keys(S.weeks[MON].ticks).filter((k) => S.weeks[MON].ticks[k]).sort(), ['eggs', 'milk', 'oats'], `account saved at ${later}`);
    app.agreed = C.agreed; await C.pushState(app.syncable()); assert.deepEqual(Object.keys(row.data.weeks[MON].ticks).filter((k) => row.data.weeks[MON].ticks[k]).sort(), ['eggs', 'milk', 'oats']); }
});
test('signing in when only one side has a plan: weigh-ins from both are kept', async () => {
  for (const [mine, theirs] of [[{ chilli: 4 }, {}], [{}, { chilli: 4 }]]) { C.startSending(null); store.delete('fuel:common'); C = await import(`../cloud.js?open${++n}`); Object.assign(C.cloud, { client, user: { id: 'me' } }); const S = { ...withPlan(5, mine), weights: [{ date: '2026-12-20', kg: 81 }, { date: '2026-12-27', kg: 80 }], thisMon: MON }, app = signIn(S); put(withPlan(50, theirs, { weights: [{ date: '2026-12-20', kg: 82 }, { date: '2026-12-13', kg: 83 }] })); await app.syncOnSignIn();
    assert.equal(app.asked, 0); assert.deepEqual([...S.weights].map((x) => x.date), ['2026-12-13', '2026-12-20', '2026-12-27']); assert.equal(S.weights[1].kg, mine.chilli ? 81 : 82); await C.pushState(app.syncable()); assert.equal(row.data.weights.length, 3); }
});
// ---- what a third review found (28 Dec): old ticks on a new list, questions nobody needed, a change gone without one
const fresh = async (S, pick) => { C.startSending(null); store.delete('fuel:common'); fail = []; row = { user_id: 'me', data: {}, updated_at: at(1) }; C = await import(`../cloud.js?open${++n}`); Object.assign(C.cloud, { client, user: { id: 'me' } }); Object.assign(S, { owner: 'me', thisMon: MON }); const app = signIn(S, pick); Object.assign(app, { maySend: C.maySend, noteActive: () => {}, CM: {}, syncTries: 0, document: { getElementById: () => ({ hidden: true }) } }); vm.runInContext(cut('let lastPull = 0;', '\n}\n') + '\n}', app); app.document = { getElementById: () => ({ hidden: !app.sheet }) }; const focus = app.syncOnFocus; app.syncOnFocus = () => { vm.runInContext('lastPull = 0', app); return focus(); }; return app; };
const up = async (app) => { await C.pushState(app.syncable()); return row.data; }, on = (st) => Object.entries(st.weeks[MON].ticks).filter(([, x]) => x).map(([k]) => k).sort(), ticked = (min, portions, ...keys) => { const st = withPlan(min, portions); st.weeks[MON].ticks = Object.fromEntries(keys.map((k) => [k, true])); return st; }, later = (S, min) => { S.updatedAt = S.planEdit = at(min); };
const clear = (S) => { const w = S.weeks[MON]; vm.runInNewContext(cut('w.portions = {}; for (const k in w.ticks)', 'relayout();'), { w }); };
test('signed out with the plan on the phone, items taken off or the week cleared, signed in again: they stay off with this phone\'s plan, and the account\'s ticks stay with its own', async () => {
  for (const what of ['off', 'clear']) for (const pick of ['phone', 'account']) {
    const S = ticked(1, { chilli: 4 }, 'milk', 'eggs', 'oats'), app = await fresh(S, pick); put(ticked(1, { chilli: 4 }, 'milk', 'eggs', 'oats')); await settled(); const had = C.agreed(); await C.signOut(); C.firstNote(had); assert.equal(C.agreed(), null, 'nobody is signed in');
    if (what === 'off') { S.weeks[MON].ticks.milk = false; S.settings.budget = 44; } else { clear(S); S.weeks[MON].portions = { tuna: 2 }; } S.weeks[MON].ticks.rice = true; S.signedOutEdits = 1; later(S, 5); C.cloud.user = { id: 'me' }; await app.syncOnSignIn(); assert.equal(app.asked, 1);
    assert.deepEqual(on(S), pick === 'phone' ? (what === 'off' ? ['eggs', 'oats', 'rice'] : ['rice']) : (what === 'off' ? ['eggs', 'oats', 'rice'] : ['eggs', 'milk', 'oats', 'rice']), `${what} ${pick}`); assert.deepEqual(on(await up(app)), on(S)); }
});
test('an old page of v103 puts an old plan back: items taken off since stay off, items ticked since stay ticked, whichever plan is chosen', async () => {
  for (const what of ['off', 'clear']) for (const pick of ['phone', 'account']) {
    const S = ticked(1, { chilli: 4 }, 'milk', 'eggs'), app = await fresh(S, pick); put(ticked(1, { chilli: 4 }, 'milk', 'eggs')); await settled(); if (what === 'off') { S.weeks[MON].ticks.milk = false; S.settings.budget = 44; } else { clear(S); S.weeks[MON].portions = { tuna: 2 }; } S.weeks[MON].ticks.rice = true; later(S, 5); await up(app); assert.equal(C.agreed().at, at(5));
    row.data = { ...ticked(1, { chilli: 4 }, 'milk', 'eggs', 'salt'), updatedAt: at(9) }; await app.syncOnSignIn(); assert.equal(app.asked, 1); assert.deepEqual(on(S), what === 'off' ? ['eggs', 'rice', 'salt'] : pick === 'phone' ? ['rice', 'salt'] : ['eggs', 'milk', 'rice', 'salt'], `${what} ${pick}`); }
});
test('the other phone is still on v103 and only it changes the plan, again and again: nobody is asked; nor when it finishes the shop', async () => {
  const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'phone'); put(withPlan(1, { chilli: 4 })); await settled(); S.settings.budget = 41; later(S, 2); await up(app); const from = row.data.stamp;
  for (let i = 1; i < 5; i++) { row.data = { ...structuredClone(row.data), updatedAt: at(10 + i), stamp: from }; row.data.settings.budget = 60 + i; row.data.spendLog = { [MON]: { total: 40 + i } }; if (i % 2) await app.syncOnFocus(); else await app.syncOnSignIn(); assert.equal(app.asked, 0, `change ${i}`); assert.equal(S.settings.budget, 60 + i); }
  S.weeks[MON].ticks.milk = true; S.spendLog = { [MON]: { total: 44.7 } }; S.updatedAt = at(20); row.data = { ...structuredClone(row.data), updatedAt: at(21) }; await app.syncOnSignIn(); assert.equal(app.asked, 0, 'only the shop differs');
});
test('both changed the plan with a tick from the other phone in between: it is still asked', async () => {
  const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'account'); put(withPlan(1, { chilli: 4 })); await settled(); put({ ...ticked(6, { chilli: 4 }, 'milk'), planEdit: at(1) }); await app.syncOnFocus(); assert.equal(C.agreed().at, at(6)); assert.equal(app.asked, 0);
  S.settings.budget = 44; later(S, 9); put({ ...ticked(8, { chilli: 4 }, 'milk'), planEdit: at(5), customRecipes: stew }); await app.syncOnFocus(); assert.equal(app.asked, 1, 'their change was made before the tick that both know');
});
test('this phone\'s own change came through with the answer lost, and the other phone ticked on top: nothing is asked, also when the account still had the old version at first', async () => {
  const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'account'); put(withPlan(1, { chilli: 4 })); await settled(); const old = structuredClone(row); S.settings.budget = 41; S.planEdit = at(5); S.weeks[MON].ticks.eggs = true; S.updatedAt = at(6); fail = [{ message: 'Failed to fetch', status: 0 }]; await C.pushState(app.syncable()); const sent = structuredClone(app.syncable());
  row = old; await app.syncOnSignIn(); assert.equal(C.agreed().at, at(1)); assert.ok(C.agreed().sent.includes(at(6)), 'it may still arrive'); S.settings.budget = 44; later(S, 9); sent.weeks[MON].ticks.milk = true; put({ ...sent, updatedAt: at(8) }); await app.syncOnSignIn(); assert.equal(app.asked, 0); assert.equal(S.settings.budget, 44); assert.deepEqual(on(S), ['eggs', 'milk']);
});
test('the first open after the update, and it is asked: ticks made with no signal stay with either plan; a list that was started again stays empty', async () => {
  for (const pick of ['account', 'phone']) {
    let S = ticked(5, { chilli: 4 }, 'milk', 'eggs'), app = await fresh(S, pick); app.opened.first = true; app.opened.uid = 'me'; app.agreed = () => null; S.settings.budget = 44; put(ticked(12, { chilli: 4 }, 'milk', 'rice')); await app.syncOnSignIn(); assert.equal(app.asked, 1); assert.deepEqual(on(S), ['eggs', 'milk', 'rice'], pick);
    S = ticked(5, { tuna: 2 }); app = await fresh(S, pick); app.opened.first = true; app.opened.uid = 'me'; app.agreed = () => null; put(ticked(12, { chilli: 4 }, 'milk', 'rice')); await app.syncOnSignIn(); assert.deepEqual(on(S), pick === 'phone' ? [] : ['milk', 'rice'], 'cleared and planned again here');
    S = ticked(5, { tuna: 2 }, 'milk', 'rice'); app = await fresh(S, pick); app.opened.first = true; app.opened.uid = 'me'; app.agreed = () => null; put(ticked(12, { chilli: 4 })); await app.syncOnSignIn(); assert.deepEqual(on(S), pick === 'phone' ? ['milk', 'rice'] : [], 'cleared and planned again there'); }
  const S = ticked(9, { chilli: 4 }, 'milk'), app = await fresh(S); app.opened.first = true; app.opened.uid = 'me'; app.agreed = () => null; const older = ticked(3, { chilli: 4 }); older.weeks[MON].ticks.milk = false; put(older); await app.syncOnSignIn(); assert.deepEqual(on(S), ['milk'], 'taken off, sent, and ticked again with no signal');
});
// ---- what a fourth review found (28 Dec), all with a page of v103 still open somewhere or at the first open after the update
test('the other phone is still on v103 and is only opened, or ticks: a change made here is not asked about and stays, also when it could not go up yet', async () => {
  for (const known of [true, false]) { // known: the account's copy says when its plan was changed
    const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'account'); put(withPlan(1, { chilli: 4 })); if (!known) { delete row.data.planEdit; delete row.data.stamp; } await settled(); S.settings.budget = 44; later(S, 5);
    const v103 = (min, f) => { row.data = { ...structuredClone(row.data), updatedAt: at(min) }; f(row.data); };
    v103(9, (x) => { x.weeks[MON].ticks.salt = true; }); await app.syncOnFocus(); assert.equal(app.asked, 0, `known ${known}`); assert.equal(S.settings.budget, 44); assert.deepEqual(on(S), ['salt']);
    v103(12, (x) => { x.weeks[MON].ticks.oats = true; }); await app.syncOnFocus(); assert.equal(app.asked, 0); assert.equal(S.settings.budget, 44, 'the upload had not got through before the other phone was opened again'); assert.deepEqual(on(S), ['oats', 'salt']);
    v103(14, (x) => { x.settings.budget = 31; }); await app.syncOnFocus(); assert.equal(app.asked, 1, 'now both changed the plan'); }
});
test('a page of v103 went on from a newer version than this phone has seen: nothing is asked', async () => {
  { const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'phone'); put(withPlan(1, { chilli: 4 })); await settled(); put(withPlan(5, { chilli: 4 }, { customRecipes: stew })); row.data.updatedAt = at(9); row.data.weeks[MON].ticks.milk = true; await app.syncOnFocus(); assert.equal(app.asked, 0, 'a third phone changed it'); assert.equal(S.customRecipes.length, 1); assert.deepEqual(on(S), ['milk']); }
  const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'phone'); put(withPlan(1, { chilli: 4 })); await settled(); S.settings.budget = 44; later(S, 5); fail = [{ message: 'Failed to fetch', status: 0 }]; await C.pushState(app.syncable());
  put(structuredClone(app.syncable())); row.data.updatedAt = at(9); row.data.customRecipes = stew; await app.syncOnSignIn(); assert.equal(app.asked, 0, 'this phone\'s own change had arrived, only the answer was lost'); assert.equal(S.settings.budget, 44); assert.equal(S.customRecipes.length, 1);
});
test('the first open after the update: ticks go with a list that was started again, also when something is ticked on it already; one meal swapped is not that', async () => {
  for (const pick of ['account', 'phone']) {
    let S = ticked(5, { tuna: 2 }, 'salt'), app = await fresh(S, pick); app.opened.first = true; app.opened.uid = 'me'; app.agreed = () => null; put(ticked(12, { chilli: 4 }, 'milk', 'rice')); await app.syncOnSignIn(); assert.equal(app.asked, 1); assert.deepEqual(on(S), pick === 'phone' ? ['salt'] : ['milk', 'rice'], pick);
    S = ticked(5, { chilli: 4, tuna: 2, pie: 3 }, 'eggs'); app = await fresh(S, pick); app.opened.first = true; app.opened.uid = 'me'; app.agreed = () => null; put(ticked(12, { chilli: 4, tuna: 2, soup: 3 }, 'milk')); await app.syncOnSignIn(); assert.deepEqual(on(S), ['eggs', 'milk'], pick);
    S = ticked(5, { chilli: 4 }, 'salt'); app = await fresh(S, pick); app.opened.first = true; app.opened.uid = 'me'; app.agreed = () => null; put(ticked(12, { chilli: 4, tuna: 2, soup: 3 }, 'milk', 'rice')); await app.syncOnSignIn(); assert.deepEqual(on(S), pick === 'phone' ? ['salt'] : ['milk', 'rice'], `a smaller week with one meal from the old one, ${pick}`); }
});
test('two totals from the till, kept in another order: the plans are the same, so nothing is asked', async () => {
  const till = (total) => ({ total, source: 'till' }), S = withPlan(5, { chilli: 4 }, { spendLog: { '2026-12-21': till(41.2), '2026-12-14': till(38.5) } }), app = await fresh(S, 'account'); app.opened.first = true; app.opened.uid = 'me'; app.agreed = () => null;
  S.settings = { ...app.baseState().settings, ...S.settings }; put(withPlan(3, { chilli: 4 }, { spendLog: { '2026-12-14': till(38.5), '2026-12-21': till(41.2) } })); await app.syncOnSignIn(); assert.equal(app.asked, 0);
});
// ---- what a fifth review found (29 Dec): a page of v103 leaves its mark on what the same device saves after its update
const another = async () => { const c = C; const X = await import(`../cloud.js?open${++n}`); return { on: () => { C = X; Object.assign(X.cloud, { client, user: { id: 'me' } }); store.set('fuel:common:A', store.get('fuel:common') || ''); store.delete('fuel:common'); }, back: () => { C = c; const was = store.get('fuel:common:A'); if (was) store.set('fuel:common', was); } }; };
const updated = async (min, f) => { // the other device: its page of v103 saved the account's copy at `min`, then it opens this version, and f changes something there and saves
  const B = await another(); B.on(); const S = { ...structuredClone(row.data), owner: 'me', thisMon: MON }, app = signIn(S); app.opened.first = true; app.opened.uid = 'me'; app.pushStateSoon = () => {}; await app.syncOnSignIn(); assert.equal(app.asked, 0, 'its own copy'); f(S); S.updatedAt = at(min + 5); await up(app); assert.equal(row.data.updatedAt, at(min + 5)); assert.equal(row.data.stamp, at(min + 5)); B.back();
};
test('a plan made on a page of v103, and that device updates and ticks: it is not taken for an older plan', async () => {
  for (const known of [true, false]) for (const pick of ['account', 'phone']) {
    const S = withPlan(1, { chilli: 4 }), app = await fresh(S, pick); put(withPlan(1, { chilli: 4 })); if (!known) { delete row.data.planEdit; delete row.data.stamp; } await settled(); const old = structuredClone(row.data); S.settings.budget = 44; later(S, 5); await up(app);
    row.data = { ...old, updatedAt: at(9) }; row.data.weeks[MON].portions = { tuna: 2 }; await updated(9, (x) => { x.weeks[MON].ticks.milk = true; x.planEdit ||= at(9); });
    await app.syncOnFocus(); assert.equal(app.asked, 1, `known ${known}`); assert.deepEqual({ ...S.weeks[MON].portions }, pick === 'account' ? { tuna: 2 } : { chilli: 4 }); assert.deepEqual(on(S), ['milk']); await up(app); await app.syncOnFocus(); assert.equal(app.asked, 1, 'once'); }
});
test('a page of v103 puts the old plan back, and that device updates and changes something: the new plan is not gone without a question', async () => {
  for (const known of [true, false]) {
    const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'phone'); put(withPlan(1, { chilli: 4 })); if (!known) { delete row.data.planEdit; delete row.data.stamp; } await settled(); const old = structuredClone(row.data); S.weeks[MON].portions = { tuna: 2 }; later(S, 5); await up(app);
    row.data = { ...old, updatedAt: at(9) }; await updated(9, (x) => { x.weights = [{ date: MON, kg: 80 }]; x.planEdit = at(14); }); await app.syncOnSignIn(); assert.equal(app.asked, 1, `known ${known}`); assert.deepEqual({ ...S.weeks[MON].portions }, { tuna: 2 }); }
});
test('a device that updated after its page of v103 had seen the newest version: nothing is asked, then or later', async () => {
  const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'phone'); put(withPlan(1, { chilli: 4 })); await settled(); S.settings.budget = 44; later(S, 5); await up(app);
  row.data = { ...structuredClone(row.data), updatedAt: at(9) }; row.data.weeks[MON].portions = { tuna: 2 }; await updated(9, (x) => { x.weeks[MON].ticks.milk = true; }); await app.syncOnFocus(); assert.equal(app.asked, 0); assert.deepEqual({ ...S.weeks[MON].portions }, { tuna: 2 }); assert.deepEqual(on(S), ['milk']);
  S.settings.budget = 45; later(S, 20); await up(app); row.data = { ...structuredClone(row.data), updatedAt: at(25) }; row.data.weeks[MON].ticks.salt = true; await app.syncOnFocus(); assert.equal(app.asked, 0, 'v103 went on from that'); assert.equal(S.settings.budget, 45); assert.deepEqual(on(S), ['milk', 'salt']);
});
test('a note that is weeks old: weeks the app has dropped by itself do not make it another plan', async () => {
  const S = withPlan(1, { chilli: 4 }), app = await fresh(S, 'account'); put(withPlan(1, { chilli: 4 })); await settled(); S.thisMon = '2027-01-11'; delete S.weeks[MON]; S.settings.budget = 44; later(S, 5);
  row.data = { ...structuredClone(row.data), updatedAt: at(9) }; delete row.data.weeks[MON]; await app.syncOnFocus(); assert.equal(app.asked, 0); assert.equal(S.settings.budget, 44);
});
test('signing out and clearing the phone with the question left open: the phone is not cleared', async () => {
  const S = withPlan(1, { chilli: 4 }), app = await fresh(S, null); put(withPlan(1, { chilli: 4 })); await settled(); S.settings.budget = 44; later(S, 5); put(withPlan(7, { chilli: 9 })); Object.assign(app, { pushState: C.pushState, maySend: C.maySend }); vm.runInContext(cut('async function saveNow(', '\n'), app);
  assert.equal(await app.saveNow(), false); assert.equal(app.asked, 1, 'asked once, not three times'); app.pick = 'phone'; assert.notEqual(await app.saveNow(), false); assert.equal(row.data.settings.budget, 44); assert.match(SRC, /if \(\(await saveNow\(\)\.catch\(\(\) => \{\}\)\) === false && v === 'clear'\) return/);
});
test('brought to the front with a sheet still open: the account is read once the sheet has gone', async () => {
  const S = withPlan(1, { chilli: 4 }), app = await fresh(S); put(withPlan(1, { chilli: 4 })); await settled(); put(withPlan(7, { chilli: 9 })); app.sheet = true; app.later = []; await app.syncOnFocus(); assert.deepEqual([...app.later], [3000]); assert.equal(S.weeks[MON].portions.chilli, 4); app.sheet = false; await app.syncOnFocus(); assert.equal(S.weeks[MON].portions.chilli, 9);
});
test('a question waits for a sheet that is open, such as the one for a new password', async () => {
  const S = { ...withPlan(5, { chilli: 4 }), thisMon: MON }, app = signIn(S, 'phone'); put(withPlan(9, { chilli: 9 })); app.sheet = true; await app.syncOnSignIn(); assert.equal(app.asked, 0); assert.deepEqual(app.later, [3000]); app.sheet = false; await app.syncOnSignIn(); assert.equal(app.asked, 1);
});
test('a total typed in from the till is not replaced by the list price', () => {
  const S = { settings: { budget: 50 }, activeWeek: MON, spendLog: { [MON]: { total: 33.33, source: 'till' } } }, ctx = vm.createContext({ S, shopTotals: () => ({ chosen: { shop: 'aldi', comparable: 18.96, weekly: 18.96, lines: [{ id: 'milk' }] } }), iso: () => MON, toast: () => {}, P: { gbp: String, SHOP_NAMES: {} } }); vm.runInContext(cut('function shopDone(', '\n// Plain-text version'), ctx);
  const w = { ticks: { 'aldi:milk': true } }; ctx.shopDone(w); assert.ok(w.done); assert.equal(S.spendLog[MON].total, 33.33); w.ticks['aldi:milk'] = false; ctx.shopDone(w); assert.equal(w.done, undefined); assert.equal(S.spendLog[MON].total, 33.33); delete S.spendLog[MON].source; w.ticks['aldi:milk'] = true; ctx.shopDone(w); assert.equal(S.spendLog[MON].total, 18.96);
});
test('two phones that both count on from a time in the future never give their versions the same one', () => {
  const ctx = vm.createContext({}); vm.runInContext(cut('const stampAfter', 'function save(').replace('const stampAfter', 'var stampAfter'), ctx); const far = '2099-01-01T00:00:00.000Z', got = new Set(Array.from({ length: 200 }, () => ctx.stampAfter(far))); assert.ok(got.size > 150, `${got.size} of 200 differ`); for (const x of got) assert.ok(x > far); assert.ok(ctx.stampAfter('') <= new Date().toISOString());
});
test('something the account has never had goes up after the other phone\'s plan has come in', async () => {
  const S = onPhone(1, 'milk'), app = phone(S); await settled(); S.weighIns = [{ kg: 80 }]; S.updatedAt = at(2); S.planEdit = at(1); row.data = { ...plan(3, 'milk'), settings: { onboarded: true } }; app.settle((await C.pullState()).data);
  assert.ok(S.updatedAt > at(3)); C.startSending('me'); await C.pushState(app.syncable()); assert.deepEqual(row.data.weighIns, [{ kg: 80 }]);
  const sentSoFar = sent.length; app.settle((await C.pullState()).data); await C.pushState(app.syncable()); assert.equal(sent.length, sentSoFar, 'once');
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
  C.cloud.client = { ...client, auth: { ...client.auth, signOut: async () => {} } }; await C.signOut(); C.cloud.user = { id: 'me' }; assert.equal(C.agreed(), null); assert.equal(store.get('fuel:common'), undefined);
});
test('the service worker never answers an account request from its store', async () => {
  const on = {}, kept = [], old = new Response('{"plan":"old"}'), self = { addEventListener: (k, fn) => { on[k] = fn; } }; let net;
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: { open: async () => ({ put: (q) => kept.push(q.url) }), match: async () => old }, fetch: () => net(), Response, URL });
  const ask = (method = 'GET') => { let p = null; on.fetch({ request: { method, url: 'https://project.supabase.co/rest/v1/user_state?select=data' }, respondWith: (x) => { p = x; } }); return p; };
  net = async () => new Response('{"plan":"new"}'); assert.equal(await (await ask()).text(), '{"plan":"new"}');
  net = async () => { throw new TypeError('Failed to fetch'); }; assert.equal((await ask()).status, 504); assert.equal(ask('POST'), null, 'uploads are left alone'); assert.deepEqual(kept, []);
});
