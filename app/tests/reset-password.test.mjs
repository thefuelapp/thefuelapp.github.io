// Coming back from the "forgot password" email (cloud.js): the app must notice, ask for the new password, and say so when the link did not work.
// The sign-in library is a stand-in that behaves as the real one does with such a link: it checks it with the server, saves the sign-in, clears
// the address, and says PASSWORD_RECOVERY once, straight away. Run from app/: node --test tests/*.mjs
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => (/^https:.*supabase-js/.test(spec) ? { url: 'data:text/javascript,export const createClient = (...a) => globalThis.fakeSupabase(...a);', shortCircuit: true } : next(spec, ctx)) });
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.history = { state: null, replaceState: (s, t, url) => { location.hash = (String(url).match(/#.*/) || [''])[0]; } };
const C = await import('../cloud.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), session = (id) => ({ access_token: 'x', user: { id, email: `${id}@example.com` } });
const LINK = '#access_token=x&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery', EXPIRED = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
const NO_SIGNAL = { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 }, REFUSED = { name: 'AuthApiError', message: 'invalid JWT', status: 403 };
let say; // the library telling whoever is listening
// linkError: what checking the link came to. saved: who was already signed in on this phone.
function open(hash, { linkError = null, saved = null, save = async () => ({ error: null }) } = {}) {
  globalThis.location = { hash, pathname: '/app/', search: '' }; const heard = [], listeners = []; let now = saved && session(saved); C.cloud.user = null;
  C.onCloudChange((c) => { if (heard.at(-1) !== c.recovery) heard.push(c.recovery); });
  globalThis.fakeSupabase = () => {
    const fromLink = /access_token=/.test(location.hash); say = (evt, s) => listeners.forEach((f) => f(evt, s));
    const ready = wait(2).then(() => { if (!fromLink || linkError) return { error: linkError }; now = session('ann'); location.hash = ''; setTimeout(() => say('PASSWORD_RECOVERY', now), 0); return { error: null }; });
    return { auth: { initialize: () => ready, getSession: async () => { await ready; return { data: { session: now } }; }, onAuthStateChange: (f) => { listeners.push(f); }, updateUser: save, signOut: async () => {} },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { await wait(10); return { data: null, error: null }; } }) }) }) };
  };
  return C.initCloud().then(() => wait(5)).then(() => heard);
}
beforeEach(() => { Object.assign(C.cloud, { client: null, user: null, plan: null, status: 'loading', error: null, recovery: false }); });

test('a reset link asks for a new password once it has signed you in', async () => {
  store.clear(); const heard = await open(LINK); assert.equal(C.cloud.user.id, 'ann'); assert.equal(C.cloud.recovery, 'choose'); assert.equal(heard[0], 'opening', 'on a slow line it says it is opening');
});
test('an ordinary open asks nothing', async () => { store.clear(); await open('', { saved: 'ann' }); assert.equal(C.cloud.user.id, 'ann'); assert.ok(!C.cloud.recovery); await open(''); assert.ok(!C.cloud.recovery); });
test('closed before choosing: asked again at the next open, until it is chosen', async () => {
  store.clear(); await open(LINK); C.cloud.recovery = false; await open('', { saved: 'ann' }); assert.equal(C.cloud.recovery, 'choose');
  await assert.rejects(open('', { saved: 'ann', save: async () => ({ error: NO_SIGNAL }) }).then(() => C.updatePassword('new password')));
  C.cloud.recovery = false; await open('', { saved: 'ann' }); assert.equal(C.cloud.recovery, 'choose', 'a save that failed is not a new password');
  await C.updatePassword('new password'); C.cloud.recovery = false; await open('', { saved: 'ann' }); assert.ok(!C.cloud.recovery);
});
test('never asked of somebody else, nor after signing out', async () => {
  store.clear(); await open(LINK); C.cloud.recovery = false; await open('', { saved: 'ben' }); assert.ok(!C.cloud.recovery);
  store.clear(); await open(LINK); C.cloud.recovery = false; say('SIGNED_OUT', null); await wait(5); await open('', { saved: 'ann' }); assert.ok(!C.cloud.recovery);
});
test('an expired or used link says so, once', async () => {
  store.clear(); await open(EXPIRED); assert.equal(C.cloud.recovery, 'expired'); assert.equal(location.hash, '', 'not said again on a reload');
  await open(LINK, { linkError: REFUSED }); assert.equal(C.cloud.recovery, 'expired'); assert.equal(location.hash, '');
});
test('no signal while the link opens: says so, keeps the link for another try, and never asks for the password of whoever was signed in', async () => {
  store.clear(); await open(LINK, { linkError: NO_SIGNAL, saved: 'ben' }); assert.equal(C.cloud.recovery, 'signal'); assert.equal(location.hash, LINK);
  const heard = await open(LINK); assert.equal(heard.at(-1), 'choose');
  globalThis.fakeSupabase = null; globalThis.location = { hash: LINK, pathname: '/app/', search: '' }; Object.assign(C.cloud, { user: null, recovery: false }); await C.initCloud(); assert.equal(C.cloud.recovery, 'signal', 'the library itself could not be fetched');
});
