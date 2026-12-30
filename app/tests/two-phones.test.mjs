// Two phones on one account, with a pretend server and a pretend clock: the real cloud.js, and the real save, weeks, question sheet and sync functions of app.js.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as P from '../planner.js'; import * as M from '../memory.js'; import { marksOf as MARKS } from '../cloud.js';
const root = new URL('../', import.meta.url), read = (f) => fs.readFileSync(new URL(f, root), 'utf8'), app = read('app.js');
const cut = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, `app.js has changed, not found: ${a}`); return app.slice(i, j); };
const line = (a) => cut(a, '\n');
const src = [line('function baseState()'), cut('function isShop(x)', '\n// ---------- the free first week'), line('function mondayOf('), line('function addDays('), cut('function carryStaples(', '\nfunction portionsFromGrid('), line('let openNoted'), cut('function noteOpen()', '\n// The prices everything'), line('function rollWeeks()'),
  cut('// On any sign-in (at boot', '\n// The 1 and 2 on the tab bar'), cut('function askChoice(', '\nconst AISLES'), line('function openSheet('), line('function closeSheet('), line('function dismissSheet(')].join('\n');

const clean = new Function('P', 'M', `${line('function baseState()')}\n${cut('function isShop(x)', '\nfunction syncable()')}\nreturn cleanState;`)(P, M); // what the app does with a stored copy when it opens
let now = 0, timers = [], ids = 0, made = 0; const START = Date.parse('2026-12-29T09:00:00Z'), WEEK = '2026-12-28'; // a Tuesday, and its Monday
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
async function wait(ms) { const end = now + ms; for (;;) { await settle(); timers.sort((a, b) => a.at - b.at || a.id - b.id); if (!timers.length || timers[0].at > end) break; const t = timers.shift(); now = Math.max(now, t.at); t.f(); } now = end; await settle(); }
const later = (f, ms = 0) => { timers.push({ id: ++ids, at: now + ms, f }); return ids; }, cancel = (id) => { timers = timers.filter((t) => t.id !== id); };
const at = (min) => new Date(START + min * 60000).toISOString();
const plan = (o = {}) => ({ updatedAt: at(-60), owner: 'me', monFirst: true, library: [], coreSeen: [], settings: { onboarded: true, budget: 50, avoid: [], weight: 85, goal: 'build', kcalTarget: 2500 }, weeks: { [WEEK]: { portions: { chilli: 4 }, ticks: {}, cookDay: 6, days: Array(7).fill(true) } }, activeWeek: WEEK, tab: 'home', customRecipes: [], customIngredients: [], ...o });

/** The account's row, and what has been written to it. fail: reads and writes fail (no signal); keeps: then the website's offline copy answers a read with the last answer this phone got, however old; refuse: 503 on reads; down: uploads get this answer (500, 429 …), once: only the first one; strict: false = a server that does not take a conditional write. A phone with nobody: true cannot renew its sign-in: the library then asks as nobody, and the row rules answer as if nothing were there */
const jsonb = (v) => (Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, jsonb(v[k])])) : v); // the database does not keep the order things were written in
function server(data) { now = START; timers = []; return { row: data ? { user_id: 'me', data: jsonb(structuredClone(data)), updated_at: data.updatedAt } : null, writes: 0, fail: false, refuse: false, down: 0, reads: 0, strict: true, slow: 40 }; }
function clientFor(sv, ph) {
  const net = (act, late = 0) => new Promise((ok) => later(() => { if (sv.fail || ph.off) return ok({ data: null, error: { message: 'Failed to fetch' }, status: 0 }); const r = act(); later(() => ok(sv.noAnswer ? { data: null, error: { message: 'Failed to fetch' }, status: 0 } : r), sv.slow); }, sv.slow + late));
  const up = (p) => { sv.sent = (sv.sent || 0) + 1; sv.now = (sv.now || 0) + 1; sv.most = Math.max(sv.most || 0, sv.now); return p.finally(() => { sv.now--; }); };
  const no = () => ({ data: null, error: { code: sv.code, message: `the server says ${sv.down}` }, status: sv.once ? ((sv.once = 0), [sv.down, (sv.down = 0)][0]) : sv.down });
  const put = (x) => { sv.writes++; sv.row = { user_id: 'me', ...sv.row, ...x, ...(x.data ? { data: jsonb(x.data) } : {}) }; };
  return { from: () => ({
    select: () => { const live = () => (sv.reads++, sv.refuse ? { data: null, error: { message: 'Service unavailable' }, status: 503 } : ph.nobody ? { data: null, error: null, status: 200 } : { data: (ph.kept = structuredClone(sv.row)), error: null, status: 200 });
      const q = { eq: () => q, abortSignal: () => q, maybeSingle: () => ((sv.fail || ph.weak) && (sv.keeps || ph.weak) && ph.kept !== undefined ? Promise.resolve({ data: structuredClone(ph.kept), error: null, status: 200 }) : net(live)) }; return q; },
    upsert: (x) => { const c = structuredClone(x); sv.blind = (sv.blind || 0) + 1; return up(net(() => { if (sv.down) return no(); put(c); return { data: null, error: null, status: 201 }; })); },
    insert: (x) => { const c = structuredClone(x); return up(net(() => { if (sv.down) return no(); if (ph.nobody) return { data: null, error: { code: '42501', message: 'new row violates row-level security policy' }, status: 401 }; if (sv.row) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' }, status: 409 }; put(c); return { data: null, error: null, status: 201 }; })); },
    update: (x) => { const c = structuredClone(x), is = {}; const q = { eq: (k, v) => { is[k] = v; return q; }, select: () => q, then: (a, b) => (c.data ? up : (p) => p)(net(() => { if (!c.data && !is['data->>updatedAt']) { sv.used = (sv.used || 0) + 1; return { data: null, error: null, status: 204 }; } if (sv.down) return no(); if (!sv.strict) return { data: null, error: { message: 'failed to parse filter' }, status: 400 }; const hit = !ph.nobody && sv.row && sv.row.data?.updatedAt === is['data->>updatedAt']; if (hit) put(c); return { data: hit ? [{ user_id: 'me' }] : [], error: null, status: 200 }; }, c.data && ph.late)).then(a, b) }; return q; } }) };
}
/** A phone: what is stored on it, and the app on it. clock: minutes its clock is out */
function phone(sv, stored, { signedIn = true, clock = 0, uid = 'me' } = {}) {
  const store = new Map(stored ? [['fuel:v1', JSON.stringify(stored)]] : []), ph = { off: false, asked: 0, said: [], full: false }; if (signedIn) store.set('auth-token', '{}');
  const key = (k) => (/auth-token$/.test(k) ? 'auth-token' : k);
  ph.kill = () => { if (ph.run) ph.run.dead = true; };
  ph.open = async (ms = 3000) => { ph.kill(); const run = (ph.run = { dead: false }), id = `phone${++made}`;
    const D = class extends Date { constructor(...a) { super(...(a.length ? a : [now + clock * 60000])); } static now() { return now + clock * 60000; } };
    const env = { setTimeout: (f, t) => later(() => { if (!run.dead) f(); }, t), clearTimeout: cancel, Date: D, navigator: { get onLine() { return !ph.off; }, userAgent: 'iPhone' }, window: { addEventListener: (e, f) => { if (e === 'online') ph.signal = () => { if (!run.dead) f(); }; } },
      localStorage: { getItem: (k) => store.get(key(k)) ?? null, setItem: (k, v) => { if (run.dead) return; if (ph.cut > 0 && --ph.cut === 0) { run.dead = true; return; } if (ph.full && k === 'fuel:v1') throw new Error('QuotaExceeded'); store.set(key(k), String(v)); }, removeItem: (k) => { if (!run.dead) store.delete(key(k)); } } };
    globalThis[id] = env;
    const C = await import('data:text/javascript;base64,' + Buffer.from(`const { setTimeout, clearTimeout, Date, navigator, window, localStorage } = globalThis.${id};\n` + read('cloud.js').replace(/from '\.\//g, `from '${root.href}`)).toString('base64'));
    const S = (ph.S = { ...{ tab: 'home', weeks: {}, customRecipes: [], customIngredients: [], settings: { avoid: [] } }, ...clean(JSON.parse(store.get('fuel:v1') || '{}')) }), els = { sheet: { hidden: true }, 'sheet-inner': { style: {}, innerHTML: '' }, view: { insertAdjacentHTML() {} } }; ph.sheet = els;
    const iso = (d) => d.toISOString().slice(0, 10), x = { ...env, ...C, S, P, M, document: { getElementById: (i) => els[i] || null, visibilityState: 'visible' }, KEY: 'fuel:v1', APP_VERSION: 'v', iso, todayISO: () => iso(new D()), RAW: () => [], REC: () => [], DATA: { bundled: [] }, ingById: () => null, isStandalone: () => false, notePlanned() {}, noteStart() {}, bustCaches() {}, applyTheme() {}, render() {}, hideUndo() {}, shopDone: (w) => ph.shop?.(w),
      W: () => S.weeks[S.activeWeek], introOpen: () => false, closeIntro() {}, ensureIntro() {}, CM: { id: null }, cookGot: new Set(), fmtDate: (d) => d, esc: (s) => String(s), LOCK: { closed() {}, dismissed() {} }, addAvoidText() {}, cannotSaveText: () => '', savePhone: (k, s) => { try { env.localStorage.setItem(k, JSON.stringify(s)); return ''; } catch { return 'full'; } }, // DATA and the last three are only used once #15, #85 and #87 are in
      toast: (t) => ph.said.push(t) };
    C.cloud.enabled = true; ph.C = C;
    ph.app = new Function(...Object.keys(x), `let planAdd = null, cookView = null, sheetAfter = null, setSheet = null;\n${src}\nreturn { save, setupWeeks, rollWeeks, syncOnFocus, syncOnSignIn, noteOpen, dismissSheet };`)(...Object.values(x));
    ph.app.setupWeeks();
    if (store.has('auth-token')) env.setTimeout(() => ph.signIn(), 150); // the library has loaded and found the person signed in
    await wait(ms); };
  ph.signIn = async () => { store.set('auth-token', '{}'); Object.assign(ph.C.cloud, { client: { ...clientFor(sv, ph), auth: { getSession: async () => ({ data: { session: ph.nobody && !ph.secret ? null : { user: { id: uid } } } }) } }, user: { id: uid } }); await ph.app.syncOnSignIn(); ph.app.noteOpen(); };
  ph.signOut = () => { store.delete('auth-token'); ph.C.cloud.user = null; };
  ph.back = async (ms = 3000) => { now += 31000; ph.app.rollWeeks(); ph.app.syncOnFocus(); await wait(ms); }; // away for a while, then back to the front
  ph.tick = (k, on = true) => { ph.S.weeks[WEEK].ticks[k] = on; ph.app.save(true); };
  ph.budget = (n) => { ph.S.settings.budget = n; ph.app.save(); };
  ph.whose = () => !ph.sheet.sheet.hidden && /not in any account yet/.test(ph.sheet['sheet-inner'].innerHTML);
  ph.asks = () => !ph.sheet.sheet.hidden && /both have a plan/.test(ph.sheet['sheet-inner'].innerHTML);
  ph.pick = async (v) => { ph.sheet['sheet-inner'].onclick({ target: { closest: () => ({ dataset: { dlg: v } }) } }); await wait(3000); };
  ph.has = (k) => !!ph.S.weeks[WEEK]?.ticks[k]; ph.stored = () => JSON.parse(store.get('fuel:v1')); ph.store = store; return ph;
}
const aside = (p) => JSON.parse(p.store.get('fuel:aside') || 'null'), ticks = (sv) => Object.entries(sv.row.data.weeks[WEEK].ticks).filter(([, on]) => on).map(([k]) => k).sort().join();

test('opening the app, coming back to it and moving about is not an edit: nothing is sent, nothing is asked', async () => {
  const sv = server(plan()), a = phone(sv, plan());
  for (let i = 0; i < 3; i++) { await a.open(); assert.ok(!a.asks(), `asked at launch ${i + 1}`); await a.back(); for (const t of ['plan', 'shop', 'cook', 'home']) { a.S.tab = t; a.S.prevTab = 'home'; a.app.save(); } await wait(5000); }
  assert.equal(a.S.updatedAt, at(-60)); assert.equal(sv.writes, 0); assert.ok(a.C.cloud.lastSync, 'Settings still says when it last synced'); assert.equal(sv.row.data.updatedAt, at(-60));
});
test('a phone that has been in a drawer takes the newer plan: it does not ask, and does not put its old one back', async () => {
  const sv = server(plan({ updatedAt: at(-5), settings: { ...plan().settings, budget: 35 } })), b = phone(sv, plan({ updatedAt: at(-3000) }));
  await b.open(); assert.ok(!b.asks()); assert.equal(sv.row.data.settings.budget, 35); assert.equal(b.S.settings.budget, 35);
});
test('coming back to the app on an older copy fetches the newer one, and a new Monday does not make an old copy the newest', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); await wait(60000); a.budget(40); await wait(5000);
  await b.back(); assert.equal(b.S.settings.budget, 40); assert.equal(sv.row.data.settings.budget, 40);
  now = Date.parse('2027-01-04T08:00:00Z'); a.budget(33); await wait(5000); await b.back(); assert.equal(b.S.thisMon, '2027-01-04'); assert.equal(b.S.settings.budget, 33); assert.equal(sv.row.data.settings.budget, 33);
});
test('a change in the first second, and one made just before the app is shut, both reach the account', async () => {
  const sv = server(plan()), a = phone(sv, plan()); await a.open(60); a.budget(42); await wait(5000); assert.ok(!a.asks()); assert.equal(sv.row.data.settings.budget, 42);
  a.budget(44); await wait(100); a.kill(); await wait(5000); assert.equal(sv.row.data.settings.budget, 42); await a.open(); assert.ok(!a.asks()); assert.equal(a.S.settings.budget, 44); assert.equal(sv.row.data.settings.budget, 44);
});
test('changes made with no signal go up later, also after the app was shut and opened again without signal', async () => {
  const sv = server(plan()), a = phone(sv, plan()); await a.open(); a.off = true; a.tick('beef'); await wait(5000); await a.open(); a.tick('rice'); a.budget(41); await wait(5000); assert.equal(sv.writes, 0);
  a.off = false; a.signal(); await wait(5000); assert.ok(!a.asks()); assert.equal(ticks(sv), 'beef,rice'); assert.equal(sv.row.data.settings.budget, 41);
});
test('straight after an update, with no signal, what is ticked still counts after a restart', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); a.off = true; await a.open(); a.tick('beef'); await wait(3000); await a.open(); await b.open(); b.tick('milk'); b.budget(39); await wait(5000);
  a.off = false; await a.open(); assert.equal(ticks(sv), 'beef,milk'); assert.equal(a.S.settings.budget, 39);
});
test('a phone with a slow clock can still change the plan', async () => {
  const sv = server(plan()), a = phone(sv, plan()), slow = phone(sv, plan(), { clock: -20 }); await a.open(); await slow.open(); a.budget(40); await wait(5000); await slow.back(); assert.equal(slow.S.settings.budget, 40); const last = sv.row.data.updatedAt;
  slow.budget(30); await wait(5000); assert.ok(sv.row.data.updatedAt > last, 'older versions go by this time'); assert.equal(sv.row.data.settings.budget, 30); await a.back(); assert.equal(a.S.settings.budget, 30);
});
test('two phones shopping at once: every tick from both stays, and a tick never undoes the other phone’s change to the plan', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open();
  a.tick('beef'); b.tick('milk'); await wait(8000); a.budget(38); await wait(300); b.tick('rice'); await wait(8000); a.tick('beef', false); await wait(8000); await a.back(); await b.back(); await a.back();
  assert.equal(ticks(sv), 'milk,rice'); assert.equal(sv.row.data.settings.budget, 38); for (const p of [a, b]) { assert.ok(p.has('milk') && p.has('rice') && !p.has('beef')); assert.equal(p.S.settings.budget, 38); }
});
test('ticks made with no signal stay when the other phone saves twice before they have gone up', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); a.off = true; a.tick('beef'); a.tick('rice'); b.tick('milk'); await wait(5000); b.budget(36); await wait(1000);
  a.off = false; a.signal(); await wait(9000); await a.back(); await b.back(); assert.equal(ticks(sv), 'beef,milk,rice'); for (const p of [a, b]) { assert.ok(p.has('beef') && p.has('rice') && p.has('milk')); assert.equal(p.S.settings.budget, 36); }
});
test('both changed the same week: a tick made later does not make the older plan the newer one', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); b.off = true; b.S.weeks[WEEK].portions = { stew: 2 }; b.app.save(); await wait(60000); a.S.weeks[WEEK].portions = { curry: 3 }; a.app.save(); await wait(60000); b.tick('milk'); await wait(3000);
  b.off = false; b.signal(); await wait(9000); await a.back(); for (const st of [a.S, b.S, sv.row.data]) { assert.deepEqual(st.weeks[WEEK].portions, { curry: 3 }); assert.ok(st.weeks[WEEK].ticks.milk); }
});
test('an upload that arrived while its answer was lost is not taken for the other phone’s', async () => {
  const sv = server(plan()), a = phone(sv, plan()); await a.open(); sv.noAnswer = true; a.tick('beef'); await wait(1700); sv.noAnswer = false; a.tick('beef', false); await wait(9000); assert.equal(ticks(sv), ''); assert.ok(!a.has('beef'));
});
test('on a slow line uploads go one at a time, and each carries everything changed since the last', async () => {
  const sv = server(plan()), a = phone(sv, plan()); await a.open(); sv.slow = 3000; const all = 'abcdefgh'.split(''); for (const k of all) { a.tick(k); await wait(2000); } await wait(30000);
  assert.equal(ticks(sv), all.join()); assert.equal(sv.most, 1, 'at the same time'); assert.ok(sv.sent <= 5, `sent ${sv.sent} times for 8 ticks`);
});
test('a save still waiting for its turn when someone signs out never goes to the next person’s account', async () => {
  const theirs = server(plan({ owner: 'you', updatedAt: at(-5), settings: { ...plan().settings, budget: 99 } })), sv = server(plan()), a = phone(sv, plan()); await a.open(); sv.slow = 10000; a.budget(60); await wait(1600); a.budget(61); a.C.pushState(structuredClone(a.S)); await wait(2000); // the last save of signing out, on a line that hangs
  theirs.row.user_id = 'you'; a.signOut(); Object.assign(a.C.cloud, { client: clientFor(theirs, a), user: { id: 'you' } }); a.app.syncOnSignIn(); await wait(40000); assert.equal(a.S.settings.budget, 99); assert.equal(theirs.writes, 0, 'something of the first person’s was written there'); assert.equal(theirs.row.data.settings.budget, 99);
});
test('a server that does not take the condition still gets the plan', async () => { const sv = server(plan()); sv.strict = false; const a = phone(sv, plan()); await a.open(); a.budget(47); await wait(5000); assert.equal(sv.row.data.settings.budget, 47); });
test('one upload turned down for a passing reason does not make this phone write over the other one’s changes', async () => {
  for (const [code, again] of [[429, true], [408, true], [403, false]]) { const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); sv.down = code; a.tick('beef'); await wait(1700); sv.down = 0;
    if (again) { await wait(9000); assert.equal(ticks(sv), 'beef', `${code}: not tried again by itself`); await b.back(); }
    b.budget(38); b.tick('milk'); await wait(3000); a.tick('rice'); await wait(9000); assert.equal(sv.row.data.settings.budget, 38, `${code}: overwritten`); assert.equal(ticks(sv), 'beef,milk,rice'); assert.equal(a.S.settings.budget, 38); }
});
test('one refusal, and the next upload would work: it is not sent again without looking first', async () => {
  for (const code of [429, 408, 403, 409]) { const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); b.budget(38); await wait(3000); Object.assign(sv, { down: code, once: 1 }); a.tick('beef'); await wait(9000); a.tick('rice'); await wait(9000); assert.equal(sv.row.data.settings.budget, 38, `${code}: overwritten`); assert.equal(ticks(sv), 'beef,rice'); }
});
test('a server that turns everything down for a while (400) is not taken for one that does not know the condition', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); sv.down = 400; a.tick('beef'); await wait(9000); sv.down = 0; b.budget(38); await wait(3000); a.tick('rice'); await wait(9000); assert.equal(sv.row.data.settings.budget, 38, 'overwritten'); assert.equal(ticks(sv), 'beef,rice');
});
test('an old answer kept by the website’s offline copy is not taken for the account: what was ticked since stays', async () => {
  const sv = server(plan()), a = phone(sv, plan()); sv.keeps = true; await a.open(); for (const k of ['beef', 'rice', 'milk']) a.tick(k); await wait(5000); assert.equal(ticks(sv), 'beef,milk,rice');
  sv.fail = true; await a.open(6000); assert.ok(a.has('beef') && a.has('rice') && a.has('milk'), 'gone from the phone'); a.tick('eggs'); await wait(9000); sv.fail = false; await wait(40000); assert.equal(ticks(sv), 'beef,eggs,milk,rice'); assert.ok(a.has('eggs'));
});
test('a phone on an older version with a slow clock really can leave an older copy: this phone does not get stuck on it', async () => {
  const sv = server(plan()), a = phone(sv, plan()); await a.open(); a.tick('beef'); await wait(5000); sv.row = { ...sv.row, data: plan({ updatedAt: at(-2) }), updated_at: at(3) }; await a.back(); a.tick('rice'); await wait(9000); assert.ok(ticks(sv).includes('rice')); await a.back(); a.budget(43); await wait(9000); assert.equal(sv.row.data.settings.budget, 43);
});
test('when the account cannot be read nothing is sent over it, and it is tried again', async () => {
  for (const how of ['fail', 'refuse']) { const sv = server(plan({ updatedAt: at(-5), settings: { ...plan().settings, budget: 35 } })), b = phone(sv, plan({ updatedAt: at(-3000) })); sv[how] = true; await b.open(); b.tick('beef'); await wait(4000);
    sv[how] = false; await wait(200); assert.equal(sv.row.data.settings.budget, 35, `${how}: overwritten`); await wait(40000); assert.equal(sv.row.data.settings.budget, 35, `${how}: overwritten later`); assert.equal(b.S.settings.budget, 35); assert.equal(ticks(sv), 'beef'); }
});
test('while a server that can be read takes no uploads, a phone tries less and less often, and not in step with the others; then the change goes up by itself', async () => {
  const first = [], times = [];
  for (let i = 0; i < 4; i++) { const sv = server(plan()), a = phone(sv, plan()); await a.open(); sv.down = 500; a.budget(47); for (let m = 0; m < 60; m++) { const had = sv.sent || 0; await wait(60000); if (m >= 20) times[i] = (times[i] || '') + (sv.sent - had); }
    assert.ok(sv.sent <= 40, `${sv.sent} uploads in an hour`); assert.ok(sv.sent >= 10, `gave up: ${sv.sent} uploads in an hour`); assert.ok(sv.reads <= 42, `${sv.reads} reads in an hour`); first.push(sv.sent); sv.down = 0; await wait(480000); assert.equal(sv.row.data.settings.budget, 47); }
  assert.ok(new Set(times).size > 1, 'every phone comes back at the same moments');
});
test('while a phone waits to try again, a change, a signal that returns or coming back to the app tries at once; the waits stay long until an upload works', async () => {
  for (const how of ['change', 'signal', 'return']) { const sv = server(plan()), a = phone(sv, plan()); await a.open(); sv.down = 500; a.budget(47); await wait(1800000); let had = sv.sent;
    a.tick('beef'); await wait(5000); assert.equal(sv.sent, had + 1, 'a change tries once'); await wait(60000); assert.ok(sv.sent <= had + 2, `${how}: the waits began again`); sv.down = 0; had = sv.writes;
    if (how === 'change') a.tick('rice'); else if (how === 'signal') a.signal(); else await a.back(0); await wait(5000); assert.equal(sv.writes, had + 1, `${how}: not tried at once`); assert.equal(sv.row.data.settings.budget, 47);
    sv.down = 500; had = sv.sent; a.budget(48); await wait(20000); assert.ok(sv.sent >= had + 3, `${how}: after an upload that worked the waits are short again`); }
});
test('a new phone whose first read fails says so, keeps what is on it, and sends nothing until it has been read', async () => {
  const sv = server(plan({ settings: { ...plan().settings, budget: 35 } })), n = phone(sv, plan({ owner: undefined, settings: { ...plan().settings, budget: 20 } }), { signedIn: false }); await n.open(); sv.refuse = true; n.signIn(); await wait(9000);
  assert.ok(n.said.some((t) => /has not loaded yet/.test(t))); assert.equal(n.S.settings.budget, 20); assert.equal(sv.writes, 0); sv.refuse = false; await wait(40000); assert.ok(n.asks()); assert.equal(sv.writes, 0);
});
test('a new sign-in starts from an empty plan until the account has loaded, and a failed read touches neither the account nor the plan that was there', async () => {
  const sv = server(plan({ settings: { ...plan().settings, budget: 35 } })), b = phone(sv, plan({ owner: 'other', settings: { ...plan().settings, budget: 99 } })); b.store.set('fuel:common', JSON.stringify({ uid: 'other', at: at(-60), ticks: {}, marks: MARKS(b.stored()), sent: [] })); /* its own account has all of it */ sv.fail = true; await b.open(); assert.equal(b.S.settings.budget, 50); assert.deepEqual(b.S.weeks[WEEK].portions, {}); assert.equal(aside(b)?.settings.budget, 99, 'dropped'); assert.equal(sv.writes, 0);
  await b.open(); assert.equal(aside(b)?.settings.budget, 99, 'dropped at a restart'); b.S.customRecipes.push({ id: 'new_one', name: 'x', slots: ['dinner'], ingredients: [], method: [] }); b.app.save();
  sv.fail = false; await wait(40000); assert.equal(b.S.owner, 'me'); assert.equal(b.S.settings.budget, 35); assert.equal(sv.row.data.settings.budget, 35); assert.equal(sv.row.data.customRecipes[0].id, 'new_one', 'added meanwhile'); assert.ok(!aside(b), 'still kept once the account has loaded');
});
test('the plan that was there is back, with its unsent changes, when its owner signs in before the other account has loaded', async () => {
  const other = server(plan({ owner: 'you' })), sv = server(plan()), a = phone(sv, plan()); other.row.user_id = 'you'; await a.open(); a.off = true; a.budget(61); await wait(3000); a.off = false; a.signOut(); other.fail = true; const as = (s, id) => { a.store.set('auth-token', '{}'); Object.assign(a.C.cloud, { client: clientFor(s, a), user: { id } }); a.app.syncOnSignIn(); };
  as(other, 'you'); await wait(5000); assert.equal(a.S.settings.budget, 50); a.signOut(); await wait(1000); as(sv, 'me'); await wait(9000); assert.ok(!a.asks()); assert.equal(a.S.settings.budget, 61); assert.equal(sv.row.data.settings.budget, 61); assert.ok(!aside(a)); assert.equal(other.writes, 0);
  a.signOut(); as(other, 'you'); await wait(3000); assert.ok(aside(a)); a.signOut(); a.kill(); a.store.delete('fuel:v1'); await a.open(1000); assert.ok(!aside(a), 'kept on a phone that was cleared');
});
for (const [how, away] of [['Cancel', (n) => n.pick('')], ['a tap outside the question', async (n) => { n.app.dismissSheet(); await wait(3000); }]]) test(`${how} leaves both plans as they are, and sends nothing until one is picked`, async () => {
  const mine = plan({ owner: undefined, settings: { ...plan().settings, budget: 20 } }), sv = server(plan({ settings: { ...plan().settings, budget: 35 } })), n = phone(sv, mine, { signedIn: false }); await n.open(); n.budget(21); n.signIn(); await wait(500);
  assert.ok(n.asks(), 'not asked'); await away(n); assert.ok(n.said.some((x) => /^Nothing changed/.test(x)), 'not told'); assert.equal(n.S.settings.budget, 21); n.budget(22); await wait(40000); assert.equal(sv.writes, 0); assert.equal(sv.row.data.settings.budget, 35); assert.equal(n.S.settings.budget, 22);
  await n.open(); assert.ok(n.asks(), 'not asked again'); await n.pick('phone'); assert.equal(sv.row.data.settings.budget, 22); await n.open(); assert.ok(!n.asks()); assert.equal(n.S.settings.budget, 22);
});
test('signing out and in again: nothing changed, nothing asked and the newer plan comes; changed while signed out, it asks before anything goes up', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); a.signOut(); await wait(2000); b.budget(37); await wait(5000); a.signIn(); await wait(3000); assert.ok(!a.asks()); assert.equal(a.S.settings.budget, 37);
  const had = sv.writes; a.signOut(); a.budget(29); await wait(1000); a.C.cloud.user = { id: 'me' }; a.tick('beef'); await wait(9000); assert.equal(sv.writes, had, 'sent before it was asked'); a.signIn(); await wait(3000); assert.ok(a.asks()); assert.equal(sv.writes, had); await a.pick('phone'); assert.equal(sv.row.data.settings.budget, 29);
});
test('a phone that was cleared keeps no trace of the last account', async () => { const sv = server(plan()), a = phone(sv, plan()); await a.open(); assert.ok(a.store.has('fuel:common')); a.signOut(); a.kill(); a.store.delete('fuel:v1'); await a.open(); assert.deepEqual([...a.store.keys()].filter((k) => k !== 'fuel:v1'), []); });
test('picking the account’s plan puts it on this phone, and it stays the account’s', async () => {
  const sv = server(plan({ settings: { ...plan().settings, budget: 35 } })), n = phone(sv, plan({ owner: undefined }), { signedIn: false }); await n.open(); n.budget(21); n.signIn(); await wait(500); assert.ok(n.asks()); await n.pick('account'); assert.equal(n.S.settings.budget, 35); assert.equal(sv.row.data.settings.budget, 35);
});
test('a new phone, set up and planned, does not wipe what the account has kept when no meals are planned there', async () => {
  const recipe = (id) => ({ id, name: id, slots: ['dinner'], ingredients: [], method: [] }), empty = { [WEEK]: { portions: {}, ticks: {}, cookDay: 6 } };
  const sv = server(plan({ weeks: empty, customRecipes: [recipe('grans_stew')], customIngredients: [{ id: 'own_oats', name: 'Oats' }], checkins: { '2026-12-21': { spent: 31 } }, weights: [{ date: '2026-12-20', kg: 84 }], settings: { ...plan().settings, allergens: ['nuts'], avoid: ['pork'] } }));
  const n = phone(sv, plan({ owner: undefined, updatedAt: at(-1), customRecipes: [recipe('new_one')], settings: { ...plan().settings, allergens: ['milk'], avoid: ['fish'], budget: 25 } }), { signedIn: false }); await n.open(); n.budget(26); n.signIn(); await wait(5000); assert.ok(!n.asks());
  for (const st of [n.S, sv.row.data]) { assert.deepEqual(st.customRecipes.map((r) => r.id).sort(), ['grans_stew', 'new_one']); assert.equal(st.customIngredients[0].id, 'own_oats'); assert.equal(st.checkins['2026-12-21'].spent, 31); assert.equal(st.weights[0].kg, 84); assert.deepEqual([...st.settings.allergens].sort(), ['milk', 'nuts']); assert.deepEqual([...st.settings.avoid].sort(), ['fish', 'pork']); assert.equal(st.settings.budget, 26); assert.deepEqual(st.weeks[WEEK].portions, { chilli: 4 }); }
});
test('a phone with no room left to save does not put its old copy back', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); a.budget(40); await wait(5000); b.full = true; await b.back(); assert.equal(b.S.settings.budget, 40); b.full = false; await b.open(); assert.equal(sv.row.data.settings.budget, 40); assert.equal(b.S.settings.budget, 40);
});
test('an account with nothing saved gets this phone’s plan, and “used today” is noted once a day', async () => {
  const sv = server(null), a = phone(sv, plan()); await a.open(6000); assert.equal(sv.row?.data.settings.budget, 50); await a.open(); await a.back(); assert.equal(sv.used, 1); now += 864e5; await a.back(); assert.equal(sv.used, 2);
});

// ---- what each phone changed is kept, piece by piece ----
const eats = (st) => [...(st.settings.avoid || []), ...(st.settings.avoidText || []), ...(st.settings.allergens || [])].sort().join(), avoids = (o) => ({ ...plan().settings, ...o });
const recipe = (id, o = {}) => ({ id, name: id, slots: ['dinner'], ingredients: [], method: [], ...o }), food = (id) => ({ id, name: id, unit: 'g', category: 'other', store: 'cupboard', protein: 0, packs: [] });
const NEXT = '2027-01-04', edit = (p, f) => { f(p.S); p.app.save(); }, told = (p, re) => p.said.filter((t) => re.test(t)).length, CLASH = /^Both your devices changed the same thing/;
const which = (l) => (l || []).map((x) => x.id || x.date).sort().join();
/** Both phones have synced; then `off` goes without signal, both change things (the first one given changes first), and the signal comes back. */
async function apart(first, then, { data = plan(), offFirst = true } = {}) {
  for (const w of Object.values(data.weeks)) w.grid ||= Array.from({ length: 7 }, () => ({})); // as the app saves it
  const sv = server(data), a = phone(sv, data), b = phone(sv, data); await a.open(); await b.open(); a.off = true;
  if (offFirst) { edit(a, first); await wait(3 * 3600e3); edit(b, then); } else { edit(b, first); await wait(3 * 3600e3); edit(a, then); }
  await wait(9000); a.off = false; a.signal(); await wait(20000); await b.back(9000); await a.back(9000); return { sv, a, b, all: [a.S, a.stored(), b.S, b.stored(), sv.row.data] };
}
const mineOf = (n) => (S) => { S.settings.allergens = [...(S.settings.allergens || []), n === 1 ? 'nuts' : 'milk']; S.settings.avoid = [...S.settings.avoid, n === 1 ? 'pork' : 'fish']; S.settings.avoidText = [...(S.settings.avoidText || []), n === 1 ? 'olives' : 'capers']; S.customRecipes.push(recipe(`own_${n}`)); S.customIngredients.push(food(`food_${n}`));
  (S.weights ||= []).push({ date: `2026-12-2${n}`, kg: 80 + n }); (S.spendLog ||= {})[`2026-12-${n === 1 ? 14 : 21}`] = { total: 30 + n }; (S.checkins ||= {})[`2026-12-${n === 1 ? 14 : 21}`] = { out: n }; if (n === 1) S.settings.goal = 'lose'; else S.settings.budget = 36; };
test('changes made on two phones hours apart: allergens, foods to leave out, own recipes and foods, weigh-ins, spending and check-ins stay from both, whichever was last', async () => {
  for (const offFirst of [true, false]) { const { all, a, b } = await apart(mineOf(1), mineOf(2), { offFirst });
    for (const st of all) { assert.equal(eats(st), 'capers,fish,milk,nuts,olives,pork'); assert.equal(which(st.customRecipes), 'own_1,own_2'); assert.equal(which(st.customIngredients), 'food_1,food_2'); assert.equal(which(st.weights), '2026-12-21,2026-12-22'); assert.deepEqual(Object.values(st.spendLog).map((x) => x.total).sort(), [31, 32]); assert.deepEqual(Object.values(st.checkins).map((x) => x.out).sort(), [1, 2]); assert.equal(st.settings.budget, 36); assert.equal(st.settings.goal, 'lose'); }
    for (const p of [a, b]) { assert.equal(told(p, CLASH), 0, 'nothing was lost, so nothing is said'); assert.ok(!p.asked); } }
});
test('what was taken away on one phone stays away, and what the other phone changed meanwhile comes back rather than being lost', async () => {
  const data = plan({ customRecipes: [recipe('old'), recipe('both')], weights: [{ date: '2026-12-20', kg: 84 }], settings: avoids({ allergens: ['nuts'], avoid: ['pork'], avoidText: ['olives'] }) });
  const away = (S) => { S.settings.allergens = []; S.settings.avoid = []; S.settings.avoidText = []; S.customRecipes = []; S.weights = []; }, other = (S) => { S.settings.budget = 36; S.customRecipes.find((r) => r.id === 'both').name = 'Better'; S.settings.avoid.push('fish'); };
  for (const [first, then, offFirst] of [[away, other, true], [away, other, false], [other, away, true], [other, away, false]]) { const { all } = await apart(first, then, { data, offFirst });
    for (const st of all) { assert.equal(eats(st), 'fish'); assert.deepEqual(st.customRecipes.map((r) => r.name), ['Better']); assert.equal(which(st.weights), ''); assert.equal(st.settings.budget, 36); } }
});
test('both phones change the same week: the newer one stays whole, and the phone that lost its change is told once, in one line', async () => {
  const meals = (o) => (S) => { S.weeks[WEEK].portions = o; };
  for (const offFirst of [true, false]) { const { all, a, b } = await apart(meals({ curry: 2 }), meals({ stew: 6 }), { offFirst }), [loser, winner] = offFirst ? [a, b] : [b, a];
    for (const st of all) assert.deepEqual(st.weeks[WEEK].portions, { stew: 6 }); assert.equal(told(loser, CLASH), 1, 'the phone that lost something'); assert.equal(told(winner, CLASH), 0, 'the phone that did not');
    await loser.back(5000); await loser.open(); await winner.open(); assert.equal(told(loser, CLASH), 1); assert.equal(told(winner, CLASH), 0); }
  const { all, a, b } = await apart((S) => { S.weeks[NEXT].portions = { curry: 2 }; }, meals({ stew: 6 })); for (const st of all) { assert.deepEqual(st.weeks[NEXT].portions, { curry: 2 }, 'the other week'); assert.deepEqual(st.weeks[WEEK].portions, { stew: 6 }); } assert.equal(told(a, CLASH) + told(b, CLASH), 0);
});
test('a first weigh-in, first spending or colour set with no signal reaches the account and the other phone, although the other phone changed the plan since', async () => {
  const { all } = await apart((S) => { S.weights = [{ date: '2026-12-29', kg: 81 }]; S.spendLog = { '2026-12-21': { total: 33 } }; S.look = 'pine'; }, (S) => { S.weeks[WEEK].portions.stew = 2; });
  for (const st of all) { assert.equal(which(st.weights), '2026-12-29'); assert.equal(st.spendLog['2026-12-21'].total, 33); assert.equal(st.look, 'pine'); assert.deepEqual(st.weeks[WEEK].portions, { chilli: 4, stew: 2 }); }
});
test('a meal planned on one phone keeps its recipe when the other phone deletes it meanwhile', async () => {
  const data = plan({ customRecipes: [recipe('mine', { ingredients: [{ id: 'my_oats', qty: 5 }] })], customIngredients: [food('my_oats')] });
  for (const offFirst of [true, false]) { const plans = (S) => { S.weeks[NEXT].portions = { mine: 2 }; }, deletes = (S) => { S.customRecipes = []; S.customIngredients = []; }; const { all } = await apart(offFirst ? plans : deletes, offFirst ? deletes : plans, { data, offFirst });
    for (const st of all) { assert.deepEqual(st.weeks[NEXT].portions, { mine: 2 }); assert.equal(which(st.customRecipes), 'mine'); assert.equal(which(st.customIngredients), 'my_oats'); } }
});
test('ticks on both phones, one on a week the other one changes: the plan and all ticks stay, and nobody is told anything was lost', async () => {
  const { all, a, b } = await apart((S) => { S.weeks[WEEK].ticks.beef = true; }, (S) => { S.weeks[WEEK].ticks.milk = true; S.weeks[WEEK].portions = { stew: 6 }; });
  for (const st of all) { assert.deepEqual(st.weeks[WEEK].portions, { stew: 6 }); assert.ok(st.weeks[WEEK].ticks.beef && st.weeks[WEEK].ticks.milk); } assert.equal(told(a, CLASH) + told(b, CLASH), 0);
});
test('a phone whose clock is a week ahead does not take this week away from the other one', async () => {
  const sv = server(plan()), a = phone(sv, plan()), fast = phone(sv, plan(), { clock: 14 * 1440 }); await a.open(); await fast.open(); fast.budget(33); await wait(5000); a.tick('beef'); await a.back(9000); assert.deepEqual(a.S.weeks[WEEK]?.portions, { chilli: 4 }); assert.ok(a.has('beef')); assert.equal(a.S.settings.budget, 33);
});
// From #126: foods to leave out are never lost at sign-in or between two phones.
test('foods to leave out that were just entered on a new phone stay when it takes the account’s planned week', async () => {
  for (const [o, want] of [[{ avoid: ['eggs'] }, 'eggs,pork'], [{ avoidText: ['tuna'] }, 'pork,tuna'], [{ allergens: ['fish'] }, 'fish,pork']]) {
    const sv = server(plan({ settings: avoids({ avoid: ['pork'], budget: 35 }) })), n = phone(sv, plan({ owner: undefined, weeks: {}, settings: avoids(o) }), { signedIn: false });
    await n.open(); n.budget(21); n.signIn(); await wait(5000); assert.ok(!n.asks()); assert.equal(n.S.settings.budget, 35, 'the account’s plan is on the phone');
    for (const st of [n.S, n.stored(), sv.row.data]) assert.equal(eats(st), want);
  }
});
test('two plans and one to pick: foods to leave out stay from both, whichever is picked', async () => {
  for (const pick of ['account', 'phone']) {
    const sv = server(plan({ settings: avoids({ allergens: ['nuts'], budget: 35 }) })), n = phone(sv, plan({ owner: undefined, settings: avoids({ avoidText: ['tuna'] }) }), { signedIn: false });
    await n.open(); n.budget(21); n.signIn(); await wait(500); assert.ok(n.asks()); await n.pick(pick); await wait(5000); assert.equal(n.S.settings.budget, pick === 'phone' ? 21 : 35);
    for (const st of [n.S, n.stored(), sv.row.data]) assert.equal(eats(st), 'nuts,tuna', pick);
  }
});
test('two phones: a food entered on each at the same time stays on both, and one taken off again stays off', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); b.off = true;
  b.S.settings.avoid = ['eggs']; b.app.save(); await wait(60000); a.S.settings.allergens = ['fish']; a.app.save(); await wait(5000); b.off = false; await b.back(); await wait(5000); await a.back(); await wait(5000);
  for (const st of [a.S, b.S, sv.row.data]) assert.equal(eats(st), 'eggs,fish');
  await wait(60000); a.S.settings.avoid = []; a.app.save(); await wait(5000); await b.back(); await wait(5000); await a.back(); await wait(5000); for (const st of [a.S, b.S, sv.row.data]) assert.equal(eats(st), 'fish', 'a food that was taken off came back');
});
test('a damaged copy, on the phone or in the account, takes nothing away from the good one', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); a.kill(); a.store.set('fuel:v1', JSON.stringify({ ...a.stored(), weeks: 'x', customRecipes: null })); b.tick('milk'); await wait(5000); await a.open(9000);
  assert.deepEqual(sv.row.data.weeks[WEEK].portions, { chilli: 4 }); assert.deepEqual(a.S.weeks[WEEK].portions, { chilli: 4 }); assert.ok(a.has('milk')); assert.ok(!a.asks());
  a.kill(); a.store.set('fuel:v1', JSON.stringify({ ...a.stored(), updatedAt: at(90), weeks: { [WEEK]: null } })); b.tick('rice'); await wait(5000); await a.open(9000); assert.deepEqual(sv.row.data.weeks[WEEK].portions, { chilli: 4 }, 'a damaged copy with a newer stamp'); assert.ok(a.has('rice'));
  sv.row = { ...sv.row, data: { updatedAt: at(500) } }; await a.back(9000); assert.equal(a.S.settings.budget, 50); assert.deepEqual(a.S.weeks[WEEK].portions, { chilli: 4 });
});
test('a weigh-in that an older version left on one phone only goes up at the first open, and an upload that fails after two copies were joined loses nothing', async () => {
  const kg = (d, n) => ({ date: d, kg: n }), sv = server(plan()), a = phone(sv, plan({ weights: [kg('2026-12-20', 84)] })), b = phone(sv, plan()); await a.open(9000); assert.equal(which(sv.row.data.weights), '2026-12-20'); await b.open();
  a.off = true; edit(a, (S) => S.weights.push(kg('2026-12-29', 83))); edit(b, (S) => { S.settings.budget = 36; }); await wait(5000); sv.down = 500; a.off = false; a.signal(); await wait(4000); assert.equal(a.S.settings.budget, 36); a.kill(); sv.down = 0; edit(b, (S) => { S.settings.budget = 37; }); await wait(5000); await a.open(9000); await b.back(9000);
  for (const st of [a.S, b.S, sv.row.data]) { assert.equal(which(st.weights), '2026-12-20,2026-12-29'); assert.equal(st.settings.budget, 37); }
});

// ---- the first open after an update: the older version noted nothing, so only what differs can tell ----
const week = (o, w = {}) => ({ weeks: { [WEEK]: { ...plan().weeks[WEEK], portions: o, grid: Array.from({ length: 7 }, () => ({})), ...w } } });
test('first open after an update: it asks when a planned week would be dropped, whichever copy is newer, and foods, recipes and weigh-ins stay from both whatever is picked', async () => {
  for (const mineNewer of [true, false]) for (const pick of ['account', 'phone']) {
    const sv = server(plan({ ...week({ stew: 6 }), updatedAt: at(mineNewer ? -30 : -5), customRecipes: [recipe('theirs')], settings: avoids({ allergens: ['nuts'] }) })), a = phone(sv, plan({ ...week({ chilli: 4 }), updatedAt: at(-10), customRecipes: [recipe('mine')], settings: avoids({ avoid: ['pork'] }) }));
    await a.open(); assert.ok(a.asks(), 'not asked'); await wait(9000); assert.deepEqual(sv.row.data.weeks[WEEK].portions, { stew: 6 }, 'sent before it was answered'); await a.pick(pick); await wait(5000);
    for (const st of [a.S, a.stored(), sv.row.data]) { assert.deepEqual(st.weeks[WEEK].portions, pick === 'phone' ? { chilli: 4 } : { stew: 6 }); assert.equal(eats(st), 'nuts,pork'); assert.equal(which(st.customRecipes), 'mine,theirs'); }
    const had = sv.writes; await a.open(); await a.back(); assert.ok(!a.asks(), 'asked again'); assert.equal(sv.writes, had);
  }
});
test('first open after an update: nothing is asked when no planned week would be dropped, and what only one copy has is kept and said in one line', async () => {
  for (const [mine, theirs, mineAt, want] of [[{ chilli: 4 }, { chilli: 4 }, -10, { chilli: 4 }], [{ chilli: 4, stew: 2 }, { chilli: 4 }, -10, { chilli: 4, stew: 2 }], [{ chilli: 4 }, { chilli: 4, stew: 2 }, -60, { chilli: 4, stew: 2 }]]) {
    const next = { ...plan().weeks[WEEK], portions: { curry: 2 }, grid: Array.from({ length: 7 }, () => ({})) }, sv = server(plan({ ...week(theirs), updatedAt: at(-30), settings: avoids({ allergens: ['nuts'] }) })); sv.row.data.weeks[NEXT] = next;
    const a = phone(sv, plan({ ...week(mine), updatedAt: at(mineAt) })); await a.open(9000); assert.ok(!a.asks()); for (const st of [a.S, sv.row.data]) { assert.deepEqual(st.weeks[WEEK].portions, want); assert.deepEqual(st.weeks[NEXT].portions, { curry: 2 }); assert.equal(eats(st), 'nuts'); }
    assert.equal(told(a, /from both your devices were kept/), mineAt === -10 ? 1 : 0, 'only said when it cannot be known'); await a.open(); assert.ok(!a.asks()); assert.equal(told(a, /from both your devices were kept/), mineAt === -10 ? 1 : 0); }
});
test('first open after an update: a difference in a week that is over is not asked about', async () => {
  const OLD = '2026-12-21', old = (o) => ({ weeks: { [OLD]: { ...plan().weeks[WEEK], portions: o }, [WEEK]: plan().weeks[WEEK] } }); for (const min of [-5, -30]) { const sv = server(plan({ ...old({ stew: 6 }), updatedAt: at(min) })), a = phone(sv, plan({ ...old({ curry: 2 }), updatedAt: at(-10) })); await a.open(); assert.ok(!a.asks()); }
});
test('first open after an update: ticks the older version could not send stay, and one the other phone took off stays off', async () => {
  const sv = server(plan({ ...week({ chilli: 4, stew: 2 }, { ticks: { milk: true, eggs: false } }), updatedAt: at(-5) })), a = phone(sv, plan({ ...week({ chilli: 4 }, { ticks: { beef: true, eggs: true } }), updatedAt: at(-10) })); await a.open(9000);
  assert.ok(!a.asks()); assert.equal(ticks(sv), 'beef,milk'); assert.ok(a.has('beef') && a.has('milk') && !a.has('eggs')); assert.deepEqual(a.S.weeks[WEEK].portions, { chilli: 4, stew: 2 });
});

// ---- a new phone, before the account has loaded ----
test('what is added on a new phone before the account has loaded is kept when it does, also after a restart; the rest is the account’s', async () => {
  for (const restart of [false, true]) for (const how of ['refuse', 'fail']) {
    const sv = server(plan({ customRecipes: [recipe('theirs')], library: ['theirs'], look: 'pine', settings: avoids({ budget: 35, goal: 'lose', allergens: ['nuts'] }) })), n = phone(sv, plan({ owner: undefined, weeks: {}, library: ['core_one'], settings: avoids({ budget: 20, avoidText: ['tuna'] }) }), { signedIn: false });
    await n.open(); sv[how] = true; n.signIn(); await wait(3000); assert.ok(n.said.some((t) => /has not loaded yet/.test(t))); edit(n, (S) => { S.customRecipes.push(recipe('new_one')); S.library.push('new_one'); S.settings.avoid = ['pork']; S.settings.budget = 61; }); await wait(9000);
    if (restart) { await n.open(9000); assert.ok(!n.asks()); edit(n, (S) => { S.weights = [{ date: '2026-12-29', kg: 81 }]; }); } assert.equal(sv.writes, 0, 'sent before the account was read'); sv[how] = false; n.signal(); await wait(20000); assert.ok(!n.asks());
    for (const st of [n.S, n.stored(), sv.row.data]) { assert.equal(which(st.customRecipes), 'new_one,theirs'); assert.deepEqual([...st.library].sort(), ['new_one', 'theirs'], 'the account’s own list of recipes'); assert.equal(eats(st), 'nuts,pork,tuna'); assert.equal(st.settings.budget, 61, 'changed after signing in'); assert.equal(st.settings.goal, 'lose', 'the account’s'); assert.equal(st.look, 'pine'); assert.deepEqual(st.weeks[WEEK].portions, { chilli: 4 }); assert.equal(which(st.weights), restart ? '2026-12-29' : ''); }
    assert.equal(told(n, CLASH) + told(n, /If something you removed/), 0); }
});
test('while the first read of the account hangs, the phone says after a few seconds that it has not loaded yet; a normal sign-in says nothing of the kind', async () => {
  const sv = server(plan()), n = phone(sv, plan({ owner: undefined, weeks: {} }), { signedIn: false }); await n.open(); sv.slow = 15000; n.signIn(); await wait(8000); assert.equal(told(n, /has not loaded yet/), 1); await wait(40000); assert.equal(told(n, /has not loaded yet/), 1); assert.deepEqual(n.S.weeks[WEEK].portions, { chilli: 4 });
  const ok = server(plan()), m = phone(ok, plan({ owner: undefined, weeks: {} }), { signedIn: false }); await m.open(); m.signIn(); await wait(20000); assert.equal(told(m, /has not loaded yet/), 0);
});
test('what someone adds before their account has loaded never goes into the next person’s', async () => {
  const theirs = server(plan({ owner: 'you' })), sv = server(plan()), n = phone(sv, plan({ owner: undefined, weeks: {} }), { signedIn: false }); theirs.row.user_id = 'you'; await n.open(); sv.fail = true; n.signIn(); await wait(3000); edit(n, (S) => { S.customRecipes.push(recipe('hers')); S.settings.allergens = ['nuts']; }); await wait(3000); n.signOut(); await wait(1000);
  n.store.set('auth-token', '{}'); Object.assign(n.C.cloud, { client: clientFor(theirs, n), user: { id: 'you' } }); n.app.syncOnSignIn(); await wait(20000); for (const st of [n.S, theirs.row.data]) { assert.equal(which(st.customRecipes), ''); assert.equal(eats(st), ''); }
});
test('an account copy that lacks a note the app keeps for itself (weeks start on a Monday) still opens with its week, on a new phone and on one that had it', async () => {
  for (const mine of [{ owner: undefined, weeks: {} }, { updatedAt: at(-90) }]) { const theirs = plan({ ...week({ stew: 6 }) }); delete theirs.monFirst; const sv = server(theirs), a = phone(sv, plan(mine), { signedIn: !!mine.updatedAt }); await a.open(); if (!mine.updatedAt) a.signIn(); await wait(5000); if (a.asks()) await a.pick('account');
    assert.deepEqual(a.S.weeks[WEEK].portions, { stew: 6 }); assert.equal(a.S.monFirst, true); assert.deepEqual(sv.row.data.weeks[WEEK].portions, { stew: 6 }); }
});

// ---- first open after an update: what must not be asked about, and what must not go without a word ----
test('first open after an update: empty lists, fields the older version leaves behind and the order things were written in are not a different plan', async () => {
  for (const min of [-5, -30]) { const w = plan().weeks[WEEK], sv = server(plan({ updatedAt: at(min), spendLog: {}, tubs: {}, useBy: {}, loan: null, weeks: { [WEEK]: { ...w, ticks: { milk: true }, choices: {}, pantry: {}, shop: null, fresh: {}, snacks: {} } } })), a = phone(sv, plan({ updatedAt: at(-10), weeks: { [WEEK]: { ...w, ticks: { beef: true } } } }));
    await a.open(9000); assert.ok(!a.asks()); assert.equal(ticks(sv), 'beef,milk'); assert.ok(a.has('beef') && a.has('milk')); assert.equal(a.said.filter((t) => /both your devices/i.test(t)).length, 0); }
});
test('weeks and use-by dates the app tidies away by itself are not a change: nothing asked, said or taken from the other phone on the first open in a new week', async () => {
  const PAST = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'], LAST = '2026-12-21', w = plan().weeks[WEEK], full = (o = {}) => plan({ useBy: { cream: '2026-12-20', skyr: '2026-12-30' }, weeks: { ...Object.fromEntries(PAST.map((k) => [k, { ...w, portions: { stew: 2 } }])), [LAST]: { ...w, portions: { curry: 2 } }, [WEEK]: w }, ...o });
  const alone = phone(server(null), full({ owner: undefined }), { signedIn: false }); await alone.open(); const left = Object.keys(alone.S.weeks).sort(); // how many old weeks stay is up to the app: what one phone keeps on its own is what must be there after the account has been read
  for (const noted of [false, true]) for (const min of [-5, -30]) { const sv = server(full({ updatedAt: at(min) })), a = phone(sv, full({ updatedAt: at(noted ? min : -10) })); if (noted) { a.store.set('fuel:common', JSON.stringify({ uid: 'me', at: at(min), ticks: {}, marks: MARKS(full()), sent: [] })); sv.row.data.settings.budget = 44; sv.row.data.updatedAt = at(-1); }
    await a.open(9000); assert.ok(!a.asks()); assert.equal(a.said.filter((t) => /both your devices/i.test(t)).length, 0); const kept = Object.keys(a.S.weeks).sort(); assert.deepEqual(kept, left); assert.ok(kept.includes(LAST) && !kept.includes(PAST[0]), 'the oldest is tidied away'); for (const k of kept.filter((x) => x < WEEK)) assert.deepEqual(a.S.weeks[k].portions, full().weeks[k].portions); assert.deepEqual(a.S.useBy, { skyr: '2026-12-30' }); if (noted) { assert.equal(a.S.settings.budget, 44); assert.equal(sv.writes, 0); }
    now = Date.parse('2027-01-04T08:00:00Z'); const n = a.said.length; await a.open(9000); assert.ok(!a.asks()); assert.equal(a.said.slice(n).filter((t) => /both your devices/i.test(t)).length, 0); assert.ok(a.S.weeks[WEEK].portions.chilli); }
});
test('first open after an update: it also asks when only the days or the cook day of the same meals differ, whichever copy is newer', async () => {
  for (const min of [-5, -30]) for (const other of [{ cookDay: 3 }, { days: [false, ...Array(6).fill(true)] }, { grid: Array.from({ length: 7 }, (_, i) => ({ dinner: i === 2 ? 'chilli' : null })) }]) { const sv = server(plan({ ...week({ chilli: 4 }), updatedAt: at(min) })), a = phone(sv, plan({ ...week({ chilli: 4 }, other), updatedAt: at(-10) })); await a.open(); assert.ok(a.asks(), `${Object.keys(other)} ${min}`); await a.pick('phone'); assert.deepEqual(sv.row.data.weeks[WEEK][Object.keys(other)[0]], jsonb(Object.values(other)[0])); }
});
test('first open after an update: what is ticked while the question waits is in whichever plan is picked, with the other phone’s ticks', async () => {
  for (const min of [-5, -30]) for (const pick of ['account', 'phone']) { const sv = server(plan({ ...week({ stew: 6 }, { ticks: { milk: true } }), updatedAt: at(min) })), a = phone(sv, plan({ ...week({ chilli: 4 }, { ticks: { beef: true } }), updatedAt: at(-10) }));
    await a.open(); assert.ok(a.asks()); await a.pick(''); a.tick('rice'); await wait(9000); await a.open(); assert.ok(a.asks(), 'not asked again'); a.tick('eggs'); await a.pick(pick); await wait(9000);
    assert.equal(ticks(sv), 'beef,eggs,milk,rice', `${pick} ${min}`); for (const k of ['beef', 'eggs', 'milk', 'rice']) assert.ok(a.has(k), k); assert.deepEqual(sv.row.data.weeks[WEEK].portions, pick === 'phone' ? { chilli: 4 } : { stew: 6 }); }
});
test('a database that takes no writes for a moment (405) is not taken for one that does not know the condition', async () => {
  const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); b.budget(38); await wait(3000); Object.assign(sv, { down: 405, once: 1 }); a.tick('beef'); await wait(9000); a.tick('rice'); await wait(9000); assert.equal(sv.row.data.settings.budget, 38, 'overwritten'); assert.equal(ticks(sv), 'beef,rice');
});
test('something the account has never had (a look, a use-by date, a loan, own portions of a meal) goes up when it was set with no signal and the other phone changed the plan meanwhile', async () => {
  const set = { look: 'pine', useBy: { skyr: '2026-12-31' }, loan: { term: 9000 }, tweaks: { chilli: { rice: 80 } }, freshDefault: { chilli: true }, streak: { weeks: 2, best: 3, lastWeek: WEEK } };
  for (const [k, v] of Object.entries(set)) { const sv = server(plan()), a = phone(sv, plan()), b = phone(sv, plan()); await a.open(); await b.open(); a.off = true; a.S[k] = v; a.app.save(); await wait(3000); b.budget(38); await wait(9000); a.off = false; a.signal(); await wait(9000); await b.back();
    for (const st of [a.S, b.S, sv.row.data]) { assert.deepEqual(jsonb(st[k]), jsonb(v), k); assert.equal(st.settings.budget, 38); } }
});

// ---- what the app writes by itself, or a mere tick, is not a change to the week ----
/** a does `mine` (a tick or something the app writes) and changes the budget, b changes the meals of this week and the next; none of it is known to the other phone yet. later: whose change is the newest */
async function besideMeals(mine, later, start = {}, theirs = () => {}) {
  const data = plan({ weeks: { ...plan().weeks, [NEXT]: { ...plan().weeks[WEEK], portions: { stew: 2 } } }, ...start }); for (const w of Object.values(data.weeks)) w.grid ||= Array.from({ length: 7 }, () => ({})); // as the app saves it
  const sv = server(data), a = phone(sv, data), b = phone(sv, data); await a.open(); await b.open(); a.off = true;
  const other = async () => { edit(b, (S) => { S.weeks[WEEK].portions = { chilli: 2 }; S.weeks[NEXT].portions = { curry: 3 }; theirs(S); }); await wait(5000); }; if (later === 'a') await other(); mine(a.S, a); await wait(2000); edit(a, (S) => { S.settings.budget = 61; }); await wait(2000); if (later === 'b') await other();
  a.off = false; a.signal(); await wait(9000); await b.back(); await a.back(); const all = [a.S, b.S, sv.row.data];
  for (const st of all) { assert.deepEqual(st.weeks[WEEK].portions, { chilli: 2 }, `this week's meals, ${later} last`); assert.deepEqual(st.weeks[NEXT].portions, { curry: 3 }, `next week's meals, ${later} last`); assert.equal(st.settings.budget, 61); } assert.equal(told(a, CLASH) + told(b, CLASH), 0, 'called a clash'); return { a, b, all };
}
test('ticks on one phone, with what the app writes down beside them (how much a tick covered, a basic that goes into next week), do not drop the meals changed on the other', async () => {
  for (const later of ['a', 'b']) { const { all } = await besideMeals((S, a) => { Object.assign(S.weeks[WEEK], { ticks: { beef: true, salt: true }, bought: { beef: { batch: 4 }, salt: { batch: 1 } } }); Object.assign(S.weeks[NEXT], { pantry: { salt: true }, carried: { salt: true } }); a.app.save(true); }, later);
    for (const st of all) { assert.ok(st.weeks[WEEK].ticks.beef && st.weeks[WEEK].ticks.salt); assert.deepEqual(st.weeks[WEEK].bought.beef, { batch: 4 }, 'what the tick covered comes with it'); } }
});
test('a basic that came over from the week before and was then taken out on one phone stays out', async () => {
  const over = { weeks: { ...plan().weeks, [NEXT]: { ...plan().weeks[WEEK], pantry: { salt: true }, carried: { salt: true } } } }, data = plan(over); for (const w of Object.values(data.weeks)) w.grid ||= Array.from({ length: 7 }, () => ({}));
  for (const later of ['a', 'b']) { const sv = server(data), a = phone(sv, data), b = phone(sv, data); await a.open(); await b.open(); a.off = true; const out = async () => { edit(b, (S) => { delete S.weeks[NEXT].pantry.salt; }); await wait(5000); }; if (later === 'a') await out(); a.budget(61); await wait(2000); if (later === 'b') await out(); a.off = false; a.signal(); await wait(9000); await b.back();
    for (const st of [a.S, b.S, sv.row.data]) { assert.equal(st.weeks[NEXT].pantry.salt, undefined, `${later} last`); assert.equal(st.settings.budget, 61); } }
});
test('a meal ticked off as cooked, and the cupboard card put away, on one phone do not drop the meals changed on the other, and cooked meals count from both', async () => {
  for (const later of ['a', 'b']) { const { all } = await besideMeals((S, a) => { S.weeks[WEEK].cooked = { chilli: true, soup: false }; S.weeks[WEEK].cupChecked = true; a.app.save(); }, later, { weeks: { [WEEK]: { ...plan().weeks[WEEK], cooked: { soup: true } }, [NEXT]: { ...plan().weeks[WEEK], portions: { stew: 2 } } } }, (S) => { (S.weeks[WEEK].cooked ||= {}).rice = true; });
    for (const st of all) assert.deepEqual(jsonb(st.weeks[WEEK].cooked), jsonb({ chilli: true, soup: false, rice: true })); for (const st of all.slice(0, 2)) assert.ok(st.weeks[WEEK].cupChecked); }
});
test('an amount written at the check-in is never replaced by the sum the app makes when a shop is finished, nor by its absence, and that sum is never a clash', async () => {
  const sum = { shop: 'aldi', total: 13.86, weekly: 13.86, date: '2026-12-29', budget: 50 }, typed = { shop: 'aldi', total: 31.4, weekly: 31.4, date: '2026-12-29', budget: 50, source: 'till', meals: 9 };
  for (const hand of [typed, { ...typed, total: 14, source: 'list' }]) for (const later of ['a', 'b']) for (const start of [{}, { spendLog: { [WEEK]: { ...sum, total: 9 } } }]) {
    const again = (p) => { p.shop = () => { (p.S.spendLog ||= {})[p.S.activeWeek] = { ...sum }; }; }; // up to v110 every look at a finished shop writes its own sum
    const one = await besideMeals((S, a) => { again(a); S.weeks[WEEK].ticks.beef = true; S.spendLog = { [WEEK]: { ...sum } }; a.app.save(true); }, later, start, (S) => { S.spendLog = { [WEEK]: { ...hand } }; }); for (const st of one.all) assert.deepEqual(jsonb(st.spendLog[WEEK]), jsonb(hand), `written on the other phone, ${later} last`);
    const two = await besideMeals((S, a) => { again(a); S.spendLog = { [WEEK]: { ...hand } }; a.app.save(); }, later, start, (S) => { S.weeks[WEEK].ticks.milk = true; S.spendLog = later === 'a' ? { [WEEK]: { ...sum } } : {}; }); for (const st of two.all) assert.deepEqual(jsonb(st.spendLog[WEEK]), jsonb(hand), `written on this phone, ${later} last`); }
  for (const later of ['a', 'b']) { const { all } = await besideMeals((S, a) => { S.spendLog = { [WEEK]: { ...sum } }; a.app.save(true); }, later, {}, (S) => { S.spendLog = { [WEEK]: { ...sum, total: 12 } }; }); assert.equal(new Set(all.map((st) => st.spendLog[WEEK].total)).size, 1, 'two sums of the app: one of them, on both phones, and not a word'); }
});
test('two check-ins with no signal: both stay, the best run is the higher one, and the run the app works out is not called a clash', async () => {
  const run = (weeks, best) => ({ weeks, best, lastWeek: WEEK }); for (const later of ['a', 'b']) { const { all } = await besideMeals((S, a) => { S.checkins = { [WEEK]: { eaten: 9 } }; S.streak = run(1, 5); a.app.save(); }, later, { streak: run(0, 2) }, (S) => { S.checkins = { '2026-12-21': { eaten: 8 } }; S.streak = run(1, 3); });
    for (const st of all) { assert.deepEqual(Object.keys(st.checkins).sort(), ['2026-12-21', WEEK]); assert.equal(st.streak.best, 5); } }
});
test('first open after an update: a shop finished on one phone only is not something to say a word about', async () => {
  for (const min of [-5, -30]) { const w = { ...plan().weeks[WEEK], ticks: { beef: true }, cooked: { chilli: true } }, sv = server(plan({ updatedAt: at(min) })), a = phone(sv, plan({ updatedAt: at(-10), weeks: { [WEEK]: w }, spendLog: { [WEEK]: { shop: 'aldi', total: 13.86 } } })); await a.open(9000);
    assert.ok(!a.asks()); assert.equal(a.said.filter((t) => /both your devices/i.test(t)).length, 0); for (const st of [a.S, sv.row.data]) { assert.equal(st.spendLog[WEEK].total, 13.86); assert.deepEqual(st.weeks[WEEK].cooked, { chilli: true }); assert.ok(st.weeks[WEEK].ticks.beef); } }
});

// ---- second round of trying to break it, 28 December ----
const nuts = (st) => (st.settings.allergens || []).includes('nuts'), allergy = (p, on = true) => edit(p, (S) => { S.settings.allergens = on ? ['nuts'] : []; }), both = (sv, a, b) => [a.S, b.S, sv.row.data];
async function inStep(o = {}) { const data = plan(o); for (const w of Object.values(data.weeks)) w.grid ||= Array.from({ length: 7 }, () => ({})); const sv = server(data), a = phone(sv, data), b = phone(sv, data); await a.open(); await b.open(); return { sv, a, b }; }
test('a sign-in that cannot be renewed makes the account look empty: what the other phone added stays, and this phone’s change goes up afterwards', async () => {
  for (const secret of [false, true]) for (const restart of [false, true]) { // secret: the library does not say so either
    const { sv, a, b } = await inStep(); allergy(a); edit(a, (S) => S.customRecipes.push(recipe('stew'))); await wait(5000); assert.ok(nuts(sv.row.data)); b.nobody = true; b.secret = secret; const last = b.C.cloud.lastSync, sent = sv.sent; if (restart) await b.open(); else await b.back(); b.tick('milk'); await wait(20000); assert.ok(nuts(sv.row.data)); assert.notEqual(b.C.cloud.status, 'error', 'no database words on screen'); if (!secret) { assert.ok(sv.sent - sent <= (restart ? 0 : 1), 'sent again and again without a sign-in'); if (!restart) assert.equal(b.C.cloud.lastSync, last, 'called synced'); }
    b.nobody = false; b.budget(44); await wait(600000); await a.back(); for (const st of both(sv, a, b)) { assert.ok(nuts(st), 'the allergy is gone'); assert.ok(st.customRecipes.some((r) => r.id === 'stew')); assert.equal(st.settings.budget, 44); assert.ok(st.weeks[WEEK].ticks.milk); } }
});
test('a sign-in that cannot be renewed in the middle of saving: tried again by itself, and nothing is written over', async () => {
  const { sv, a, b } = await inStep(); allergy(a); await wait(5000); b.nobody = b.secret = true; b.budget(44); await wait(60000); assert.equal(sv.row.data.settings.budget, 50); b.nobody = false; await wait(600000); await a.back(); for (const st of both(sv, a, b)) { assert.ok(nuts(st)); assert.equal(st.settings.budget, 44); }
});
test('a row that is really gone from the server is made again, and two phones on a new, empty account keep what both have', async () => {
  const { sv, a, b } = await inStep(); sv.row = null; await a.open(); a.budget(44); await wait(8000); assert.equal(sv.row?.data.settings.budget, 44); await b.back(); assert.equal(b.S.settings.budget, 44);
  const s2 = server(null), c = phone(s2, plan({ owner: undefined }), { signedIn: false }), d = phone(s2, plan({ owner: undefined, weeks: {}, settings: { ...plan().settings, allergens: ['nuts'] } }), { signedIn: false }); await c.open(); await d.open(); c.off = d.off = false; c.signIn(); d.signIn(); await wait(20000); await c.back(); await d.back();
  for (const st of [c.S, d.S, s2.row.data]) { assert.ok(nuts(st)); assert.ok(st.weeks[WEEK].portions.chilli); }
});
test('the website’s offline copy hands out an old answer (nothing there yet, or the version this phone knew): nothing of the other phone is written over', async () => {
  { const sv = server(null), a = phone(sv, plan({ owner: undefined }), { signedIn: false }); await a.open(); a.signIn(); await wait(9000); assert.ok(sv.row); assert.equal(a.kept, null, 'the first answer: nothing there'); const b = phone(sv, null); await b.open(9000); allergy(b); await wait(5000);
    a.weak = true; await a.open(6000); a.tick('milk'); await wait(5000); a.weak = false; await wait(600000); await b.back(); for (const st of both(sv, a, b)) { assert.ok(nuts(st), 'first answer kept'); assert.ok(st.weeks[WEEK].ticks.milk); } }
  { const { sv, a, b } = await inStep(); allergy(a); await wait(5000); b.weak = true; const sent = sv.sent; b.budget(44); await wait(30000); assert.ok(sv.sent - sent < 8, `${sv.sent - sent} uploads in 30 seconds`); assert.ok(nuts(sv.row.data)); b.weak = false; await wait(600000); await a.back(); for (const st of both(sv, a, b)) { assert.ok(nuts(st), 'same version'); assert.equal(st.settings.budget, 44); } }
});
test('an upload arrives, its answer is lost, and the same thing is changed back: that is kept, also when the other phone has saved on top of it', async () => {
  for (const shut of [false, true]) { const { sv, a, b } = await inStep({ settings: { ...plan().settings, allergens: ['nuts'], avoidText: ['olives'] } }); b.budget(44); b.tick('milk'); edit(b, (S) => { S.settings.allergens = []; }); sv.noAnswer = true; await wait(1700); sv.noAnswer = false; assert.ok(!nuts(sv.row.data), 'the upload did arrive'); b.off = true; await wait(200);
    allergy(b); b.budget(61); b.tick('milk', false); edit(b, (S) => { S.settings.avoidText = []; }); await wait(700); if (shut) b.kill(); await wait(60000); await a.back(); edit(a, (S) => { S.weeks[WEEK].cookDay = 4; }); await wait(5000); b.off = false; if (shut) await b.open(9000); else { b.signal(); await wait(9000); } await a.back();
    for (const st of both(sv, a, b)) { assert.ok(nuts(st), 'tapped straight back on'); assert.ok(!st.weeks[WEEK].ticks.milk, 'unticked again'); assert.equal(st.settings.budget, 61); assert.deepEqual(st.settings.avoidText || [], []); assert.equal(st.weeks[WEEK].cookDay, 4); } assert.equal(told(a, CLASH) + told(b, CLASH), 0); }
});
test('an upload that hangs, and only arrives after this phone has looked again, is still recognised as its own', async () => {
  const { sv, a, b } = await inStep({ settings: { ...plan().settings, allergens: ['nuts'] } }); b.late = 40000; b.budget(44); allergy(b, false); await wait(2000); b.late = 0; allergy(b); b.budget(61); await wait(1000); await b.back(1000); assert.ok(nuts(sv.row.data)); await wait(9000); await b.back(9000); await a.back(); edit(a, (S) => { S.look = 'pine'; }); await wait(9000); await b.back(9000); await a.back();
  for (const st of both(sv, a, b)) { assert.ok(nuts(st)); assert.equal(st.settings.budget, 61); assert.equal(st.look, 'pine'); } assert.equal(told(a, CLASH) + told(b, CLASH), 0);
});
test('two different changes with the very same time: neither is taken for the other', async () => {
  const { sv, a, b } = await inStep({ updatedAt: at(24 * 60) }); // a clock was once a day ahead: both phones now stamp "the last one and a millisecond"
  for (const [n, k] of [[44, 'milk'], [45, 'beef']]) { edit(a, (S) => { S.settings.allergens = n === 44 ? ['nuts'] : []; S.settings.budget = n; }); await wait(5000); const t = sv.row.data.updatedAt; edit(b, (S) => { S.look = `look${n}`; }); assert.equal(b.S.updatedAt, t); await wait(9000); b.tick(k); await wait(5000); await a.back(); await b.back(); for (const st of both(sv, a, b)) { assert.equal(nuts(st), n === 44); assert.equal(st.settings.budget, n); assert.equal(st.look, `look${n}`); assert.ok(st.weeks[WEEK].ticks[k]); } }
});
test('the app is closed between any two writes to the phone’s storage: nothing is lost', async () => {
  for (const later of ['a', 'b']) for (let k = 1; k < 14; k++) { const { sv, a, b } = await inStep(); b.off = true; const other = async () => { allergy(a); edit(a, (S) => S.customRecipes.push(recipe('stew'))); await wait(5000); }; if (later === 'b') await other(); edit(b, (S) => { S.settings.avoid.push('fish'); S.look = 'pine'; }); b.tick('milk'); await wait(3000); if (later === 'a') await other();
    b.kill(); b.off = false; b.cut = k; await b.open(7000); b.cut = 0; b.kill(); await b.open(7000); edit(b, (S) => (S.weights ||= []).push({ date: '2026-12-29', kg: 80 })); await wait(8000); await a.back(); await b.back();
    for (const st of both(sv, a, b)) { const say = `${later} last, closed at write ${k}`; assert.ok(nuts(st), say); assert.ok(st.customRecipes.some((r) => r.id === 'stew'), say); assert.ok(st.settings.avoid.includes('fish'), say); assert.equal(st.look, 'pine', say); assert.ok(st.weeks[WEEK].ticks.milk, say); assert.equal(st.weights.length, 1, say); } }
});
test('no room on the phone for the plan, but for the note beside it: nothing is lost when the app is closed and opened again', async () => {
  for (const close of [900, 3000, 9000]) for (const later of ['a', 'b']) { const { sv, a, b } = await inStep(); b.off = true; const milk = () => { b.S.settings.avoidText = ['milk']; b.app.save(); }; if (later === 'a') milk(); await wait(3000); allergy(a); edit(a, (S) => S.customRecipes.push(recipe('stew'))); await wait(5000); if (later === 'b') milk(); await wait(3000); b.kill(); b.off = false; b.full = true; await b.open(close); if (close === 9000) { edit(b, (S) => { S.settings.avoid.push('fish'); }); await wait(5000); assert.ok(sv.row.data.settings.avoid.includes('fish')); } b.kill(); b.full = false; await b.open(9000); b.budget(44); await wait(8000); await a.back();
    for (const st of both(sv, a, b)) { assert.ok(nuts(st), `closed after ${close}, ${later} last`); assert.deepEqual(st.settings.avoidText, ['milk'], `closed after ${close}, ${later} last`); assert.ok(st.customRecipes.some((r) => r.id === 'stew')); assert.equal(st.settings.budget, 44); if (close === 9000) assert.ok(st.settings.avoid.includes('fish')); } }
});
test('both changed the same thing: the newer change of that thing stays, whatever was changed last on either phone, and only the phone that lost is told', async () => {
  for (const first of ['a', 'b']) { const { sv, a, b } = await inStep(), [old, young] = first === 'a' ? [a, b] : [b, a]; a.off = true; old.budget(44); edit(old, (S) => { S.weeks[WEEK].portions = { stew: 2 }; }); await wait(1800e3); young.budget(61); edit(young, (S) => { S.weeks[WEEK].portions = { curry: 3 }; }); await wait(1800e3); edit(old, (S) => { S.look = 'pine'; }); await wait(5000);
    a.off = false; a.signal(); await wait(9000); await b.back(9000); await a.back(9000); for (const st of both(sv, a, b)) { assert.equal(st.settings.budget, 61, `older change on ${first}`); assert.deepEqual(st.weeks[WEEK].portions, { curry: 3 }); assert.equal(st.look, 'pine'); } assert.equal(told(old, CLASH), 1); assert.equal(told(young, CLASH), 0); }
});
test('one stray 400 on an upload is not taken for a server that does not know the condition', async () => {
  const { sv, a, b } = await inStep(); allergy(a); await wait(5000); sv.down = 400; sv.once = 1; b.budget(44); await wait(3600e3); sv.down = 400; sv.once = 1; edit(b, (S) => { S.look = 'pine'; }); await wait(60000); assert.equal(sv.row.data.look, 'pine'); sv.down = 405; b.budget(43); await wait(600000); sv.down = 0; b.budget(44); await wait(600000); assert.ok(!sv.blind, 'written without the condition'); await a.back(); for (const st of both(sv, a, b)) { assert.ok(nuts(st)); assert.equal(st.settings.budget, 44); }
});
test('“no kit at all” is an answer: it stays when the other phone changes something', async () => {
  for (const later of ['a', 'b']) { const { sv, a, b } = await inStep({ settings: { ...plan().settings, kit: ['hob'] } }); a.off = true; const none = () => edit(a, (S) => { S.settings.kit = []; }); if (later === 'b') none(); await wait(5000); b.budget(44); await wait(5000); if (later === 'a') none(); a.off = false; a.signal(); await wait(9000); await b.back(); for (const st of both(sv, a, b)) { assert.deepEqual(st.settings.kit, []); assert.equal(st.settings.budget, 44); } }
});
test('a frozen tub put on next week before it is planned goes back to the freezer when the other phone plans that week', async () => {
  for (const later of ['a', 'b']) { const { sv, a, b } = await inStep({ weeks: { ...plan().weeks, [NEXT]: { portions: {}, ticks: {}, cookDay: 6, grid: Array.from({ length: 7 }, (_, i) => (i === 3 ? { lunch: 'tub:stew' } : {})) } }, tubs: { stew: 1 } }); a.off = true; const tub = () => edit(a, (S) => { S.weeks[NEXT].grid[0].lunch = 'tub:stew'; S.tubs.stew = 0; }); if (later === 'b') tub(); await wait(5000); edit(b, (S) => { S.weeks[NEXT].portions = { curry: 3 }; }); await wait(5000); if (later === 'a') tub(); a.off = false; a.signal(); await wait(9000); await b.back(); await a.back();
    for (const st of both(sv, a, b)) { assert.deepEqual(st.weeks[NEXT].portions, { curry: 3 }); assert.equal(st.tubs.stew, 1, `${later} last`); } }
});
test('the question at sign-in: with the account’s plan only foods to leave out come from this phone, and it says so first', async () => {
  const mine = plan({ settings: { ...plan().settings, allergens: ['nuts'], budget: 71 }, customRecipes: [recipe('curry')], streak: { weeks: 1, best: 2, lastWeek: WEEK } }), sv = server(mine), other = plan({ owner: undefined, updatedAt: at(-5), settings: { ...plan().settings, allergens: ['fish'], avoid: ['pork'], avoidText: ['olives'], budget: 33 }, customRecipes: [recipe('pie')], customIngredients: [food('flour')], weights: [{ date: '2026-12-28', kg: 99 }], spendLog: { '2026-12-14': { total: 9 } }, checkins: { '2026-12-14': { out: 1 } }, streak: { weeks: 9, best: 9, lastWeek: '2026-12-14' }, weeks: { [WEEK]: { ...plan().weeks[WEEK], ticks: { theirs: true }, cupChecked: true, cooked: { chilli: true } }, [NEXT]: { portions: { pie: 3 }, ticks: {} } } }), p = phone(sv, other, { signedIn: false });
  await p.open(); p.signIn(); await wait(3000); assert.ok(p.asks()); assert.match(p.sheet['sheet-inner'].innerHTML, /Foods to avoid from this phone are added too/); await p.pick('account'); await wait(9000);
  for (const st of [p.S, sv.row.data]) { assert.deepEqual(st.settings.allergens.slice().sort(), ['fish', 'nuts']); assert.deepEqual(st.settings.avoid, ['pork']); assert.deepEqual(st.settings.avoidText, ['olives']); assert.equal(st.settings.budget, 71); assert.deepEqual(st.customRecipes.map((r) => r.id), ['curry']); for (const k of ['customIngredients', 'weights']) assert.deepEqual(st[k] || [], [], k); for (const k of ['spendLog', 'checkins']) assert.deepEqual(st[k] || {}, {}, k); assert.equal(st.streak.best, 2); assert.equal(st.weeks[NEXT]?.portions?.pie, undefined); assert.deepEqual(st.weeks[WEEK].ticks, {}); assert.ok(!st.weeks[WEEK].cupChecked && !Object.keys(st.weeks[WEEK].cooked || {}).length); }
  assert.equal(p.said.filter((t) => /both your devices/i.test(t)).length, 0);
});
test('one phone clears a week, the other changes its meals: the newer of the two stays, and the phone whose meals went is told', async () => {
  for (const later of ['a', 'b']) for (const more of [false, true]) { const { sv, a, b } = await inStep(); a.off = true; const clear = () => edit(a, (S) => { S.weeks[WEEK].portions = {}; }); if (later === 'b') clear(); await wait(5000); edit(b, (S) => { S.weeks[WEEK].portions = { curry: 3 }; }); await wait(5000); if (later === 'a') clear(); await wait(5000); if (more) edit(later === 'a' ? b : a, (S) => { S.look = 'pine'; }); await wait(5000); a.off = false; a.signal(); await wait(9000); await b.back(); await a.back();
    for (const st of both(sv, a, b)) assert.deepEqual(st.weeks[WEEK].portions, later === 'b' ? { curry: 3 } : {}, `${later} last, ${more}`); assert.equal(told(b, CLASH), later === 'a' ? 1 : 0, `${later} last, ${more}`); assert.equal(told(a, CLASH), 0); }
});
test('a plan the database itself refuses (too big) is not sent again and again', async () => {
  const { sv, b } = await inStep(); sv.down = 400; sv.code = '23514'; b.budget(44); await wait(3600e3); assert.ok(sv.sent <= 2, `${sv.sent} uploads in an hour`); sv.down = 0; sv.code = undefined; b.budget(45); await wait(5000); assert.equal(sv.row.data.settings.budget, 45);
});
test('a new phone whose very first read is answered as if to nobody takes the account’s plan once it can, with what was added meanwhile', async () => {
  const sv = server(plan({ settings: { ...plan().settings, allergens: ['nuts'], budget: 71 } })), p = phone(sv, null); p.nobody = p.secret = true; await p.open(9000); edit(p, (S) => { S.settings.allergens = ['fish']; S.settings.onboarded = true; }); await wait(9000); assert.equal(sv.row.data.settings.budget, 71); p.nobody = false; await wait(600000);
  for (const st of [p.S, sv.row.data]) { assert.deepEqual(st.settings.allergens.slice().sort(), ['fish', 'nuts']); assert.equal(st.settings.budget, 71); assert.ok(st.weeks[WEEK].portions.chilli); }
});
test('damaged notes beside the plan (which phone, when, what was sent) take nothing away and stop nothing', async () => {
  for (const bad of [{ by: 'x', times: 'x' }, { by: [null, 5], times: { 'settings/budget': 5, look: null } }, { by: {}, times: [1] }]) { const { sv, a, b } = await inStep(); allergy(a); await wait(5000); Object.assign(sv.row.data, structuredClone(bad)); const c = JSON.parse(b.store.get('fuel:common')); b.kill(); b.store.set('fuel:common', JSON.stringify({ ...c, sent: [null, 'x', {}], was: 'x', me: undefined })); const S = b.stored(); b.store.set('fuel:v1', JSON.stringify({ ...S, times: bad.times })); await b.open(9000); b.budget(44); await wait(5000); await a.back(); for (const st of both(sv, a, b)) { assert.ok(nuts(st)); assert.equal(st.settings.budget, 44); } }
});
test('unticked on one phone, passed on by a second that never saw the tick: a third phone unticks it too', async () => {
  const { sv, a, b } = await inStep(), c = phone(sv, structuredClone(sv.row.data)); await c.open(); b.off = true; await wait(3000); a.tick('milk'); await wait(5000); await c.back(); assert.ok(c.S.weeks[WEEK].ticks.milk); c.off = true; await wait(3000);
  a.S.weeks[WEEK].ticks.milk = false; a.app.save(true); await wait(5000); b.budget(44); b.off = false; b.signal(); await wait(9000); assert.equal(sv.row.data.settings.budget, 44); edit(c, (S) => { S.look = 'pine'; }); c.off = false; c.signal(); await wait(9000); await a.back(); await b.back();
  for (const st of [...both(sv, a, b), c.S]) { assert.ok(!st.weeks[WEEK].ticks.milk, 'the tick is back'); assert.equal(st.look, 'pine'); assert.equal(st.settings.budget, 44); }
});
test('a new account whose very first upload arrives without its answer coming back: no question, it is this phone’s own plan', async () => {
  for (const shut of [false, true]) { const sv = server(null), p = phone(sv, plan({ owner: undefined, settings: { ...plan().settings, allergens: ['nuts'] } }), { signedIn: false }); await p.open(); p.signIn(); await wait(800); assert.ok(!sv.row); sv.noAnswer = true; for (let i = 0; i < 40 && !sv.row; i++) await wait(100); assert.ok(sv.row, 'it arrived'); sv.noAnswer = false; p.budget(44); if (shut) { p.kill(); await p.open(9000); } else await wait(9000);
    assert.ok(!p.asks(), `asked, closed ${shut}`); for (const st of [p.S, sv.row.data]) { assert.ok(nuts(st)); assert.equal(st.settings.budget, 44); } }
});
test('the account is read while an upload hangs; it arrives after all, without its answer: still this phone’s own', async () => {
  const { sv, a, b } = await inStep({ settings: { ...plan().settings, allergens: ['nuts'] } }); await wait(31000); b.late = 20000; b.budget(44); allergy(b, false); await wait(2000); b.late = 0; allergy(b); b.budget(61); b.app.syncOnFocus(); await wait(1000); assert.ok(nuts(sv.row.data)); sv.noAnswer = true; for (let i = 0; i < 400 && nuts(sv.row.data); i++) await wait(100); assert.ok(!nuts(sv.row.data), 'it arrived'); await wait(200); sv.noAnswer = false; await wait(60000); await a.back(); await b.back();
  for (const st of both(sv, a, b)) { assert.ok(nuts(st)); assert.equal(st.settings.budget, 61); } assert.equal(told(a, CLASH) + told(b, CLASH), 0);
});
test('the other phone is still on the old version, which notes no times: a tick here does not make an older change here the newer one', async () => {
  const { sv, b } = await inStep(); b.off = true; b.budget(44); await wait(60000); const d = structuredClone(sv.row.data); delete d.times; delete d.planEdit; d.settings.budget = 61; d.updatedAt = new Date(now).toISOString(); sv.row = { ...sv.row, data: d, updated_at: d.updatedAt }; await wait(60000); b.tick('milk'); await wait(1000); b.off = false; b.signal(); await wait(9000); for (const st of [b.S, sv.row.data]) { assert.equal(st.settings.budget, 61); assert.ok(st.weeks[WEEK].ticks.milk); }
});
test('three phones: the time of a change goes along with it when another phone passes it on', async () => {
  const { sv, a, b } = await inStep(), c = phone(sv, structuredClone(sv.row.data)); await c.open(); a.off = c.off = true; a.budget(44); await wait(60000); c.budget(50.5); await wait(60000); b.budget(61); await wait(60000); edit(a, (S) => { S.look = 'pine'; }); a.off = false; a.signal(); await wait(9000); assert.equal(sv.row.data.settings.budget, 61); edit(c, (S) => { S.settings.goal = 'lose'; }); c.off = false; c.signal(); await wait(9000); await a.back(); await b.back();
  for (const st of [...both(sv, a, b), c.S]) { assert.equal(st.settings.budget, 61); assert.equal(st.look, 'pine'); assert.equal(st.settings.goal, 'lose'); }
  for (let i = 0; i < 40; i++) edit(a, (S) => S.customRecipes.push(recipe(`r${i}`))); assert.ok(Object.keys(a.S.times).length <= 30);
});
test('the note beside the plan is older than the plan, or newer (no room for one of the two): no change is taken for an old one, and nobody is told of a clash', async () => {
  { const { sv, a, b } = await inStep(), old = b.store.get('fuel:common'); a.budget(61); await wait(5000); await b.back(); assert.equal(b.S.settings.budget, 61); b.kill(); b.store.set('fuel:common', old); a.budget(70); await wait(5000); await b.open(9000); await a.back(); for (const st of both(sv, a, b)) assert.equal(st.settings.budget, 70); assert.equal(told(a, CLASH) + told(b, CLASH), 0); }
  { const { sv, a, b } = await inStep(); b.full = true; b.budget(61); await wait(5000); assert.equal(sv.row.data.settings.budget, 61); b.kill(); b.full = false; await b.open(9000); b.tick('milk'); await wait(5000); await a.back(); for (const st of both(sv, a, b)) { assert.equal(st.settings.budget, 61); assert.ok(st.weeks[WEEK].ticks.milk); } }
});
test('changed while signed out, then the account’s plan is picked: no line about foods that are not there, and none about both devices', async () => {
  for (const some of [false, true]) { const sv = server(plan({ settings: { ...plan().settings, budget: 71 } })), p = phone(sv, plan({ signedOutEdits: 1, updatedAt: at(-90), settings: { ...plan().settings, avoid: some ? ['pork'] : [] } }), { signedIn: false }); await p.open(); p.signIn(); await wait(3000); assert.ok(p.asks()); assert.equal(/Foods to avoid from this phone/.test(p.sheet['sheet-inner'].innerHTML), some); await p.pick('account'); await wait(9000); assert.equal(p.S.settings.budget, 71); assert.deepEqual(sv.row.data.settings.avoid, some ? ['pork'] : []); assert.ok(!p.said.some((t) => /both your devices/i.test(t))); }
});
test('an upload without an answer that has been recognised is done with: later changes are not measured against it', async () => {
  const { sv, a, b } = await inStep(); b.budget(44); sv.noAnswer = true; await wait(1700); sv.noAnswer = false; await wait(9000); assert.equal(sv.row.data.settings.budget, 44); await a.back(); a.budget(61); await wait(5000); await b.back(); assert.equal(b.S.settings.budget, 61); b.off = true; b.budget(44); await wait(3000); edit(a, (S) => { S.look = 'pine'; }); await wait(5000); b.off = false; b.signal(); await wait(9000); await a.back();
  for (const st of both(sv, a, b)) { assert.equal(st.settings.budget, 44); assert.equal(st.look, 'pine'); }
});
test('a row in the account that holds no plan, or one without a time: the phone keeps its own and saves again', async () => {
  for (const [name, d] of [['nothing', null], ['empty', {}], ['no time', plan({ updatedAt: undefined })]]) for (const restart of [false, true]) { const { sv, a } = await inStep(); sv.row.data = d; if (restart) await a.open(); else await a.back(); a.tick('milk'); a.budget(52); await wait(60000); assert.equal(sv.row.data?.settings?.budget, 52, name); assert.ok(sv.row.data.weeks[WEEK].ticks.milk); assert.ok(sv.row.data.weeks[WEEK].portions.chilli); const n = sv.blind; a.budget(53); await wait(5000); assert.equal(sv.row.data.settings.budget, 53); assert.equal(sv.blind, n, 'only the first one goes up without the condition'); }
});
const signInTo = (p, sv, id) => { if (sv.row) sv.row.user_id = id; p.store.set('auth-token', '{}'); Object.assign(p.C.cloud, { client: { ...clientFor(sv, p), auth: { getSession: async () => ({ data: { session: { user: { id } } } }) } }, user: { id } }); p.app.syncOnSignIn(); };
test('an answer that is no longer wanted is dropped, whenever it comes', async () => {
  for (const late of [2000, 6000, 20000]) for (const has of [false, true]) for (const begun of [true, false]) {
    const sv = server(plan({ customRecipes: [recipe('first')], settings: avoids({ budget: 71, avoidText: ['olives'] }) })), other = server(has ? plan({ owner: 'you', updatedAt: at(-90), settings: avoids({ budget: 33 }) }) : null), n = phone(sv, null, { signedIn: false }), name = `${late} ${has} ${begun}`;
    await n.open(); sv.slow = late; n.signIn(); await wait(1000); n.signOut(); await wait(500); if (begun) signInTo(n, other, 'you'); else { n.C.cloud.user = { id: 'you' }; await wait(2 * late); signInTo(n, other, 'you'); }
    await wait(60000); n.S.settings.onboarded = true; edit(n, (S) => { S.look = 'pine'; }); await wait(9000); assert.equal(n.S.owner, 'you');
    for (const st of [n.S, n.stored(), other.row.data]) { assert.equal(which(st.customRecipes), '', name); assert.equal(eats(st), '', name); assert.equal(st.settings.budget, has ? 33 : 50, name); assert.equal(st.look, 'pine'); } assert.equal(sv.writes, 0); assert.equal(sv.row.data.settings.budget, 71); if (begun) assert.equal(told(n, /has not loaded yet/), 0, name); }
});
test('a plan made without an account: tried in one account, not taken by it, and then signed in to another. It comes along, with what was changed meanwhile', async () => {
  for (const how of ['Cancel', 'not read', 'not read, app closed']) for (const next of ['empty', 'has a plan']) for (const changed of [false, true]) {
    const name = `${how}, ${next}, ${changed}`, old = server(plan({ settings: avoids({ budget: 35 }) })), right = server(next === 'empty' ? null : plan({ owner: 'you', updatedAt: at(-90), weeks: { [WEEK]: { portions: { stew: 2 }, ticks: {}, cookDay: 6, days: Array(7).fill(true) } }, settings: avoids({ budget: 33 }) }));
    const n = phone(old, plan({ owner: undefined, weeks: { [WEEK]: { portions: { curry: 5 }, ticks: { rice: true }, cookDay: 6, days: Array(7).fill(true) } }, customRecipes: [recipe('curry')], settings: avoids({ budget: 20, avoid: ['fish'], avoidText: ['peanuts'] }) }), { signedIn: false }); await n.open(); if (how !== 'Cancel') old.refuse = true;
    n.signIn(); await wait(3000); if (how === 'Cancel') { assert.ok(n.asks(), name); await n.pick(''); } if (changed) edit(n, (S) => { S.settings.allergens = ['nuts']; }); await wait(3000); n.signOut(); await wait(1000); if (how.endsWith('closed')) await n.open();
    if (changed) edit(n, (S) => { S.settings.avoidText.push('kiwi'); }); signInTo(n, right, 'you'); await wait(9000); assert.equal(n.whose(), changed, name); if (changed) { assert.ok(!right.writes); await n.pick('mine'); await wait(6000); } assert.equal(n.asks(), next !== 'empty', name); if (n.asks()) await n.pick('phone'); await wait(9000);
    for (const st of [n.S, n.stored(), right.row.data]) { assert.deepEqual(st.weeks[WEEK].portions, { curry: 5 }, name); assert.ok(st.weeks[WEEK].ticks.rice); assert.equal(which(st.customRecipes), 'curry'); assert.equal(eats(st), changed ? 'fish,kiwi,nuts,peanuts' : 'fish,peanuts', name); assert.equal(st.settings.budget, 20); } assert.equal(n.S.owner, 'you'); assert.equal(old.writes, 0, 'nothing of it went into the first account'); }
});
test('changed while signed in to the first account, and the next person says it is not theirs (or taps it away): none of it reaches them, and it is back when the first one signs in', async () => {
  for (const how of ['no', '', 'closed']) for (const next of ['empty', 'has a plan']) {
    const name = `${how} ${next}`, first = server(null), right = server(next === 'empty' ? null : plan({ owner: 'you', updatedAt: at(-90), settings: avoids({ budget: 33 }) }));
    const n = phone(first, plan({ owner: undefined, weeks: { [WEEK]: { portions: { curry: 5 }, ticks: {}, cookDay: 6, days: Array(7).fill(true) } }, settings: avoids({ avoidText: ['peanuts'] }) }), { signedIn: false }); await n.open(); first.refuse = true;
    n.signIn(); await wait(3000); edit(n, (S) => { S.customRecipes = [recipe('hers')]; }); await wait(3000); n.signOut(); await wait(1000); signInTo(n, right, 'you'); await wait(9000); assert.ok(n.whose(), name); assert.ok(!right.writes, name);
    if (how === 'closed') n.app.dismissSheet(); else await n.pick(how); await wait(9000); edit(n, (S) => { S.look = 'pine'; S.settings.onboarded = true; }); await wait(9000); assert.equal(n.S.owner, 'you', name);
    for (const st of [n.S, n.stored(), right.row.data]) { assert.equal(which(st.customRecipes), '', name); assert.equal(eats(st), '', name); assert.ok(!st.weeks[WEEK].portions.curry, name); } assert.ok(aside(n)?.waits, 'kept for the first one');
    first.refuse = false; n.signOut(); await wait(1000); signInTo(n, first, 'me'); await wait(9000); assert.ok(!n.whose()); assert.equal(which(n.S.customRecipes), 'hers', name); assert.equal(eats(n.S), 'peanuts'); assert.equal(n.S.weeks[WEEK].portions.curry, 5); }
});
test('set up without an account but not planned yet, and the first account could not be read: the set-up comes along to the next one', async () => {
  const old = server(plan()), right = server(null), n = phone(old, plan({ owner: undefined, weeks: {}, settings: avoids({ budget: 20, avoidText: ['peanuts'] }) }), { signedIn: false }); await n.open(); old.refuse = true; n.signIn(); await wait(3000); n.signOut(); await wait(1000); signInTo(n, right, 'you'); await wait(9000);
  for (const st of [n.S, right.row.data]) { assert.equal(eats(st), 'peanuts'); assert.equal(st.settings.budget, 20); assert.ok(st.settings.onboarded); }
});
test('once an account has taken the plan it is that account’s: it does not come along to the next one', async () => {
  for (const how of ['nothing there', 'phone', 'account']) { const first = server(how === 'nothing there' ? null : plan()), next = server(null), n = phone(first, plan({ owner: undefined, weeks: { [WEEK]: { portions: { curry: 5 }, ticks: {}, cookDay: 6, days: Array(7).fill(true) } }, settings: avoids({ avoidText: ['peanuts'] }) }), { signedIn: false }); await n.open();
    n.signIn(); await wait(1000); if (n.asks()) await n.pick(how); if (how === 'nothing there') first.down = 503; await wait(3000); n.signOut(); await wait(1000); signInTo(n, next, 'you'); await wait(9000); assert.equal(eats(n.S), '', how); assert.deepEqual(n.S.weeks[WEEK].portions, {}, how); assert.ok(!next.row || !Object.keys(next.row.data.weeks[WEEK].portions).length, how); }
});

test('the getting started list goes with the plan to a second phone, and marking a step on it is not an edit', async () => {
  const { planOf } = await import('../cloud.js'); const gs = { day: '2026-12-30', arm: 'on', done: { targets: '2026-12-30T10:00:00.000Z' } };
  assert.equal('gs' in planOf({ weeks: {}, gs }), false);
  assert.match(read('app.js'), /const keep = \{[^\n]*\bgs: rd\.gs\b/); assert.match(read('app.js'), /saveHere\(lastEdits\); \/\/ a step marked/);
});
