// Two accounts used on one phone: the real app.js and cloud.js, with a pretend server that holds one saved copy for each account.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', PLAN = { monFirst: true, tab: 'home', activeWeek: MON, updatedAt: '2026-12-30T09:00:00.000Z', settings: { onboarded: true, budget: 30, avoid: [], weight: 85, goal: 'build', portion: 1, proteinTarget: 180, snackProtein: 24 }, customRecipes: [], customIngredients: [], weeks: { [MON]: { portions: { 'sundried-chicken': 4 }, ticks: {}, cookDay: 0 } } };
let n = 0;
async function phone(state = PLAN, rows = {}) {
  const C = await import(`../cloud.js?phone${++n}`), app = await openApp({ at: '2026-12-30T12:00', state, swap: { ...C, initCloud: async () => {} } }); C.cloud.enabled = true;
  const client = (uid) => ({ rpc: async () => ({ data: null, error: { message: 'not here' } }), from: () => ({
    select: () => { const q = { eq: () => q, abortSignal: () => q, maybeSingle: async () => ({ data: rows[uid] ? structuredClone(rows[uid]) : null, error: null, status: 200 }) }; return q; },
    insert: async (x) => { if (rows[uid]) return { error: { code: '23505' }, status: 409 }; rows[uid] = structuredClone(x); return { error: null, status: 201 }; },
    update: (x) => { const is = {}, q = { eq: (k, v) => { is[k] = v; return q; }, select: () => q, then: (ok, no) => { const hit = rows[uid]?.data.updatedAt === is['data->>updatedAt']; if (hit && x.data) rows[uid] = structuredClone({ ...rows[uid], ...x }); return Promise.resolve({ data: hit ? [{ user_id: uid }] : [], error: null, status: 200 }).then(ok, no); } }; return q; } }) });
  const tick = () => new Promise((r) => setTimeout(r, 10)), sheet = () => (app.page.sheet.hidden ? '' : app.page['sheet-inner'].innerHTML.replace(/<[^>]+>/g, ' '));
  return { app, S: app.S, rows, sheet, send: () => C.pushState(JSON.parse(JSON.stringify(app.run('syncable()')))),
    signIn: async (uid) => { Object.assign(C.cloud, { client: client(uid), user: { id: uid, email: `${uid}@example.com` }, status: 'signed-in' }); app.run('syncOnSignIn()'); await tick(); }, signOut: () => { Object.assign(C.cloud, { user: null, status: 'signed-out' }); },
    budget: (v) => { app.S.settings.budget = v; app.run('save()'); }, pick: async (v) => { await app.answer(v); await tick(); }, aside: () => app.run("localStorage.getItem('fuel:aside')") };
}
const meals = (st) => Object.values(st.weeks || {}).flatMap((w) => Object.keys(w.portions || {}));
async function usedByOne() { const p = await phone(); await p.signIn('one'); await p.send(); assert.equal(p.rows.one.data.settings.budget, 30); p.signOut(); return p; }

test('what changed while signed out is not lost when a second account is made: it is there again for the first one', async () => {
  const p = await usedByOne(); p.budget(66); await p.signIn('two'); assert.equal(p.rows.one.data.settings.budget, 30);
  p.signOut(); await p.signIn('one'); assert.match(p.sheet(), /both have a plan/); assert.equal(p.S.settings.budget, 66, 'the £66 is gone'); await p.pick('phone'); await p.send(); assert.equal(p.rows.one.data.settings.budget, 66); assert.deepEqual(meals(p.rows.one.data), ['sundried-chicken']); assert.equal(p.aside(), null, 'nothing is left behind');
});
test('a second account starts with its own plan, and saves only that', async () => {
  const p = await usedByOne(); p.budget(66); await p.signIn('two'); p.S.settings.onboarded = true; p.budget(40); await p.send(); // through the set-up, with something of their own to save
  for (const st of [p.S, p.app.saved(), p.rows.two.data]) { assert.deepEqual(meals(st), []); assert.notEqual(st.settings.budget, 66); assert.equal(st.owner, 'two'); } assert.doesNotMatch(JSON.stringify(p.rows.two), /sundried-chicken/);
});
test('the account sheet says so before, not "nothing is lost"', async () => {
  const p = await usedByOne(); p.app.run("accountSheet('signup')"); assert.doesNotMatch(p.sheet(), /nothing is lost/); assert.match(p.sheet(), /belongs to the account that was signed in here before/); assert.match(p.sheet(), /different account starts with its own plan/);
  const fresh = await phone(); fresh.app.run("accountSheet('signup')"); assert.match(fresh.sheet(), /nothing is lost/); assert.doesNotMatch(fresh.sheet(), /belongs/); // a plan no account has yet does go along
});
test('just updated: changes the version before never sent are kept as well', async () => { // nothing was noted by the old version, so it cannot be known that the account has them
  const old = { ...PLAN, owner: 'one', updatedAt: '2026-12-30T10:00:00.000Z', settings: { ...PLAN.settings, budget: 66 } }, p = await phone(old, { one: { user_id: 'one', data: { ...PLAN, owner: 'one' } } });
  await p.signIn('two'); assert.ok(p.aside(), 'dropped'); assert.notEqual(p.S.settings.budget, 66); p.signOut(); await p.signIn('one'); if (p.sheet()) await p.pick('phone'); await p.send();
  assert.equal(p.S.settings.budget, 66); assert.equal(p.rows.one.data.settings.budget, 66); assert.deepEqual(meals(p.rows.one.data), ['sundried-chicken']); assert.equal(p.aside(), null);
});
test('nothing is put aside when the first account has everything, and it is not asked anything when it comes back', async () => {
  const p = await usedByOne(); await p.signIn('two'); assert.equal(p.aside(), null); p.signOut(); await p.signIn('one'); assert.equal(p.sheet(), ''); assert.equal(p.S.settings.budget, 30); assert.deepEqual(meals(p.S), ['sundried-chicken']);
});
test('two accounts in turn: the changes made signed out are kept for each', async () => {
  const p = await usedByOne(); p.budget(66); await p.signIn('two'); p.S.settings.onboarded = true; p.S.weeks[MON].portions = { chilli: 4 }; p.budget(40); await p.send(); p.signOut(); p.budget(41); await p.signIn('one'); await p.pick('phone'); await p.send(); p.signOut(); await p.signIn('two');
  assert.equal(p.S.settings.budget, 41); assert.deepEqual(meals(p.S), ['chilli']); await p.pick('phone'); await p.send(); assert.equal(p.rows.two.data.settings.budget, 41); assert.equal(p.rows.one.data.settings.budget, 66);
});
test('a phone that is cleared keeps nothing put aside', async () => { const p = await usedByOne(); p.budget(66); await p.signIn('two'); assert.ok(p.aside()); p.app.run('firstNote({})'); assert.equal(p.aside(), null); });
