// Premium held on an account, on a phone that cannot reach the server (cloud.js). The sign-in library is a stand-in that behaves as the real one does:
// a sign-in over an hour old has to be renewed; with no signal it answers "no session" but keeps the sign-in on the phone, and when the server refuses it, it
// deletes it. Run from app/: node --test tests/*.mjs
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import './helpers/offline.mjs'; // no test uses the network

registerHooks({ resolve: (spec, ctx, next) => (/^https:.*supabase-js/.test(spec) ? { url: 'data:text/javascript,export const createClient = (...a) => globalThis.fakeSupabase(...a);', shortCircuit: true } : next(spec, ctx)) });
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { CONFIG } = await import('../config.js'); const C = await import('../cloud.js');
const KEY = `sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`; // where the library keeps the sign-in

const session = (id) => ({ access_token: 'x', refresh_token: 'r', user: { id, email: `${id}@example.com` } }), days = (n) => new Date(Date.now() + n * 86400000).toISOString(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const phone = ({ who = 'ann', plan = { uid: 'ann', plan: 'year', expires: days(300) } } = {}) => { store.clear(); if (who) store.set(KEY, JSON.stringify(session(who))); if (plan) store.set('fuel:plan', JSON.stringify(plan)); };
let say;
const noSignal = async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } }), refused = async () => { store.delete(KEY); return { data: { session: null }, error: { name: 'AuthApiError' } }; }, good = async () => ({ data: { session: JSON.parse(store.get(KEY) || 'null') } });
const row = (plan, expires_at = null) => async () => ({ data: plan && { plan, expires_at }, error: null }), rowLost = async () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } });
async function open({ signIn = good, answer = rowLost } = {}) {
  Object.assign(C.cloud, { client: null, user: null, plan: null, planExpires: null, status: 'loading', error: null });
  globalThis.fakeSupabase = () => ({ auth: { getSession: signIn, onAuthStateChange: (f) => { say = f; }, signOut: async () => { store.delete(KEY); return { error: null }; } }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => answer() }) }) }) });
  await C.initCloud(); return C.hasAccess();
}
beforeEach(() => { C.onCloudChange(() => {}); });

test('Premium on the account stays on with no signal, however old the sign-in is', async () => {
  phone(); assert.equal(await open({ signIn: noSignal }), true); assert.equal(C.cloud.planExpires, JSON.parse(store.get('fuel:plan')).expires, 'with its own end date');
  say('INITIAL_SESSION', null); await wait(2); assert.equal(C.hasAccess(), true); assert.ok(store.has('fuel:plan'), 'and at the open after that');
  phone({ plan: { uid: 'ann', plan: 'lifetime', expires: null } }); assert.equal(await open({ signIn: noSignal }), true);
});
test('signal back: the server is asked, and its answer counts', async () => {
  phone(); await open({ signIn: noSignal, answer: row('year', days(300)) }); say('TOKEN_REFRESHED', session('ann')); await wait(2); assert.equal(C.cloud.user.id, 'ann'); assert.equal(C.hasAccess(), true);
  phone(); await open({ signIn: noSignal, answer: row(null) }); say('TOKEN_REFRESHED', session('ann')); await wait(2); assert.equal(C.hasAccess(), false); assert.equal(store.has('fuel:plan'), false); assert.equal(await open({ signIn: noSignal }), false, 'and it stays ended with no signal');
});
test('nobody whose access has ended gets in', async () => {
  phone({ plan: { uid: 'ann', plan: 'year', expires: days(-1) } }); assert.equal(await open({ signIn: noSignal }), false, 'past its end date');
  phone({ plan: null }); assert.equal(await open({ signIn: noSignal }), false, 'never had one');
  phone({ who: 'ben' }); assert.equal(await open({ signIn: noSignal }), false, 'someone else is signed in');
  phone({ who: null }); assert.equal(await open(), false, 'signed out'); globalThis.fakeSupabase = null; await C.initCloud(); assert.equal(C.hasAccess(), false, 'signed out, and the library cannot be fetched');
  phone(); assert.equal(await open({ signIn: refused }), false, 'the server refused the sign-in'); globalThis.fakeSupabase = null; await C.initCloud(); assert.equal(C.hasAccess(), false, 'and at the next open');
  phone(); assert.equal(await open({ answer: row('year', days(-1)) }), false, 'the server says it is over');
  phone({ plan: { uid: 'ann', plan: 'year', expires: new Date(Date.now() + 40).toISOString() } }); assert.equal(await open({ signIn: noSignal }), true); await wait(60); assert.equal(C.hasAccess(), false, 'it runs out while the app is open');
});
test('signing out ends it, even with an answer still on its way', async () => {
  phone(); await open({ signIn: noSignal }); await C.signOut(); assert.equal(C.hasAccess(), false); assert.equal(store.has('fuel:plan'), false);
  phone(); let answer; await open({ answer: row('year', days(300)) }); globalThis.fakeSupabase = null; C.cloud.client.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: () => new Promise((r) => { answer = r; }) }) }) });
  const asking = C.refreshAccess(); await wait(2); await C.signOut(); answer({ data: { plan: 'year', expires_at: days(300) }, error: null }); await asking; assert.equal(C.hasAccess(), false); assert.equal(store.has('fuel:plan'), false);
});
test('a server that does not answer: open on what the phone knows after three seconds, until the answer comes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const soon = () => new Promise(setImmediate); let reply; phone(); const opening = open({ signIn: () => new Promise((r) => { reply = r; }), answer: row(null) }); await soon();
  t.mock.timers.tick(2900); assert.equal(C.hasAccess(), false, 'a good line is left to answer first'); t.mock.timers.tick(200); assert.equal(C.hasAccess(), true);
  reply({ data: { session: session('ann') } }); assert.equal(await opening, false, 'the server says no'); assert.equal(store.has('fuel:plan'), false);
});
test('opening: the plan this phone remembers counts at once, only for the person whose sign-in and meals are on it', () => {
  const at = (owner, o) => { phone(o); Object.assign(C.cloud, { user: null, plan: null, planExpires: null, status: 'loading' }); return [C.openOnSavedPlan(owner), C.hasAccess()]; };
  assert.deepEqual(at('ann'), [true, true]); assert.deepEqual(at('ann', { plan: { uid: 'ann', plan: 'lifetime', expires: null } }), [true, true]);
  for (const [owner, o, why] of [['ben', {}, 'the meals are someone else’s'], [undefined, {}, 'nobody’s meals'], ['ann', { who: null }, 'signed out'], ['ann', { who: 'ben' }, 'someone else signed in'], ['ann', { plan: null }, 'never paid'], ['ann', { plan: { uid: 'ben', plan: 'year', expires: null } }, 'someone else’s plan'], ['ann', { plan: { uid: 'ann', plan: 'year', expires: days(-1) } }, 'past its end date']]) assert.deepEqual(at(owner, o), [false, false], why);
});
test('let in on the phone’s word, and the server says the plan has ended: shut, and forgotten', async () => {
  phone(); C.openOnSavedPlan('ann'); assert.equal(C.hasAccess(), true); assert.equal(await open({ answer: row(null) }), false); assert.equal(C.openOnSavedPlan('ann'), false, 'and the next open waits');
});
test('the question whether they have paid hangs: asked again every 10 seconds, and nobody is let in as if they had not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }); const soon = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); }, hang = () => new Promise(() => {}), yes = row('year', days(300));
  const start = async (...answers) => { phone({ plan: null }); const s = { asked: 0, told: [] }; const opening = open({ answer: () => (answers[s.asked++] || hang)() }); C.onCloudChange((c) => { s.told.push(c.status); }); s.opened = opening; await soon(); return s; };
  let s = await start(hang, yes); t.mock.timers.tick(9000); await soon(); assert.equal(s.asked, 1); assert.ok(!s.told.includes('signed-in'), 'not in, and not told anything about paying'); t.mock.timers.tick(1000); await soon(); assert.equal(s.asked, 2); assert.equal(C.cloud.status, 'signed-in'); assert.equal(C.hasAccess(), true); await s.opened;
  t.mock.timers.tick(60000); await soon(); assert.equal(s.asked, 2, 'answered: not asked again');
  let late; s = await start(() => new Promise((r) => { late = r; }), rowLost, hang); t.mock.timers.tick(20000); await soon(); assert.equal(s.asked, 3); assert.ok(!s.told.includes('signed-in'), 'a later one that is lost says nothing about them'); late({ data: { plan: 'lifetime', expires_at: null }, error: null }); await soon(); assert.equal(C.cloud.plan, 'lifetime', 'the first answer, late, still counts'); assert.equal(C.cloud.status, 'signed-in');
  s = await start(yes); await s.opened; let n = 0; C.cloud.client.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: () => { n++; return Promise.reject(new Error('broke')); } }) }) }); await assert.rejects(C.refreshAccess()); t.mock.timers.tick(60000); await soon(); assert.equal(n, 1, 'one that breaks does not leave it asking for good');
  s = await start(hang, yes); assert.equal(C.hasAccess(), false); await C.refreshAccess(); assert.equal(C.hasAccess(), true, 'they come back to the app: asked there and then'); t.mock.timers.tick(60000); await soon(); assert.equal(s.asked, 2, 'and the old look stops asking');
});
test('asked again while the first still hangs: under another address, as Chrome holds back the same one, and never more than six at once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }); const C = await import('../cloud.js?hangs'); phone({ plan: null }); const asked = []; let ok; C.cloud.user = { id: 'ann' }; C.cloud.client = { from: () => ({ select: (facts) => { asked.push(facts); return { eq: () => ({ maybeSingle: () => new Promise((r) => { ok = r; }) }) }; } }) };
  const first = C.refreshAccess(); for (const n of [2, 3, 4, 5, 6, 6, 6]) { t.mock.timers.tick(10000); await new Promise(setImmediate); assert.equal(asked.length, n); } assert.equal(new Set(asked).size, 6); for (const f of asked) assert.deepEqual(f.split(', ').sort(), ['expires_at', 'plan', 'source']); ok({ data: null, error: null }); await first;
});
