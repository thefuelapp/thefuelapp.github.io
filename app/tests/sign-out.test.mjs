// Signing out (cloud.js), on every kind of connection. The sign-in library is a stand-in. Run from app/: node --test tests/*.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => (/^https:.*supabase-js/.test(spec) ? { url: 'data:text/javascript,export const createClient = (...a) => globalThis.fakeSupabase(...a);', shortCircuit: true } : next(spec, ctx)) });
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { CONFIG } = await import('../config.js'); const C = await import('../cloud.js');
const KEY = `sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`; // where the library keeps the sign-in
const read = () => JSON.parse(localStorage.getItem(KEY) || 'null');

// line(): what a request to the server comes to. The library's own sign-out waits for it, as the real one does.
function server(line) {
  globalThis.asked = []; globalThis.fetch = (url) => { asked.push(String(url)); return line().then(() => ({ ok: true })); };
  globalThis.fakeSupabase = () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { plan: 'year', expires_at: null }, error: null }) }) }) }),
    auth: { getSession: async () => ({ data: { session: read() } }), onAuthStateChange: () => {},
      signOut: async ({ scope = 'global' } = {}) => { if (scope === 'local') store.delete(KEY); else if (read()) { asked.push('/logout?scope=global'); try { await line(); } catch (error) { return { error }; } store.delete(KEY); } return { error: null }; } } });
}
const LINES = { 'a good line': async () => {}, 'no signal': async () => { throw new TypeError('Failed to fetch'); }, 'a server error': async () => { throw new Error('HTTP 503'); }, 'no answer at all': () => new Promise(() => {}) };

test('Sign out now works straight away on a bad connection', async () => {
  const told = [];
  for (const [name, line] of Object.entries(LINES)) {
    store.clear(); store.set(KEY, JSON.stringify({ access_token: 'token', refresh_token: 'r', user: { id: 'ann', email: 'ann@example.com' } })); server(line);
    await C.initCloud(); assert.equal(C.cloud.user.id, 'ann', name); assert.equal(C.hasAccess(), true, name);
    let t; const done = await Promise.race([C.signOut().then(() => true), new Promise((r) => { t = setTimeout(() => r(false), 100); })]); clearTimeout(t);
    assert.equal(done, true, name); assert.equal(C.cloud.user, null, name); assert.equal(C.hasAccess(), false, name); assert.equal(store.size, 0, name);
    await C.initCloud(); assert.equal(C.cloud.user, null, `${name}: the next open`);
    told.push(...asked.map((u) => u.match(/logout.*/)[0]));
  }
  assert.deepEqual(told, Object.keys(LINES).map(() => 'logout?scope=local'), 'this phone only');
});
