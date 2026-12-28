// Places where two fixes meet: each was right alone, and these hold them together. The real app is run with a stand-in page (helpers/app-in-node.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp } from './helpers/app-in-node.mjs'; import { gridCounts } from '../planner.js';
const MON = '2026-12-28', NEXT = '2027-01-04', A = 'soy_honey_chicken', B = 'bacon_chicken_ranch_pasta';
const state = (more = {}) => { const grid = Array.from({ length: 7 }, (_, i) => ({ breakfast: null, lunch: i % 2 ? A : B, dinner: i % 2 ? B : A })), wk = () => ({ grid: structuredClone(grid), portions: gridCounts(grid), cookDay: 6, days: Array(7).fill(true), ticks: {}, choices: {}, pantry: {}, fresh: {}, snacks: {}, overflow: [], shop: 'aldi' });
  return { activeWeek: MON, thisMon: MON, nextMon: NEXT, monFirst: true, tab: 'home', tubs: {}, owner: 'me', updatedAt: '2026-12-28T08:00:00.000Z', planEdit: '2026-12-28T08:00:00.000Z', weeks: { [MON]: wk(), [NEXT]: wk() }, settings: { onboarded: true, weight: 80, goal: 'build', avoid: [], budget: 50 }, ...more }; };
const tick = (app, k, checked = true) => app.run('onChange')({ target: { dataset: { tick: k, what: k }, checked, closest: () => null } });
const lookRound = (app) => { for (const week of [MON, NEXT, MON]) { app.press('week', { week }); for (const to of ['home', 'plan', 'shop', 'cook', 'more', 'recipes', 'pantry', 'settings', 'lockin', 'home']) app.press('go-tab', { to }); } };
const stamps = (app) => [app.S.updatedAt, app.S.planEdit];

// Two phones, one plan: a copy of the plan is only newer when the person changed something. Basics follow this week's ticks into next week by themselves, whenever next week is priced.
test('looking round after ticking a basic does not count as changing the plan', async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: state() }); app.press('go-tab', { to: 'shop' }); const l = app.run('shopTotals(W())').chosen.lines.find((x) => app.run('ingById')(x.id).staple);
  tick(app, `aldi:${l.id}`); const was = stamps(app); assert.ok(was[0] > '2026-12-28T08:00'); assert.equal(was[1], '2026-12-28T08:00:00.000Z', 'a tick is not a change to the plan');
  lookRound(app); assert.equal(app.S.weeks[NEXT].pantry[l.id], true); assert.deepEqual(stamps(app), was);
});
test('opening the app, looking round, coming back and a new Monday are not changes', async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: state() }), was = stamps(app); assert.equal(was[0], '2026-12-28T08:00:00.000Z'); lookRound(app); assert.deepEqual(stamps(app), was);
  app.back(); lookRound(app); assert.deepEqual(stamps(app), was); app.clock('2027-01-04T08:00'); app.back(); assert.equal(app.S.thisMon, NEXT); lookRound(app); assert.deepEqual(stamps(app), was);
});

// Two phones, joined piece by piece (cloud.js joinInto): a week both changed is one piece, and the newer stays. So what the app writes by itself beside a tick must not make a week look changed, and a tick still covers what it covered.
const EARLY = '2026-12-28T08:00:00.000Z', copy = (x) => JSON.parse(JSON.stringify(x)), newest = (last) => (last === 'here' ? '2026-12-28T09:00:00.000Z' : '2027-01-20T09:00:00.000Z');
for (const week of [MON, NEXT]) for (const last of ['here', 'there']) test(`ticks on this phone, a meal taken out of ${week === MON ? 'this' : 'next'} week on the other, and the newest change ${last}: both stay, and nothing is called a clash`, async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: state() }); app.run('agree')(EARLY, copy(app.S)); const theirs = copy(app.S), t = newest(last); app.press('go-tab', { to: 'shop' });
  const ls = app.run('shopTotals(W())').chosen.lines, on = [...ls.slice(0, 5), ls.find((x) => app.run('ingById')(x.id).staple)]; for (const l of on) tick(app, `aldi:${l.id}`); assert.ok(Object.keys(app.S.weeks[MON].bought).length && Object.keys(app.S.weeks[NEXT].carried).length);
  app.S.settings.budget = 60; app.run('save')(); const w = theirs.weeks[week]; w.grid[0].dinner = null; w.portions = gridCounts(w.grid); Object.assign(theirs, { updatedAt: t, planEdit: t }); app.run('settle')(theirs, '');
  assert.equal(app.S.weeks[week].grid[0].dinner, null, 'the meal is out'); assert.equal(app.S.settings.budget, 60); for (const l of on) assert.ok(app.S.weeks[MON].ticks[`aldi:${l.id}`], l.id); assert.deepEqual(app.S.replaced || [], []);
});
test('a basic that came over from this week and was taken out of next week on one phone stays out', async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: state() }); app.press('go-tab', { to: 'shop' }); const l = app.run('shopTotals(W())').chosen.lines.find((x) => app.run('ingById')(x.id).staple); tick(app, `aldi:${l.id}`); app.run('agree')(EARLY, copy(app.S));
  const theirs = copy(app.S), t = newest('here'); delete theirs.weeks[NEXT].pantry[l.id]; Object.assign(theirs, { updatedAt: t, planEdit: t }); app.S.settings.budget = 60; app.run('save')(); app.run('settle')(theirs, ''); assert.equal(app.S.weeks[NEXT].pantry[l.id], undefined); assert.equal(app.S.settings.budget, 60);
});
for (const who of ['this', 'the other']) for (const last of ['here', 'there']) test(`ticked on ${who} phone, more meals planned on the one beside it, newest ${last}: the line opens again with the extra to get`, async () => {
  const few = () => { const s = state(), w = s.weeks[MON]; w.grid = w.grid.map((d, i) => (i < 2 ? d : { breakfast: null, lunch: null, dinner: null })); w.portions = gridCounts(w.grid); return s; }, more = (s) => { s.weeks[MON].grid = state().weeks[MON].grid; s.weeks[MON].portions = gridCounts(s.weeks[MON].grid); };
  const shop = async (st) => { const app = await openApp({ at: '2026-12-28T12:00', state: st }); app.press('go-tab', { to: 'shop' }); return app; }, open = (app) => app.run('shopTotals(W())').chosen.lines.filter((l) => !l.got).map((l) => l.id).sort(), all = (app) => { for (const l of app.run('shopTotals(W())').chosen.lines) tick(app, `aldi:${l.id}`); assert.deepEqual(open(app), []); };
  const alone = await shop(few()), was = copy(alone.S), t = newest(last); all(alone); const ticked = copy(alone.S); more(alone.S); alone.run('bustCaches()'); const want = open(alone); assert.ok(want.length, 'on one phone alone it opens again');
  const app = await shop(few()); app.run('agree')(EARLY, was); const theirs = who === 'this' ? was : ticked; if (who === 'this') { all(app); more(theirs); } else more(app.S); // one phone at a time: they share cloud.js, and with it the note of what was last had in common
  app.S.settings.budget = 60; app.run('save')(); Object.assign(theirs, { updatedAt: t, planEdit: t }); app.run('settle')(theirs, ''); assert.deepEqual(open(app), want);
});

// What one phone changed reaches the other whatever it is called: a fix that adds a field to the plan, the settings or a week does not have to tell the joining about it.
const fill = (o, v) => Object.assign(o, { newWord: `w${v}`, newNumber: v, newBox: { a: v, deep: { b: [v] } }, newList: [{ id: 'x', n: v }], newWords: ['one', `two${v}`], newOff: v === 1 }), filled = (o) => JSON.stringify([o.newWord, o.newNumber, o.newBox, o.newList, [...(o.newWords || [])].sort(), o.newOff]);
for (const [name, where] of [['the plan', (s) => s], ['the settings', (s) => s.settings], ['a week', (s) => s.weeks[NEXT]]]) test(`a field the joining has never heard of, in ${name}, comes over from either phone`, async () => {
  for (const before of [false, true]) for (const by of ['here', 'there']) for (const last of ['here', 'there']) {
    const st = state(), t = newest(last), at = `${before ? 'changed' : 'new'} ${by}, newest ${last}`; if (before) fill(where(st), 1); const app = await openApp({ at: '2026-12-29T12:00', state: st }); app.run('agree')(EARLY, copy(app.S)); const theirs = copy(app.S);
    fill(where(by === 'here' ? app.S : theirs), 2); (by === 'here' ? theirs : app.S).settings.budget = 44; Object.assign(theirs, { updatedAt: t, planEdit: t }); app.run('save')(); app.run('settle')(theirs, '');
    assert.equal(filled(where(app.S)), filled(fill({}, 2)), at); assert.equal(filled(where(app.saved())), filled(fill({}, 2)), `${at}, stored`); assert.equal(app.S.settings.budget, 44, at); assert.deepEqual(app.S.replaced || [], [], at); }
});

// A backup has its own list of what it holds, so a fix that gives the plan a new field has to add it there too. Left out on purpose: how the weeks are counted and the first set-up belong to the phone, and useByOld is only there to undo a wrong clock.
test('every field the app keeps in the plan is in a backup', async () => {
  const { planOf } = await import('../cloud.js'), src = (await import('node:fs')).readFileSync(new URL('../app.js', import.meta.url), 'utf8'), app = await openApp({ at: '2026-12-29T12:00', state: state() });
  const written = [...src.matchAll(/(?<![\w.$])S\.([a-zA-Z]+)(?=(?:\??\.?\[[^\]]+\])? ?(?:\|\||\?\?)?=(?!=))/g)].map((m) => m[1]), plan = Object.keys(planOf(Object.fromEntries([...written, ...Object.keys(app.S)].map((k) => [k, 1])))); assert.ok(plan.includes('spendLog') && plan.includes('weights'));
  assert.deepEqual(plan.filter((k) => ![...app.run('BACKUP'), 'monFirst', 'setupFirst', 'useByOld'].includes(k)), []);
});

for (const last of ['here', 'there']) test(`the shop finished on one phone, and what was paid typed in on the other, newest ${last}: the typed amount stays, and nothing is called a clash`, async () => {
  const app = await openApp({ at: '2026-12-29T12:00', state: state() }); app.run('agree')(EARLY, copy(app.S)); const theirs = copy(app.S), t = newest(last), typed = { shop: 'aldi', total: 31.4, weekly: 20, source: 'till', date: '2026-12-29' }; app.press('go-tab', { to: 'shop' });
  for (const l of app.run('shopTotals(W())').chosen.lines) tick(app, `aldi:${l.id}`); assert.ok(app.S.spendLog[MON].total > 0); app.S.settings.budget = 60; app.run('save')(); const auto = copy(app.S);
  Object.assign(theirs, { spendLog: { [MON]: typed }, updatedAt: t, planEdit: t }); app.run('settle')(theirs, ''); assert.deepEqual(app.S.spendLog[MON], typed); assert.equal(app.S.settings.budget, 60); assert.deepEqual(app.S.replaced || [], []);
  const other = await openApp({ at: '2026-12-29T12:00', state: state() }); other.run('agree')(EARLY, copy(other.S)); other.S.spendLog = { [MON]: { ...typed } }; other.run('save')(); Object.assign(auto, { updatedAt: t, planEdit: t }); other.run('settle')(auto, ''); assert.deepEqual(other.S.spendLog[MON], typed, 'and on the phone it was typed on');
});
