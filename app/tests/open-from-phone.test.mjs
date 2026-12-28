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
// A phone in everyday use: signed in, a plan the server confirmed (at), and a note of the version of the plan the account was last sent (sent).
const phone = ({ signedInAs = A, plan = {}, sent = `${A} v1` } = {}) => { store.clear(); if (signedInAs) store.set(SESSION, JSON.stringify(session(signedInAs))); if (plan) store.set('fuel:plan', JSON.stringify({ uid: A, plan: 'lifetime', expires: null, at: Date.now(), ...plan })); if (sent) store.set('fuel:synced', sent); };
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
// getSession: what the library answers at start-up. row: the entitlements answer. say(event, session): something happens to the sign-in later on.
let say, options, sent;
function server({ upsert = async () => ({ error: null }), read = async () => ({ data: null, error: null }), getSession = async () => ({ data: { session: session(A) } }), row = async () => ({ data: { plan: 'lifetime', expires_at: null }, error: null }) } = {}) {
  globalThis.fakeSupabase = (url, key, o) => { options = o; return { auth: { getSession, onAuthStateChange: (fn) => { say = fn; } }, from: (table) => ({ select: () => ({ eq: () => ({ maybeSingle: table === 'user_state' ? read : row }) }), upsert: (x) => { sent.push(x.data); return upsert(x); } }) }; };
}
const settle = () => new Promise((r) => setTimeout(r, 5));
beforeEach(() => { store.clear(); Object.assign(C.cloud, { client: null, user: null, plan: null, planExpires: null, status: 'loading', error: null, early: false }); sent = []; server(); });

test('a paid account that is still signed in on this phone opens before anything is asked', () => {
  phone(); assert.equal(C.openFromPhone(A, 'v1'), true); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.user, null, 'opening the door is not signing in');
  phone({ plan: { plan: 'yearly', expires: inDays(30) } }); assert.equal(C.openFromPhone(A, 'v1'), true); assert.ok(C.cloud.planExpires);
});
test('everyone else waits for the server', () => {
  const waits = (why, set, owner = A, copy = 'v1') => { store.clear(); C.cloud.plan = null; set(); assert.equal(C.openFromPhone(owner, copy), false, why); assert.equal(C.hasAccess(), false, why); };
  waits('nothing on the phone', () => {});
  waits('signed out', () => phone({ signedInAs: null }));
  waits('no plan kept', () => phone({ plan: null }));
  waits('the plan kept is someone else\'s', () => phone({ plan: { uid: B } }));
  waits('someone else is signed in', () => phone({ signedInAs: B }));
  waits('the meals on the phone are someone else\'s', () => phone(), B);
  waits('nobody\'s name is on the meals', () => phone(), null);
  waits('past its end date', () => phone({ plan: { plan: 'yearly', expires: inDays(-1) } }));
  waits('an end date that is not a date', () => phone({ plan: { plan: 'yearly', expires: 'soon' } }));
  waits('an empty plan', () => phone({ plan: { plan: '' } }));
  waits('the server has not confirmed the plan for over ten days', () => phone({ plan: { at: Date.now() - 10.1 * 86400000 } }));
  waits('confirmed on a day that has not come yet (the clock was changed)', () => phone({ plan: { at: Date.now() + 11 * 86400000 } }));
  waits('no day on it (kept by an older version)', () => phone({ plan: { at: undefined } }));
  waits('no note of what the account was last sent', () => phone({ sent: null }));
  waits('the note is about someone else\'s account', () => phone({ sent: `${B} v1` }));
  waits('the copy on the phone is older than what was sent (a full phone could not save it)', () => phone({ sent: `${A} v2` }));
  waits('the copy on the phone has no date', () => phone(), A, null);
  for (const junk of ['', '{', 'null', '[]', '5', '"x"', '{}', '{"user":{}}', '{"user":{"id":"user-a"}}', '{"refresh_token":"r"}', '{"refresh_token":"r","user":null}']) waits(`sign-in reads ${junk}`, () => { phone(); store.set(SESSION, junk); });
  for (const junk of ['', '{', 'null', '[]', '5', '"x"', '{}', '{"plan":"lifetime"}']) waits(`plan reads ${junk}`, () => { phone(); store.set('fuel:plan', junk); });
  waits('no name anywhere', () => { store.set(SESSION, '{"refresh_token":"r"}'); store.set('fuel:plan', '{"plan":"lifetime"}'); }, null);
});
test('a plan confirmed nine days ago still opens: someone who only comes back on Sundays never waits', () => { phone({ plan: { at: Date.now() - 9 * 86400000 } }); assert.equal(C.openFromPhone(A, 'v1'), true); });
test('the server confirming the plan is what starts the ten days again', async () => {
  phone({ plan: { at: Date.now() - 30 * 86400000 } }); assert.equal(C.openFromPhone(A, 'v1'), false); await C.initCloud(); assert.equal(C.openFromPhone(A, 'v1'), true);
  phone({ plan: { at: Date.now() - 30 * 86400000 } }); server({ row: async () => ({ data: null, error: { message: 'HTTP 500' } }) }); await C.initCloud(); assert.equal(C.openFromPhone(A, 'v1'), false, 'no answer is not a yes');
});
test('let in early: nothing goes up until the account has been read, and then it does', async () => {
  phone(); C.openFromPhone(A, 'v1'); await C.initCloud(); assert.equal(C.cloud.early, true);
  C.pushStateSoon(() => ({ updatedAt: 'v2' })); await new Promise((r) => setTimeout(r, 1700)); assert.equal(sent.length, 0);
  C.cloud.early = false; C.pushStateSoon(() => ({ updatedAt: 'v2' })); await new Promise((r) => setTimeout(r, 1700)); assert.deepEqual(sent, [{ updatedAt: 'v2' }]);
});
test('the phone knows its own last version when it sees it in the account, and nobody else\'s', async () => {
  phone(); await C.initCloud(); await C.pushState({ updatedAt: 'v2' });
  assert.equal(C.cloud.isLastSent({ data: { updatedAt: 'v2' } }), true); for (const other of [{ data: { updatedAt: 'v1' } }, { data: {} }, {}, null, false]) assert.equal(C.cloud.isLastSent(other), false);
  server({ upsert: async () => ({ error: { message: 'HTTP 500' } }) }); await C.initCloud(); await C.pushState({ updatedAt: 'v3' }); assert.equal(C.cloud.isLastSent({ data: { updatedAt: 'v3' } }), false, 'not sent, so not noted'); assert.equal(C.cloud.isLastSent({ data: { updatedAt: 'v2' } }), true);
});
test('a full phone cannot keep the note: the old one goes, and the next open waits as it always did', async () => {
  phone(); await C.initCloud(); const real = globalThis.localStorage; globalThis.localStorage = { ...real, setItem() { throw new Error('QuotaExceededError'); } };
  try { await C.pushState({ updatedAt: 'v2' }); } finally { globalThis.localStorage = real; }
  assert.equal(store.has('fuel:synced'), false); assert.equal(C.openFromPhone(A, 'v1'), false);
});
test('an account that could not be read is not the same as an empty one', async () => {
  phone(); await C.initCloud(); assert.equal(await C.pullState(), null); server({ read: async () => ({ data: null, error: { message: 'HTTP 500' } }) }); await C.initCloud(); assert.equal(await C.pullState(), false);
});
test('signing out, or being signed out, forgets the note', async () => {
  phone(); server({ getSession: async () => ({ data: { session: session(A) } }) }); await C.initCloud(); await C.signOut(); assert.equal(store.has('fuel:synced'), false); assert.equal(C.cloud.early, false);
  phone(); C.openFromPhone(A, 'v1'); await C.initCloud(); store.delete(SESSION); say('SIGNED_OUT', null); await settle(); assert.equal(store.has('fuel:synced'), false); assert.equal(C.cloud.early, false);
});
test('the library is asked for by its exact version, so how it keeps a sign-in cannot change unless this app changes it', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('../cloud.js', import.meta.url), 'utf8'); assert.match(src, /supabase-js@\d+\.\d+\.\d+\//);
});
test('storage that cannot be read is a wait, not a crash', () => {
  const real = globalThis.localStorage; globalThis.localStorage = { getItem() { throw new Error('blocked'); } };
  try { assert.equal(C.openFromPhone(A, 'v1'), false); } finally { globalThis.localStorage = real; }
});
test('the library is told where to keep the sign-in: the name it already uses, so nobody is signed out', async () => {
  phone(); await C.initCloud(); assert.equal(options.auth.storageKey, SESSION); assert.equal(C.cloud.status, 'signed-in');
});
test('the server says the plan is gone: shut now, and still shut at the next open', async () => {
  phone(); C.openFromPhone(A, 'v1'); server({ row: async () => ({ data: null, error: null }) });
  await C.initCloud(); assert.equal(C.hasAccess(), false); assert.equal(store.has('fuel:plan'), false); assert.equal(C.openFromPhone(A, 'v1'), false);
});
test('the server cannot answer: a paid plan stays open', async () => {
  phone(); C.openFromPhone(A, 'v1'); server({ row: async () => ({ data: null, error: { message: 'HTTP 500' } }) });
  await C.initCloud(); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.status, 'signed-in');
});
test('the sign-in could not be renewed for want of signal (the library keeps it): stays open, and a later renewal signs in', async () => {
  phone(); C.openFromPhone(A, 'v1'); server({ getSession: async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } }) });
  await C.initCloud(); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.user, null);
  say('INITIAL_SESSION', null); await settle(); assert.equal(C.hasAccess(), true);
  say('TOKEN_REFRESHED', session(A)); await settle(); assert.equal(C.cloud.user.id, A); assert.equal(C.hasAccess(), true);
});
test('the same failure never opens a door that was shut', async () => {
  phone({ plan: null }); C.openFromPhone(A, 'v1'); server({ getSession: async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } }) });
  await C.initCloud(); assert.equal(C.hasAccess(), false);
});
test('the server refused the sign-in (the library deletes it): shut, at start-up or later, and at the next open', async () => {
  phone(); C.openFromPhone(A, 'v1'); server({ getSession: async () => { store.delete(SESSION); return { data: { session: null }, error: { name: 'AuthApiError' } }; } });
  await C.initCloud(); assert.equal(C.hasAccess(), false); assert.equal(C.openFromPhone(A, 'v1'), false);
  phone(); server(); await C.initCloud(); assert.equal(C.hasAccess(), true);
  store.delete(SESSION); say('SIGNED_OUT', null); await settle(); assert.equal(C.hasAccess(), false); assert.equal(C.openFromPhone(A, 'v1'), false);
});
test('the library cannot be fetched and the plan was kept by an older version, or long ago: opens as it always did, once that has failed', async () => {
  for (const at of [undefined, Date.now() - 30 * 86400000]) { phone({ plan: { at }, sent: null }); C.cloud.plan = null; globalThis.fakeSupabase = () => { throw new Error('Failed to fetch'); }; assert.equal(C.openFromPhone(A, 'v1'), false); await C.initCloud(); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.early, false); }
});
test('the library itself cannot be fetched: open only for the account signed in here', async () => {
  const none = () => { throw new Error('Failed to fetch'); };
  phone(); globalThis.fakeSupabase = none; assert.equal(C.openFromPhone(A, 'v1'), true); await C.initCloud(); assert.equal(C.hasAccess(), true); assert.equal(C.cloud.status, 'error');
  C.cloud.plan = null; phone({ signedInAs: null }); assert.equal(C.openFromPhone(A, 'v1'), false); await C.initCloud(); assert.equal(C.hasAccess(), false);
});
