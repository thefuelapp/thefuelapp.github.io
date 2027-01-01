// Runs a real supabase/functions/<name>/index.ts in Node with a pretend Supabase behind it (no network, no Deno), so its answers can be tested.
import { registerHooks } from 'node:module'; import crypto from 'node:crypto';
/** the pretend project: accounts, the rows of `entitlements`, and what should fail. fail(what) → an error object, or nothing. what is 'getUserById', 'listUsers', 'select', 'upsert', 'update', 'delete' or an rpc's name */
export const db = { users: [], rows: [], calls: [], fail: () => null };
export const reset = (o = {}) => Object.assign(db, { users: [], rows: [], calls: [], fail: () => null }, o);
const like = (v, p) => new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$').test(v ?? '');
function table() {
  let verb = 'select', patch = null, back = false, one = false; const tests = [];
  const run = () => {
    db.calls.push(verb); const error = db.fail(verb); if (error) return { data: null, error };
    const hit = db.rows.filter((r) => tests.every((t) => t(r))), out = (l) => ({ data: one ? l[0] || null : l.map((r) => ({ ...r })), error: null });
    if (verb === 'delete') { db.rows = db.rows.filter((r) => !hit.includes(r)); return back ? out(hit) : { data: null, error: null }; }
    if (verb === 'update') { hit.forEach((r) => Object.assign(r, patch)); return back ? out(hit) : { data: null, error: null }; }
    if (verb === 'upsert') { const r = db.rows.find((x) => x.user_id === patch.user_id); if (r) Object.assign(r, patch); else db.rows.push({ ...patch }); return { data: null, error: null }; }
    return out(hit);
  };
  const q = { select: () => ((back = true), q), delete: () => ((verb = 'delete'), q), update: (p) => ((verb = 'update'), (patch = p), q), upsert: (p) => ((verb = 'upsert'), (patch = p), q), maybeSingle: () => ((one = true), q), limit: () => q,
    eq: (c, v) => (tests.push((r) => r[c] === v), q), like: (c, v) => (tests.push((r) => like(r[c], v)), q), or: (e) => { const l = e.split(',').map((x) => /^(\w+)\.(\w+)\.(.*)$/.exec(x)); tests.push((r) => l.some(([, c, op, v]) => (op === 'is' ? r[c] == null : op === 'lte' ? r[c] != null && Date.parse(r[c]) <= Date.parse(v) : r[c] === v))); return q; },
    then: (a, b) => Promise.resolve().then(run).then(a, b) };
  return q;
}
globalThis.pretendSupabase = { from: table, rpc: async (name, args) => { db.calls.push(name); const error = db.fail(name); return { data: error ? null : { ok: true, args }, error: error || null }; },
  auth: { admin: { getUserById: async (id) => { const error = db.fail('getUserById'); const user = db.users.find((u) => u.id === id); return error || !user ? { data: { user: null }, error: error || { status: 404, message: 'User not found' } } : { data: { user }, error: null }; },
    listUsers: async ({ page, perPage }) => { const error = db.fail('listUsers'); return error ? { data: { users: [] }, error } : { data: { users: db.users.slice((page - 1) * perPage, page * perPage) }, error: null }; } } } };
registerHooks({ resolve: (s, c, next) => (s.startsWith('https://esm.sh/@supabase/supabase-js') ? { url: 'data:text/javascript,export const createClient = () => globalThis.pretendSupabase;', format: 'module', shortCircuit: true } : next(s, c)) });
const env = { SUPABASE_URL: 'http://pretend', SUPABASE_SERVICE_ROLE_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'whsec_pretend', STRIPE_LIFETIME_LINKS: 'plink_old', REVENUECAT_WEBHOOK_AUTH: 'a-pretend-secret-long-enough' };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }; console.log = ((log) => (...a) => (/^\{"/.test(a[0]) ? null : log(...a)))(console.log); // the functions' own log lines
export async function load(name) { await import(`../../functions/${name}/index.ts`); const h = handler; return h; }
/** one signed Stripe event → the answer's status */
export const stripe = (h) => async (type, object) => { const body = JSON.stringify({ type, data: { object } }), t = Math.floor(Date.now() / 1000), v1 = crypto.createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(`${t}.${body}`).digest('hex'); return (await h(new Request('http://pretend/', { method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${v1}` } }))).status; };
/** one RevenueCat event → the answer's status */
export const revenuecat = (h) => async (event) => (await h(new Request('http://pretend/', { method: 'POST', body: JSON.stringify({ event }), headers: { authorization: `Bearer ${env.REVENUECAT_WEBHOOK_AUTH}` } }))).status;
