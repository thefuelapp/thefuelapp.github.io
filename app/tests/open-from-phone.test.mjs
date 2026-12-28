// Opening on what this phone already knows (cloud.js: openFromPhone): who gets straight in, who waits for the server, and when the door comes
// back down. The Supabase library is swapped for a stand-in that fails the way the real one does. Run from app/: node --test tests/*.mjs
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => (/^https:.*supabase-js/.test(spec) ? { url: 'data:text/javascript,export const createClient = (...a) => globalThis.fakeSupabase(...a);', shortCircuit: true } : next(spec, ctx)) });
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const { CONFIG } = await import('../config.js');
const C = await import('../cloud.js');
const A = 'user-a', B = 'user-b', SESSION = `sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`; // the name the library itself would pick
const session = (id) => ({ access_token: 'x', refresh_token: 'r', expires_at: 1, user: { id } });
const phone = ({ signedInAs = A, plan = { uid: A, plan: 'lifetime', expires: null } } = {}) => { if (signedInAs) store.set(SESSION, JSON.stringify(session(signedInAs))); if (plan) store.set('fuel:plan', JSON.stringify(plan)); };
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
// getSession: what the library answers at start-up. row: the entitlements answer. say(event, session): something happens to the sign-in later on.
let say, options;
function server({ getSession = async () => ({ data: { session: session(A) } }), row = async () => ({ data: { plan: 'lifetime', expires_at: null }, error: null }) } = {}) {
  globalThis.fakeSupabase = (url, key, o) => { options = o; return { auth: { getSession, onAuthStateChange: (fn) => { say = fn; } }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: row }) }) }) }; };
}
const settle = () => new Promise((r) => setTimeout(r, 5));
beforeEach(() => { store.clear(); Object.assign(C.cloud, { client: null, user: null, plan: null, planExpires: null, status: 'loading', error: null }); server(); });

test('a paid account that is still signed in on this phone opens before anything is asked', () => {
  phone(); assert.equal(C.openFromPhone(A), true); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.user, null, 'opening the door is not signing in');
  phone({ plan: { uid: A, plan: 'yearly', expires: inDays(30) } }); assert.equal(C.openFromPhone(A), true); assert.ok(C.cloud.planExpires);
});
test('everyone else waits for the server', () => {
  const waits = (why, set, owner = A) => { store.clear(); C.cloud.plan = null; set(); assert.equal(C.openFromPhone(owner), false, why); assert.equal(C.hasAccess(), false, why); };
  waits('nothing on the phone', () => {});
  waits('signed out', () => phone({ signedInAs: null }));
  waits('no plan kept', () => phone({ plan: null }));
  waits('the plan kept is someone else\'s', () => phone({ plan: { uid: B, plan: 'lifetime', expires: null } }));
  waits('someone else is signed in', () => phone({ signedInAs: B }));
  waits('the meals on the phone are someone else\'s', () => phone(), B);
  waits('nobody\'s name is on the meals', () => phone(), null);
  waits('past its end date', () => phone({ plan: { uid: A, plan: 'yearly', expires: inDays(-1) } }));
  waits('an end date that is not a date', () => phone({ plan: { uid: A, plan: 'yearly', expires: 'soon' } }));
  waits('an empty plan', () => phone({ plan: { uid: A, plan: '' } }));
  for (const junk of ['', '{', 'null', '[]', '5', '"x"', '{}', '{"user":{}}', '{"user":{"id":"user-a"}}', '{"refresh_token":"r"}', '{"refresh_token":"r","user":null}']) waits(`sign-in reads ${junk}`, () => { phone(); store.set(SESSION, junk); });
  for (const junk of ['', '{', 'null', '[]', '5', '"x"', '{}', '{"plan":"lifetime"}']) waits(`plan reads ${junk}`, () => { phone(); store.set('fuel:plan', junk); });
  waits('no name anywhere', () => { store.set(SESSION, '{"refresh_token":"r"}'); store.set('fuel:plan', '{"plan":"lifetime"}'); }, null);
});
test('storage that cannot be read is a wait, not a crash', () => {
  const real = globalThis.localStorage; globalThis.localStorage = { getItem() { throw new Error('blocked'); } };
  try { assert.equal(C.openFromPhone(A), false); } finally { globalThis.localStorage = real; }
});
test('the library is told where to keep the sign-in: the name it already uses, so nobody is signed out', async () => {
  phone(); await C.initCloud(); assert.equal(options.auth.storageKey, SESSION); assert.equal(C.cloud.status, 'signed-in');
});
test('the server says the plan is gone: shut now, and still shut at the next open', async () => {
  phone(); C.openFromPhone(A); server({ row: async () => ({ data: null, error: null }) });
  await C.initCloud(); assert.equal(C.hasAccess(), false); assert.equal(store.has('fuel:plan'), false); assert.equal(C.openFromPhone(A), false);
});
test('the server cannot answer: a paid plan stays open', async () => {
  phone(); C.openFromPhone(A); server({ row: async () => ({ data: null, error: { message: 'HTTP 500' } }) });
  await C.initCloud(); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.status, 'signed-in');
});
test('the sign-in could not be renewed for want of signal (the library keeps it): stays open, and a later renewal signs in', async () => {
  phone(); C.openFromPhone(A); server({ getSession: async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } }) });
  await C.initCloud(); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.user, null);
  say('INITIAL_SESSION', null); await settle(); assert.equal(C.hasAccess(), true);
  say('TOKEN_REFRESHED', session(A)); await settle(); assert.equal(C.cloud.user.id, A); assert.equal(C.hasAccess(), true);
});
test('the same failure never opens a door that was shut', async () => {
  phone({ plan: null }); C.openFromPhone(A); server({ getSession: async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } }) });
  await C.initCloud(); assert.equal(C.hasAccess(), false);
});
test('the server refused the sign-in (the library deletes it): shut, at start-up or later, and at the next open', async () => {
  phone(); C.openFromPhone(A); server({ getSession: async () => { store.delete(SESSION); return { data: { session: null }, error: { name: 'AuthApiError' } }; } });
  await C.initCloud(); assert.equal(C.hasAccess(), false); assert.equal(C.openFromPhone(A), false);
  phone(); server(); await C.initCloud(); assert.equal(C.hasAccess(), true);
  store.delete(SESSION); say('SIGNED_OUT', null); await settle(); assert.equal(C.hasAccess(), false); assert.equal(C.openFromPhone(A), false);
});
test('the library itself cannot be fetched: open only for the account signed in here', async () => {
  const none = () => { throw new Error('Failed to fetch'); };
  phone(); globalThis.fakeSupabase = none; assert.equal(C.openFromPhone(A), true); await C.initCloud(); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.status, 'error');
  store.clear(); C.cloud.plan = null; phone({ signedInAs: null }); assert.equal(C.openFromPhone(A), false); await C.initCloud(); assert.equal(C.hasAccess(), false);
});
