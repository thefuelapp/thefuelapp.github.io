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
