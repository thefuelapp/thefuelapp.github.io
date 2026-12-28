// Saving a plan to an account (cloud.js, "state sync"): an older copy must never replace a newer one. A pretend server keeps one row per person and
// can be told to fail, to be slow, or to refuse the "only if it changed" question. Run from app/: node --test tests/*.mjs
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { CONFIG } = await import('../config.js');

const at = (min) => new Date(Date.UTC(2026, 11, 28, 9, min)).toISOString();
let C, n = 0, uid, rows, asked, sent, fail, hold, busy, most;
const land = async (kind) => { const e = fail.length && fail[0].kind === kind ? fail.shift() : null; busy++; most = Math.max(most, busy); if (hold) await hold; await null; busy--; return e; };
// just enough of the Supabase client for the calls cloud.js makes
const client = { from: () => ({
  select: () => { const q = { not: null, eq: () => q, neq: (k, v) => { assert.equal(k, 'data->>updatedAt'); q.not = v; return q; }, abortSignal: () => q,
    maybeSingle: async () => { asked.push(q.not); const e = await land(q.not ? 'filter' : 'read') || (q.not ? await land('read') : null); if (e) return { data: null, error: { message: e.message || 'no' }, status: e.status }; const r = rows[uid]; return { data: r && r.data.updatedAt !== q.not ? structuredClone(r) : null, error: null, status: 200 }; } }; return q; },
  upsert: (row) => { const copy = structuredClone(row); return { abortSignal: async () => { const e = await land('send'); if (!e || e.lands) { rows[copy.user_id] = copy; sent.push(copy.data.updatedAt); } return e ? { error: { message: e.message || 'no' }, status: e.status } : { error: null, status: 201 }; } }; },
  update: (patch) => { const p = structuredClone(patch), is = {}; const q = { eq: (k, v) => { is[k] = v; return q; }, select: () => q, abortSignal: () => q, then: (ok, no) => run().then(ok, no) };
    const run = async () => { const id = is.user_id; if (!p.data) { sent.push(Object.keys(p).join()); if (rows[id]) Object.assign(rows[id], p); return { error: null }; }
      const e = (fail[0]?.kind === 'filter' ? await land('filter') : null) || await land('send'), hit = rows[id] && rows[id].data.updatedAt === is['data->>updatedAt'];
      if (hit && (!e || e.lands)) { Object.assign(rows[id], p); sent.push(p.data.updatedAt); } return e ? { error: { message: e.message || 'no' }, status: e.status } : { data: hit ? [{ user_id: id }] : [], error: null, status: 200 }; }; return q; },
}) };
const account = (min, more) => { rows[uid] = { user_id: uid, data: { updatedAt: at(min), ...more }, updated_at: at(min) }; };
const MON = '2026-12-28', week = (...on) => ({ weeks: { [MON]: { ticks: Object.fromEntries(on.map((k) => [k, true])) } } });
const phone = (min) => { const s = { updatedAt: at(min) }; C.pushStateSoon(() => ({ ...s }), 1e8); return s; }; // the timer is never waited for here: pushState() is called by hand
beforeEach(async () => { mock.timers.reset(); store.clear(); rows = {}; asked = []; sent = []; fail = []; hold = null; busy = 0; most = 0; uid = `person-${++n}`; C = await import(`../cloud.js?${n}`); Object.assign(C.cloud, { client, user: { id: uid }, error: null }); C.onNewerCopy(() => {}); });
afterEach(() => { C.cloud.user = null; C.pushState(); }); // a fresh cloud.js for every test, and no timer left behind

test('an edit is always stamped later than the copy it was made on, even with a slow clock', () => {
  const now = Date.parse(at(10));
  assert.equal(C.stampAfter(at(5), now), at(10)); assert.equal(C.stampAfter(undefined, now), at(10)); assert.equal(C.stampAfter('rubbish', now), at(10));
  assert.ok(C.isNewer(C.stampAfter(at(20), now), at(20)), 'this phone is ten minutes behind the one that made the copy'); assert.ok(C.isNewer(C.stampAfter(at(10), now), at(10)));
});
test('newer means later; the same moment or nothing there is not newer', () => {
  assert.equal(C.isNewer(at(2), at(1)), true); assert.equal(C.isNewer(at(1), at(1)), false); assert.equal(C.isNewer(at(1), at(2)), false);
  assert.equal(C.isNewer(undefined, at(1)), false); assert.equal(C.isNewer(at(1), undefined), true); assert.equal(C.isNewer(null, null), false);
});
test('nothing is sent until the account has been read and the app says go', async () => {
  account(1); phone(5); await C.pushState(); assert.deepEqual(sent, []);
  const r = await C.pullState(null); await C.pushState(); assert.deepEqual(sent, [], 'read, but not yet decided which copy to keep');
  C.builtOn(r.data); C.startSending(uid); await C.pushState(); assert.deepEqual(sent, [at(5)]);
});
test('a read that fails is false, never "nothing saved"', async () => {
  account(1); fail = [{ kind: 'read', status: 0, message: 'Failed to fetch' }]; assert.equal(await C.pullState(null), false);
  assert.equal((await C.pullState(null)).data.updatedAt, at(1)); delete rows[uid]; assert.equal(await C.pullState(null), null);
  C.cloud.user = null; assert.equal(await C.pullState(null), false);
});
test('no signal, as the service worker puts it (504), is not an answer from the server: not "nothing saved", and not "the filter is refused"', async () => {
  account(1); C.builtOn((await C.pullState(null)).data); C.startSending(uid); phone(5); asked = []; fail = [{ kind: 'filter', status: 504, message: 'No signal' }];
  assert.equal(await C.pullState(at(1)), false); assert.deepEqual(asked, [at(1)], 'not asked again without the filter'); assert.deepEqual(sent, []);
  assert.equal(await C.pullState(at(1)), null); assert.deepEqual(asked, [at(1), at(1)], 'the filter is still in use');
});
test('the service worker: account requests are always live, never kept, and with no signal get a plain answer at once', async () => {
  const on = {}, kept = []; let net; const old = new Response('{"plan":"old"}'); const store = { put: async (q) => { kept.push(q.url); }, addAll: async () => {}, match: async () => old, keys: async () => [] };
  const self = { location: new URL('https://app.example.invalid/app/sw.js'), clients: { claim: async () => {} }, skipWaiting: async () => {}, addEventListener: (k, fn) => { on[k] = fn; } };
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: { open: async () => store, match: async () => old, keys: async () => [], delete: async () => {} }, fetch: (q) => net(q), crypto: webcrypto, Response, URL, TextEncoder, console });
  const ask = (method = 'GET') => { let p = null; on.fetch({ request: { method, url: `${CONFIG.SUPABASE_URL}/rest/v1/user_state?select=data`, mode: 'cors' }, respondWith: (x) => { p = x; }, waitUntil: () => {} }); return p; };
  net = async () => new Response('{"plan":"new"}'); assert.equal(await (await ask()).text(), '{"plan":"new"}');
  net = async () => { throw new TypeError('Failed to fetch'); }; const r = await ask(); assert.equal(r.status, 504); assert.equal((await r.json()).message, 'No signal');
  assert.equal(ask('POST'), null, 'uploads are left alone'); await null; assert.deepEqual(kept, []);
});
test('a copy this phone already has does not come down or go up again; a changed one does', async () => {
  account(1); C.builtOn((await C.pullState(null)).data); C.startSending(uid); phone(1); asked = [];
  assert.equal(await C.pullState(at(1)), null); assert.deepEqual(asked, [at(1)]); await C.pushState(); assert.deepEqual(sent, []);
  account(3); assert.equal((await C.pullState(at(1))).data.updatedAt, at(3));
  assert.equal((await C.pullState(at(1))).data.updatedAt, at(3), 'still on the old copy (it was busy when the new one came): it gets it again');
});
test('a server that refuses the filter gets the plain question, and is not asked with it again', async () => {
  account(1); C.builtOn((await C.pullState(null)).data); account(3); asked = []; fail = [{ kind: 'filter', status: 400 }];
  assert.equal((await C.pullState(at(1))).data.updatedAt, at(3)); assert.deepEqual(asked, [at(1), null]);
  C.builtOn(rows[uid].data); asked = []; assert.equal(await C.pullState(at(3)), null, 'the version it has is not news'); assert.deepEqual(asked, [null]);
  C.startSending(uid); phone(5); await C.pushState(); assert.deepEqual(asked, [null, null], 'it looks before it sends'); assert.equal(rows[uid].data.updatedAt, at(5));
});
test('one upload at a time, in order, and edits made meanwhile go in the next one', async () => {
  await C.pullState(null); C.startSending(uid); const s = phone(1); let go; hold = new Promise((r) => { go = r; });
  const all = [C.pushState()]; await null; await null; for (const m of [2, 3, 4]) { s.updatedAt = at(m); all.push(C.pushState()); }
  hold = null; go(); await Promise.all(all); assert.deepEqual(sent, [at(1), at(4)]); assert.equal(most, 1); assert.equal(rows[uid].data.updatedAt, at(4));
});
test('after a lost line the account is read again first: something newer there stays, and is handed to the app', async () => {
  mock.timers.enable({ apis: ['setTimeout'] }); let got = null; C.onNewerCopy((r) => { got = r; });
  await C.pullState(null); C.startSending(uid); phone(2); fail = [{ kind: 'send', status: 0, message: 'Failed to fetch' }]; await C.pushState(); assert.deepEqual(sent, []);
  account(9); await C.pushState(); assert.deepEqual(sent, []); assert.equal(got.data.updatedAt, at(9)); assert.equal(rows[uid].data.updatedAt, at(9));
});
test('after a lost line: an upload that had arrived is not repeated, one that had not is sent by itself', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  await C.pullState(null); C.startSending(uid); const s = phone(2); fail = [{ kind: 'send', status: 0, lands: true }]; await C.pushState(); await C.pushState(); assert.deepEqual(sent, [at(2)]);
  s.updatedAt = at(4); fail = [{ kind: 'send', status: 503 }]; await C.pushState(); assert.deepEqual(sent, [at(2)]);
  mock.timers.tick(60000); await C.pullState(at(4)); await C.pushState(); assert.deepEqual(sent, [at(2), at(4)]);
});
test('an upload only replaces the version this phone has seen: ticks made on both phones meanwhile are all there', async () => {
  account(1, week('a')); C.builtOn((await C.pullState(null)).data); C.startSending(uid); const S = { updatedAt: at(5), planEdit: at(1), ...week('a', 'mine') }; C.pushStateSoon(() => ({ ...S }), 1e8);
  account(4, { planEdit: at(1), ...week('a', 'theirs') }); // the other phone, after this one last looked
  C.onNewerCopy((r) => { C.keepTicks(C.agreedTicks(), S.weeks, r.data.weeks); C.builtOn(r.data); S.updatedAt = at(6); });
  await C.pushState(); assert.deepEqual(sent, [at(6)]); assert.deepEqual(Object.keys(rows[uid].data.weeks[MON].ticks).sort(), ['a', 'mine', 'theirs']);
});
test('a newer version the app could not take yet (a sheet is open) is not replaced by the next edit either', async () => {
  mock.timers.enable({ apis: ['setTimeout'] }); account(1); C.builtOn((await C.pullState(null)).data); C.startSending(uid); const s = phone(1); account(4);
  assert.equal((await C.pullState(at(1))).data.updatedAt, at(4)); s.updatedAt = at(5); await C.pushState(); assert.deepEqual(sent, []); assert.equal(rows[uid].data.updatedAt, at(4));
});
test('a server that refuses the filter on an upload: it looks first, then sends', async () => {
  account(1); C.builtOn((await C.pullState(null)).data); C.startSending(uid); phone(5); asked = []; fail = [{ kind: 'filter', status: 400 }]; await C.pushState();
  assert.deepEqual(asked, [null]); assert.deepEqual(sent, [at(5)]);
});
test('its own upload, whose answer was lost, is not taken for the other phone', async () => {
  mock.timers.enable({ apis: ['setTimeout'] }); account(1, week()); C.builtOn((await C.pullState(null)).data); C.startSending(uid); const S = { updatedAt: at(2), ...week('a') }; C.pushStateSoon(() => ({ ...S }), 1e8);
  let asks = 0; C.onNewerCopy(() => { asks++; }); fail = [{ kind: 'send', status: 0, lands: true }]; await C.pushState(); assert.equal(rows[uid].data.updatedAt, at(2));
  S.updatedAt = at(3); S.weeks[MON].ticks.a = false; await C.pushState(); assert.equal(asks, 0); assert.equal(rows[uid].data.weeks[MON].ticks.a, false, 'an item unticked again stays unticked');
});
test('a phone with no room left to store the note still sends, and still only over the version it has seen', async () => {
  const set = localStorage.setItem; localStorage.setItem = () => { throw new Error('full'); };
  try { account(1); C.builtOn((await C.pullState(null)).data); C.startSending(uid); const s = phone(2); await C.pushState(); assert.deepEqual(sent, [at(2)]); account(4); s.updatedAt = at(5); await C.pushState(); assert.deepEqual(sent, [at(2)]); } finally { localStorage.setItem = set; }
});
test('ticks: what either phone ticked or unticked since they last agreed is kept', () => {
  const agreed = { [MON]: { a: true, b: true } }, onto = week('a', 'b', 'x').weeks, from = { [MON]: { ticks: { a: true, b: false, y: true } }, '2027-01-04': { ticks: { z: true } } };
  assert.equal(C.keepTicks(agreed, onto, from), true); assert.deepEqual(onto, { [MON]: { ticks: { a: true, b: false, x: true, y: true } } });
  assert.equal(C.keepTicks(agreed, onto, from), false, 'nothing left to do'); assert.equal(C.keepTicks(null, week().weeks, from), false, 'not known what they agreed on: the copy that wins is left as it is');
});
test('which plan wins: the newest change to the plan, and a tick is not one', () => {
  const st = (plan, last) => ({ planEdit: plan && at(plan), updatedAt: at(last) });
  assert.equal(C.theirsWins(st(4, 4), st(1, 9)), true, 'they changed the plan, this phone only ticked later'); assert.equal(C.theirsWins(st(1, 9), st(4, 4)), false, 'the other way round');
  assert.equal(C.theirsWins(st(1, 3), st(1, 5)), true, 'only ticks on both: theirs, with ours put back on'); assert.equal(C.theirsWins(st(4, 4), st(6, 6)), false); assert.equal(C.theirsWins(st(6, 6), st(4, 4)), true);
  assert.equal(C.theirsWins(st(4, 4), st(6, 6), at(1)), true, 'a change made in the first moments, before the account had answered, gives way'); assert.equal(C.theirsWins(st(1, 4), st(6, 6), at(1)), false, 'but not to a tick');
  assert.equal(C.theirsWins(st(null, 5), st(null, 4)), true, 'copies from before v104 go by the last change'); assert.equal(C.theirsWins(st(null, 4), st(null, 5)), false);
});
test('an upload with no answer is given up after a while, and does not hold up the next', async () => {
  mock.timers.enable({ apis: ['setTimeout'] }); await C.pullState(null); C.startSending(uid); phone(2); hold = new Promise(() => {});
  const p = C.pushState(); for (let i = 0; i < 9; i++) await null; mock.timers.tick(21000); await p; hold = null; await C.pushState(); assert.deepEqual(sent, [at(2)]);
});
test('every new sign-in has to be read first', async () => {
  await C.pullState(null); C.startSending(uid); phone(2); await C.pushState(); assert.deepEqual(sent, [at(2)]);
  uid = `person-${++n}`; C.cloud.user = { id: uid }; assert.equal(C.maySend(), false); await C.pushState(); assert.equal(rows[uid], undefined); assert.deepEqual(sent, [at(2)]);
});
test('"used today" is one small write a day that touches no plan', async () => {
  account(1); await C.noteActive(); await C.noteActive(); assert.deepEqual(sent, ['updated_at']); assert.equal(rows[uid].data.updatedAt, at(1));
  C.cloud.user = null; store.clear(); await C.noteActive(); assert.equal(sent.length, 1);
});
test('signed in on this phone is known before the library has loaded', () => {
  assert.equal(C.signedInHere(), false); store.set(`sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`, '{}'); assert.equal(C.signedInHere(), true);
});
