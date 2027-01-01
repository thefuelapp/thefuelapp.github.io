// FU£L open in two tabs on one phone: two copies of the real app.js on one pretend store, which tells the other tab about a change as a browser does.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openApp } from './helpers/app-in-node.mjs';
const AT = '2026-12-30T12:00', MON = '2026-12-28';
const PLAN = { monFirst: true, tab: 'home', activeWeek: MON, settings: { onboarded: true, budget: 50, avoid: [], weight: 85, goal: 'build', portion: 1, proteinTarget: 180, snackProtein: 24 }, customRecipes: [], customIngredients: [], weeks: { [MON]: { portions: { 'sundried-chicken': 4 }, ticks: {}, cookDay: 0 } } };
/** hears: does a tab hear what another one saved (a page the browser had put away does not) */
function phone(state = PLAN, { hears = true } = {}) {
  const store = new Map([['fuel:v1', JSON.stringify(state)]]), tabs = [], ph = { writes: 0, full: false, tabs, store, hears };
  const tell = (from, key, newValue) => { if (ph.hears) for (const t of tabs) if (t !== from) queueMicrotask(() => t.emit('storage', { key, newValue })); };
  ph.open = async () => {
    const t = { heard: {}, reloads: 0, emit: (type, e = {}) => { for (const f of t.heard[type] || []) f(e); } }; tabs.push(t);
    const localStorage = { getItem: (k) => store.get(k) ?? null, removeItem: (k) => { if (store.delete(k)) tell(t, k, null); }, setItem: (k, v) => { if (ph.full) throw new Error('QuotaExceededError'); if (store.get(k) === String(v)) return; store.set(k, String(v)); if (k === 'fuel:v1') ph.writes++; tell(t, k, String(v)); } };
    const location = Object.assign(new URL('http://localhost/app/'), { reload: () => { t.reloads++; } });
    t.app = await openApp({ at: AT, swap: { localStorage, location, savePhone: (k, s) => { try { localStorage.setItem(k, JSON.stringify(s)); return ''; } catch { return 'full'; } }, window: { addEventListener: (type, f) => { (t.heard[type] ||= []).push(f); }, matchMedia: () => ({ matches: false, addEventListener() {} }) } } });
    t.S = t.app.S; t.week = () => t.S.weeks[MON]; t.save = (fn) => { fn(t.S); t.app.run('save()'); return new Promise((r) => setTimeout(r, 5)); }; return t;
  };
  ph.saved = () => JSON.parse(store.get('fuel:v1')); return ph;
}
const six = (S) => { for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) S.weeks[MON].ticks[k] = true; }, count = (o) => Object.values(o.weeks[MON].ticks).filter(Boolean).length;

test('the older tab keeps what the newer one saved, and shows it', async () => {
  const ph = phone(), old = await ph.open(), fresh = await ph.open();
  await fresh.save(six); assert.equal(count(ph.saved()), 6);
  await old.save((S) => { S.tab = 'shop'; }); assert.equal(count(ph.saved()), 6, 'the older tab wiped the ticks'); assert.equal(count(old.S), 6);
  await old.save((S) => { S.settings.budget = 91; }); assert.equal(fresh.S.settings.budget, 91); assert.equal(count(fresh.S), 6); // and the other way round
  assert.equal(old.S.tab, 'shop'); assert.equal(fresh.S.tab, 'home'); // each tab stays on its own page
});
test('a tab the browser had put away hears nothing: it looks again when it comes back', async () => {
  for (const how of ['visibilitychange', 'pageshow']) {
    const ph = phone(PLAN, { hears: false }), old = await ph.open(), fresh = await ph.open(); await fresh.save(six);
    if (how === 'pageshow') old.emit('pageshow', { persisted: true }); else old.app.back();
    assert.equal(count(ph.saved()), 6, how); await old.save((S) => { S.tab = 'shop'; }); assert.equal(count(ph.saved()), 6, how);
  }
});
test('two tabs do not answer each other for ever', async () => {
  const ph = phone(), a = await ph.open(), b = await ph.open(); await a.save((S) => { S.tab = 'cook'; }); await b.save((S) => { S.tab = 'shop'; }); ph.writes = 0;
  await a.save(six); await new Promise((r) => setTimeout(r, 40)); assert.ok(ph.writes <= 2, `${ph.writes} writes for one change`);
});
test('a question about this week still works on this week after the other tab has saved', async () => {
  const ph = phone(), old = await ph.open(), fresh = await ph.open(); old.app.press('clear-week'); await fresh.save((S) => { S.settings.budget = 91; });
  await old.app.answer(1); await new Promise((r) => setTimeout(r, 5)); assert.deepEqual(old.week().portions, {}); assert.deepEqual(ph.saved().weeks[MON].portions, {}); assert.equal(ph.saved().settings.budget, 91);
});
test('a phone that cannot save does not go back to what it could save last', async () => {
  const ph = phone(), a = await ph.open(); ph.full = true; await a.save(six); a.app.back(); a.emit('pageshow', { persisted: true }); assert.equal(count(a.S), 6);
});
test('wiped in one tab: the other starts again too, and does not put the plan back', async () => {
  const ph = phone(), old = await ph.open(), fresh = await ph.open(); fresh.app.press('reset'); await fresh.app.answer(1); await new Promise((r) => setTimeout(r, 5));
  assert.equal(old.reloads, 1); assert.equal(ph.store.has('fuel:v1'), false);
});
