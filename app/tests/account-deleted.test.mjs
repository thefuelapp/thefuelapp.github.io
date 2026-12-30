// An account deleted on another phone, an answer that got lost while deleting, and the row to delete it. The real cloud.js and app.js with a pretend server.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/app-in-node.mjs'; let n = 0;
const lostAnswer = { data: null, error: { message: 'TypeError: Load failed' }, status: 0 }, none = { data: null, error: { message: 'not here' }, status: 404 };
async function phone(client) { const C = await import(`../cloud.js?deleted${++n}`), app = await openApp({ at: '2026-12-30T12:00', state: { monFirst: true, weeks: {}, settings: { onboarded: true, avoid: [], budget: 30 } }, swap: { ...C, initCloud: async () => {} } }); Object.assign(C.cloud, { enabled: true, client, user: { id: 'me', email: 'me@example.com' }, status: 'signed-in' }); return { C, app }; }
test('deleted elsewhere: plain words, not the database’s', async () => {
  const raw = 'insert or update on table "user_state" violates foreign key constraint "user_state_user_id_fkey"', q = { select: () => q, eq: () => q, abortSignal: () => q, maybeSingle: async () => lostAnswer, insert: async () => ({ data: null, error: { code: '23503', message: raw }, status: 409 }) }, { C } = await phone({ from: () => q, rpc: async () => none }); C.startSending('me');
  await C.pushState({ updatedAt: '2026-12-30T09:00:00.000Z', weeks: {}, settings: { onboarded: true } }); assert.equal(C.cloud.status, 'error'); assert.doesNotMatch(C.cloud.error, /user_state|constraint/); assert.match(C.cloud.error, /account has been deleted/);
});
test('the answer to "delete" is lost: it asks again, and the phone is told it worked', async () => {
  let asked = 0, out = 0; const { C } = await phone({ rpc: async (name) => (name !== 'delete_my_account' ? none : ++asked === 1 ? lostAnswer : { data: { ok: true }, error: null }), auth: { signOut: async () => { out++; } } }); await C.deleteAccount(); assert.equal(asked, 2); assert.equal(out, 1); assert.equal(C.cloud.user, null);
});
test('no answer at all: it does not claim the account is still there', async () => { const { C } = await phone({ rpc: async () => structuredClone(lostAnswer) }); await assert.rejects(C.deleteAccount(), (e) => e.noAnswer === true); });
test('"Delete my account" stays in Settings when the check at launch fails, and goes only when the server cannot do it', async () => {
  for (const [answer, shows] of [[lostAnswer, true], [{ data: null, error: { message: 'Service unavailable' }, status: 503 }, true], [{ data: { ok: true }, error: null }, true], [{ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.fuel_hardening' } }, false]]) { const { app } = await phone({ rpc: async () => answer }); assert.equal(await app.run('hardeningReady()'), shows, JSON.stringify(answer)); }
});
