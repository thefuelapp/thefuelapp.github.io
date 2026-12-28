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
const phone = (S) => { const no = () => {}, ctx = vm.createContext({ S, cloud: C.cloud, agreed: C.agreed, agree: C.agree, ticksOf: C.ticksOf, addTicks: C.addTicks, opened: { at: S.updatedAt, ticks: C.ticksOf(S), sent: [] }, baseState: () => ({ settings: {} }), W: () => S.weeks[MON], save: () => { const now = JSON.stringify(S.weeks); if (now !== ctx.last) S.updatedAt = ctx.stampAfter(S.updatedAt); ctx.last = now; }, introOpen: () => false, bustCaches: no, setupWeeks: () => { ctx.last = JSON.stringify(S.weeks); }, hideUndo: no, applyTheme: no, shopDone: no, render: no, toast: no, closeIntro: no, planAdd: null });
  vm.runInContext(cut('function cleanState(', 'function syncable(') + cut('const stampAfter', 'function save(').replace('const stampAfter', 'var stampAfter') + cut('function settle(', 'function syncLater('), ctx); return ctx; };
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
  const S = onPhone(1, 'milk'), app = phone(S); C.agree(at(3), { [MON]: { milk: true, eggs: true } }); row.data = plan(3, 'milk', 'eggs');
  app.settle((await C.pullState()).data); assert.deepEqual({ ...S.weeks[MON].ticks }, { milk: true, eggs: true }); C.startSending('me'); await C.pushState(S); assert.deepEqual(sent, []);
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
