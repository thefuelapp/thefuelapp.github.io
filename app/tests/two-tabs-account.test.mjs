// FU£L open in two tabs, signed in to one account: two copies of the real app.js, each with its own cloud.js, on one pretend store and one pretend server.
// Beside the plan the phone keeps a note of what it and the account last had in common (cloud.js). Both tabs use it, so a tab that takes the other's plan has to take that note too.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { openApp } from './helpers/app-in-node.mjs';
const MON = '2026-12-28', PLAN = { monFirst: true, tab: 'home', activeWeek: MON, updatedAt: '2026-12-27T09:00:00.000Z', planEdit: '2026-12-27T09:00:00.000Z', owner: 'me', weights: [{ date: '2026-12-20', kg: 81 }], settings: { onboarded: true, budget: 50, avoid: [], weight: 85, goal: 'build', portion: 1, proteinTarget: 180, snackProtein: 24 }, customRecipes: [], customIngredients: [], weeks: { [MON]: { portions: { 'sundried-chicken': 4 }, ticks: {}, cookDay: 0 } } };
const source = fs.readFileSync(new URL('../cloud.js', import.meta.url), 'utf8').replace(/from '\.\//g, `from '${new URL('../', import.meta.url).href}`), pause = (ms = 10) => new Promise((r) => setTimeout(r, ms)); let made = 0;
/** hears: does a tab hear what another one stored (a page the browser had put away does not) */
function phone({ hears = true } = {}) {
  const store = new Map([['fuel:v1', JSON.stringify(PLAN)]]), tabs = [], ph = { hears, row: { user_id: 'me', data: structuredClone(PLAN) }, hold: null };
  const tell = (from, key, newValue) => { if (ph.hears) for (const t of tabs) if (t !== from) queueMicrotask(() => t.emit('storage', { key, newValue })); };
  const client = { rpc: async () => ({ data: null, error: { message: 'not here' } }), from: () => ({
    select: () => { const q = { eq: () => q, abortSignal: () => q, maybeSingle: async () => ({ data: structuredClone(ph.row), error: null, status: 200 }) }; return q; },
    insert: async () => ({ data: null, error: { code: '23505' }, status: 409 }),
    update: (x) => { const is = {}, q = { eq: (k, v) => { is[k] = v; return q; }, select: () => q, then: async (ok) => { const c = structuredClone(x), hit = ph.row.data.updatedAt === is['data->>updatedAt']; if (hit && c.data) { ph.row = { ...ph.row, ...c }; await ph.hold; } return ok({ data: hit ? [{ user_id: 'me' }] : [], error: null, status: 200 }); } }; return q; } }) };
  ph.open = async () => {
    const t = { heard: {}, emit: (type, e = {}) => { for (const f of t.heard[type] || []) f(e); } }, id = `fuelTab${++made}`; tabs.push(t);
    const localStorage = { getItem: (k) => store.get(k) ?? null, removeItem: (k) => { if (store.delete(k)) tell(t, k, null); }, setItem: (k, v) => { if (store.get(k) === String(v)) return; store.set(k, String(v)); tell(t, k, String(v)); } }, window = { addEventListener: (type, f) => { (t.heard[type] ||= []).push(f); }, matchMedia: () => ({ matches: false, addEventListener() {} }) };
    globalThis[id] = { localStorage, window, navigator: { userAgent: 'test' }, setTimeout: (f, ms) => { const x = setTimeout(f, ms); x.unref(); return x; } }; const C = await import('data:text/javascript;base64,' + Buffer.from(`const { localStorage, window, navigator, setTimeout } = globalThis.${id};\n${source}`).toString('base64'));
    t.app = await openApp({ at: '2026-12-30T12:00', swap: { ...C, initCloud: async () => {}, localStorage, window, savePhone: (k, s) => { localStorage.setItem(k, JSON.stringify(s)); return ''; } } }); t.S = t.app.S; t.C = C;
    Object.assign(C.cloud, { enabled: true, client, user: { id: 'me', email: 'me@example.com' }, status: 'signed-in' }); await t.app.run('syncOnSignIn()'); await pause();
    t.change = async (f) => { f(t.S); t.app.run('save()'); await pause(); }; t.send = async () => { await C.pushState(JSON.parse(JSON.stringify(t.app.run('syncable()')))); await pause(); }; t.sync = async () => { await t.app.run('syncOnSignIn()'); await pause(); await t.send(); }; t.back = async () => { t.app.back(); await pause(); };
    return t; };
  ph.plan = () => JSON.parse(store.get('fuel:v1')); ph.note = () => JSON.parse(store.get('fuel:common')); return ph;
}
const days = (st) => (st.weights || []).map((w) => w.date).join(), weigh = (date) => (S) => { S.weights = [...S.weights, { date, kg: 80 }]; }, unweigh = (date) => (S) => { S.weights = S.weights.filter((w) => w.date !== date); };

// Going from tab to tab within 30 seconds, the account is not read again each time: what the tab knows then comes from the phone alone.
for (const hears of [true, false]) test(`added in one tab, taken out again in the other${hears ? '' : ', which the browser had put away'}: it stays out, in the account too`, async () => {
  const ph = phone({ hears }), a = await ph.open(), b = await ph.open(); await b.back(); await a.change(weigh('2026-12-29')); await a.send(); assert.equal(days(ph.row.data), '2026-12-20,2026-12-29');
  await b.back(); assert.equal(days(b.S), '2026-12-20,2026-12-29'); await b.change(unweigh('2026-12-29')); await b.send(); await b.sync(); assert.equal(days(b.S), '2026-12-20', 'it came back'); assert.equal(days(ph.row.data), '2026-12-20', 'it came back in the account');
  await a.back(); await a.sync(); assert.equal(days(a.S), '2026-12-20'); assert.equal(days(ph.row.data), '2026-12-20');
});
for (const hears of [true, false]) test(`the plan and the note on the phone go together, whichever tab stored last${hears ? '' : ' and whatever it heard'}`, async () => {
  const ph = phone({ hears }), a = await ph.open(), b = await ph.open(); await b.back(); await a.change(weigh('2026-12-29')); await a.send(); await b.back(); await b.change((S) => { S.settings.budget = 60; }); assert.equal(ph.plan().pair, ph.note().pair);
  const c = await ph.open(); assert.ok(!c.C.agreed('me')?.first, 'the next start had to guess'); assert.equal(c.S.settings.budget, 60); await c.send(); assert.equal(ph.row.data.settings.budget, 60);
});
test('an upload on its way in one tab while the other stores something: the note keeps its place', async () => {
  const ph = phone(), a = await ph.open(), b = await ph.open(), me = ph.note().me; let go; ph.hold = new Promise((r) => { go = r; }); await a.change((S) => { S.settings.budget = 60; }); const up = a.send(); await pause(); ph.hold = null;
  await b.sync(); go(); await up; const note = ph.note(); assert.equal(note.me, me, 'the phone got another name'); assert.ok(note.pair, 'the word that ties it to the plan is gone'); assert.equal(note.pair, ph.plan().pair); assert.equal(ph.row.data.settings.budget, 60);
});
