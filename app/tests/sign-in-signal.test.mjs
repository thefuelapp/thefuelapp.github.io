// Signing in, making an account and "Forgot password" on a weak signal (cloud.js). The sign-in library comes over the network, so here it can fail, be slow or
// arrive half. Run from app/: node --test tests/*.mjs
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let lib = 'ok', n = 0, letGo, hold; // how the library's files behave: 'ok', 'lost' or 'slow'
registerHooks({ resolve: (spec, ctx, next) => { if (!/^https:.*supabase-js/.test(spec)) return next(spec, ctx); if (lib === 'lost') throw new TypeError('Importing a module script failed.'); return { url: `data:text/javascript,/*${n += 1}*/ ${lib === 'slow' ? 'await globalThis.hold(); ' : ''}export const createClient = (...a) => globalThis.fakeSupabase(...a);`, shortCircuit: true }; } });
globalThis.hold = () => hold;
const store = new Map(), heard = {}, tags = [], listen = (k, f) => { (heard[k] ||= []).push(f); };
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
let oneFile = false; // whether the library's one-file version can be fetched
globalThis.window = { addEventListener: listen };
globalThis.document = { visibilityState: 'visible', addEventListener: listen, createElement: () => ({ remove() {} }), head: { append: (s) => { tags.push(s.src); setImmediate(() => { if (oneFile) { globalThis.supabase = { createClient: (...a) => globalThis.fakeSupabase(...a) }; s.onload(); } else s.onerror(); }); } } };
globalThis.location = { href: 'https://example.com/app/', hash: '', pathname: '/app/', search: '' };
const timer = setTimeout; globalThis.setTimeout = (...a) => timer(...a).unref(); // the next try in 20 seconds does not keep the test waiting
let C, cloud; // a fresh copy for each test, as when the app is opened

const lost = { name: 'AuthRetryableFetchError', message: 'Load failed', status: 0 }, PLAIN = /^No answer from FU£L\. Check your signal and try again\.$/;
let user, answer, clients;
globalThis.fakeSupabase = () => { clients += 1; const say = async () => { const error = await answer(); return { data: { session: error ? null : { user: { id: 'ann' } } }, error }; };
  return { auth: { getSession: async () => ({ data: { session: user && { user } } }), onAuthStateChange: () => {}, signInWithPassword: say, signUp: say, resetPasswordForEmail: say }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }; };
const WAYS = { 'sign in': () => C.signIn('ann@example.com', 'password-1'), 'make an account': () => C.signUp('ann@example.com', 'password-1'), 'forgot password': () => C.resetPassword('ann@example.com') };
const soon = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
const reopen = async () => { heard.online = []; heard.visibilitychange = []; clients = 0; tags.length = 0; C = await import(`../cloud.js?${n += 1}`); cloud = C.cloud; };
beforeEach(async () => { lib = 'ok'; oneFile = false; user = null; answer = async () => null; await reopen(); });

for (const [name, go] of Object.entries(WAYS)) {
  test(`${name}: the library did not load at launch, and is fetched again when it is needed`, async () => {
    lib = 'lost'; await C.initCloud(); assert.equal(cloud.status, 'error'); assert.match(cloud.error, PLAIN);
    await assert.rejects(go(), { message: PLAIN }, 'still no signal'); lib = 'ok'; await Promise.all([go(), go()]); assert.equal(clients, 1); assert.equal(cloud.status, 'signed-out');
  });
  test(`${name}: the library is still on its way, so it waits for it`, async () => {
    lib = 'slow'; hold = new Promise((r) => { letGo = r; }); const opening = C.initCloud(); let done = false; const going = go().then(() => { done = true; });
    await soon(); assert.equal(done, false); letGo(); await going; await opening; assert.equal(clients, 1, 'one library, not two');
  });
  test(`${name}: no signal is said in plain words, and a real answer is passed on as it was`, async () => {
    await C.initCloud(); answer = async () => lost; await assert.rejects(go(), { message: PLAIN }); answer = async () => { throw new TypeError('Failed to fetch'); }; await assert.rejects(go(), { message: PLAIN });
    answer = async () => ({ name: 'AuthApiError', message: 'Invalid login credentials', status: 400 }); await assert.rejects(go(), { message: /Invalid login credentials/ });
  });
  test(`${name}: a line that never answers gives up after 20 seconds`, async (t) => {
    await C.initCloud(); answer = () => new Promise(() => {}); t.mock.timers.enable({ apis: ['setTimeout'] }); const going = assert.rejects(go(), { message: PLAIN }); await soon(); t.mock.timers.tick(20000); assert.equal(await Promise.race([going.then(() => 'told'), soon().then(() => 'still waiting')]), 'told');
  });
}
test('signal back, or the app brought back to the front: the account loads by itself, once', async () => {
  for (const back of ['online', 'visibilitychange']) {
    await reopen(); lib = 'lost'; user = { id: 'ann' }; await C.initCloud(); assert.equal(cloud.user, null);
    lib = 'ok'; for (const f of [...heard[back], ...heard[back]]) f(); await soon(); assert.equal(cloud.user?.id, 'ann', back); assert.equal(clients, 1); for (const f of heard[back]) f(); await soon(); assert.equal(clients, 1);
  }
});
test('an iPhone that lost one of the files does not ask for it again until the app is reopened: the one-file version is used', async () => {
  lib = 'lost'; oneFile = true; await C.initCloud(); assert.equal(cloud.status, 'signed-out'); assert.equal(tags.length, 1); assert.match(tags[0], /^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[\d.]+\/dist\/umd\/supabase\.js$/); await WAYS['sign in']();
});
test('make an account: the answer was lost but the account was made, so the second try signs in to it', async () => {
  await C.initCloud(); const made = new Map(); let line = 'lost'; const taken = { name: 'AuthApiError', message: 'User already registered', status: 422 }, wrong = { name: 'AuthApiError', message: 'Invalid login credentials', status: 400 };
  const signedIn = { session: { user: { id: 'ann' } } }, reply = (data, error = null) => (line === 'lost' ? { data: { session: null }, error: lost } : { data: error ? { session: null } : data, error });
  Object.assign(cloud.client.auth, { signUp: async ({ email, password }) => { if (made.has(email)) return reply(null, taken); made.set(email, password); return reply(signedIn); }, signInWithPassword: async ({ email, password }) => reply(signedIn, made.get(email) === password ? null : wrong) });
  await assert.rejects(C.signUp('ann@example.com', 'password-1'), { message: PLAIN }); assert.equal(made.size, 1);
  await assert.rejects(C.signUp('ann@example.com', 'password-1'), { message: PLAIN }, 'still no signal');
  line = 'ok'; await C.signUp('ann@example.com', 'password-1');
  await assert.rejects(C.signUp('ann@example.com', 'another-password'), { message: /already registered/ }, 'somebody else\'s email, or another password: told as before');
});
